-- Quiz Game: Step 1 schema (quizzes, questions, options) with row-level security.

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 300),
  time_limit integer not null default 20 check (time_limit between 5 and 120),
  position integer not null,
  created_at timestamptz not null default now()
);

create table if not exists public.options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 150),
  is_correct boolean not null default false,
  position integer not null
);

create index if not exists questions_quiz_id_position_idx on public.questions (quiz_id, position);
create index if not exists options_question_id_position_idx on public.options (question_id, position);
create index if not exists quizzes_owner_idx on public.quizzes (owner);

-- Keep updated_at fresh.
create or replace function public.quiz_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists quizzes_quiz_touch_updated_at on public.quizzes;
create trigger quizzes_quiz_touch_updated_at
  before update on public.quizzes
  for each row execute function public.quiz_touch_updated_at();

-- Row-level security.
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.options enable row level security;

drop policy if exists "Hosts manage their own quizzes" on public.quizzes;
create policy "Hosts manage their own quizzes" on public.quizzes
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

drop policy if exists "Hosts manage questions of their quizzes" on public.questions;
create policy "Hosts manage questions of their quizzes" on public.questions
  for all to authenticated
  using (exists (
    select 1 from public.quizzes q where q.id = questions.quiz_id and q.owner = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.quizzes q where q.id = questions.quiz_id and q.owner = (select auth.uid())
  ));

drop policy if exists "Hosts manage options of their questions" on public.options;
create policy "Hosts manage options of their questions" on public.options
  for all to authenticated
  using (exists (
    select 1
    from public.questions qu
    join public.quizzes q on q.id = qu.quiz_id
    where qu.id = options.question_id and q.owner = (select auth.uid())
  ))
  with check (exists (
    select 1
    from public.questions qu
    join public.quizzes q on q.id = qu.quiz_id
    where qu.id = options.question_id and q.owner = (select auth.uid())
  ));

revoke all on public.quizzes from anon;
revoke all on public.questions from anon;
revoke all on public.options from anon;
grant select, insert, update, delete on public.quizzes to authenticated;
grant select, insert, update, delete on public.questions to authenticated;
grant select, insert, update, delete on public.options to authenticated;

-- Atomic save: creates or replaces a quiz's title + questions + options.
-- Runs as the caller (security invoker), so RLS applies to every statement.
create or replace function public.save_quiz(p_quiz_id uuid, p_title text, p_questions jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_quiz_id uuid;
  v_question jsonb;
  v_option jsonb;
  v_question_id uuid;
  v_question_pos integer := 0;
  v_option_pos integer;
  v_option_count integer;
  v_correct_count integer;
  v_time_limit integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in to save a quiz.' using errcode = '42501';
  end if;

  if p_title is null or char_length(btrim(p_title)) not between 1 and 100 then
    raise exception 'A quiz title must be 1 to 100 characters.' using errcode = '22023';
  end if;

  if p_questions is null or jsonb_typeof(p_questions) <> 'array' then
    raise exception 'Questions must be a list.' using errcode = '22023';
  end if;

  if jsonb_array_length(p_questions) > 50 then
    raise exception 'A quiz can have at most 50 questions.' using errcode = '22023';
  end if;

  if p_quiz_id is null then
    insert into public.quizzes (owner, title) values (auth.uid(), btrim(p_title)) returning id into v_quiz_id;
  else
    update public.quizzes
       set title = btrim(p_title)
     where id = p_quiz_id and owner = auth.uid()
     returning id into v_quiz_id;
    if v_quiz_id is null then
      raise exception 'Quiz not found.' using errcode = 'P0002';
    end if;
    delete from public.questions where quiz_id = v_quiz_id;
  end if;

  for v_question in select value from jsonb_array_elements(p_questions) loop
    v_question_pos := v_question_pos + 1;

    if char_length(btrim(coalesce(v_question ->> 'text', ''))) not between 1 and 300 then
      raise exception 'Question % needs 1 to 300 characters.', v_question_pos using errcode = '22023';
    end if;

    v_time_limit := coalesce((v_question ->> 'time_limit')::integer, 20);
    if v_time_limit not between 5 and 120 then
      raise exception 'Question % needs a time limit of 5 to 120 seconds.', v_question_pos using errcode = '22023';
    end if;

    if jsonb_typeof(coalesce(v_question -> 'options', 'null'::jsonb)) <> 'array' then
      raise exception 'Question % needs a list of answers.', v_question_pos using errcode = '22023';
    end if;

    v_option_count := jsonb_array_length(v_question -> 'options');
    if v_option_count not between 2 and 4 then
      raise exception 'Question % needs 2 to 4 answers.', v_question_pos using errcode = '22023';
    end if;

    select count(*)
      into v_correct_count
      from jsonb_array_elements(v_question -> 'options') o
     where coalesce((o ->> 'is_correct')::boolean, false) = true;
    if v_correct_count <> 1 then
      raise exception 'Question % needs exactly one correct answer.', v_question_pos using errcode = '22023';
    end if;

    insert into public.questions (quiz_id, text, time_limit, position)
    values (v_quiz_id, btrim(v_question ->> 'text'), v_time_limit, v_question_pos)
    returning id into v_question_id;

    v_option_pos := 0;
    for v_option in select value from jsonb_array_elements(v_question -> 'options') loop
      v_option_pos := v_option_pos + 1;
      if char_length(btrim(coalesce(v_option ->> 'text', ''))) not between 1 and 150 then
        raise exception 'Answer % of question % needs 1 to 150 characters.', v_option_pos, v_question_pos using errcode = '22023';
      end if;
      insert into public.options (question_id, text, is_correct, position)
      values (
        v_question_id,
        btrim(v_option ->> 'text'),
        coalesce((v_option ->> 'is_correct')::boolean, false),
        v_option_pos
      );
    end loop;
  end loop;

  return v_quiz_id;
end;
$$;

revoke all on function public.save_quiz(uuid, text, jsonb) from public, anon;
grant execute on function public.save_quiz(uuid, text, jsonb) to authenticated;

-- Quiz Game: Step 3 schema (question loop) with row-level security.

-- Track when the current question started, for synchronized timers.
alter table public.games
  add column if not exists question_started_at timestamptz;

-- Answers submitted by players.
create table if not exists public.answers (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  option_index integer not null check (option_index between 0 and 3),
  answered_at timestamptz not null default now(),
  unique (player_id, question_id)
);

create index if not exists answers_game_id_idx on public.answers (game_id);
create index if not exists answers_question_id_idx on public.answers (question_id);

-- Row-level security.
alter table public.answers enable row level security;

drop policy if exists "Hosts read answers of their games" on public.answers;
create policy "Hosts read answers of their games" on public.answers
  for select to authenticated
  using (exists (
    select 1 from public.games g where g.id = answers.game_id and g.host_id = (select auth.uid())
  ));

drop policy if exists "Anyone reads answers of active games" on public.answers;
create policy "Anyone reads answers of active games" on public.answers
  for select to anon, authenticated
  using (exists (
    select 1 from public.games g where g.id = answers.game_id and g.status in ('lobby', 'playing', 'finished')
  ));

revoke all on public.answers from anon, authenticated;
grant select on public.answers to anon, authenticated;

-- Realtime publication.
do $$ begin
  alter publication supabase_realtime add table public.answers;
exception when duplicate_object then null;
end $$;

-- Host starts the game: moves to playing, question 0.
create or replace function public.start_game(p_game_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_host uuid := auth.uid();
  v_game public.games%rowtype;
begin
  if v_host is null then
    raise exception 'Sign in to host a game.' using errcode = '42501';
  end if;

  select * into v_game from public.games where id = p_game_id;
  if not found then raise exception 'Game not found.' using errcode = 'P0002'; end if;
  if v_game.host_id <> v_host then raise exception 'Not your game.' using errcode = '42501'; end if;
  if v_game.status <> 'lobby' then raise exception 'Game already started.' using errcode = '22023'; end if;

  update public.games
     set status = 'playing',
         current_question_index = 0,
         started_at = now(),
         question_started_at = now()
   where id = p_game_id;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.start_game(uuid) from public, anon;
grant execute on function public.start_game(uuid) to authenticated;

-- Host advances to the next question, or finishes the game.
create or replace function public.advance_question(p_game_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_host uuid := auth.uid();
  v_game public.games%rowtype;
  v_total integer;
begin
  if v_host is null then
    raise exception 'Sign in to host a game.' using errcode = '42501';
  end if;

  select * into v_game from public.games where id = p_game_id;
  if not found then raise exception 'Game not found.' using errcode = 'P0002'; end if;
  if v_game.host_id <> v_host then raise exception 'Not your game.' using errcode = '42501'; end if;
  if v_game.status <> 'playing' then raise exception 'Game is not in progress.' using errcode = '22023'; end if;

  select count(*) into v_total from public.questions where quiz_id = v_game.quiz_id;

  if v_game.current_question_index + 1 >= v_total then
    update public.games
       set status = 'finished',
           ended_at = now()
     where id = p_game_id;
    return jsonb_build_object('finished', true);
  end if;

  update public.games
     set current_question_index = v_game.current_question_index + 1,
         question_started_at = now()
   where id = p_game_id;

  return jsonb_build_object('finished', false, 'index', v_game.current_question_index + 1);
end;
$$;

revoke all on function public.advance_question(uuid) from public, anon;
grant execute on function public.advance_question(uuid) to authenticated;

-- Anonymous players submit one answer per question.
create or replace function public.submit_answer(p_player_id uuid, p_question_id uuid, p_option_index integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players%rowtype;
  v_game public.games%rowtype;
  v_question public.questions%rowtype;
  v_answer_id uuid;
  v_total_options integer;
begin
  if p_option_index is null or p_option_index < 0 or p_option_index > 3 then
    raise exception 'Invalid answer.' using errcode = '22023';
  end if;

  select * into v_player from public.players where id = p_player_id;
  if not found then raise exception 'Player not found.' using errcode = 'P0002'; end if;

  select * into v_game from public.games where id = v_player.game_id;
  if not found then raise exception 'Game not found.' using errcode = 'P0002'; end if;
  if v_game.status <> 'playing' then raise exception 'Game is not in progress.' using errcode = '22023'; end if;

  -- Resolve the current question from the game's index.
  select q.* into v_question
    from public.questions q
   where q.quiz_id = v_game.quiz_id
     and q.position = v_game.current_question_index + 1;
  if not found then raise exception 'Question not found.' using errcode = 'P0002'; end if;
  if v_question.id <> p_question_id then
    raise exception 'This question is no longer active.' using errcode = '22023';
  end if;

  select count(*) into v_total_options from public.options where question_id = p_question_id;
  if p_option_index >= v_total_options then
    raise exception 'Invalid answer.' using errcode = '22023';
  end if;

  -- Timer check.
  if v_game.question_started_at is null
     or now() > v_game.question_started_at + (v_question.time_limit || ' seconds')::interval then
    raise exception 'Time is up.' using errcode = '22023';
  end if;

  if exists (select 1 from public.answers where player_id = p_player_id and question_id = p_question_id) then
    raise exception 'You already answered.' using errcode = '22023';
  end if;

  insert into public.answers (game_id, player_id, question_id, option_index, answered_at)
  values (v_game.id, p_player_id, p_question_id, p_option_index, now())
  returning id into v_answer_id;

  return jsonb_build_object('answer_id', v_answer_id);
end;
$$;

revoke all on function public.submit_answer(uuid, uuid, integer) from public;
grant execute on function public.submit_answer(uuid, uuid, integer) to anon, authenticated;

-- Anonymous players fetch the current question (no correct answer leaked).
create or replace function public.get_current_question(p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_game public.games%rowtype;
  v_question public.questions%rowtype;
  v_options jsonb;
  v_total integer;
begin
  select * into v_game from public.games where id = p_game_id;
  if not found then raise exception 'Game not found.' using errcode = 'P0002'; end if;

  if v_game.status <> 'playing' then
    return jsonb_build_object('status', v_game.status, 'current_question_index', v_game.current_question_index);
  end if;

  select q.* into v_question
    from public.questions q
   where q.quiz_id = v_game.quiz_id
     and q.position = v_game.current_question_index + 1;
  if not found then
    return jsonb_build_object('status', v_game.status);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('index', (o.position - 1), 'text', o.text) order by o.position), '[]'::jsonb)
    into v_options
    from public.options o
   where o.question_id = v_question.id;

  select count(*) into v_total from public.questions where quiz_id = v_game.quiz_id;

  return jsonb_build_object(
    'status', v_game.status,
    'current_question_index', v_game.current_question_index,
    'total_questions', v_total,
    'question_id', v_question.id,
    'text', v_question.text,
    'time_limit', v_question.time_limit,
    'options', v_options,
    'question_started_at', v_game.question_started_at
  );
end;
$$;

revoke all on function public.get_current_question(uuid) from public;
grant execute on function public.get_current_question(uuid) to anon, authenticated;

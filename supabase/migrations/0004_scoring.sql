-- Quiz Game: Step 4 schema (scoring, reveal, scoreboard).

alter table public.answers
  add column if not exists points integer not null default 0,
  add column if not exists time_taken_ms integer;

create index if not exists answers_player_id_idx on public.answers (player_id);

-- Server-side scoring with speed bonus:
--   correct answer = 1000 points + up to 500 for speed; wrong answer = 0.
-- Players cannot fake points because the server computes them.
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
  v_correct_index integer;
  v_elapsed_ms integer;
  v_time_ms integer;
  v_speed integer;
  v_points integer;
begin
  if p_option_index is null or p_option_index < 0 or p_option_index > 3 then
    raise exception 'Invalid answer.' using errcode = '22023';
  end if;

  select * into v_player from public.players where id = p_player_id;
  if not found then raise exception 'Player not found.' using errcode = 'P0002'; end if;

  select * into v_game from public.games where id = v_player.game_id;
  if not found then raise exception 'Game not found.' using errcode = 'P0002'; end if;
  if v_game.status <> 'playing' then raise exception 'Game is not in progress.' using errcode = '22023'; end if;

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

  if v_game.question_started_at is null
     or now() > v_game.question_started_at + (v_question.time_limit || ' seconds')::interval then
    raise exception 'Time is up.' using errcode = '22023';
  end if;

  if exists (select 1 from public.answers where player_id = p_player_id and question_id = p_question_id) then
    raise exception 'You already answered.' using errcode = '22023';
  end if;

  select o.position - 1 into v_correct_index
    from public.options o
   where o.question_id = p_question_id and o.is_correct
   limit 1;

  v_time_ms := greatest(1, v_question.time_limit * 1000);
  v_elapsed_ms := greatest(
    0,
    least(v_time_ms, (extract(epoch from (now() - v_game.question_started_at)) * 1000)::integer)
  );

  if p_option_index = v_correct_index then
    v_speed := greatest(0, least(500, round(500.0 * (v_time_ms - v_elapsed_ms) / v_time_ms)::integer));
    v_points := 1000 + v_speed;
  else
    v_points := 0;
  end if;

  insert into public.answers (game_id, player_id, question_id, option_index, answered_at, points, time_taken_ms)
  values (v_game.id, p_player_id, p_question_id, p_option_index, now(), v_points, v_elapsed_ms)
  returning id into v_answer_id;

  if v_points > 0 then
    update public.players set score = score + v_points where id = p_player_id;
  end if;

  return jsonb_build_object('answer_id', v_answer_id, 'points', v_points);
end;
$$;

-- Current question plus reveal data.
-- The correct answer and scoreboard are sent only after the timer ends or the game is finished.
drop function if exists public.get_current_question(uuid);

create or replace function public.get_current_question(p_game_id uuid, p_player_id uuid default null)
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
  v_correct_index integer;
  v_revealed boolean := false;
  v_scoreboard jsonb := null;
  v_you jsonb := null;
  v_answer public.answers%rowtype;
  v_score integer;
  v_rank bigint;
begin
  select * into v_game from public.games where id = p_game_id;
  if not found then raise exception 'Game not found.' using errcode = 'P0002'; end if;

  if v_game.status = 'lobby' then
    return jsonb_build_object('status', v_game.status, 'current_question_index', v_game.current_question_index);
  end if;

  select q.* into v_question
    from public.questions q
   where q.quiz_id = v_game.quiz_id
     and q.position = v_game.current_question_index + 1;
  if not found then
    return jsonb_build_object('status', v_game.status, 'current_question_index', v_game.current_question_index);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('index', (o.position - 1), 'text', o.text) order by o.position), '[]'::jsonb)
    into v_options
    from public.options o
   where o.question_id = v_question.id;

  select count(*) into v_total from public.questions where quiz_id = v_game.quiz_id;

  v_revealed := v_game.status = 'finished'
    or v_game.question_started_at is null
    or now() > v_game.question_started_at + (v_question.time_limit || ' seconds')::interval;

  if v_revealed then
    select o.position - 1 into v_correct_index
      from public.options o
     where o.question_id = v_question.id and o.is_correct
     limit 1;

    select coalesce(
             jsonb_agg(
               jsonb_build_object('id', r.id, 'nickname', r.nickname, 'score', r.score, 'rank', r.rank)
               order by r.rank
             ),
             '[]'::jsonb
           )
      into v_scoreboard
      from (
        select p.id, p.nickname, p.score,
               row_number() over (order by p.score desc, p.joined_at asc) as rank
          from public.players p
         where p.game_id = v_game.id
      ) r;
  end if;

  if p_player_id is not null then
    select * into v_answer
      from public.answers a
     where a.player_id = p_player_id and a.question_id = v_question.id;

    select p.score into v_score from public.players p where p.id = p_player_id and p.game_id = v_game.id;
    if v_score is null then v_score := 0; end if;

    select r.rank into v_rank
      from (
        select p.id,
               row_number() over (order by p.score desc, p.joined_at asc) as rank
          from public.players p
         where p.game_id = v_game.id
      ) r
     where r.id = p_player_id;

    v_you := jsonb_build_object(
      'answered', v_answer.id is not null,
      'option_index', v_answer.option_index,
      'is_correct', case when v_revealed and v_answer.id is not null then v_answer.option_index = v_correct_index else null end,
      'points', case when v_revealed and v_answer.id is not null then v_answer.points else null end,
      'score', v_score,
      'rank', v_rank
    );
  end if;

  return jsonb_build_object(
    'status', v_game.status,
    'current_question_index', v_game.current_question_index,
    'total_questions', v_total,
    'question_id', v_question.id,
    'text', v_question.text,
    'time_limit', v_question.time_limit,
    'options', v_options,
    'question_started_at', v_game.question_started_at,
    'revealed', v_revealed,
    'correct_index', case when v_revealed then v_correct_index else null end,
    'scoreboard', v_scoreboard,
    'you', v_you
  );
end;
$$;

revoke all on function public.get_current_question(uuid, uuid) from public;
grant execute on function public.get_current_question(uuid, uuid) to anon, authenticated;

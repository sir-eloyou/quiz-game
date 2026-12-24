-- Quiz Game: Step 6/6b character avatars.
-- Stores the picked character, body color and item per player.

alter table public.players
  add column if not exists character_id text not null default 'fox',
  add column if not exists character_color text not null default 'orange',
  add column if not exists character_item text not null default 'none';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'players_character_id_check') then
    alter table public.players
      add constraint players_character_id_check
      check (character_id in ('fox', 'panda', 'dino', 'robot', 'cat', 'penguin', 'frog', 'astronaut'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'players_character_color_check') then
    alter table public.players
      add constraint players_character_color_check
      check (character_color in ('red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'players_character_item_check') then
    alter table public.players
      add constraint players_character_item_check
      check (character_item in ('none', 'hat', 'glasses', 'crown'));
  end if;
end $$;

-- join_game now takes the picked character, color and item, and checks each one.
drop function if exists public.join_game(text, text);

create or replace function public.join_game(
  p_code text,
  p_nickname text,
  p_character_id text default 'fox',
  p_character_color text default 'orange',
  p_character_item text default 'none'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_game public.games%rowtype;
  v_player_id uuid;
  v_nick text := btrim(coalesce(p_nickname, ''));
  v_title text;
  v_character text := coalesce(nullif(btrim(coalesce(p_character_id, '')), ''), 'fox');
  v_color text := coalesce(nullif(btrim(coalesce(p_character_color, '')), ''), 'orange');
  v_item text := coalesce(nullif(btrim(coalesce(p_character_item, '')), ''), 'none');
begin
  if p_code is null or p_code !~ '^[0-9]{6}$' then
    raise exception 'Enter a valid 6-digit code.' using errcode = '22023';
  end if;
  if char_length(v_nick) not between 1 and 20 then
    raise exception 'Nickname must be 1 to 20 characters.' using errcode = '22023';
  end if;
  if v_character not in ('fox', 'panda', 'dino', 'robot', 'cat', 'penguin', 'frog', 'astronaut') then
    raise exception 'Pick a valid character.' using errcode = '22023';
  end if;
  if v_color not in ('red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink') then
    raise exception 'Pick a valid color.' using errcode = '22023';
  end if;
  if v_item not in ('none', 'hat', 'glasses', 'crown') then
    raise exception 'Pick a valid item.' using errcode = '22023';
  end if;

  select * into v_game from public.games where join_code = p_code;
  if not found then
    raise exception 'No game found with that code.' using errcode = 'P0002';
  end if;
  if v_game.status <> 'lobby' then
    raise exception 'This game has already started.' using errcode = '22023';
  end if;

  select title into v_title from public.quizzes where id = v_game.quiz_id;

  insert into public.players (game_id, nickname, character_id, character_color, character_item)
  values (v_game.id, v_nick, v_character, v_color, v_item)
  returning id into v_player_id;

  return jsonb_build_object(
    'player_id', v_player_id,
    'game_id', v_game.id,
    'join_code', v_game.join_code,
    'quiz_id', v_game.quiz_id,
    'quiz_title', v_title,
    'status', v_game.status,
    'character_id', v_character,
    'character_color', v_color,
    'character_item', v_item
  );
end;
$$;

revoke all on function public.join_game(text, text, text, text, text) from public;
grant execute on function public.join_game(text, text, text, text, text) to anon, authenticated;

-- get_current_question: return the character look for every scoreboard row and for the player.
drop function if exists public.get_current_question(uuid, uuid);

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
  v_char_id text;
  v_char_color text;
  v_char_item text;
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
               jsonb_build_object(
                 'id', r.id,
                 'nickname', r.nickname,
                 'score', r.score,
                 'rank', r.rank,
                 'character_id', r.character_id,
                 'character_color', r.character_color,
                 'character_item', r.character_item
               )
               order by r.rank
             ),
             '[]'::jsonb
           )
      into v_scoreboard
      from (
        select p.id, p.nickname, p.score, p.character_id, p.character_color, p.character_item,
               row_number() over (order by p.score desc, p.joined_at asc) as rank
          from public.players p
         where p.game_id = v_game.id
      ) r;
  end if;

  if p_player_id is not null then
    select * into v_answer
      from public.answers a
     where a.player_id = p_player_id and a.question_id = v_question.id;

    select p.score, p.character_id, p.character_color, p.character_item
      into v_score, v_char_id, v_char_color, v_char_item
      from public.players p
     where p.id = p_player_id and p.game_id = v_game.id;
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
      'rank', v_rank,
      'character_id', v_char_id,
      'character_color', v_char_color,
      'character_item', v_char_item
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

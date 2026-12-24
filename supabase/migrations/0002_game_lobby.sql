-- Quiz Game: Step 2 schema (games, players, lobby) with row-level security.

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  host_id uuid not null references auth.users (id) on delete cascade,
  join_code text not null check (join_code ~ '^[0-9]{6}$'),
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'finished')),
  current_question_index integer not null default 0,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists games_join_code_uidx on public.games (join_code);
create index if not exists games_host_id_idx on public.games (host_id);
create index if not exists games_quiz_id_idx on public.games (quiz_id);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 20),
  joined_at timestamptz not null default now(),
  score integer not null default 0
);

create index if not exists players_game_id_idx on public.players (game_id);

-- Keep updated_at fresh (reuse existing function).
drop trigger if exists games_touch_updated_at on public.games;
create trigger games_touch_updated_at
  before update on public.games
  for each row execute function public.quiz_touch_updated_at();

-- Row-level security.
alter table public.games enable row level security;
alter table public.players enable row level security;

drop policy if exists "Hosts manage their own games" on public.games;
create policy "Hosts manage their own games" on public.games
  for all to authenticated
  using (host_id = (select auth.uid()))
  with check (host_id = (select auth.uid()));

drop policy if exists "Anyone reads active games" on public.games;
create policy "Anyone reads active games" on public.games
  for select to anon, authenticated
  using (status in ('lobby', 'playing'));

drop policy if exists "Hosts read players of their games" on public.players;
create policy "Hosts read players of their games" on public.players
  for select to authenticated
  using (exists (
    select 1 from public.games g where g.id = players.game_id and g.host_id = (select auth.uid())
  ));

drop policy if exists "Anyone reads players of active games" on public.players;
create policy "Anyone reads players of active games" on public.players
  for select to anon, authenticated
  using (exists (
    select 1 from public.games g where g.id = players.game_id and g.status in ('lobby', 'playing')
  ));

revoke all on public.games from anon;
revoke all on public.players from anon;
grant select on public.games to anon;
grant select on public.players to anon;
grant select, insert, update, delete on public.games to authenticated;
grant select, insert, update, delete on public.players to authenticated;

-- Realtime publication.
do $$ begin
  alter publication supabase_realtime add table public.games;
exception when duplicate_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.players;
exception when duplicate_object then null;
end $$;

-- Host creates a game from one of their quizzes; returns {game_id, join_code}.
create or replace function public.create_game(p_quiz_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_host uuid := auth.uid();
  v_game_id uuid;
  v_code text;
  v_attempts integer := 0;
begin
  if v_host is null then
    raise exception 'Sign in to host a game.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.quizzes where id = p_quiz_id and owner = v_host) then
    raise exception 'Quiz not found.' using errcode = 'P0002';
  end if;

  loop
    v_code := lpad((floor(random() * 1000000))::integer::text, 6, '0');
    exit when not exists (select 1 from public.games where join_code = v_code);
    v_attempts := v_attempts + 1;
    if v_attempts > 20 then
      raise exception 'Could not generate a join code. Try again.' using errcode = '50000';
    end if;
  end loop;

  insert into public.games (quiz_id, host_id, join_code, status)
  values (p_quiz_id, v_host, v_code, 'lobby')
  returning id into v_game_id;

  return jsonb_build_object('game_id', v_game_id, 'join_code', v_code);
end;
$$;

revoke all on function public.create_game(uuid) from public, anon;
grant execute on function public.create_game(uuid) to authenticated;

-- Anonymous players join a lobby game by code + nickname.
create or replace function public.join_game(p_code text, p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_game public.games%rowtype;
  v_player_id uuid;
  v_nick text := btrim(p_nickname);
  v_title text;
begin
  if p_code is null or p_code !~ '^[0-9]{6}$' then
    raise exception 'Enter a valid 6-digit code.' using errcode = '22023';
  end if;
  if char_length(v_nick) not between 1 and 20 then
    raise exception 'Nickname must be 1 to 20 characters.' using errcode = '22023';
  end if;

  select * into v_game from public.games where join_code = p_code;
  if not found then
    raise exception 'No game found with that code.' using errcode = 'P0002';
  end if;
  if v_game.status <> 'lobby' then
    raise exception 'This game has already started.' using errcode = '22023';
  end if;

  select title into v_title from public.quizzes where id = v_game.quiz_id;

  insert into public.players (game_id, nickname)
  values (v_game.id, v_nick)
  returning id into v_player_id;

  return jsonb_build_object(
    'player_id', v_player_id,
    'game_id', v_game.id,
    'join_code', v_game.join_code,
    'quiz_id', v_game.quiz_id,
    'quiz_title', v_title,
    'status', v_game.status
  );
end;
$$;

revoke all on function public.join_game(text, text) from public;
grant execute on function public.join_game(text, text) to anon, authenticated;
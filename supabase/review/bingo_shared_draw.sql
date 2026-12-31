-- REVIEW ONLY. New rooms use a single released draw per qualifying round.
-- Existing rooms keep their original rules and all existing grades/wallets.
begin;
set local lock_timeout='4s';
alter table classroom_private.bingo_rooms add column shared_draws boolean not null default false;
alter table classroom_private.bingo_rooms alter column shared_draws set default true;
create table classroom_private.bingo_shared_draws(
 code text not null references classroom_private.bingo_rooms(code) on delete cascade,
 round_id text not null, number integer check(number between 1 and 75),
 primary key(code,round_id),unique(code,number)
);
alter table classroom_private.bingo_shared_draws enable row level security;
revoke all on classroom_private.bingo_shared_draws from public,anon,authenticated;

-- Called only after the round is released, while holding the room lock.
create function classroom_private.bingo_shared_reveal(p_code text,p_key text,p_idx integer,p_cycle integer)
returns void language plpgsql volatile set search_path=pg_catalog,pg_temp as $$
declare room classroom_private.bingo_rooms;g public.desk_games;correct_ids text[];qualifies boolean;n integer;
begin
 select * into room from classroom_private.bingo_rooms where code=p_code for update;
 if not found or not room.shared_draws then return;end if;
 if exists(select from classroom_private.bingo_shared_draws where code=p_code and round_id=p_key) then return;end if;
 select * into g from public.desk_games where code=p_code;
 if not found then return;end if;
 if p_cycle=0 then
  select coalesce(array_agg(p->>'id'),'{}') into correct_ids from jsonb_array_elements(g.players) p
   where p->'answers'->p_idx::text->>'correct'='true';
 else
  select coalesce(array_agg(a.player::text),'{}') into correct_ids from classroom_private.bingo_ot_answers a
   where a.code=p_code and a.cycle=p_cycle and a.turn=p_idx and a.correct;
 end if;
 if room.team_count>0 then
  select exists(select from jsonb_array_elements(g.players) p
   where p->>'team' is not null group by p->>'team'
   having count(*) filter(where p->>'id'=any(correct_ids))*2>=count(*)) into qualifies;
 else qualifies:=cardinality(correct_ids)>0;end if;
 if qualifies then
  select x into n from generate_series(1,75) x
   where not exists(select from classroom_private.bingo_shared_draws d where d.code=p_code and d.number=x)
   order by random() limit 1;
 end if;
 insert into classroom_private.bingo_shared_draws(code,round_id,number) values(p_code,p_key,n);
 if room.team_count>0 then
  update classroom_private.bingo_teams t set
   drawn=case when n is null then t.drawn else array_append(t.drawn,n) end,
   round_log=t.round_log||jsonb_build_object(p_key,n),
   won_at=coalesce(t.won_at,case when n is not null and classroom_private.bingo_line(t.card,array_append(t.drawn,n)) then clock_timestamp() end)
   where t.code=p_code;
  update classroom_private.bingo_seats s set won_at=coalesce(s.won_at,t.won_at)
   from classroom_private.bingo_teams t,jsonb_array_elements(g.players) p
   where s.code=p_code and t.code=p_code and p->>'id'=s.player::text and (p->>'team')::integer=t.team and t.won_at is not null;
 else
  update classroom_private.bingo_seats s set
   drawn=case when n is null then s.drawn else array_append(s.drawn,n) end,
   draw_log=s.draw_log||jsonb_build_object(p_key,n),
   won_at=coalesce(s.won_at,case when n is not null and (
     classroom_private.bingo_line(s.card,array_append(s.drawn,n)) or
     classroom_private.bingo_line(s.card2,array_append(s.drawn,n)) or
     (s.extra_status='purchased' and classroom_private.bingo_line(s.card3,array_append(s.drawn,n))))
    then clock_timestamp() end)
   where s.code=p_code;
 end if;
end$$;
revoke all on function classroom_private.bingo_shared_reveal(text,text,integer,integer) from public,anon,authenticated;

-- Guard exact deployed baselines; a mismatch aborts the whole migration.
do $patch$
declare d text;a text;b text;patches text[][];i integer;
begin
 d:=pg_get_functiondef('classroom_private.bingo_draw(text,uuid,text,boolean)'::regprocedure);
 a:=$a$select * into seat from classroom_private.bingo_seats where code=p_code and player=p_player for update;$a$;
 b:=$b$if exists(select from classroom_private.bingo_rooms where code=p_code and shared_draws) then return;end if;
 $b$||a;
 if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Bingo draw baseline mismatch';end if;
 execute replace(d,a,b);

 d:=pg_get_functiondef('classroom_private.bingo_dispatch(text,jsonb)'::regprocedure);
 patches:=array[
  array[$a$if room.team_count>0 then perform classroom_private.bingo_team_reveal(g.code,'ot:'||room.cycle||':'||room.turn,room.turn,room.cycle);end if;$a$,
        $b$if room.shared_draws then
     perform classroom_private.bingo_shared_reveal(g.code,'ot:'||room.cycle||':'||room.turn,room.turn,room.cycle);
    elsif room.team_count>0 then perform classroom_private.bingo_team_reveal(g.code,'ot:'||room.cycle||':'||room.turn,room.turn,room.cycle);end if;$b$],
  array[$a$if g.phase='open' and room.team_count>0 then
   perform 1 from public.desk_games d where d.code=g.code and d.phase='reveal';
   if found then perform classroom_private.bingo_team_reveal(g.code,'main:'||g.idx,g.idx);end if;
  end if;$a$,
        $b$if g.phase='open' then
   perform 1 from public.desk_games d where d.code=g.code and d.phase='reveal';
   if found then
    if room.shared_draws then perform classroom_private.bingo_shared_reveal(g.code,'main:'||g.idx,g.idx,0);
    elsif room.team_count>0 then perform classroom_private.bingo_team_reveal(g.code,'main:'||g.idx,g.idx);end if;
   end if;
  end if;$b$],
  array[$a$'overtime',active,'cycle',room.cycle,'teamCount',room.team_count,$a$,
        $b$'overtime',active,'cycle',room.cycle,'teamCount',room.team_count,'sharedDraws',room.shared_draws,$b$]
 ];
 for i in 1..array_length(patches,1) loop
  a:=patches[i][1];b:=patches[i][2];
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Bingo dispatch baseline mismatch: %',left(a,70);end if;
  d:=replace(d,a,b);
 end loop;
 execute d;

 d:=pg_get_functiondef('public.room_watch_bingo(uuid)'::regprocedure);
 a:=$a$select count(*) into draws from classroom_private.bingo_seats b cross join lateral jsonb_each(b.draw_log) e
  where b.code=g.code and jsonb_typeof(e.value)='number' and (stage<>'open' or e.key<>round_key);
 if room.team_count>0 then
  select count(*) into draws from classroom_private.bingo_teams b cross join lateral jsonb_each(b.round_log) e
   where b.code=g.code and jsonb_typeof(e.value)='number' and (stage<>'open' or e.key<>round_key);
 end if;$a$;
 b:=$b$if room.shared_draws then
  select count(*) into draws from classroom_private.bingo_shared_draws d
   where d.code=g.code and d.number is not null and (stage<>'open' or d.round_id<>round_key);
 else
  select count(*) into draws from classroom_private.bingo_seats b cross join lateral jsonb_each(b.draw_log) e
   where b.code=g.code and jsonb_typeof(e.value)='number' and (stage<>'open' or e.key<>round_key);
  if room.team_count>0 then
   select count(*) into draws from classroom_private.bingo_teams b cross join lateral jsonb_each(b.round_log) e
    where b.code=g.code and jsonb_typeof(e.value)='number' and (stage<>'open' or e.key<>round_key);
  end if;
 end if;$b$;
 if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Bingo TV baseline mismatch';end if;
 execute replace(d,a,b);
end$patch$;
commit;

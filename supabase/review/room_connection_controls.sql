-- REVIEW ONLY: no production application until explicit approval.
-- One authoritative +10s per active question. Original question duration and
-- accepted answer points remain unchanged. Separate private signal table;
-- no student IDs/tokens in returned teacher status, and no status list for players or TVs.
begin;
set local lock_timeout='5s';
alter table public.desk_games add column extra_time_idx integer;
create table classroom_private.room_recent_signals(
 room text not null references public.desk_games(code) on delete cascade,
 seat uuid not null,
 last_seen timestamptz not null,
 primary key(room,seat)
);
alter table classroom_private.room_recent_signals enable row level security;
revoke all on classroom_private.room_recent_signals from public,anon,authenticated;
create function classroom_private.prune_room_recent_signals() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if new.phase='finished' or new.archived then
  delete from classroom_private.room_recent_signals where room=new.code;
 end if;
 return new;
end $$;
revoke all on function classroom_private.prune_room_recent_signals() from public,anon,authenticated;
create trigger room_recent_signal_cleanup after update of phase,archived on public.desk_games
for each row when (new.phase is distinct from old.phase or new.archived is distinct from old.archived)
execute function classroom_private.prune_room_recent_signals();

do $patch$
declare src text; needle text; replacement text; expected int;
begin
 src:=pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
 for needle,replacement,expected in select * from (values
 ($old$ if op in ('pause','resume','skip') then$old$,$new$ -- room connection controls review
 if op='add_time' then
   if not host then raise exception 'Only the host can add time';end if;
   if g.archived or g.phase<>'open' or args->>'phase' is distinct from g.phase
      or args->>'idx' is distinct from g.idx::text or g.paused_at is not null
      or g.started is null or g.started>clock_timestamp()
      or g.extra_time_idx is not distinct from g.idx
      or clock_timestamp()>=g.started+make_interval(secs=>(g.quiz->'questions'->g.idx->>'seconds')::int)
   then return 'false';end if;
   update public.desk_games set extra_time_idx=g.idx where code=g.code;
   return 'true';
 end if;
 if op in ('pause','resume','skip') then$new$,1),
 ($old$make_interval(secs=>(g.quiz->'questions'->g.idx->>'seconds')::int) then raise exception 'Timer not running'$old$,$new$make_interval(secs=>(g.quiz->'questions'->g.idx->>'seconds')::int + (case when g.extra_time_idx=g.idx then 10 else 0 end)) then raise exception 'Timer not running'$new$,1),
 ($old$make_interval(secs=>(g.quiz->'questions'->g.idx->>'seconds')::int)
      and exists$old$,$new$make_interval(secs=>(g.quiz->'questions'->g.idx->>'seconds')::int + (case when g.extra_time_idx=g.idx then 10 else 0 end))
      and exists$new$,1),
 ($old$elapsed>=duration$old$,$new$elapsed>=duration+(case when g.extra_time_idx=g.idx then 10000 else 0 end)$new$,3),
 ($old$(case when active_power='freeze' then (me->>'freezeMs')::bigint else elapsed end)/duration$old$,$new$least(duration,(case when active_power='freeze' then (me->>'freezeMs')::bigint else elapsed end))/duration$new$,2),
 ($old$ if op<>'state' then raise exception 'Invalid action'; end if;$old$,$new$ if op<>'state' then raise exception 'Invalid action'; end if;
 -- Only the existing authorized seat reaches this point. At most one write
 -- per seat per four seconds; untrusted student IDs never enter this table.
 if me is not null and not g.archived and g.phase<>'finished'
    and not exists(select from classroom_private.room_recent_signals h where h.room=g.code
      and h.seat=(me->>'id')::uuid and h.last_seen>clock_timestamp()-interval '4 seconds') then
   insert into classroom_private.room_recent_signals(room,seat,last_seen)
   values(g.code,(me->>'id')::uuid,clock_timestamp())
   on conflict(room,seat) do update set last_seen=excluded.last_seen
   where room_recent_signals.last_seen<=excluded.last_seen-interval '4 seconds';
 end if;$new$,1),
 ($old$'left',greatest(0,duration-greatest(0,elapsed)),$old$,$new$'left',greatest(0,duration+(case when g.extra_time_idx=g.idx then 10000 else 0 end)-greatest(0,elapsed)),
 'roundExtraMs',case when g.extra_time_idx=g.idx then 10000 else 0 end,$new$,1),
 ($old$'board',board,'mine',me->'id','host',host);$old$,$new$'board',board,'mine',me->'id','host',host)
 || case when host then jsonb_build_object(
   'enrolled',case when not g.guest_room then coalesce(jsonb_array_length(g.roster->'students'),0) end,
   'connectionRecent',coalesce((select jsonb_object_agg(p->>'id',
     exists(select from classroom_private.room_recent_signals h
       where h.room=g.code and h.seat=(p->>'id')::uuid
          and h.last_seen>clock_timestamp()-interval '15 seconds'))
     from jsonb_array_elements(g.players) p),'{}'::jsonb),
   'extraTimeUsed',coalesce(g.extra_time_idx=g.idx,false)) else '{}'::jsonb end;$new$,1)
 ) edits(old_text,new_text,count_expected)
 loop
   if array_length(string_to_array(src,needle),1) is distinct from expected+1 then
     raise exception 'Unexpected classroom control anchor: %',needle;
   end if;
   src:=replace(src,needle,replacement);
 end loop;
 execute src;
 src:=pg_get_functiondef('public.room_watch(uuid)'::regprocedure);
 needle:=$old$greatest(0,1000*(g.quiz->'questions'->g.idx->>'seconds')::int-ms)$old$;
 replacement:=$new$greatest(0,1000*(g.quiz->'questions'->g.idx->>'seconds')::int+(case when g.extra_time_idx=g.idx then 10000 else 0 end)-ms)$new$;
 if array_length(string_to_array(src,needle),1) is distinct from 2 then raise exception 'Unexpected TV timer anchor';end if;
 execute replace(src,needle,replacement);
end $patch$;
commit;

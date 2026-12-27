begin;
-- Room-scoped opt-in. Existing games remain manual; no public grants added.
alter table public.desk_games
  add column auto_next boolean not null default false,
  add column auto_delay integer not null default 8 check (auto_delay in (5,8,12)),
  add column auto_revealed_at timestamptz;

-- Set a server timestamp for both Reveal and Skip. Reconnect never restarts
-- or accelerates a reveal; enabling/changing the setting during reveal does.
create function classroom_private.auto_reveal_clock() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.phase='reveal' then new.auto_revealed_at:=clock_timestamp();
  else new.auto_revealed_at:=null; end if;
  return new;
end $$;
revoke all on function classroom_private.auto_reveal_clock() from public,anon,authenticated;
create trigger quiz_auto_reveal_clock before update of phase on public.desk_games
for each row when (new.phase is distinct from old.phase)
execute function classroom_private.auto_reveal_clock();

-- Extend the existing private authoritative state machine, not a new
-- privileged API. All mutations already SELECT ... FOR UPDATE on the room.
do $patch$
declare
 src text:=pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
 needle text; replacement text;
begin
 for needle,replacement in select * from (values
 ($old$ if op='advance' and host then$old$,$new$
 if op='auto_settings' then
   if not host then raise exception 'Only the host can change Auto Next'; end if;
   -- This setting is room-scoped, not round-scoped: a disable arriving
   -- just after an auto transition still takes effect for subsequent rounds.
   if g.archived or g.phase='finished' then return 'false'; end if;
   if coalesce(args->>'count','') not in ('0','5','8','12') then
     raise exception 'Choose manual or 5, 8, or 12 seconds';
   end if;
   update public.desk_games set auto_next=(args->>'count')<>'0',
     auto_delay=case when args->>'count'='0' then auto_delay else (args->>'count')::int end,
     auto_revealed_at=case when g.phase='reveal' and args->>'count'<>'0'
       then clock_timestamp() else auto_revealed_at end where code=g.code;
   return 'true';
 end if;
 if op='auto_tick' then
   if not host then raise exception 'Only the host can advance automatically'; end if;
   if not g.auto_next or g.archived or g.paused_at is not null
      or g.started>clock_timestamp() or args->>'phase' is distinct from g.phase
      or (args->>'idx')::int is distinct from g.idx
      or g.phase not in ('open','reveal') or jsonb_array_length(g.players)=0
   then return 'false'; end if;
   if g.phase='open' and clock_timestamp()<g.started+
       make_interval(secs=>(g.quiz->'questions'->g.idx->>'seconds')::int)
      and exists(select from jsonb_array_elements(g.players) p
        where not coalesce(p->'answers' ? g.idx::text,false))
   then return 'false'; end if;
   if g.phase='reveal' and (g.auto_revealed_at is null or
      clock_timestamp()<g.auto_revealed_at+make_interval(secs=>g.auto_delay))
   then return 'false'; end if;
   -- Preserve the preexisting advance path (scoring, final awards and all modes).
   op:='advance';
 end if;
 if op='advance' and host then$new$),
 ($old$'idx',g.idx,'paused',g.paused_at is not null,'countdown'$old$,$new$
 'autoNext',case when host then g.auto_next end,
 'autoDelay',case when host then g.auto_delay end,
 'autoReady',case when host and g.auto_next and not g.archived and
   g.paused_at is null and g.started<=clock_timestamp() and jsonb_array_length(g.players)>0
   then case when g.phase='open' then elapsed>=duration or not exists
     (select from jsonb_array_elements(g.players) p where not coalesce(p->'answers' ? g.idx::text,false))
   when g.phase='reveal' then coalesce(clock_timestamp()>=g.auto_revealed_at+
     make_interval(secs=>g.auto_delay),false) else false end else false end,
 'autoWait',case when host and g.auto_next and g.phase='reveal' and g.auto_revealed_at is not null
   then greatest(0,ceil(extract(epoch from g.auto_revealed_at+
     make_interval(secs=>g.auto_delay)-clock_timestamp()))) end,
 'idx',g.idx,'paused',g.paused_at is not null,'countdown'$new$)
 ) as edits(old_text,new_text)
 loop
  if array_length(string_to_array(src,needle),1) is distinct from 2 then
    raise exception 'Unexpected classroom definition at %',needle;
  end if;
  src:=replace(src,needle,replacement);
 end loop;
 execute src;
end $patch$;
commit;

-- REVIEW ONLY. Apply in isolated staging after creating a real migration with
-- supabase migration new public_live_activity. Never apply automatically to production.
begin;
create schema quest_activity_private;
revoke all on schema quest_activity_private from public, anon, authenticated;
grant usage on schema quest_activity_private to anon, authenticated;
create table quest_activity_private.leases(
  token_hash text primary key check(length(token_hash)=64),
  actor_hash text not null check(length(actor_hash)=64),
  subject_hash text not null check(length(subject_hash)=64),
  edition uuid not null,
  kind text not null check(kind in ('practice','duel','group')),
  game_id uuid,
  expires_at timestamptz not null,
  check ((kind='practice' and game_id is null) or (kind<>'practice' and game_id is not null))
);
create index live_lease_expiry on quest_activity_private.leases(expires_at);
create index live_lease_edition on quest_activity_private.leases(edition,expires_at);
create index live_lease_actor on quest_activity_private.leases(actor_hash,expires_at);
alter table quest_activity_private.leases enable row level security;
revoke all on quest_activity_private.leases from public,anon,authenticated;

-- No raw user/IP/token/name exposed or retained here. A match lease is accepted
-- only for a real seat bound to the caller. Anonymous practice counts are
-- bounded device-session estimates, not a guarantee of distinct humans.
create function quest_activity_private.hash_value(s text) returns text
language sql immutable strict set search_path=pg_catalog,pg_temp as $$
 select encode(sha256(convert_to(s,'UTF8')),'hex')
$$;
revoke all on function quest_activity_private.hash_value(text) from public,anon,authenticated;

create function quest_activity_private.take_limit(b text, ceiling integer, t timestamptz) returns boolean
language plpgsql set search_path=pg_catalog,pg_temp as $$
declare n int;
begin
 insert into quest_private.match_limits as l(bucket,until_at,hits) values(b,t+interval '1 minute',1)
 on conflict(bucket) do update set
 hits=case when l.until_at<=t then 1 else l.hits+1 end,
 until_at=case when l.until_at<=t then t+interval '1 minute' else l.until_at end returning hits into n;
 return n<=ceiling;
end $$;
revoke all on function quest_activity_private.take_limit(text,integer,timestamptz) from public,anon,authenticated;

create function quest_activity_private.live_activity(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 t timestamptz:=clock_timestamp();
 uid uuid:=auth.uid();
 headers jsonb:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}');
 actor text; subject text; key_hash text; k uuid; target uuid; game uuid; activity_kind text;
 current_lease quest_activity_private.leases; result jsonb;
begin
 if op is null or op not in ('snapshot','pulse','leave') or jsonb_typeof(args) is distinct from 'object'
   or pg_column_size(args)>10000 then return jsonb_build_object('error','Invalid activity request'); end if;
 actor:=quest_activity_private.hash_value('actor:'||coalesce(uid::text,
   nullif(split_part(headers->>'x-forwarded-for',',',1),''),inet_client_addr()::text,'local'));
 if not quest_activity_private.take_limit('live:global',12000,t)
 then return jsonb_build_object('error','Activity temporarily busy'); end if;
 if not quest_activity_private.take_limit('live:'||actor,1200,t)
 then return jsonb_build_object('error','Activity temporarily busy'); end if;
 -- Reuse existing bounded limiter; discard expired activity buckets only.
 delete from quest_private.match_limits where bucket like 'live:%' and until_at<t-interval '1 minute';
 -- Physically purge expired leases whenever activity traffic resumes. Logical expiry is enforced on every snapshot even without cleanup traffic.
 delete from quest_activity_private.leases where expires_at<=t;

 if op='snapshot' then
   if jsonb_typeof(args->'codes') is distinct from 'array' then return jsonb_build_object('error','Invalid activity request'); end if;
   if jsonb_array_length(args->'codes')>100 or exists(select 1 from jsonb_array_elements(args->'codes') v
        where jsonb_typeof(v)<>'string' or (v#>>'{}')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
   then return jsonb_build_object('error','Invalid activity request'); end if;
   with requested as (
     select distinct value::uuid code from jsonb_array_elements_text(args->'codes')
   ), allowed as (
     select e.code from requested r join quest_private.editions e using(code)
       join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
     where e.access='public' and e.class_id is null and (e.expires is null or e.expires>t)
       and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
   ), active as (
     select l.edition,l.subject_hash,l.kind,
       case when l.kind='duel' and m.phase='waiting' and m.touched>t-interval '10 seconds' then m.mode
         when l.kind='group' and g.phase='ready' and jsonb_array_length(g.players)<50 then g.mode end waiting_mode
     from quest_activity_private.leases l join allowed a on a.code=l.edition
     left join quest_private.matches m on l.kind='duel' and m.id=l.game_id and m.edition=l.edition
       and m.expires>t and m.deadline>t and m.phase in ('waiting','ready','countdown','open','reveal')
       and (l.token_hash=quest_activity_private.hash_value('duel:'||m.first_key::text)
         or l.token_hash=quest_activity_private.hash_value('duel:'||m.second_key::text))
     left join quest_private.lobbies g on l.kind='group' and g.id=l.game_id and g.edition=l.edition
       and g.expires>t and g.deadline>t and g.phase in ('ready','countdown','open','reveal')
       and exists(select 1 from quest_private.seats z where z.lobby=g.id and z.ticket is null
         and l.token_hash=quest_activity_private.hash_value('group:'||z.token::text)
         and exists(select 1 from jsonb_array_elements(g.players) p
           where p->>'token'=z.token::text))
     where l.expires_at>t and (l.kind='practice' or m.id is not null or g.id is not null)
   ), counts as (
     select a.code,count(distinct x.subject_hash)::int online,
       count(distinct x.subject_hash) filter(where x.waiting_mode is not null)::int waiting
     from allowed a left join active x on x.edition=a.code group by a.code
   ), modes as (
     select edition,kind,waiting_mode,count(distinct subject_hash) n
     from active where waiting_mode is not null group by edition,kind,waiting_mode
   ), choice as (
     select distinct on (edition) edition,kind,waiting_mode from modes
      order by edition,n desc,kind,waiting_mode
   )
   select coalesce(jsonb_agg(jsonb_build_object('code',c.code,'online',c.online,'waiting',c.waiting,
     'joinGroup',case when ch.kind is null then null else ch.kind='group' end,'joinMode',ch.waiting_mode)
      order by c.code),'[]'::jsonb) into result from counts c left join choice ch on ch.edition=c.code;
   return jsonb_build_object('items',result);
 end if;
 if coalesce(args->>'token','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   or coalesce(args->>'kind','') not in ('practice','duel','group')
 then return jsonb_build_object('error','Invalid activity request'); end if;
 k:=(args->>'token')::uuid; activity_kind:=args->>'kind';
 key_hash:=quest_activity_private.hash_value(activity_kind||':'||k::text);
 subject:=quest_activity_private.hash_value(case when uid is not null then 'member:'||uid::text else 'device:'||k::text end);
 if op='leave' then
   delete from quest_activity_private.leases l where l.token_hash=key_hash and l.actor_hash=actor;
   return jsonb_build_object('ok',true);
 end if;
 if activity_kind='practice' then
   if coalesce(args->>'code','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   then return jsonb_build_object('error','Unavailable'); end if;
   target:=(args->>'code')::uuid;
 elsif activity_kind='duel' then
   select m.edition,m.id into target,game from quest_private.matches m
   where ((m.first_key=k and m.first_user is not distinct from uid)
      or (m.second_key=k and m.second_user is not distinct from uid))
    and m.phase in ('waiting','ready','countdown','open','reveal') and m.expires>t and m.deadline>t;
 else
   select g.edition,g.id into target,game from quest_private.seats z join quest_private.lobbies g on g.id=z.lobby
   where z.token=k and z.member is not distinct from uid and z.ticket is null
     and g.phase in ('ready','countdown','open','reveal') and g.expires>t and g.deadline>t
     and exists(select 1 from jsonb_array_elements(g.players) p where p->>'token'=k::text);
 end if;
 if target is null or not exists(select 1 from quest_private.editions e
    join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
    where e.code=target and e.access='public' and e.class_id is null and (e.expires is null or e.expires>t)
    and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false))
 then return jsonb_build_object('error','Unavailable'); end if;
 select * into current_lease from quest_activity_private.leases where token_hash=key_hash and expires_at>t for update;
 if found then
   if activity_kind='practice' and current_lease.actor_hash<>actor then return jsonb_build_object('error','Unavailable'); end if;
   update quest_activity_private.leases set actor_hash=actor,subject_hash=subject,edition=target,
     kind=activity_kind,game_id=game,expires_at=t+interval '18 seconds' where token_hash=key_hash;
 else
   -- Serialize new leases only to hard-cap storage. Existing heartbeats don't take this lock.
   perform pg_advisory_xact_lock(hashtextextended('quest-public-activity-new',0));
   delete from quest_activity_private.leases where expires_at<=t;
   if (select count(*) from quest_activity_private.leases)>=2500 or
      (select count(*) from quest_activity_private.leases where actor_hash=actor)>=200
   then return jsonb_build_object('error','Activity temporarily busy'); end if;
   insert into quest_activity_private.leases as l(token_hash,actor_hash,subject_hash,edition,kind,game_id,expires_at)
     values(key_hash,actor,subject,target,activity_kind,game,t+interval '18 seconds')
   on conflict(token_hash) do update set actor_hash=excluded.actor_hash,subject_hash=excluded.subject_hash,
     edition=excluded.edition,kind=excluded.kind,game_id=excluded.game_id,expires_at=excluded.expires_at
     where l.actor_hash=actor or activity_kind<>'practice';
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function quest_activity_private.live_activity(text,jsonb) from public,anon,authenticated;
grant execute on function quest_activity_private.live_activity(text,jsonb) to anon,authenticated;
create function public.quest_live_activity(op text,args jsonb) returns jsonb
language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select quest_activity_private.live_activity(op,args)
$$;
revoke all on function public.quest_live_activity(text,jsonb) from public,anon,authenticated;
grant execute on function public.quest_live_activity(text,jsonb) to anon,authenticated;
commit;

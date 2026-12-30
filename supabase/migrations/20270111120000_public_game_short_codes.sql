begin;
-- Additive public-facing locators only. Canonical IDs, class invitations,
-- private sharing credentials, roster PINs, session tokens and spectator tickets are unchanged.
create table quest_private.short_codes (
  code text primary key check(code ~ '^[A-HJ-KM-NP-Z2-9]{6}$' and code ~ '[A-Z]' and code ~ '[2-9]'),
  kind text not null check(kind in ('room','classic','quiz')),
  room_code text unique references public.desk_games(code) on delete set null,
  classic_id uuid unique references public.games(id) on delete set null,
  edition_id uuid unique references quest_private.editions(code) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  check((kind='room' and classic_id is null and edition_id is null) or
        (kind='classic' and room_code is null and edition_id is null) or
        (kind='quiz' and classic_id is null and room_code is null))
);
alter table quest_private.short_codes enable row level security;
revoke all on quest_private.short_codes from public,anon,authenticated;
-- NULL target is a tombstone; never reissue an old code to a different item.
create table quest_private.short_code_limits (
  bucket text primary key, until_at timestamptz not null, hits integer not null check(hits>=0)
);
create index short_code_limit_expiry on quest_private.short_code_limits(until_at);
alter table quest_private.short_code_limits enable row level security;
revoke all on quest_private.short_code_limits from public,anon,authenticated;

create function quest_private.random_short_code() returns text
language plpgsql volatile set search_path=pg_catalog,pg_temp as $$
declare alphabet constant text:='ABCDEFGHJKMNPQRSTUVWXYZ23456789'; result text; x integer;
begin
  loop
    result:='';
    while length(result)<6 loop
      x:=get_byte(extensions.gen_random_bytes(1),0);
      if x<248 then result:=result||substr(alphabet,1+(x%31),1); end if;
    end loop;
    if result~'[A-Z]' and result~'[2-9]' then return result; end if;
  end loop;
end $$;
create function quest_private.assign_short_code(p_kind text,p_room text,p_classic uuid,p_edition uuid)
returns text language plpgsql volatile set search_path=pg_catalog,pg_temp as $$
declare candidate text; result text;
begin
  for attempt in 1..32 loop
    select code into result from quest_private.short_codes where
      (p_room is not null and room_code=p_room) or
      (p_classic is not null and classic_id=p_classic) or
      (p_edition is not null and edition_id=p_edition);
    if found then return result; end if;
    candidate:=quest_private.random_short_code();
    insert into quest_private.short_codes(code,kind,room_code,classic_id,edition_id)
      values(candidate,p_kind,p_room,p_classic,p_edition)
      on conflict do nothing returning code into result;
    if found then return result; end if;
  end loop;
  -- Leave existing host/share operation intact on extremely unlikely exhaustion.
  -- No alias printed until one was registered; existing canonical links still work.
  return null;
end $$;
create function quest_private.make_room_short_code() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if tg_table_name='desk_games' then
    perform quest_private.assign_short_code('room',new.code,null,null);
  else
    perform quest_private.assign_short_code('classic',null,new.id,null);
  end if;
  return new;
end $$;
create trigger cq_short_room_created after insert on public.desk_games
for each row execute function quest_private.make_room_short_code();
create trigger cq_short_classic_created after insert on public.games
for each row execute function quest_private.make_room_short_code();
-- Mint a locator only for actually public, non-class editions. If publication
-- is revoked, the locator becomes a tombstone (a later approval gets a new one).
create function quest_private.make_quiz_short_code() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if new.access='public' and new.class_id is null then
    perform quest_private.assign_short_code('quiz',null,null,new.code);
  else
    update quest_private.short_codes set edition_id=null where edition_id=new.code;
  end if;
  return new;
end $$;
create trigger cq_short_public_edition after insert or update of access,class_id on quest_private.editions
for each row execute function quest_private.make_quiz_short_code();
-- Existing public quiz editions get aliases; existing numeric rooms/lobbies keep
-- their original code. Backfill no private/pending/link-only or expired edition.
select quest_private.assign_short_code('quiz',null,null,e.code)
 from quest_private.editions e join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where e.access='public' and e.class_id is null and d.kind='quiz'
   and not coalesce((d.data->>'archived')::boolean,false)
   and (e.expires is null or e.expires>clock_timestamp());

create function quest_private.take_short_limit(p_bucket text,p_max int,p_now timestamptz) returns boolean
language plpgsql volatile set search_path=pg_catalog,pg_temp as $$
declare n int;
begin
  insert into quest_private.short_code_limits as l(bucket,until_at,hits)
    values(p_bucket,p_now+interval '1 minute',1)
    on conflict(bucket) do update set
      hits=case when l.until_at<=p_now then 1 else least(l.hits,p_max)+1 end,
      until_at=case when l.until_at<=p_now then p_now+interval '1 minute' else l.until_at end
    returning hits into n;
  return n<=p_max;
end $$;
-- Public API returns only a previously-public quiz UUID or canonical game code.
-- A returned room locator never authorizes admission, scores, roster, or TV.
create function public.cq_resolve_short_code(p_code text,p_purpose text) returns text
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare key text; actor text; client text; u uuid:=auth.uid(); result text; t timestamptz:=clock_timestamp(); headers jsonb;
begin
  if p_purpose not in ('quiz','game','history') or p_purpose is null then return null; end if;
  -- Account, network and global buckets count malformed/missing aliases too.
  headers:=nullif(current_setting('request.headers',true),'')::jsonb;
  client:=coalesce(nullif(trim(split_part(headers->>'x-forwarded-for',',',1)),''),inet_client_addr()::text,'local');
  actor:=encode(sha256(convert_to(left(client,128),'UTF8')),'hex');
  if not quest_private.take_short_limit('global',12000,t) then return null; end if;
  if not quest_private.take_short_limit('network:'||actor,600,t) then return null; end if;
  if u is not null and not quest_private.take_short_limit('account:'||u::text,30,t) then return null; end if;
  -- Bounded cleanup, no raw code, PIN or network address persisted by limiter.
  delete from quest_private.short_code_limits where until_at<t-interval '5 minutes';
  if p_code is null or length(p_code)>16 then return null; end if;
  key:=upper(regexp_replace(p_code,'[[:space:]-]','','g'));
  if key!~'^[A-HJ-KM-NP-Z2-9]{6}$' or key!~'[A-Z]' or key!~'[2-9]' then return null; end if;
  if p_purpose='quiz' then
    select e.code::text into result from quest_private.short_codes a
     join quest_private.editions e on e.code=a.edition_id
     join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
     where a.code=key and a.kind='quiz' and e.access='public' and e.class_id is null
       and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
       and (e.expires is null or e.expires>t);
  elsif p_purpose='history' then
    -- Student history still requires its existing ID and PIN, after translation.
    select g.code into result from quest_private.short_codes a join public.desk_games g on g.code=a.room_code
     where a.code=key and a.kind='room' and not g.archived and not g.guest_room;
  else
    select g.code into result from quest_private.short_codes a join public.desk_games g on g.code=a.room_code
     where a.code=key and a.kind='room' and not g.archived and g.phase in ('lobby','open','reveal')
       and (not g.guest_room or g.phase='lobby');
    if result is null then
      select g.join_code into result from quest_private.short_codes a join public.games g on g.id=a.classic_id
       where a.code=key and a.kind='classic' and g.status='lobby';
    end if;
  end if;
  return result;
end $$;
-- Public list operation returns only public edition locators, even for a signed-in owner.
create function public.cq_public_quiz_codes(p_editions uuid[]) returns jsonb
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select case when coalesce(cardinality(p_editions),0) not between 1 and 100 then '{}'::jsonb else
 coalesce((select jsonb_object_agg(e.code::text,a.code) from quest_private.short_codes a
 join quest_private.editions e on e.code=a.edition_id join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where e.code=any(p_editions) and e.access='public' and e.class_id is null and d.kind='quiz'
 and not coalesce((d.data->>'archived')::boolean,false) and (e.expires is null or e.expires>now())),'{}'::jsonb) end
$$;
-- Host-side display lookup; an account may only retrieve its own canonical room's alias.
create function public.cq_room_short_code(p_room text) returns text
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare u uuid:=auth.uid(); result text;
begin
  if u is null then return null; end if;
  if p_room~'^[0-9]{7}$' then
    select a.code into result from quest_private.short_codes a join public.desk_games g on g.code=a.room_code
     where g.code=p_room and g.owner=u and not g.archived;
  elsif p_room~'^[0-9]{6}$' then
    select a.code into result from quest_private.short_codes a join public.games g on g.id=a.classic_id
     where g.join_code=p_room and g.host_id=u;
  end if;
  return result;
end $$;
revoke all on function quest_private.random_short_code(),quest_private.assign_short_code(text,text,uuid,uuid),quest_private.make_room_short_code(),quest_private.make_quiz_short_code(),quest_private.take_short_limit(text,int,timestamptz) from public,anon,authenticated;
revoke all on function public.cq_resolve_short_code(text,text),public.cq_public_quiz_codes(uuid[]),public.cq_room_short_code(text) from public,anon,authenticated;
grant execute on function public.cq_resolve_short_code(text,text),public.cq_public_quiz_codes(uuid[]) to anon,authenticated;
grant execute on function public.cq_room_short_code(text) to authenticated;
commit;

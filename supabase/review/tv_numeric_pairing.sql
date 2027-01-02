begin;
-- Additive preview: short-lived numeric spectator locators, never player credentials.
-- Existing UUID capabilities and their revocation checks remain authoritative.
create table quest_private.tv_pairs (
 code text primary key check(code ~ '^[0-9]{6}$'),
 kind text not null check(kind in ('room','match','group')),
 ticket uuid not null unique,
 expires timestamptz not null,
 created timestamptz not null default clock_timestamp()
);
alter table quest_private.tv_pairs enable row level security;
revoke all on quest_private.tv_pairs from public,anon,authenticated;
create function quest_private.tv_pair_valid(k text,t uuid) returns boolean
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
begin
 if t is null then return false; end if;
 case k
 when 'room' then return public.room_watch(t) is not null;
 when 'match' then return public.quest_watch(t) is not null;
 when 'group' then return public.quest_group_watch(t) is not null;
 else return false;
 end case;
end $$;
revoke all on function quest_private.tv_pair_valid(text,uuid) from public,anon,authenticated;
create function quest_private.tv_pair_limit() returns boolean
language plpgsql volatile security definer set search_path=pg_catalog,pg_temp as $$
declare t timestamptz:=clock_timestamp(); h jsonb; client text; actor text;
begin
 h:=nullif(current_setting('request.headers',true),'')::jsonb;
 client:=coalesce(nullif(trim(split_part(h->>'x-forwarded-for',',',1)),''),inet_client_addr()::text,'local');
 actor:=encode(sha256(convert_to(left(client,128),'UTF8')),'hex');
 if not quest_private.take_short_limit('tv-pair-global',600,t) then return false; end if;
 return quest_private.take_short_limit('tv-pair-network:'||actor,12,t);
end $$;
revoke all on function quest_private.tv_pair_limit() from public,anon,authenticated;
create function public.cq_tv_pair_issue(p_kind text,p_ticket uuid) returns text
language plpgsql volatile security definer set search_path=pg_catalog,pg_temp as $$
declare c text; b bytea; n integer; t timestamptz:=clock_timestamp(); existing quest_private.tv_pairs;
begin
 if not quest_private.tv_pair_limit() then return null; end if;
 if not coalesce(quest_private.tv_pair_valid(p_kind,p_ticket),false) then return null; end if;
 select * into existing from quest_private.tv_pairs where ticket=p_ticket;
 if found then
   if existing.kind=p_kind and existing.expires>t then return existing.code; end if;
   return null;
 end if;
 -- Avoid reusing recently expired codes. The host can revoke the underlying
 -- ticket; a new ticket is required after expiry.
 delete from quest_private.tv_pairs where expires<t-interval '1 day';
 for attempt in 1..32 loop
   b:=extensions.gen_random_bytes(3);
   n:=get_byte(b,0)*65536+get_byte(b,1)*256+get_byte(b,2);
   if n<16000000 then
     c:=lpad((n%1000000)::text,6,'0');
     insert into quest_private.tv_pairs(code,kind,ticket,expires)
       values(c,p_kind,p_ticket,t+interval '3 hours') on conflict do nothing;
     if found then return c; end if;
     select * into existing from quest_private.tv_pairs where ticket=p_ticket;
     if found then
       if existing.kind=p_kind and existing.expires>t then return existing.code; end if;
       return null;
     end if;
   end if;
 end loop;
 return null;
end $$;
create function public.cq_tv_pair_resolve(p_code text) returns jsonb
language plpgsql volatile security definer set search_path=pg_catalog,pg_temp as $$
declare p quest_private.tv_pairs;
begin
 -- Count malformed and unknown attempts too. Never reveal why a code failed.
 if not quest_private.tv_pair_limit() then return null; end if;
 if p_code is null or p_code !~ '^[0-9]{6}$' then return null; end if;
 select * into p from quest_private.tv_pairs where code=p_code and expires>clock_timestamp();
 if not found or not coalesce(quest_private.tv_pair_valid(p.kind,p.ticket),false) then return null; end if;
 return jsonb_build_object('kind',p.kind,'ticket',p.ticket);
end $$;
revoke all on function public.cq_tv_pair_issue(text,uuid),public.cq_tv_pair_resolve(text) from public,anon,authenticated;
grant execute on function public.cq_tv_pair_issue(text,uuid),public.cq_tv_pair_resolve(text) to anon,authenticated;
commit;

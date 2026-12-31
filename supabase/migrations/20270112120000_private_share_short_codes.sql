begin;
-- Reuse the global collision-free registry; never expose link aliases in public listings.
create or replace function quest_private.make_quiz_short_code() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if new.class_id is null and new.access in ('public','link') then
    perform quest_private.assign_short_code('quiz',null,null,new.code);
  else
    update quest_private.short_codes set edition_id=null where edition_id=new.code;
  end if;
  return new;
end $$;
-- Existing unexpired link shares retain their UUID and receive an additional alias.
select quest_private.assign_short_code('quiz',null,null,e.code)
 from quest_private.editions e join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where e.access='link' and e.class_id is null and d.kind='quiz'
 and not coalesce((d.data->>'archived')::boolean,false)
 and (e.expires is null or e.expires>clock_timestamp());

-- A short link is a locator, not an authorization bypass. Private links still
-- require sign-in unless the owner explicitly enabled guests. Rate-limit all
-- attempts, including malformed and unknown codes, with stricter private buckets.
create function public.cq_resolve_shared_quiz_code(p_code text) returns text
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare u uuid:=auth.uid(); t timestamptz:=clock_timestamp(); headers jsonb;
 client text; actor text; key text; result text;
begin
 headers:=nullif(current_setting('request.headers',true),'')::jsonb;
 client:=coalesce(nullif(trim(split_part(headers->>'x-forwarded-for',',',1)),''),inet_client_addr()::text,'local');
 actor:=encode(sha256(convert_to(left(client,128),'UTF8')),'hex');
 if not quest_private.take_short_limit('share-global',1200,t) then return null; end if;
 if not quest_private.take_short_limit('share-network:'||actor,12,t) then return null; end if;
 if u is not null and not quest_private.take_short_limit('share-account:'||u::text,6,t) then return null; end if;
 if p_code is null or length(p_code)>16 then return null; end if;
 key:=upper(regexp_replace(p_code,'[[:space:]-]','','g'));
 if key!~'^[A-HJ-KM-NP-Z2-9]{6}$' or key!~'[A-Z]' or key!~'[2-9]' then return null; end if;
 select e.code::text into result from quest_private.short_codes a
 join quest_private.editions e on e.code=a.edition_id
 join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where a.code=key and a.kind='quiz' and e.class_id is null and d.kind='quiz'
 and not coalesce((d.data->>'archived')::boolean,false)
 and (e.expires is null or e.expires>t)
 and (e.access='public' or (e.access='link' and (e.guests or u is not null)));
 return result;
end $$;
-- Only the owner can retrieve private aliases for the sharing dialog.
create function public.cq_owned_share_codes(p_editions uuid[]) returns jsonb
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select case when auth.uid() is null or coalesce(cardinality(p_editions),0) not between 1 and 100
 then '{}'::jsonb else coalesce((
 select jsonb_object_agg(e.code::text,a.code) from quest_private.editions e
 join quest_private.short_codes a on a.edition_id=e.code and a.kind='quiz'
 join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where e.owner=auth.uid() and e.code=any(p_editions) and e.access='link' and e.class_id is null
 and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
 and (e.expires is null or e.expires>now())
 ),'{}'::jsonb) end
$$;
revoke all on function public.cq_resolve_shared_quiz_code(text),public.cq_owned_share_codes(uuid[]) from public,anon,authenticated;
grant execute on function public.cq_resolve_shared_quiz_code(text) to anon,authenticated;
grant execute on function public.cq_owned_share_codes(uuid[]) to authenticated;
commit;

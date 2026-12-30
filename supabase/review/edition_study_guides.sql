-- Review-only: private author draft data becomes an immutable per-edition guide
-- snapshot only in the existing transaction that creates a pending public edition.
-- Existing quiz, approval, grading, role and gameplay functions are not replaced.
begin;
set local lock_timeout='4s';
create table quest_private.edition_study_guides(
 edition uuid primary key references quest_private.editions(code) on delete cascade,
 guide jsonb not null check(jsonb_typeof(guide)='object' and pg_column_size(guide)<=14000)
);
alter table quest_private.edition_study_guides enable row level security;
revoke all on quest_private.edition_study_guides from public,anon,authenticated;
create function quest_private.clean_guide_text(v jsonb,lo int,hi int) returns text
language plpgsql immutable set search_path=pg_catalog,pg_temp as $$
declare t text;
begin
 if jsonb_typeof(v) is distinct from 'string' then raise exception 'Study Guide fields must be plain text';end if;
 t:=btrim(regexp_replace(v#>>'{}','[[:space:]]+',' ','g'));
 if char_length(t) not between lo and hi or t~'[<>[:cntrl:]]' then
  raise exception 'Study Guide text is incomplete, too long, or contains unsupported characters';
 end if;
 return t;
end$$;
create function quest_private.clean_edition_study_guide(g jsonb, questions jsonb) returns jsonb
language plpgsql immutable set search_path=pg_catalog,pg_temp as $$
declare o text; item jsonb; label text; url text; host text; refs jsonb:='[]'; prompts jsonb:='[]'; p text; q jsonb; norm text; seen text[]:='{}';
begin
 if jsonb_typeof(g) is distinct from 'object' or (g-'overview'-'readings'-'reflection')<>'{}'::jsonb or pg_column_size(g)>12000 then
  raise exception 'Invalid Study Guide structure';
 end if;
 o:=quest_private.clean_guide_text(g->'overview',20,1000);
 if jsonb_typeof(g->'readings') is distinct from 'array' or jsonb_array_length(g->'readings') not between 1 and 8
  or jsonb_typeof(g->'reflection') is distinct from 'array' or jsonb_array_length(g->'reflection') not between 1 and 6 then
  raise exception 'Study Guide requires 1–8 reading links and 1–6 reflection prompts';
 end if;
 for item in select value from jsonb_array_elements(g->'readings') loop
  if jsonb_typeof(item) is distinct from 'object' or (item-'label'-'url')<>'{}'::jsonb then raise exception 'Invalid Study Guide reading';end if;
  label:=quest_private.clean_guide_text(item->'label',2,70);
  url:=quest_private.clean_guide_text(item->'url',12,500);
  -- HTTPS public hostname only; no credentials, explicit port, IP, backslash, whitespace, or local host.
  host:=lower(substring(url from '^https://([^/?#]+)'));
  if host is null or host!~'^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,63}$'
     or host~'\.(local|localhost|internal|test|invalid|lan|home)$'
     or url~'[[:space:]<>"{}|]' or position(chr(92) in url)>0 then
   raise exception 'Use a public HTTPS reading link without credentials, port, or local address';
  end if;
  if url=any(seen) then raise exception 'Study Guide reading links must be distinct';end if;
  seen:=array_append(seen,url);
  refs:=refs||jsonb_build_array(jsonb_build_object('label',label,'url',url));
 end loop;
 for item in select value from jsonb_array_elements(g->'reflection') loop
  p:=quest_private.clean_guide_text(item,10,250);
  if exists(select from jsonb_array_elements_text(prompts) as old_prompt(value) where lower(old_prompt.value)=lower(p)) then raise exception 'Study Guide reflections must be distinct';end if;
  prompts:=prompts||jsonb_build_array(p);
 end loop;
 -- Guard against copying exact question prompts into the guide. Topic overlap is
 -- expected; semantic paraphrases and answer disclosure are additionally reviewed.
 for q in select value from jsonb_array_elements(questions) loop
  norm:=lower(btrim(regexp_replace(coalesce(q->>'text',''),'[[:space:]]+',' ','g')));
  if char_length(norm)>=8 and (position(norm in lower(o))>0 or exists(select from jsonb_array_elements_text(prompts) as guide_prompt(value) where position(norm in lower(guide_prompt.value))>0)) then
   raise exception 'Study Guide cannot copy quiz questions verbatim';
  end if;
 end loop;
 return jsonb_build_object('overview',o,'readings',refs,'reflection',prompts);
end$$;
create function quest_private.snapshot_edition_study_guide() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
declare draft jsonb;
begin
 if new.access<>'pending' then return new;end if;
 select d.data->'studyGuide' into draft from public.desk_docs d
 where d.owner=new.owner and d.id=new.quiz_id and d.kind='quiz';
 if draft is null or draft='null'::jsonb then return new;end if;
 insert into quest_private.edition_study_guides(edition,guide)
 values(new.code,quest_private.clean_edition_study_guide(draft,new.questions));
 return new;
end$$;
-- Share already locks and validates the exact saved source before INSERT. Trigger
-- failure rolls back the entire draft publication transaction, preserving the old edition.
create trigger quest_study_guide_snapshot after insert on quest_private.editions
 for each row execute function quest_private.snapshot_edition_study_guide();
create function quest_private.prevent_study_guide_update() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin raise exception 'Edition Study Guide snapshots are immutable';end$$;
create trigger quest_study_guide_immutable before update on quest_private.edition_study_guides
 for each row execute function quest_private.prevent_study_guide_update();
-- Public availability lookup bounded to current visible editions, no private draft.
create function public.quest_public_study_guides(p_editions uuid[]) returns uuid[]
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
begin
 if p_editions is null or cardinality(p_editions)>100 then raise exception 'Study Guide lookup limit exceeded';end if;
 return coalesce((select array_agg(s.edition order by s.edition) from quest_private.edition_study_guides s
  join quest_private.editions v on v.code=s.edition join public.desk_docs d on d.owner=v.owner and d.id=v.quiz_id
  where v.code=any(p_editions) and v.access='public' and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
   and (v.expires is null or v.expires>statement_timestamp())),'{}'::uuid[]);
end$$;
create function public.quest_public_study_guide(p_edition uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select jsonb_build_object('id',s.edition,'title',v.title,'overview',s.guide->'overview','readings',s.guide->'readings','reflection',s.guide->'reflection')
 from quest_private.edition_study_guides s join quest_private.editions v on v.code=s.edition
 join public.desk_docs d on d.owner=v.owner and d.id=v.quiz_id
 where v.code=p_edition and v.access='public' and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
   and (v.expires is null or v.expires>statement_timestamp())
$$;
create function public.quest_review_study_guide(p_edition uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare me uuid:=student_identity_private.current_user_id(); role text; target quest_private.editions;
begin
 role:=public.quest_moderation_role();
 if me is null or role not in ('master','reviewer') or role is null then raise exception 'Review access required';end if;
 select v.* into target from quest_private.editions v join public.desk_docs d on d.owner=v.owner and d.id=v.quiz_id
 where v.code=p_edition and v.access in ('pending','public') and d.kind='quiz'
  and not coalesce((d.data->>'archived')::boolean,false) and (role='master' or v.owner<>me);
 if not found then raise exception 'Edition review unavailable';end if;
 return (select jsonb_build_object('id',s.edition,'title',target.title,'overview',s.guide->'overview','readings',s.guide->'readings','reflection',s.guide->'reflection') from quest_private.edition_study_guides s where s.edition=target.code);
end$$;
revoke all on function quest_private.clean_guide_text(jsonb,int,int),quest_private.clean_edition_study_guide(jsonb,jsonb),quest_private.snapshot_edition_study_guide(),quest_private.prevent_study_guide_update() from public,anon,authenticated;
revoke all on function public.quest_public_study_guides(uuid[]),public.quest_public_study_guide(uuid),public.quest_review_study_guide(uuid) from public,anon,authenticated;
grant execute on function public.quest_public_study_guides(uuid[]),public.quest_public_study_guide(uuid) to anon,authenticated;
grant execute on function public.quest_review_study_guide(uuid) to authenticated;
commit;

begin;
-- Additive only. No access to the Roll Call schema or changes to classroom scoring.
create schema quest_private;
revoke all on schema quest_private from public,anon,authenticated;
create table quest_private.invites(
 code uuid primary key default gen_random_uuid(), owner uuid not null, class_id uuid not null,
 expires timestamptz not null default now()+interval '7 days',
 foreign key(owner,class_id) references public.desk_docs(owner,id) on delete cascade
);
create table quest_private.members(
 owner uuid not null,class_id uuid not null,member uuid not null references auth.users on delete cascade,
 primary key(owner,class_id,member),check(owner<>member),
 foreign key(owner,class_id) references public.desk_docs(owner,id) on delete cascade
);
create table quest_private.editions(
 code uuid primary key default gen_random_uuid(),owner uuid not null,quiz_id uuid not null,
 class_id uuid, title text not null, questions jsonb not null,
 access text not null check(access in ('class','link','pending','public','revoked')),
 guests boolean not null, created timestamptz not null default clock_timestamp(),expires timestamptz,
 foreign key(owner,quiz_id) references public.desk_docs(owner,id) on delete cascade,
 foreign key(owner,class_id) references public.desk_docs(owner,id) on delete cascade
);
create index quest_quiz on quest_private.editions(owner,quiz_id,access);
create table quest_private.attempts(
 id uuid primary key default gen_random_uuid(),edition uuid not null references quest_private.editions on delete cascade,
 player uuid references auth.users on delete set null, guest boolean not null,
 points integer not null,created timestamptz not null default now()
);
create index quest_attempt on quest_private.attempts(edition);
create table quest_private.reviewers(member uuid primary key references auth.users on delete cascade);
create table quest_private.reports(
 edition uuid not null references quest_private.editions on delete cascade,
 reporter uuid not null references auth.users on delete cascade, primary key(edition,reporter)
);
alter table quest_private.invites enable row level security;
alter table quest_private.members enable row level security;
alter table quest_private.editions enable row level security;
alter table quest_private.attempts enable row level security;
alter table quest_private.reviewers enable row level security;
alter table quest_private.reports enable row level security;
revoke all on all tables in schema quest_private from public,anon,authenticated;

create function public.quest_access(op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 me uuid:=auth.uid(); doc uuid:=(args->>'id')::uuid; cid uuid:=(args->>'classId')::uuid;
 token uuid:=(args->>'code')::uuid; mode text:=args->>'access';
 inv quest_private.invites; e quest_private.editions; source jsonb;
 item jsonb; ans jsonb; sanitized jsonb:='[]'; idx int:=0; pts int:=0; total int:=0;
 reviewer boolean:=exists(select from quest_private.reviewers where member=me);
begin
 if op='library' then
  return coalesce((select jsonb_agg(jsonb_build_object('title',v.title,'code',v.code,
   'count',jsonb_array_length(v.questions),'access',v.access,'classId',v.class_id) order by v.created desc)
   from quest_private.editions v join public.desk_docs q on q.owner=v.owner and q.id=v.quiz_id
   where q.kind='quiz' and not coalesce((q.data->>'archived')::boolean,false) and
   (v.access='public' or (v.access='class' and exists(
     select from quest_private.members m join public.desk_docs c on c.owner=m.owner and c.id=m.class_id
     where m.member=me and m.owner=v.owner and m.class_id=v.class_id and c.kind='class'
       and not coalesce((c.data->>'archived')::boolean,false))))),'[]');
 end if;
 if me is null and op not in ('open','submit') then raise exception 'Sign in first'; end if;
 if op='joined' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.data->>'name'))
   from quest_private.members m join public.desk_docs c on c.owner=m.owner and c.id=m.class_id
   where m.member=me and c.kind='class' and not coalesce((c.data->>'archived')::boolean,false)),'[]');
 elsif op in ('invite','uninvite','members','remove') then
  perform 1 from public.desk_docs where owner=me and id=cid and kind='class'
   and not coalesce((data->>'archived')::boolean,false) for update;
  if not found then raise exception 'Class unavailable'; end if;
  if op='members' then
    return coalesce((select jsonb_agg(member) from quest_private.members where owner=me and class_id=cid),'[]');
  elsif op='remove' then
    delete from quest_private.members where owner=me and class_id=cid and member=(args->>'member')::uuid;
    return 'true';
  end if;
  delete from quest_private.invites where owner=me and class_id=cid;
  if op='uninvite' then return 'true'; end if;
  insert into quest_private.invites(owner,class_id) values(me,cid) returning * into inv;
  return to_jsonb(inv.code);
 elsif op='join' then
  select i.* into inv from quest_private.invites i join public.desk_docs c on c.owner=i.owner and c.id=i.class_id
   where i.code=token and i.expires>clock_timestamp() and i.owner<>me and c.kind='class'
   and not coalesce((c.data->>'archived')::boolean,false) for update of i;
  if not found then raise exception 'Invite invalid or expired'; end if;
  insert into quest_private.members values(inv.owner,inv.class_id,me);
  delete from quest_private.invites where code=token;
  return 'true';
 elsif op='status' then
  return coalesce((select jsonb_agg(jsonb_build_object('code',v.code,'access',v.access,
   'guests',v.guests,'expires',v.expires,'guestCount',(select count(*) from quest_private.attempts a where a.edition=v.code and guest),
   'accountCount',(select count(*) from quest_private.attempts a where a.edition=v.code and not guest)))
   from quest_private.editions v where owner=me and quiz_id=doc and access<>'revoked'),'[]');
 elsif op in ('share','revoke') then
  select data into source from public.desk_docs where owner=me and id=doc and kind='quiz'
   and not coalesce((data->>'archived')::boolean,false) for update;
  if not found then raise exception 'Quiz unavailable'; end if;
  if op='revoke' then
   update quest_private.editions set access='revoked' where owner=me and quiz_id=doc and code=token;
   if not found then raise exception 'Share unavailable'; end if;
   return 'true';
  end if;
  if mode is null or mode not in ('link','pending','class') or source is distinct from args->'source'
    or nullif(trim(source->>'title'),'') is null or jsonb_typeof(args->'questions') is distinct from 'array'
    or jsonb_array_length(args->'questions') not between 1 and 100
    or jsonb_array_length(args->'questions')<>jsonb_array_length(source->'questions')
    or pg_column_size(args)>500000 then raise exception 'Invalid or changed quiz'; end if;
  if mode='class' and not exists(select from public.desk_docs where owner=me and id=cid and kind='class'
     and not coalesce((data->>'archived')::boolean,false)) then raise exception 'Choose your own active class'; end if;
  for item in select value from jsonb_array_elements(args->'questions') loop
    if item->>'kind' is null or item->>'kind' not in ('Multiple choice','True / false','Multiple select','Type answer','Puzzle','Matching','Speed Hunt','Word search','Memory Match','Mystery Word','Word Scramble')
      or jsonb_typeof(item->'key') is distinct from 'array' or jsonb_array_length(item->'key')=0
      or jsonb_typeof(item->'options') is distinct from 'array' or item ?| array['path','image']
      or exists(select from jsonb_array_elements(item->'options') o where o ?| array['path','image'])
      then raise exception 'Share text and puzzle questions only'; end if;
  end loop;
  update quest_private.editions set access='revoked' where owner=me and quiz_id=doc
   and access<>'revoked' and (mode<>'pending' or access='pending');
  insert into quest_private.editions(owner,quiz_id,class_id,title,questions,access,guests,expires)
    values(me,doc,case when mode='class' then cid end,source->>'title',args->'questions',mode,
    mode='pending' or (mode='link' and coalesce((args->>'guests')::boolean,false)),
    case when mode='link' then now()+interval '30 days' end) returning * into e;
  return to_jsonb(e.code);
 elsif op='queue' then
  if not reviewer then return '[]'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('code',v.code,'title',v.title,'access',v.access,'questions',v.questions))
   from quest_private.editions v where v.owner<>me and (v.access='pending' or (v.access='public'
   and exists(select from quest_private.reports where edition=v.code)))),'[]');
 elsif op in ('approve','reject') then
  if not reviewer then raise exception 'Reviewer required'; end if;
  perform 1 from public.desk_docs q join quest_private.editions v on v.owner=q.owner and v.quiz_id=q.id
    where v.code=token and v.owner<>me for update of q;
  select * into e from quest_private.editions where code=token and owner<>me and access in ('pending','public') for update;
  if not found then raise exception 'Review unavailable'; end if;
  if op='approve' and e.access='pending' then
   update quest_private.editions set access='revoked' where owner=e.owner and quiz_id=e.quiz_id and code<>token;
   update quest_private.editions set access='public' where code=token;
  elsif op='reject' then update quest_private.editions set access='revoked' where code=token;
  else delete from quest_private.reports where edition=token; end if;
  return 'true';
 end if;
 select v.* into e from quest_private.editions v join public.desk_docs q on q.owner=v.owner and q.id=v.quiz_id
 where v.code=token and q.kind='quiz' and not coalesce((q.data->>'archived')::boolean,false)
 and (v.expires is null or v.expires>clock_timestamp()) and (v.access='public'
  or (v.access='link' and (v.guests or me is not null))
  or (v.access='class' and exists(select from quest_private.members m join public.desk_docs c on c.owner=m.owner and c.id=m.class_id
    where m.member=me and m.owner=v.owner and m.class_id=v.class_id and c.kind='class'
      and not coalesce((c.data->>'archived')::boolean,false)))) for share of v;
 if not found then raise exception 'Access denied or expired'; end if;
 if op='report' and e.access='public' and me is not null then
  insert into quest_private.reports values(token,me) on conflict do nothing;
  return 'true';
 end if;
 if op='submit' and (jsonb_typeof(args->'answers') is distinct from 'array' or
   jsonb_array_length(args->'answers')<>jsonb_array_length(e.questions) or pg_column_size(args)>100000)
 then raise exception 'Incomplete attempt'; end if;
 for item in select value from jsonb_array_elements(e.questions) loop
  if op='open' then
   sanitized:=sanitized||jsonb_build_array(jsonb_build_object('kind',item->>'kind','text',item->>'text',
    'grid',item->'grid','bank',item->'bank','wordLength',item->'wordLength','wordHint',item->>'wordHint',
    'options',coalesce((select jsonb_agg(jsonb_build_object('id',o->>'id','text',o->>'text')) from jsonb_array_elements(item->'options') o),'[]')));
  elsif op='submit' then
   ans:=args->'answers'->idx;
   if jsonb_typeof(ans) is distinct from 'array' or jsonb_array_length(ans)>12 then raise exception 'Invalid answer'; end if;
   total:=total+1000;
   if public.desk_correct(item,ans) then pts:=pts+1000;
   elsif item->>'kind'='Speed Hunt' and jsonb_array_length(ans)<=jsonb_array_length(item->'key') then
     pts:=pts+(select round(1000.0*count(distinct w)/jsonb_array_length(item->'key')) from jsonb_array_elements_text(ans) t(w) where (item->'key') ? w);
   end if;
  else raise exception 'Unknown action'; end if;
  idx:=idx+1;
 end loop;
 if op='open' then return jsonb_build_object('title',e.title,'questions',sanitized,'guest',me is null,'access',e.access); end if;
 insert into quest_private.attempts(edition,player,guest,points) values(token,me,me is null,pts);
 return jsonb_build_object('points',pts,'total',total,'guest',me is null);
end $$;
revoke all on function public.quest_access(text,jsonb) from public;
grant execute on function public.quest_access(text,jsonb) to anon,authenticated;
commit;

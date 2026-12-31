begin;
-- Extend the existing unified host path for owned Teacher Desk quizzes.
-- The Bingo dispatcher already calls run() with mode=classic and retains source.
-- No quiz copies, grades, wallets, or existing rooms are modified.
do $patch$
declare target regprocedure:='classroom_private.run(text,jsonb)'::regprocedure;
 src text:=pg_get_functiondef(target);
 anchor text:=$a$ if op='host_unified' then$a$;
 branch text:=$b$
 if op='host_unified' and args->>'source'='desk' then
  declare
   owner_id uuid:=auth.uid(); saved jsonb; prepared jsonb:=args->'prepared';
   qs jsonb:='[]'; q jsonb; pq jsonb; opts jsonb; keys jsonb; opt jsonb;
   cls_doc jsonb; runtime jsonb; new_code text; mode_name text:=args->>'mode'; teams integer; i integer;
  begin
   if owner_id is null then raise exception 'Sign in first'; end if;
   if coalesce(mode_name,'') not in ('classic','racing','boss','tug') then raise exception 'Choose a play style'; end if;
   if coalesce(args->>'teams','') not in ('0','2','3','4') then raise exception 'Choose a grouping'; end if;
   teams:=(args->>'teams')::integer;
   if (mode_name='boss' and teams<>0) or (mode_name='tug' and teams<>2) then
    raise exception 'This mode requires its own grouping'; end if;
   select d.data into saved from public.desk_docs d where d.owner=owner_id
    and d.id=(args->>'quizId')::uuid and d.kind='quiz'
    and coalesce(d.data->>'archived','false')<>'true' for share;
   if saved is null or saved is distinct from args->'sourceQuiz'
      or nullif(trim(saved->>'title'),'') is null
      or jsonb_typeof(saved->'questions') is distinct from 'array'
      or jsonb_typeof(prepared) is distinct from 'array' then raise exception 'Quiz unavailable or changed; refresh first'; end if;
   if jsonb_array_length(saved->'questions') not between 1 and 100
      or jsonb_array_length(prepared)<>jsonb_array_length(saved->'questions')
      or pg_column_size(args)>2000000 then raise exception 'Invalid quiz'; end if;
   if args->>'classId' is null then
    cls_doc:=jsonb_build_object('id',gen_random_uuid(),'name','Guest room (no class)','students','[]'::jsonb);
   else
    select d.data into cls_doc from public.desk_docs d where d.owner=owner_id
     and d.id=(args->>'classId')::uuid and d.kind='class' and coalesce(d.data->>'archived','false')<>'true';
    if cls_doc is null then raise exception 'Class unavailable'; end if;
    if coalesce(jsonb_array_length(cls_doc->'students'),0)<1 then raise exception 'Add students first'; end if;
   end if;
   for i in 0..jsonb_array_length(saved->'questions')-1 loop
    q:=saved->'questions'->i;pq:=prepared->i;
    if nullif(trim(q->>'text'),'') is null or q->>'kind' is null
     or q->>'text' is distinct from pq->>'text' or q->>'kind' is distinct from pq->>'kind'
     or jsonb_typeof(q->'options') is distinct from 'array' or jsonb_typeof(q->'key') is distinct from 'array'
     or coalesce((q->>'seconds')::integer,0) not between 5 and 120
     then raise exception 'Invalid question'; end if;
    -- Never take answer keys, points or question text from the browser.
    select coalesce(jsonb_agg(case when (o ? 'path' or o ? 'image') and p.po is not null
      and p.po->>'path' is not distinct from o->>'path' and p.po ? 'image'
      then o||jsonb_build_object('image',p.po->'image') else o end order by coalesce(p.pord,a.ord)),'[]'::jsonb)
     into opts from jsonb_array_elements(q->'options') with ordinality as a(o,ord)
     left join lateral (select x as po,n as pord from jsonb_array_elements(coalesce(pq->'options','[]'::jsonb)) with ordinality v(x,n)
       where x->>'id'=o->>'id' limit 1) p on true;
    if q->>'kind'='Matching' then
     select coalesce(jsonb_agg(o->'match' order by ord),'[]') into keys from jsonb_array_elements(q->'options') with ordinality a(o,ord);
    elsif q->>'kind'='Puzzle' then
     select coalesce(jsonb_agg(o->'id' order by ord),'[]') into keys from jsonb_array_elements(q->'options') with ordinality a(o,ord);
    else keys:=q->'key'; end if;
    if q->>'kind' not in ('Poll','Word cloud') and jsonb_array_length(keys)=0 then raise exception 'Choose a correct answer first'; end if;
    q:=q||jsonb_build_object('options',opts,'key',keys);
    -- Only derived presentation fields are accepted from the prepared copy.
    if pq ? 'bank' then q:=q||jsonb_build_object('bank',pq->'bank'); end if;
    if pq ? 'grid' then q:=q||jsonb_build_object('grid',pq->'grid'); end if;
    if pq ? 'wordLength' then q:=q||jsonb_build_object('wordLength',pq->'wordLength'); end if;
    if q ? 'path' and pq->>'path'=q->>'path' and pq ? 'image' then q:=q||jsonb_build_object('image',pq->'image'); end if;
    qs:=qs||jsonb_build_array(q);
   end loop;
   if coalesce((saved->>'shuffle')::boolean,false) then
    select jsonb_agg(x order by random()) into qs from jsonb_array_elements(qs) x;
   end if;
   runtime:=jsonb_build_object('id',saved->'id','title',saved->'title','subject',coalesce(saved->>'subject',''),
    'grade',coalesce(saved->>'grade',''),'quarter',coalesce(saved->>'quarter',''),
    'speed',coalesce(saved->'speed','true'::jsonb),'bonus',coalesce(saved->'bonus','false'::jsonb),
    'shuffle',false,'mix',false,'questions',qs,'racing',mode_name='racing','teamCount',teams,
    'arena',case when mode_name in ('boss','tug') then mode_name end);
   loop
    insert into public.desk_games(code,owner,quiz,roster,guest_room)
     values((1000000+floor(random()*9000000))::int::text,owner_id,runtime,cls_doc,args->>'classId' is null)
     on conflict do nothing returning code into new_code;
    exit when found;
   end loop;
   return to_jsonb(new_code);
  end;
 end if;
$b$;
begin
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then
  raise exception 'Unexpected classroom host implementation'; end if;
 execute replace(src,anchor,branch||anchor);
end $patch$;
commit;

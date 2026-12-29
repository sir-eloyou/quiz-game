-- REVIEW ONLY: exact extracted existing reward engine, current account identity admission.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create function classroom_private.student_progress_core(cred public.desk_pins,class_name text,class_students jsonb,args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,pg_temp as $core$
declare
 sid text:=cred.student;
  history jsonb;
  seasons jsonb;
  today date:=(statement_timestamp() at time zone 'Asia/Manila')::date;
  games_today int; right_today int; best_today int;
  action text:=args->>'action'; item text:=args->>'item';
  slot text; cost int; prize int;
begin
  -- Never expose PINs, seat tokens, classmate names, IDs or their answers.
  with played as (
    select g.code,coalesce(g.completed_at,g.created) ended,g.quiz,g.players,p
    from public.desk_games g cross join lateral jsonb_array_elements(g.players) p
    where not g.guest_room and g.owner=cred.owner and g.roster->>'id'=cred.class_id::text
      and g.phase='finished' and not g.archived and p->>'student'=sid
  ), attempts as (
    select played.*,a.*,
      (select count(*) from jsonb_array_elements(quiz->'questions') q
        where q->>'kind' not in ('Poll','Word cloud') and q->>'skipped' is distinct from 'true') total,
      1+(select count(*) from jsonb_array_elements(players) r
         where (r->>'score')::int>(p->>'score')::int) place,
      1+(select count(*) from jsonb_array_elements(players) r
         where (r->>'previous')::int>(p->>'previous')::int) before_place
    from played cross join lateral (
      select count(*) filter(where value->>'correct' is not null) answered,
        count(*) filter(where value->>'correct'='true') correct,
        min((value->>'ms')::int) filter(where value->>'correct'='true') fastest,
        coalesce(max((value->>'streak')::int),0) streak
      from jsonb_each(p->'answers')
    ) a
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'date',ended,'title',quiz->>'title','subject',coalesce(quiz->>'subject',''),
    'score',(p->>'score')::int,'rank',place,'total',total,'correct',correct,
    'streak',streak,'fastest',fastest,'climb',greatest(0,before_place-place)
    ) order by ended desc,code),'[]'),
    count(*) filter(where answered>0 and (ended at time zone 'Asia/Manila')::date=today),
    coalesce(sum(correct) filter(where (ended at time zone 'Asia/Manila')::date=today),0),
    coalesce(max(streak) filter(where (ended at time zone 'Asia/Manila')::date=today),0)
  into history,games_today,right_today,best_today from attempts;

  -- The PIN row is locked above. Replaying a claim or purchase never
  -- creates a second credit or charge. No client amounts are accepted.
  if action='claim' then
    prize:=case when item='finish' and games_today>=1 then 5
                when item='correct' and right_today>=3 then 10
                when item='streak' and best_today>=3 then 15 end;
    if prize is null or args->>'day' is distinct from today::text then
      return '{"error":"Refresh your dashboard and check today’s goals."}';
    end if;
    if cred.mission_claims->>item is distinct from today::text then
      cred.coins:=cred.coins+prize;
      cred.mission_claims:=cred.mission_claims||jsonb_build_object(item,today);
    end if;
  elsif action in ('buy','wear','remove') then
    select category,price into slot,cost from (values
      ('comet','hair',25),('mantle','outfit',40),('orbit','gear',20),
      ('puff','pet',35),('ember','pet',50)
    ) catalog(sku,category,price) where sku=item;
    if slot is null then return '{"error":"Unknown item."}'; end if;
    if not item=any(cred.inventory) then
      if action<>'buy' or cred.coins<cost then return '{"error":"Item locked or not enough coins."}'; end if;
      cred.coins:=cred.coins-cost;
      cred.inventory:=array_append(cred.inventory,item);
    end if;
    if action='remove' then
      if cred.gear->>slot=item then cred.gear:=cred.gear-slot; end if;
    else
      cred.gear:=cred.gear||jsonb_build_object(slot,item);
    end if;
  elsif action is not null then return '{"error":"Unknown action."}';
  end if;
  if action is not null then
    update public.desk_pins set coins=cred.coins,mission_claims=cred.mission_claims,
      inventory=cred.inventory,gear=cred.gear
    where owner=cred.owner and class_id=cred.class_id and student=sid;
  end if;

  with eligible as (
    select (coalesce(g.completed_at,g.created) at time zone 'Asia/Manila')::date played_on,
      d.student participant,(p->>'score')::int points
    from public.desk_games g cross join lateral jsonb_array_elements(g.players) p
      join public.desk_pins d on d.owner=cred.owner and d.class_id=cred.class_id and d.student=p->>'student'
    where not g.guest_room and g.owner=cred.owner and g.roster->>'id'=cred.class_id::text
      and g.phase='finished' and not g.archived
      and coalesce(g.completed_at,g.created) >= (least(date_trunc('week',today::timestamp),date_trunc('quarter',today::timestamp)) at time zone 'Asia/Manila')
      and class_students @> jsonb_build_array(jsonb_build_object('id',d.student))
      and exists(select from jsonb_each(p->'answers') a where a.value->>'correct' is not null)
  ), totals as (
    select period, participant,sum(points) score,count(*) games
    from eligible cross join (values ('week'),('month'),('quarter')) periods(period)
    where played_on>=date_trunc(period,today::timestamp)::date and played_on<=today
    group by period,participant
  ), ranked as (
    select *, rank() over(partition by period order by score desc) place,
      row_number() over(partition by period order by score desc,participant) seq,
      count(*) over(partition by period) participants from totals
  )
  select coalesce(jsonb_agg(jsonb_build_object('period',period,'rank',place,'me',participant=sid,
    'points',score,'games',games,'size',participants) order by period,seq),'[]')
    into seasons from ranked where seq<=5 or participant=sid;

  return jsonb_build_object('className',class_name,'history',history,'xp',cred.xp,
    'coins',cred.coins,'unlocked',cred.unlocked,'look',cred.equipped,
    'day',today,'daily',jsonb_build_object('finish',games_today,'correct',right_today,'streak',best_today),
    'claims',cred.mission_claims,'seasons',seasons,'gear',cred.gear,'inventory',cred.inventory);
end $core$;
revoke all on function classroom_private.student_progress_core(public.desk_pins,text,jsonb,jsonb) from public,anon,authenticated;

do $guard$
declare src text:=pg_get_functiondef('classroom_private.student_progress(jsonb)'::regprocedure);original_tail text:=$oldtail$  -- Never expose PINs, seat tokens, classmate names, IDs or their answers.
  with played as (
    select g.code,coalesce(g.completed_at,g.created) ended,g.quiz,g.players,p
    from public.desk_games g cross join lateral jsonb_array_elements(g.players) p
    where not g.guest_room and g.owner=cred.owner and g.roster->>'id'=cred.class_id::text
      and g.phase='finished' and not g.archived and p->>'student'=sid
  ), attempts as (
    select played.*,a.*,
      (select count(*) from jsonb_array_elements(quiz->'questions') q
        where q->>'kind' not in ('Poll','Word cloud') and q->>'skipped' is distinct from 'true') total,
      1+(select count(*) from jsonb_array_elements(players) r
         where (r->>'score')::int>(p->>'score')::int) place,
      1+(select count(*) from jsonb_array_elements(players) r
         where (r->>'previous')::int>(p->>'previous')::int) before_place
    from played cross join lateral (
      select count(*) filter(where value->>'correct' is not null) answered,
        count(*) filter(where value->>'correct'='true') correct,
        min((value->>'ms')::int) filter(where value->>'correct'='true') fastest,
        coalesce(max((value->>'streak')::int),0) streak
      from jsonb_each(p->'answers')
    ) a
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'date',ended,'title',quiz->>'title','subject',coalesce(quiz->>'subject',''),
    'score',(p->>'score')::int,'rank',place,'total',total,'correct',correct,
    'streak',streak,'fastest',fastest,'climb',greatest(0,before_place-place)
    ) order by ended desc,code),'[]'),
    count(*) filter(where answered>0 and (ended at time zone 'Asia/Manila')::date=today),
    coalesce(sum(correct) filter(where (ended at time zone 'Asia/Manila')::date=today),0),
    coalesce(max(streak) filter(where (ended at time zone 'Asia/Manila')::date=today),0)
  into history,games_today,right_today,best_today from attempts;

  -- The PIN row is locked above. Replaying a claim or purchase never
  -- creates a second credit or charge. No client amounts are accepted.
  if action='claim' then
    prize:=case when item='finish' and games_today>=1 then 5
                when item='correct' and right_today>=3 then 10
                when item='streak' and best_today>=3 then 15 end;
    if prize is null or args->>'day' is distinct from today::text then
      return '{"error":"Refresh your dashboard and check today’s goals."}';
    end if;
    if cred.mission_claims->>item is distinct from today::text then
      cred.coins:=cred.coins+prize;
      cred.mission_claims:=cred.mission_claims||jsonb_build_object(item,today);
    end if;
  elsif action in ('buy','wear','remove') then
    select category,price into slot,cost from (values
      ('comet','hair',25),('mantle','outfit',40),('orbit','gear',20),
      ('puff','pet',35),('ember','pet',50)
    ) catalog(sku,category,price) where sku=item;
    if slot is null then return '{"error":"Unknown item."}'; end if;
    if not item=any(cred.inventory) then
      if action<>'buy' or cred.coins<cost then return '{"error":"Item locked or not enough coins."}'; end if;
      cred.coins:=cred.coins-cost;
      cred.inventory:=array_append(cred.inventory,item);
    end if;
    if action='remove' then
      if cred.gear->>slot=item then cred.gear:=cred.gear-slot; end if;
    else
      cred.gear:=cred.gear||jsonb_build_object(slot,item);
    end if;
  elsif action is not null then return '{"error":"Unknown action."}';
  end if;
  if action is not null then
    update public.desk_pins set coins=cred.coins,mission_claims=cred.mission_claims,
      inventory=cred.inventory,gear=cred.gear
    where owner=cred.owner and class_id=cred.class_id and student=sid;
  end if;

  with eligible as (
    select (coalesce(g.completed_at,g.created) at time zone 'Asia/Manila')::date played_on,
      d.student participant,(p->>'score')::int points
    from public.desk_games g cross join lateral jsonb_array_elements(g.players) p
      join public.desk_pins d on d.owner=cred.owner and d.class_id=cred.class_id and d.student=p->>'student'
    where not g.guest_room and g.owner=cred.owner and g.roster->>'id'=cred.class_id::text
      and g.phase='finished' and not g.archived
      and coalesce(g.completed_at,g.created) >= (least(date_trunc('week',today::timestamp),date_trunc('quarter',today::timestamp)) at time zone 'Asia/Manila')
      and class_students @> jsonb_build_array(jsonb_build_object('id',d.student))
      and exists(select from jsonb_each(p->'answers') a where a.value->>'correct' is not null)
  ), totals as (
    select period, participant,sum(points) score,count(*) games
    from eligible cross join (values ('week'),('month'),('quarter')) periods(period)
    where played_on>=date_trunc(period,today::timestamp)::date and played_on<=today
    group by period,participant
  ), ranked as (
    select *, rank() over(partition by period order by score desc) place,
      row_number() over(partition by period order by score desc,participant) seq,
      count(*) over(partition by period) participants from totals
  )
  select coalesce(jsonb_agg(jsonb_build_object('period',period,'rank',place,'me',participant=sid,
    'points',score,'games',games,'size',participants) order by period,seq),'[]')
    into seasons from ranked where seq<=5 or participant=sid;

  return jsonb_build_object('className',class_name,'history',history,'xp',cred.xp,
    'coins',cred.coins,'unlocked',cred.unlocked,'look',cred.equipped,
    'day',today,'daily',jsonb_build_object('finish',games_today,'correct',right_today,'streak',best_today),
    'claims',cred.mission_claims,'seasons',seasons,'gear',cred.gear,'inventory',cred.inventory);
end $function$$oldtail$;
begin
 if array_length(string_to_array(src,original_tail),1) is distinct from 2 then raise exception 'Unexpected legacy rewards engine; migration stopped';end if;
 execute replace(src,original_tail,$newtail$  return classroom_private.student_progress_core(cred,class_name,class_students,args);
end $function$$newtail$);
end $guard$;
create function student_identity_private.linked_rewards_request(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $linked$
declare
 u uuid:=student_identity_private.current_user_id(); t timestamptz:=clock_timestamp(); 
 denied constant jsonb:='{"error":"Linked class rewards unavailable. Reconnect your class or use Student ID and PIN."}';
 l student_identity_private.links; cred public.desk_pins; cls jsonb; member jsonb; selected uuid; result jsonb; canonical jsonb;
begin
 if u is null or op is null or op not in ('read','claim','buy','wear','remove') or jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>512 then return denied; end if;
 if coalesce(args->>'linkId','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return denied;end if;
 selected:=(args->>'linkId')::uuid;
 if (op='read' and (args-'linkId')<>'{}'::jsonb)
   or (op='claim' and (args-'linkId'-'item'-'day')<>'{}'::jsonb)
   or (op in ('buy','wear','remove') and (args-'linkId'-'item')<>'{}'::jsonb) then return denied;end if;
 if op='claim' and (coalesce(args->>'item','') not in ('finish','correct','streak') or coalesce(args->>'day','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$') then return denied;end if;
 if op in('buy','wear','remove') and coalesce(args->>'item','') not in ('comet','mantle','orbit','puff','ember') then return denied;end if;
 if not student_identity_private.take_limit('rewards:'||student_identity_private.hash_code(u::text),60,t) then return '{"error":"Please wait before opening rewards again."}'; end if;
 delete from student_identity_private.limits where bucket like 'rewards:%' and until_at<t-interval '5 minutes';
 select * into l from student_identity_private.links x where x.id=selected and x.user_id=u and x.state='active' and not x.blocked;
 if not found then return denied;end if;
 select data into cls from public.desk_docs where owner=l.owner and id=l.class_id and kind='class' for share;
 if not found or coalesce((cls->>'archived')::boolean,false) then return denied;end if;
 select m into member from jsonb_array_elements(cls->'students') m where m->>'id'=l.student;
 if not found then return denied;end if;
 select * into cred from public.desk_pins where owner=l.owner and class_id=l.class_id and student=l.student for update;
 if not found then return denied;end if;
 select * into l from student_identity_private.links x where x.id=selected and x.user_id=u and x.owner=cred.owner and x.class_id=cred.class_id and x.student=cred.student and x.state='active' and not x.blocked for share;
 if not found then return denied;end if;
 -- PIN version changes revoke the link in the existing verified reset trigger; lock links & credential across all reads/writes.
 canonical:=case when op='read' then '{}'::jsonb else jsonb_build_object('action',op,'item',args->>'item','day',args->>'day') end;
 result:=classroom_private.student_progress_core(cred,cls->>'name',cls->'students',canonical);
 if result?'error' then return result;end if;
 return result||jsonb_build_object('studentName',member->>'name');
end $linked$;
revoke all on function student_identity_private.linked_rewards_request(text,jsonb) from public,anon,authenticated;
grant execute on function student_identity_private.linked_rewards_request(text,jsonb) to authenticated;
create function public.quest_linked_rewards(op text,args jsonb) returns jsonb
language sql security invoker set search_path=pg_catalog,pg_temp as $api$select student_identity_private.linked_rewards_request(op,args)$api$;
revoke all on function public.quest_linked_rewards(text,jsonb) from public,anon,authenticated;
grant execute on function public.quest_linked_rewards(text,jsonb) to authenticated;
commit;

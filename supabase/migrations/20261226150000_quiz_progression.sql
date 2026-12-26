begin;
-- Private Quiz Game data only. Existing looks and coin balances are unchanged.
alter table public.desk_pins
  add column mission_claims jsonb not null default '{}',
  add column inventory text[] not null default '{}',
  add column gear jsonb not null default '{}';
alter table public.desk_games add column completed_at timestamptz;

create function classroom_private.record_finish() returns trigger
language plpgsql set search_path='' as $$
begin
  new.completed_at:=clock_timestamp();
  return new;
end $$;
revoke all on function classroom_private.record_finish() from public,anon,authenticated;
create trigger quiz_completed before update of phase on public.desk_games
for each row when (new.phase='finished' and old.phase is distinct from new.phase)
execute function classroom_private.record_finish();

-- Only visible cosmetics travel to the room. Clients cannot submit them
-- as part of their saved look, choose their level or change their balance.
create function classroom_private.reward_style(xp integer, gear jsonb) returns text
language sql immutable set search_path='' as $$
 select concat_ws(',',case when xp>=200 then 'spark' end,
   case when xp>=500 then 'wings' end,case when xp>=900 then 'nova' end,
   gear->>'hair',gear->>'outfit',gear->>'pet',gear->>'gear');
$$;
revoke all on function classroom_private.reward_style(integer,jsonb) from public,anon,authenticated;

-- Keep all current scoring, team and wardrobe logic. Only extend the public
-- projection of the look, and refuse to patch an unexpected definition.
do $patch$
declare
  src text:=pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
  needle text:=$old$'look',p->'look','team',p->'team'$old$;
  replacement text:=$new$'look',(p->'look')||coalesce((
    select case when style<>'' then jsonb_build_object('rewards',style) end from (
      select classroom_private.reward_style(d.xp,d.gear) style from public.desk_pins d
      where d.owner=g.owner and d.class_id=(g.roster->>'id')::uuid and d.student=p->>'student'
    ) visible),'{}'::jsonb),'team',p->'team'$new$;
begin
  if array_length(string_to_array(src,needle),1) is distinct from 2 then raise exception 'Unexpected room projection'; end if;
  execute replace(src,needle,replacement);
end $patch$;

-- A room identifies the teacher and class. Check current enrollment and the
-- current PIN even for finished rooms. Share the join endpoint's retry limit.
create or replace function classroom_private.student_progress(args jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog,pg_temp as $$
declare
  cred public.desk_pins;
  sid text:=trim(args->>'student');
  denied constant jsonb:='{"error":"Check your room code, student ID and PIN or try again later."}';
  class_name text; class_students jsonb;
  history jsonb;
  seasons jsonb;
  today date:=(statement_timestamp() at time zone 'Asia/Manila')::date;
  games_today int; right_today int; best_today int;
  action text:=args->>'action'; item text:=args->>'item';
  slot text; cost int; prize int;
begin
  select d.* into cred from public.desk_games g
    join public.desk_pins d on d.owner=g.owner and d.class_id::text=g.roster->>'id'
    where g.code=args->>'code' and d.student=sid
    for update of d;
  if not found or cred.retry>clock_timestamp() then return denied; end if;
  select data->>'name',data->'students' into class_name,class_students from public.desk_docs
    where owner=cred.owner and id=cred.class_id and kind='class'
      and exists(select from jsonb_array_elements(data->'students') s where s->>'id'=sid);
  if not found then return denied; end if;
  if coalesce(args->>'pin','') !~ '^[0-9]{6,12}$'
    or extensions.crypt(args->>'pin',cred.hash) is distinct from cred.hash then
    update public.desk_pins set failures=(failures+1)%5,
      retry=case when failures>=4 then now()+interval '5 minutes' end
      where owner=cred.owner and class_id=cred.class_id and student=sid;
    return denied;
  end if;
  update public.desk_pins set failures=0,retry=null
    where owner=cred.owner and class_id=cred.class_id and student=sid;


  -- Never expose PINs, seat tokens, classmate names, IDs or their answers.
  with played as (
    select g.code,coalesce(g.completed_at,g.created) ended,g.quiz,g.players,p
    from public.desk_games g cross join lateral jsonb_array_elements(g.players) p
    where g.owner=cred.owner and g.roster->>'id'=cred.class_id::text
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
    where g.owner=cred.owner and g.roster->>'id'=cred.class_id::text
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
end $$;
commit;

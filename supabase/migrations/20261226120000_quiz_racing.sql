begin;
create or replace function classroom_private.run(op text, args jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog,pg_temp as $$
declare
 team_count int;
 racing boolean; active_power text; hidden jsonb;
 uid uuid:=auth.uid(); g public.desk_games; credential public.desk_pins; cls jsonb; rowdata jsonb;
 tok text:=args->>'token'; sid text:=trim(args->>'student'); nick text:=trim(args->>'name');
 me jsonb; pos int; q jsonb; a jsonb:=args->'answer'; spent int; duration int; graded boolean;
 good boolean; pts int:=0; streak int; safe jsonb; board jsonb; elapsed bigint; host boolean; prev jsonb;
 hero text:=args->'look'->>'characterId'; cost int; profile jsonb;
 starters constant text[]:=array['fox','panda','dino','robot','cat','penguin','frog','astronaut'];
 collectibles constant text[]:=array['bunny','bear','bee','mouse','dragon','deer','shark','owl','lotus','comet','frost','sun'];
begin
 if op is null then raise exception 'Missing action';end if;
 if op='roster' then
   if uid is null or length(trim(args->>'name'))=0 then raise exception 'Class name required'; end if;
   cls:=args-'pins';
   insert into public.desk_docs(owner,id,kind,data) values(uid,(cls->>'id')::uuid,'class',cls)
   on conflict(owner,id) do update set data=excluded.data where desk_docs.kind='class';
   for rowdata in select * from jsonb_array_elements(args->'pins') loop
     if coalesce(rowdata->>'pin','') !~ '^[0-9]{6,12}$' then raise exception 'Use 6 to 12 digits for each PIN'; end if;
     insert into public.desk_pins(owner,class_id,student,hash)
     values(uid,(cls->>'id')::uuid,rowdata->>'id',extensions.crypt(rowdata->>'pin',extensions.gen_salt('bf',10)))
     on conflict(owner,class_id,student) do update set hash=excluded.hash, failures=0,retry=null;
   end loop;
   return cls;
 end if;
 if op='host' then
   if uid is null then raise exception 'Sign in first'; end if;
   select data into strict cls from public.desk_docs where owner=uid and id=(args->>'classId')::uuid and kind='class';
   if jsonb_array_length(cls->'students')<1 then raise exception 'Add students first'; end if;
   if not exists(select from public.desk_docs where owner=uid and kind='quiz' and id=(args->'quiz'->>'id')::uuid) then raise exception 'Save quiz first'; end if;
   loop
     insert into public.desk_games(code,owner,quiz,roster)
     values((1000000+floor(random()*9000000))::int::text,uid,(args->'quiz')-'teamCount'-'racing',cls)
     on conflict do nothing returning * into g;
     exit when found;
   end loop;
   return to_jsonb(g.code);
 end if;

 if op='state' then
   select * into g from public.desk_games where code=args->>'code';
 else
   select * into g from public.desk_games where code=args->>'code' for update;
 end if;
 if g.code is null then raise exception 'Room not found'; end if;
 host:=coalesce(g.owner=uid,false) and tok is null;
 team_count:=coalesce((g.quiz->>'teamCount')::int,0);
 racing:=coalesce(g.quiz->'racing'='true'::jsonb,false);
 if op='racing' then
   if not host or g.phase<>'lobby' or coalesce(args->>'count','') not in ('0','1') then
     raise exception 'Only the lobby host can change racing mode';
   end if;
   update public.desk_games set quiz=jsonb_set(quiz,'{racing}',to_jsonb((args->>'count')='1')) where code=g.code;
   return 'true';
 end if;
 -- Reassign only inside the locked lobby. Keep the seat order and every
 -- other field, including reconnect tokens, intact across mode changes.
 if op='teams' then
   if not host or g.phase<>'lobby' then raise exception 'Only the lobby host can change teams'; end if;
   if coalesce(args->>'count','') not in ('0','2','3','4') then raise exception 'Choose individual or 2 to 4 teams'; end if;
   team_count:=(args->>'count')::int;
   select coalesce(jsonb_agg(case when team_count=0 then p-'team'
     else p||jsonb_build_object('team',(ord-1)%team_count) end order by ord),'[]')
     into g.players from jsonb_array_elements(g.players) with ordinality as seats(p,ord);
   update public.desk_games set quiz=jsonb_set(quiz,'{teamCount}',to_jsonb(team_count)),
     players=g.players where code=g.code;
   return 'true';
 end if;
 if op in ('join','equip') then
   cost:=case when hero=any(starters) then 0 when hero=any(collectibles) then 30 end;
   if cost is null or length((args->'look')::text)>180
     or (args->'look')-array['characterId','color','item','hair','outfit','face']::text[] <> '{}'::jsonb
     or ((args->'look') ? 'face' and (
       jsonb_typeof(args->'look'->'face') is distinct from 'string'
       or (args->'look'->>'face') !~ '^[0-4]{4}[0-3][0-4]$'
     ))
     or coalesce(args->'look'->>'color','') not in ('red','orange','yellow','green','teal','blue','purple','pink')
     or coalesce(args->'look'->>'item','') not in ('none','hat','glasses','crown','halo','phones')
     or coalesce(args->'look'->>'hair','short') not in ('short','buns','tails','spikes')
     or coalesce(args->'look'->>'outfit','hoodie') not in ('hoodie','armor','scarf','suit')
   then raise exception 'Invalid avatar'; end if;
 end if;
 if op='join' then
   if g.phase='finished' then raise exception 'Session ended'; end if;
   select * into credential from public.desk_pins where owner=g.owner and class_id=(g.roster->>'id')::uuid and student=sid for update;
   if not found or credential.retry>clock_timestamp() or not exists(
     select from jsonb_array_elements(g.roster->'students') s where s->>'id'=sid)
   then return '{"error":"Check your ID and PIN or try again later"}'; end if;
   if extensions.crypt(coalesce(args->>'pin',''),credential.hash) is distinct from credential.hash then
     update public.desk_pins set failures=(failures+1)%5,retry=case when failures>=4 then now()+interval '5 minutes' end
     where owner=g.owner and class_id=credential.class_id and student=sid;
     return '{"error":"Check your ID and PIN or try again later"}';
   end if;
   update public.desk_pins set failures=0,retry=null where owner=g.owner and class_id=credential.class_id and student=sid;
   select value into me from jsonb_array_elements(g.players) where value->>'student'=sid;
   if me is not null then return me->'token'; end if;
   if g.phase<>'lobby' then raise exception 'The class has started'; end if;
   if coalesce(length(nick),0) not between 1 and 20 or exists(select from jsonb_array_elements(g.players) p where lower(p->>'name')=lower(nick)) then raise exception 'Choose another nickname'; end if;
   if cost>0 and not hero=any(credential.unlocked) then raise exception 'Unlock this hero in the lobby'; end if;
   tok:=gen_random_uuid()::text;
   me:=jsonb_build_object('id',gen_random_uuid(),'student',sid,'token',tok,'name',nick,'look',coalesce(case when args->>'restore'='true' then credential.equipped end,args->'look'),'score',0,'streak',0,'answers','{}'::jsonb);
   if team_count>0 then
     me:=me||jsonb_build_object('team',jsonb_array_length(g.players)%team_count);
   end if;
   update public.desk_games set players=players||jsonb_build_array(me) where code=g.code;
   return to_jsonb(tok);
 end if;
 select value,(ordinality-1)::int into me,pos from jsonb_array_elements(g.players) with ordinality where value->>'token'=tok;
 if not host and me is null then raise exception 'Rejoin using your PIN'; end if;
 if op='equip' then
   if me is null or g.phase<>'lobby' then raise exception 'Change heroes in the lobby'; end if;
   select * into strict credential from public.desk_pins
    where owner=g.owner and class_id=(g.roster->>'id')::uuid and student=me->>'student' for update;
   if cost>0 and not hero=any(credential.unlocked) then
     if args->>'purchase' is distinct from hero or credential.coins<cost then raise exception 'Hero locked'; end if;
     credential.coins:=credential.coins-cost;
     credential.unlocked:=array_append(credential.unlocked,hero);
   end if;
   update public.desk_pins set coins=credential.coins,unlocked=credential.unlocked,equipped=args->'look'
    where owner=g.owner and class_id=credential.class_id and student=credential.student;
   update public.desk_games set players=jsonb_set(players,array[pos::text,'look'],args->'look') where code=g.code;
   return 'true';
 end if;
 -- Control actions hold the same row lock as answers. Keep the question
 -- open while paused so neither the key nor partial scores are revealed.
 if op in ('pause','resume','skip') then
   if not host or g.phase<>'open' or g.idx is distinct from (args->>'idx')::int or g.started>clock_timestamp() then
     raise exception 'Only the host can control the active round';
   end if;
   if op='pause' then
     if g.paused_at is not null or clock_timestamp()>=g.started+make_interval(secs=>(g.quiz->'questions'->g.idx->>'seconds')::int) then raise exception 'Timer not running'; end if;
     update public.desk_games set paused_at=clock_timestamp() where code=g.code;
   elsif op='resume' then
     if g.paused_at is null then raise exception 'Round already running'; end if;
     update public.desk_games set started=started+(clock_timestamp()-paused_at),paused_at=null where code=g.code;
   else
     -- Restore the exact scores and streaks at the beginning of the round.
     if exists(select from jsonb_array_elements(g.players) p where not(p ? 'beforeStreak')) then raise exception 'Skipping is available from the next question'; end if;
     select coalesce(jsonb_agg((case when racing then p||jsonb_build_object('powers',
       coalesce((select jsonb_object_agg(k,v) from jsonb_each(p->'powers') e(k,v) where v<>to_jsonb(g.idx)),'{}'::jsonb))
       else p end)||jsonb_build_object('score',p->'previous','streak',p->'beforeStreak','answers',(p->'answers')-g.idx::text) order by ord),'[]')
       into g.players from jsonb_array_elements(g.players) with ordinality as t(p,ord);
     update public.desk_games set players=g.players,paused_at=null,phase='reveal',
       quiz=jsonb_set(quiz,array['questions',g.idx::text,'skipped'],'true') where code=g.code;
   end if;
   return 'true';
 end if;
 if op='advance' and host then
   if g.phase='lobby' and jsonb_array_length(g.players)<team_count then
     raise exception 'Wait for at least one player per team';
   end if;
   if g.paused_at is not null or g.started>clock_timestamp() then raise exception 'Round is not running'; end if;
   if args->>'phase' is distinct from g.phase or (args->>'idx')::int is distinct from g.idx or g.phase='finished' then raise exception 'Refresh the session'; end if;
   if g.phase='open' then g.phase:='reveal';
   elsif g.idx+1>=jsonb_array_length(g.quiz->'questions') then
     g.phase:='finished';
     -- Only this locked transition earns rewards. Skips have already removed answers.
     with earned as (
       select p->>'student' as student_id,
        sum(case when ans.value->>'correct'='true' then 25 else 10 end) as xp,
        sum(case when ans.value->>'correct'='true' then 10 else 5 end) as coins
       from jsonb_array_elements(g.players) p cross join lateral jsonb_each(p->'answers') ans
       where ans.value->>'correct' is not null group by 1
     )
     update public.desk_pins d set xp=d.xp+e.xp,coins=d.coins+e.coins from earned e
       where d.owner=g.owner and d.class_id=(g.roster->>'id')::uuid and d.student=e.student_id;
   else
     g.idx:=g.idx+1; g.phase:='open'; g.started:=clock_timestamp()+case when g.idx=0 and args->>'countdown'='true' then interval '3 seconds' else interval '0 seconds' end;
     select coalesce(jsonb_agg(p||jsonb_build_object('previous',p->'score','streak',
       case when g.quiz->'questions'->(g.idx-1)->>'skipped'='true' or p->'answers' ? (g.idx-1)::text or g.quiz->'questions'->(g.idx-1)->>'kind' in ('Poll','Word cloud') then (p->>'streak')::int else 0 end)),'[]') into g.players from jsonb_array_elements(g.players) p;
   end if;
   if g.phase='open' then
     select coalesce(jsonb_agg(p||jsonb_build_object('beforeStreak',p->'streak') order by ord),'[]') into g.players from jsonb_array_elements(g.players) with ordinality as t(p,ord);
   end if;
   update public.desk_games set idx=g.idx,phase=g.phase,started=g.started,players=g.players where code=g.code;
   return 'true';
 end if;
 q:=g.quiz->'questions'->g.idx;
 duration:=(q->>'seconds')::int*1000;
 elapsed:=floor(extract(epoch from coalesce(g.paused_at,clock_timestamp())-g.started)*1000)::bigint;
 -- One power per round and one use of each per player. Only the seat
 -- owner sees the two eliminated options. Skips return spent powers.
 if racing and me is not null then
   select k into active_power from jsonb_each(me->'powers') e(k,v) where v=to_jsonb(g.idx);
 end if;
 if op='power' then
   if not racing or me is null or g.phase<>'open' or g.paused_at is not null
     or g.idx is distinct from (args->>'idx')::int or elapsed<0 or elapsed>=duration
     or me->'answers' ? g.idx::text or q->>'kind' in ('Poll','Word cloud') then
     raise exception 'Power unavailable for this question';
   end if;
   if coalesce(args->>'power','') not in ('double','shield','hint') or active_power is not null
      or (me->'powers') ? (args->>'power') then raise exception 'Power already used or unavailable'; end if;
   active_power:=args->>'power';
   if active_power='hint' then
     if q->>'kind' not in ('Multiple choice','Image quiz') or jsonb_array_length(q->'options')<4
        or jsonb_array_length(q->'key')<>1 then raise exception 'Hint unavailable'; end if;
     select jsonb_agg(id) into hidden from (
       select o->>'id' id from jsonb_array_elements(q->'options') o
        where not ((q->'key') ? (o->>'id')) order by random() limit 2
     ) choices;
     if coalesce(jsonb_array_length(hidden),0)<>2 then raise exception 'Hint unavailable'; end if;
     me:=me||jsonb_build_object('eliminated',hidden);
   end if;
   me:=me||jsonb_build_object('powers',coalesce(me->'powers','{}')||jsonb_build_object(active_power,g.idx));
   update public.desk_games set players=jsonb_set(players,array[pos::text],me) where code=g.code;
   return 'true';
 end if;
 if op='answer' and me is not null then
   if (args->>'idx')::int is distinct from g.idx then raise exception 'Round changed'; end if;
   if me->'answers' ? g.idx::text then return 'true'; end if;
   if g.phase<>'open' or g.paused_at is not null or elapsed<0 or elapsed>=duration then raise exception 'Round closed'; end if;
   if a is null or jsonb_typeof(a)<>'array' or jsonb_array_length(a) not between 1 and 6 or length(a::text)>1500 then raise exception 'Invalid response'; end if;
   graded:=q->>'kind' not in ('Poll','Word cloud');
   good:=graded and public.desk_correct(q,a);
   streak:=(me->>'streak')::int;
   if good then
     streak:=streak+1;
     pts:=round((q->>'points')::int * case when (g.quiz->>'speed')::boolean then 1.0-0.5*elapsed/duration else 1 end);
     if (g.quiz->>'bonus')::boolean then pts:=pts+case streak when 3 then 100 when 5 then 250 else 0 end; end if;
     if active_power='double' then pts:=pts*2; end if;
   elsif graded and active_power is distinct from 'shield' then streak:=0; end if;
   me:=jsonb_set(me,array['answers',g.idx::text],jsonb_build_object('value',a,'correct',case when graded then good end,'ms',elapsed,'points',pts,'streak',streak)
       ||case when active_power is null then '{}'::jsonb else jsonb_build_object('power',active_power) end)
    ||jsonb_build_object('score',(me->>'score')::int+pts,'streak',streak);
   update public.desk_games set players=jsonb_set(players,array[pos::text],me) where code=g.code;
   return 'true';
 end if;
 if op<>'state' then raise exception 'Invalid action'; end if;
 if g.phase<>'lobby' then
   safe:=q-'key'-'note'-'options'||jsonb_build_object('options',coalesce((select jsonb_agg(o-'match') from jsonb_array_elements(q->'options') o),'[]'));
   if g.phase<>'open' then safe:=q; end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p->'id','name',p->'name','look',p->'look','team',p->'team',
   'score',case when g.phase='open' then p->'previous' else p->'score' end,
   'previous',p->'previous','answered',p->'answers' ? g.idx::text,
   'streak',case when g.phase<>'open' then p->'streak' end,
   'last',case when g.phase in ('reveal','finished') then case when host or p->'id'=me->'id' then p->'answers'->(g.idx::text) else (p->'answers'->(g.idx::text))-'value' end end)),'[]')
 into board from jsonb_array_elements(g.players) p;
 if me is not null then
   select jsonb_build_object('xp',xp,'coins',coins,'unlocked',unlocked) into profile from public.desk_pins
    where owner=g.owner and class_id=(g.roster->>'id')::uuid and student=me->>'student';
 end if;
 return jsonb_build_object('racing',racing,'powers',me->'powers',
 'eliminated',case when active_power='hint' and g.phase='open' then me->'eliminated' end,
 'distance',case when racing then (select sum((item->>'points')::int) from jsonb_array_elements(g.quiz->'questions') item
    where item->>'kind' not in ('Poll','Word cloud')) end,
 'teamCount',team_count,'profile',profile,'title',g.quiz->'title','total',jsonb_array_length(g.quiz->'questions'),'phase',g.phase,
 'idx',g.idx,'paused',g.paused_at is not null,'countdown',greatest(0,-elapsed),
 'left',greatest(0,duration-greatest(0,elapsed)),'q',case when elapsed<0 then null else safe end,'board',board,'mine',me->'id','host',host);
end $$;
commit;

begin;
create table quest_private.lobbies(
 id uuid primary key, edition uuid not null references quest_private.editions on delete cascade,
 mode text not null, phase text not null, deadline timestamptz not null, expires timestamptz not null,
 players jsonb not null, answers jsonb not null, round_no int not null
);
create index group_queue on quest_private.lobbies(edition,mode,deadline) where phase='ready';
create index group_cleanup on quest_private.lobbies(expires);
create table quest_private.seats(
 token uuid primary key, lobby uuid not null references quest_private.lobbies on delete cascade,
 member uuid references auth.users on delete cascade, ticket uuid unique,
 unique(lobby,member)
);
create index group_seating on quest_private.seats(lobby);
alter table quest_private.lobbies enable row level security;
alter table quest_private.seats enable row level security;
revoke all on quest_private.lobbies,quest_private.seats from public,anon,authenticated;

create function public.quest_group(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 k uuid:=(args->>'token')::uuid;
 uid uuid:=auth.uid();
 target uuid:=(args->>'code')::uuid;
 kind text:=args->>'mode';
 nick text:=args->>'nickname';
 hero text:=args->>'hero';
 m quest_private.lobbies; previous quest_private.lobbies;
 e quest_private.editions;
 seat int; player jsonb; q jsonb; a jsonb; pts int; ms int; duration int;
 t timestamptz:=clock_timestamp();
 headers jsonb:=nullif(current_setting('request.headers',true),'')::jsonb;
 limiter text; calls int; output jsonb;
begin
 if k is null or op is null or op not in ('find','state','ready','answer','leave') or pg_column_size(args)>4096 then
   return jsonb_build_object('error','Invalid request');
 end if;
 -- Fixed one-minute windows. Count rejected calls too, including unknown sessions.
 limiter:=case when op='find' then 'join:' else 'play:' end ||
 encode(sha256(convert_to(coalesce(uid::text,nullif(split_part(headers->>'x-forwarded-for',',',1),''),inet_client_addr()::text,'local'),'UTF8')),'hex');
 insert into quest_private.match_limits as l values(limiter,t+interval '1 minute',1)
 on conflict(bucket) do update set
 hits=case when l.until_at<=t then 1 else l.hits+1 end,
 until_at=case when l.until_at<=t then t+interval '1 minute' else l.until_at end returning hits into calls;
 if calls>(case when op='find' then 60 else 4200 end) then
   return jsonb_build_object('error','Too many requests. Try again in a minute.');
 end if;
 if op='find' then
   if target is null or kind is null or kind not in ('classic','racing') or
      nick is null or nick not in ('Blue Comet','Sunny Owl','Mint Fox','Gold Star','Sky Panda','Red Rocket') or
      hero is null or hero not in ('fox','panda','robot','ot-deborah') then
     return jsonb_build_object('error','Choose a listed nickname, hero and mode.');
   end if;
   -- Serialize matching on one edition/mode so simultaneous arrivals share a lobby.
   perform pg_advisory_xact_lock(hashtextextended(target::text||kind,0));
   delete from quest_private.lobbies where expires<=t;
   delete from quest_private.match_limits where until_at<t-interval '1 minute';
 end if;
 select g.* into m from quest_private.lobbies g join quest_private.seats s on s.lobby=g.id
 where s.token=k and s.member is not distinct from uid for update of g;
 t:=clock_timestamp();
 if found then
   if m.expires<=t then return jsonb_build_object('phase','expired'); end if;
   previous:=m;
 elsif op<>'find' or exists(select from quest_private.seats where token=k) then
   return jsonb_build_object('phase','expired');
 else
   select g.* into m from quest_private.lobbies g where g.edition=target and g.mode=kind
     and g.phase='ready' and g.deadline>t and jsonb_array_length(g.players)<50
     and not exists(select from quest_private.seats s where s.lobby=g.id and s.member=uid)
     order by g.deadline limit 1 for update;
   if not found then
     m.id:=gen_random_uuid();m.mode:=kind;m.edition:=target;m.phase:='ready';
     m.players:='[]';m.answers:='{}';m.round_no:=0;m.deadline:=t+interval '20 seconds';
   end if;
 end if;
 select v.* into e from quest_private.editions v join public.desk_docs d on d.owner=v.owner and d.id=v.quiz_id
 where v.code=m.edition and v.access='public' and (v.expires is null or v.expires>t) and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
   and jsonb_array_length(v.questions) between 1 and 100 for share of v,d;
 if not found then return jsonb_build_object('phase','unavailable'); end if;

 if previous.id is null then
   if m.expires is null then
     m.expires:=m.deadline+interval '1 hour';
     insert into quest_private.lobbies select m.*;
   end if;
   insert into quest_private.seats(token,lobby,member) values(k,m.id,uid);
   player:=jsonb_build_object('name',nick,'hero',hero,'score',0,'ready',false,'token',k);
   for i in 2..50 loop
     exit when not exists(select from jsonb_array_elements(m.players) p where p->>'name'=player->>'name');
     player:=player||jsonb_build_object('name',nick||' '||i);
   end loop;
   m.players:=m.players||jsonb_build_array(player);
 end if;
 select n-1 into seat from jsonb_array_elements(m.players) with ordinality p(v,n) where v->>'token'=k::text;
 if seat is null then return jsonb_build_object('phase','cancelled'); end if;
 if m.phase='ready' and m.deadline>t then
   if op='leave' then
     m.players:=m.players-seat;
     delete from quest_private.seats where token=k;
     if jsonb_array_length(m.players)=0 then delete from quest_private.lobbies where id=m.id;
     else update quest_private.lobbies set players=m.players where id=m.id; end if;
     return jsonb_build_object('phase','cancelled');
   elsif op='ready' then
     m.players:=jsonb_set(m.players,array[seat::text,'ready'],'true');
   end if;
 end if;
 if m.phase='ready' and (m.deadline<=t or
   (jsonb_array_length(m.players)=50 and not exists(select from jsonb_array_elements(m.players) p where p->>'ready'='false'))) then
   select coalesce(jsonb_agg(v order by n),'[]') into m.players from jsonb_array_elements(m.players) with ordinality p(v,n) where v->>'ready'='true';
   if jsonb_array_length(m.players)<2 then m.phase:='cancelled';
   else m.phase:='countdown';m.deadline:=least(t,m.deadline)+interval '3 seconds'; end if;
   select n-1 into seat from jsonb_array_elements(m.players) with ordinality p(v,n) where v->>'token'=k::text;
 end if;
 if op='leave' then
   -- Keep earned points in the final standings without leaving a live credential.
   if seat is not null then m.players:=m.players #- array[seat::text,'token']; end if;
   delete from quest_private.seats where token=k;
 end if;
 -- Fixed server schedule even if both browsers sleep. Never accept an old round.
 duration:=case when m.mode='racing' then 20000 else 30000 end;
 loop
   q:=e.questions->m.round_no;
   if seat is not null and op='answer' and m.phase='open' and m.deadline>t and (args->>'round')::int=m.round_no and not (m.answers ? seat::text) then
     a:=args->'answer';
     if jsonb_typeof(a) is distinct from 'array' or jsonb_array_length(a) not between 1 and 12
       or exists(select from jsonb_array_elements(a) x where jsonb_typeof(x)<>'string' or length(x::text)>150)
       then return jsonb_build_object('error','Invalid answer'); end if;
     pts:=0;
     if public.desk_correct(q,a) then pts:=1000;
     elsif q->>'kind'='Speed Hunt' and jsonb_array_length(a)<=jsonb_array_length(q->'key') then
       select round(1000.0*count(distinct word)/jsonb_array_length(q->'key')) into pts
       from jsonb_array_elements_text(a) w(word) where (q->'key') ? word;
     end if;
     ms:=greatest(0,least(duration,round(extract(epoch from (m.deadline-t))*1000)::int));
     pts:=round(pts*(0.5+0.5*ms/duration));
     m.answers:=m.answers||jsonb_build_object(seat::text,pts);
     if (select count(*) from jsonb_object_keys(m.answers))=jsonb_array_length(m.players) then m.deadline:=t; end if;
   end if;
   exit when m.deadline>t or m.phase not in ('countdown','open','reveal');
   if m.phase='reveal' then
     if m.round_no+1>=jsonb_array_length(e.questions) then m.phase:='finished';exit; end if;
     m.round_no:=m.round_no+1; m.answers:='{}';
   elsif m.phase='open' then
     -- Only the transition out of open applies awards, including timed-out rounds.
     for i in 0..jsonb_array_length(m.players)-1 loop
       m.players:=jsonb_set(m.players,array[i::text,'score'],to_jsonb((m.players->i->>'score')::int+coalesce((m.answers->>i::text)::int,0)));
     end loop;
     m.phase:='reveal';m.deadline:=m.deadline+interval '5 seconds';
     continue;
   end if;
   m.phase:='open';m.deadline:=m.deadline+duration*interval '1 millisecond';
 end loop;
 m.expires:=case when m.phase in ('cancelled','finished') then least(m.expires,t+interval '10 minutes')
                 else m.deadline+interval '1 hour' end;
 if m is distinct from previous then
   update quest_private.lobbies set players=m.players,phase=m.phase,deadline=m.deadline,
     round_no=m.round_no,answers=m.answers,expires=m.expires where id=m.id;
 end if;
 if seat is null or op='leave' or m.phase='cancelled' then return jsonb_build_object('phase','cancelled');end if;
 output:=jsonb_build_object('phase',m.phase,'mode',m.mode,'code',m.edition,'title',e.title,'seat',seat,
   'players',(select jsonb_agg(v-'token' order by n) from jsonb_array_elements(m.players) with ordinality p(v,n)),'round',m.round_no,'total',jsonb_array_length(e.questions),
   'left',greatest(0,round(extract(epoch from (m.deadline-t))*1000)),'submitted',m.answers ? seat::text);
 if m.phase='open' then
   output:=output||jsonb_build_object('question',jsonb_build_object('kind',q->>'kind','text',q->>'text',
    'grid',q->'grid','bank',q->'bank','wordLength',q->'wordLength','wordHint',q->>'wordHint',
    'options',coalesce((select jsonb_agg(jsonb_build_object('id',o->>'id','text',o->>'text')) from jsonb_array_elements(q->'options') o),'[]')));
 elsif m.phase='reveal' then output:=output||jsonb_build_object('points',coalesce((m.answers->>seat::text)::int,0));
 end if;
 return output;
end $$;
revoke all on function public.quest_group(text,jsonb) from public;
grant execute on function public.quest_group(text,jsonb) to anon,authenticated;


create function public.quest_group_link(player_token uuid,enabled boolean) returns uuid
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result uuid;
begin
 update quest_private.seats s set ticket=case when enabled then coalesce(ticket,gen_random_uuid()) end
 from quest_private.lobbies g where s.token=player_token and s.member is not distinct from auth.uid()
 and g.id=s.lobby and g.expires>now() and (not enabled or g.phase not in ('cancelled','finished'))
 and exists(select from jsonb_array_elements(g.players) p where p->>'token'=player_token::text)
 returning s.ticket into result;
 return result;
end $$;
create function public.quest_group_watch(ticket_id uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select jsonb_build_object(
  'title',e.title,'mode',m.mode,'phase',m.phase,'round',m.round_no+1,
  'total',jsonb_array_length(e.questions),
  'left',greatest(0,round(extract(epoch from (m.deadline-now()))*1000)),
  'players',(select jsonb_agg(jsonb_build_object('name',p->>'name','hero',p->>'hero','ready',p->'ready','score',(p->>'score')::int) order by n)
             from jsonb_array_elements(m.players) with ordinality as seats(p,n)))
 from quest_private.seats b join quest_private.lobbies m on m.id=b.lobby
 join quest_private.editions e on e.code=m.edition
 join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where b.ticket=ticket_id and exists(select from jsonb_array_elements(m.players) p where p->>'token'=b.token::text) and m.expires>now() and m.phase<>'cancelled'
 -- A player poll advances the lobby. Keep TV connected across that poll boundary.
 and (m.phase<>'ready' or m.deadline+interval '30 seconds'>now())
 and e.access='public' and (e.expires is null or e.expires>now())
 and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
$$;
revoke all on function public.quest_group_watch(uuid),public.quest_group_link(uuid,boolean) from public;
grant execute on function public.quest_group_watch(uuid),public.quest_group_link(uuid,boolean) to anon,authenticated;
commit;

begin;
-- Short-lived head-to-head sessions. No roster, grades, chat or identity in responses.
create table quest_private.matches (
 id uuid primary key default gen_random_uuid(),
 edition uuid not null references quest_private.editions(code) on delete cascade,
 mode text not null check(mode in ('classic','racing')),
 first_key uuid unique not null, second_key uuid unique,
 first_user uuid references auth.users on delete cascade, second_user uuid references auth.users on delete cascade,
 players jsonb not null,
 phase text not null default 'waiting',
 deadline timestamptz not null, touched timestamptz not null default clock_timestamp(),
 round_no integer not null default 0,
 answers jsonb not null default '{}',
 expires timestamptz not null,
 check(first_key<>second_key)
);
create index quest_waiting on quest_private.matches(edition,mode,touched) where phase='waiting';
create index quest_expiry on quest_private.matches(expires);
create table quest_private.match_limits(bucket text primary key, until_at timestamptz not null, hits integer not null);
alter table quest_private.matches enable row level security;
alter table quest_private.match_limits enable row level security;
revoke all on quest_private.matches,quest_private.match_limits from public,anon,authenticated;

create function public.quest_match(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 k uuid:=(args->>'token')::uuid;
 uid uuid:=auth.uid();
 target uuid:=(args->>'code')::uuid;
 kind text:=args->>'mode';
 nick text:=args->>'nickname';
 hero text:=args->>'hero';
 m quest_private.matches; previous quest_private.matches;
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
   -- Serialize matching on one edition/mode so simultaneous first arrivals pair.
   perform pg_advisory_xact_lock(hashtextextended(target::text||kind,0));
   delete from quest_private.matches where expires<=t;
   delete from quest_private.match_limits where until_at<t-interval '1 minute';
 end if;
 select * into m from quest_private.matches where first_key=k or second_key=k for update;
 t:=clock_timestamp();
 if found then
   previous:=m;
   seat:=case when m.first_key=k then 0 else 1 end;
   if (case when seat=0 then m.first_user else m.second_user end) is distinct from uid or m.expires<=t then
     return jsonb_build_object('phase','expired');
   end if;
 elsif op<>'find' then return jsonb_build_object('phase','expired');
 else
   player:=jsonb_build_object('name',nick,'hero',hero,'score',0,'ready',false);
   select * into m from quest_private.matches where edition=target and mode=kind
     and phase='waiting' and touched>t-interval '10 seconds' and deadline>t
     and (uid is null or first_user is distinct from uid)
     order by touched limit 1 for update;
   if found then
     seat:=1;
     if m.players->0->>'name'=nick then player:=player||jsonb_build_object('name',nick||' 2'); end if;
     m.players:=m.players||jsonb_build_array(player);
     m.second_key:=k; m.second_user:=uid;
     m.phase:='ready'; m.deadline:=t+interval '25 seconds';
   else
     seat:=0;
     m.id:=gen_random_uuid(); m.first_key:=k; m.first_user:=uid;
     m.edition:=target; m.mode:=kind; m.players:=jsonb_build_array(player);
     m.phase:='waiting'; m.deadline:=t+interval '90 seconds'; m.round_no:=0; m.answers:='{}';
   end if;
 end if;
 select v.* into e from quest_private.editions v join public.desk_docs d on d.owner=v.owner and d.id=v.quiz_id
 where v.code=m.edition and v.access='public' and (v.expires is null or v.expires>t) and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
   and jsonb_array_length(v.questions) between 1 and 100 for share of v,d;
 if not found then return jsonb_build_object('phase','unavailable'); end if;
 if m.phase='waiting' then m.touched:=t; end if;
 if op='leave' and m.phase not in ('finished','cancelled') then m.phase:='cancelled'; end if;
 if m.phase in ('waiting','ready') and m.deadline<=t then m.phase:='cancelled'; end if;
 if op='ready' and m.phase='ready' then
   m.players:=jsonb_set(m.players,array[seat::text,'ready'],'true');
   if m.players->0->>'ready'='true' and m.players->1->>'ready'='true' then
     m.phase:='countdown';m.deadline:=t+interval '3 seconds';
   end if;
 end if;
 -- Fixed server schedule even if both browsers sleep. Never accept an old round.
 duration:=case when m.mode='racing' then 20000 else 30000 end;
 loop
   q:=e.questions->m.round_no;
   if op='answer' and m.phase='open' and m.deadline>t and (args->>'round')::int=m.round_no and not (m.answers ? seat::text) then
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
     if m.answers ?& array['0','1'] then m.deadline:=t; end if;
   end if;
   exit when m.deadline>t or m.phase not in ('countdown','open','reveal');
   if m.phase='reveal' then
     if m.round_no+1>=jsonb_array_length(e.questions) then m.phase:='finished';exit; end if;
     m.round_no:=m.round_no+1; m.answers:='{}';
   elsif m.phase='open' then
     -- Only the transition out of open applies awards, including timed-out rounds.
     for i in 0..1 loop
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
   insert into quest_private.matches select m.* on conflict(id) do update set
   players=m.players,phase=m.phase,deadline=m.deadline,second_key=m.second_key,second_user=m.second_user,
   round_no=m.round_no,answers=m.answers,touched=m.touched,expires=m.expires;
 end if;
 output:=jsonb_build_object('phase',m.phase,'mode',m.mode,'code',m.edition,'title',e.title,'seat',seat,
   'players',m.players,'round',m.round_no,'total',jsonb_array_length(e.questions),
   'left',greatest(0,round(extract(epoch from (m.deadline-t))*1000)),'submitted',m.answers ? seat::text);
 if m.phase='open' then
   output:=output||jsonb_build_object('question',jsonb_build_object('kind',q->>'kind','text',q->>'text',
    'grid',q->'grid','bank',q->'bank','wordLength',q->'wordLength','wordHint',q->>'wordHint',
    'options',coalesce((select jsonb_agg(jsonb_build_object('id',o->>'id','text',o->>'text')) from jsonb_array_elements(q->'options') o),'[]')));
 elsif m.phase='reveal' then output:=output||jsonb_build_object('points',coalesce((m.answers->>seat::text)::int,0));
 end if;
 return output;
end $$;
revoke all on function public.quest_match(text,jsonb) from public;
grant execute on function public.quest_match(text,jsonb) to anon,authenticated;
commit;

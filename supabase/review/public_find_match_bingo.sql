-- REVIEW ONLY. Requires existing public match, reward and classroom Bingo migrations.
-- No existing matches, wallets, grades or scores are rewritten.
begin;
set local lock_timeout='4s';
create table quest_private.public_bingo_cards(
 match_kind text not null check(match_kind in ('duel','group')),
 match_id uuid not null, seat integer not null check(seat between 0 and 49),
 card1 integer[] not null,card2 integer[] not null,drawn integer[] not null default '{}',
 last_round integer not null default -1,last_draw integer,won boolean not null default false,
 expires timestamptz not null default (now()+interval '3 hours'),
 primary key(match_kind,match_id,seat),check(card1<>card2)
);
create index public_bingo_cards_expiry on quest_private.public_bingo_cards(expires);
alter table quest_private.public_bingo_cards enable row level security;
revoke all on quest_private.public_bingo_cards from public,anon,authenticated;

create function quest_private.public_bingo_compatible(qs jsonb) returns boolean
language sql immutable set search_path=pg_catalog,pg_temp as $$
 select case when jsonb_typeof(qs)='array' then
  jsonb_array_length(qs) between 5 and 100 and not exists(
   select from jsonb_array_elements(qs) q
   where coalesce(q->>'kind','') in ('','Poll','Word cloud')
    or q->>'skipped'='true' or jsonb_typeof(q->'key') is distinct from 'array'
    or case when jsonb_typeof(q->'key')='array' then jsonb_array_length(q->'key')=0 else true end)
 else false end
$$;
create function public.quest_bingo_compatible(p_codes uuid[]) returns uuid[]
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select coalesce(array_agg(e.code order by e.code),'{}'::uuid[])
 from quest_private.editions e join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where e.code=any(p_codes[1:500]) and e.access='public' and (e.expires is null or e.expires>now())
 and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
 and quest_private.public_bingo_compatible(e.questions)
$$;
revoke all on function public.quest_bingo_compatible(uuid[]) from public;
grant execute on function public.quest_bingo_compatible(uuid[]) to anon,authenticated;

create function quest_private.public_bingo_ensure(k text,id uuid,n integer) returns void
language plpgsql volatile set search_path=pg_catalog,pg_temp as $$
declare i integer; a integer[]; b integer[];
begin
 if n not between 2 and 50 then raise exception 'Invalid Bingo seat count';end if;
 for i in 0..n-1 loop
  if exists(select from quest_private.public_bingo_cards c where c.match_kind=k and c.match_id=id and c.seat=i) then continue;end if;
  a:=classroom_private.bingo_card();
  loop b:=classroom_private.bingo_card();exit when a<>b;end loop;
  insert into quest_private.public_bingo_cards(match_kind,match_id,seat,card1,card2) values(k,id,i,a,b)
   on conflict do nothing;
 end loop;
end$$;
create function quest_private.public_bingo_reveal(k text,id uuid,r integer,answers jsonb,players jsonb)
returns void language plpgsql volatile set search_path=pg_catalog,pg_temp as $$
declare c quest_private.public_bingo_cards; n integer; marks integer[];
begin
 -- The parent match is locked by the caller. Seat zero serializes retries.
 select v.* into c from quest_private.public_bingo_cards v
  where v.match_kind=k and v.match_id=id and v.seat=0 for update;
 if not found or c.last_round>=r then return;end if;
 marks:=c.drawn;
 -- One released number for all cards when any active player is correct.
 -- Only correct answers score points. Never sample again on a duplicate poll.
 if exists(select from quest_private.public_bingo_cards v
    where v.match_kind=k and v.match_id=id and (k<>'group' or (players->v.seat) ? 'token')
    and coalesce((answers->>('h'||v.seat::text))::integer,0)=1) then
  select x into n from generate_series(1,75) x where not x=any(marks) order by random() limit 1;
  if n is not null then marks:=array_append(marks,n);end if;
 end if;
 for c in select * from quest_private.public_bingo_cards v where v.match_kind=k and v.match_id=id
  and v.last_round<r for update loop
  update quest_private.public_bingo_cards set drawn=marks,last_draw=n,last_round=r,
   won=classroom_private.bingo_line(c.card1,marks) or classroom_private.bingo_line(c.card2,marks)
   where match_kind=k and match_id=id and seat=c.seat;
 end loop;
end$$;
create function quest_private.public_bingo_won(k text,id uuid,players jsonb) returns boolean
language sql stable set search_path=pg_catalog,pg_temp as $$
 select exists(select from quest_private.public_bingo_cards c where c.match_kind=k and c.match_id=id and c.won
  and (k<>'group' or (players->c.seat) ? 'token'))
$$;
create function quest_private.public_bingo_view(k text,id uuid,me integer,phase text,round_no integer,bank_size integer,players jsonb)
returns jsonb language sql stable set search_path=pg_catalog,pg_temp as $$
 select jsonb_build_object('cards',jsonb_build_array(c.card1,c.card2),'drawn',to_jsonb(c.drawn),
  'won',c.won,'lastDraw',case when phase in ('reveal','finished') and c.last_round=round_no then c.last_draw end,
  'overtime',round_no>=bank_size,
  'winners',coalesce((select jsonb_agg(v.seat order by v.seat) from quest_private.public_bingo_cards v
    where v.match_kind=k and v.match_id=id and v.won and phase in ('reveal','finished')
     and (k<>'group' or (players->v.seat) ? 'token')),'[]'::jsonb))
 from quest_private.public_bingo_cards c where c.match_kind=k and c.match_id=id and c.seat=me
$$;
create function quest_private.public_bingo_prune() returns void language sql volatile
set search_path=pg_catalog,pg_temp as $$
 delete from quest_private.public_bingo_cards where ctid in
 (select ctid from quest_private.public_bingo_cards where expires<now() limit 200)
$$;
revoke all on function quest_private.public_bingo_compatible(jsonb),quest_private.public_bingo_ensure(text,uuid,integer),
 quest_private.public_bingo_reveal(text,uuid,integer,jsonb,jsonb),quest_private.public_bingo_won(text,uuid,jsonb),
 quest_private.public_bingo_view(text,uuid,integer,text,integer,integer,jsonb),quest_private.public_bingo_prune()
 from public,anon,authenticated;
alter table quest_private.matches drop constraint matches_mode_check;
alter table quest_private.matches add constraint matches_mode_check check(mode in ('classic','racing','tug','bingo'));

-- Patch only exact, unique anchors. A changed engine aborts the whole transaction.
do $patch$
declare target regprocedure; d text; orig text; a text; b text; k text; patches jsonb; p jsonb;
begin
 foreach target in array array['public.quest_match(text,jsonb)'::regprocedure,'public.quest_group(text,jsonb)'::regprocedure] loop
  k:=case when target='public.quest_match(text,jsonb)'::regprocedure then 'duel' else 'group' end;
  orig:=pg_get_functiondef(target);d:=orig;
  patches:=jsonb_build_array(
   jsonb_build_array($a$kind not in ('classic','racing','tug')$a$,$b$kind not in ('classic','racing','tug','bingo')$b$),
   jsonb_build_array($a$ if not found then return jsonb_build_object('phase','unavailable'); end if;$a$,
    $b$ if not found then return jsonb_build_object('phase','unavailable'); end if;
 if m.mode='bingo' and not quest_private.public_bingo_compatible(e.questions) then
   return jsonb_build_object('error','Bingo requires 5–100 fully graded questions.');
 end if;$b$),
   jsonb_build_array($a$ duration:=case when m.mode='racing' then 20000 else 30000 end;$a$,
    $b$ if op='find' then perform quest_private.public_bingo_prune();end if;
 if m.mode='bingo' and m.phase in ('countdown','open','reveal') then
  perform quest_private.public_bingo_ensure('$b$||k||$b$',m.id,jsonb_array_length(m.players));
 end if;
 duration:=case when m.mode='racing' then 20000 else 30000 end;$b$),
   jsonb_build_array($a$   q:=e.questions->m.round_no;$a$,
    $b$   q:=e.questions->(case when m.mode='bingo' then m.round_no%jsonb_array_length(e.questions) else m.round_no end);$b$),
   jsonb_build_array($a$     if q->>'kind' not in ('Poll','Word cloud') and q->>'skipped' is distinct from 'true' then$a$,
    $b$     if q->>'kind' not in ('Poll','Word cloud') and q->>'skipped' is distinct from 'true'
       and (m.mode<>'bingo' or m.round_no<jsonb_array_length(e.questions)) then$b$),
   jsonb_build_array($a$     if m.mode='tug' then m.answers:=m.answers||jsonb_build_object('h'||seat::text,hit); end if;$a$,
    $b$     if m.mode in ('tug','bingo') then m.answers:=m.answers||jsonb_build_object('h'||seat::text,hit); end if;$b$),
   jsonb_build_array($a$     if m.round_no+1>=jsonb_array_length(e.questions) then m.phase:='finished';exit; end if;$a$,
    $b$     if m.mode='bingo' and quest_private.public_bingo_won('$b$||k||$b$',m.id,m.players) then m.phase:='finished';exit;end if;
     if m.round_no+1>=jsonb_array_length(e.questions)*(case when m.mode='bingo' then 2 else 1 end) then m.phase:='finished';exit; end if;$b$),
   jsonb_build_array($a$to_jsonb((m.players->i->>'score')::int+coalesce((m.answers->>i::text)::int,0))$a$,
    $b$to_jsonb((m.players->i->>'score')::int+case when m.mode='bingo' and m.round_no>=jsonb_array_length(e.questions) then 0 else coalesce((m.answers->>i::text)::int,0) end)$b$),
   jsonb_build_array($a$     m.phase:='reveal';m.deadline:=m.deadline+interval '5 seconds';$a$,
    $b$     if m.mode='bingo' then perform quest_private.public_bingo_reveal('$b$||k||$b$',m.id,m.round_no,m.answers,m.players);end if;
     m.phase:='reveal';m.deadline:=m.deadline+interval '5 seconds';$b$),
   jsonb_build_array($a$'total',jsonb_array_length(e.questions),$a$,
    $b$'total',jsonb_array_length(e.questions)*case when m.mode='bingo' then 2 else 1 end,$b$),
   jsonb_build_array($a$jsonb_build_object('points',coalesce((m.answers->>seat::text)::int,0))$a$,
    $b$jsonb_build_object('points',case when m.mode='bingo' and m.round_no>=jsonb_array_length(e.questions) then 0 else coalesce((m.answers->>seat::text)::int,0) end)$b$),
   jsonb_build_array($a$ return output;
end $function$$a$,
    $b$ if m.mode='bingo' and m.phase in ('open','reveal','finished') then
  output:=output||jsonb_build_object('bingo',quest_private.public_bingo_view('$b$||k||$b$',m.id,seat,m.phase,m.round_no,jsonb_array_length(e.questions),m.players));
 end if;
 return output;
end $function$$b$)
  );
  for p in select value from jsonb_array_elements(patches) loop
   a:=p->>0;b:=p->>1;
   if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Bingo anchor mismatch in %: %',target,left(a,85);end if;
   d:=replace(d,a,b);
  end loop;
  if d=orig then raise exception 'No Bingo patch for %',target;end if;
  execute d;
 end loop;
end$patch$;
commit;


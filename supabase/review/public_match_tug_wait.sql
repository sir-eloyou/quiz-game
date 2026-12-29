begin;
-- REVIEW ONLY: Public Find Match Tug of War and a 60-second ready lobby.
-- Do not change the 90-second unresolved duel search, question timers,
-- account/seat authorization, public quiz moderation, or existing records.
-- All changes are transactional and exact function drift fails closed.
alter table quest_private.matches drop constraint matches_mode_check;
alter table quest_private.matches add constraint matches_mode_check check(mode in ('classic','racing','tug'));

create function quest_private.public_tug_action(players jsonb, phase text) returns jsonb
language sql immutable set search_path=pg_catalog as $$
 select jsonb_build_object('kind','tug','sides',jsonb_agg(jsonb_build_object(
 'players',s.players,'hits',s.hits,'roundHits',case when phase='reveal' then s.round_hits else 0 end,'hero',s.hero) order by t.team))
 from generate_series(0,1) t(team)
 cross join lateral (
  select count(*) players,coalesce(sum(coalesce((v->>'hits')::int,0)),0) hits,
   coalesce(sum(coalesce((v->>'roundHits')::int,0)),0) round_hits,
   coalesce(jsonb_agg(v->>'hero' order by n)->>0,'fox') hero
  from jsonb_array_elements(players) with ordinality p(v,n)
  where v->>'team'=t.team::text
 ) s
$$;
revoke all on function quest_private.public_tug_action(jsonb,text) from public,anon,authenticated;

do $patch$
declare target regprocedure; original text; def text; changes jsonb; patch jsonb; old text; new text;
begin
 foreach target in array array['public.quest_match(text,jsonb)'::regprocedure,'public.quest_group(text,jsonb)'::regprocedure,'public.quest_watch(uuid)'::regprocedure,'public.quest_group_watch(uuid)'::regprocedure] loop
  original:=pg_get_functiondef(target);def:=original;
  if target='public.quest_match(text,jsonb)'::regprocedure then changes:=jsonb_build_array(jsonb_build_array($pat$kind not in ('classic','racing')$pat$,$pat$kind not in ('classic','racing','tug')$pat$),
jsonb_build_array($pat$seat int; player jsonb; q jsonb; a jsonb; pts int; ms int; duration int;$pat$,$pat$seat int; player jsonb; q jsonb; a jsonb; pts int; hit int; ms int; duration int;$pat$),
jsonb_build_array($pat$pts:=0;
     if public.desk_correct(q,a) then pts:=1000;$pat$,$pat$pts:=0;hit:=0;
     if public.desk_correct(q,a) then pts:=1000;hit:=1;$pat$),
jsonb_build_array($pat$m.answers:=m.answers||jsonb_build_object(seat::text,pts);$pat$,$pat$m.answers:=m.answers||jsonb_build_object(seat::text,pts);
     if m.mode='tug' then m.answers:=m.answers||jsonb_build_object('h'||seat::text,hit); end if;$pat$),
jsonb_build_array($pat$m.round_no:=m.round_no+1; m.answers:='{}';$pat$,$pat$m.round_no:=m.round_no+1; m.answers:='{}';
     if m.mode='tug' then
       for i in 0..jsonb_array_length(m.players)-1 loop
         m.players:=jsonb_set(m.players,array[i::text,'roundHits'],'0'::jsonb);
       end loop;
     end if;$pat$),
jsonb_build_array($pat$m.players:=jsonb_set(m.players,array[i::text,'score'],to_jsonb((m.players->i->>'score')::int+coalesce((m.answers->>i::text)::int,0)));$pat$,$pat$m.players:=jsonb_set(m.players,array[i::text,'score'],to_jsonb((m.players->i->>'score')::int+coalesce((m.answers->>i::text)::int,0)));
       if m.mode='tug' then
         hit:=coalesce((m.answers->>('h'||i::text))::int,0);
         m.players:=jsonb_set(m.players,array[i::text,'hits'],to_jsonb(coalesce((m.players->i->>'hits')::int,0)+hit));
         m.players:=jsonb_set(m.players,array[i::text,'roundHits'],to_jsonb(hit));
       end if;$pat$),
jsonb_build_array($pat$ return output;
end$pat$,$pat$ if m.mode='tug' then output:=output||jsonb_build_object('action',quest_private.public_tug_action(m.players,m.phase)); end if;
 return output;
end$pat$),
jsonb_build_array($pat$m.phase:='ready'; m.deadline:=t+interval '25 seconds';$pat$,$pat$m.phase:='ready'; m.deadline:=t+interval '60 seconds';$pat$),
jsonb_build_array($pat$m.players:=m.players||jsonb_build_array(player);$pat$,$pat$if kind='tug' then player:=player||jsonb_build_object('team',1,'hits',0,'roundHits',0); end if;
     m.players:=m.players||jsonb_build_array(player);$pat$),
jsonb_build_array($pat$m.players:=jsonb_build_array(player);$pat$,$pat$m.players:=jsonb_build_array(case when kind='tug' then player||jsonb_build_object('team',0,'hits',0,'roundHits',0) else player end);$pat$));
  elsif target='public.quest_group(text,jsonb)'::regprocedure then changes:=jsonb_build_array(jsonb_build_array($pat$kind not in ('classic','racing')$pat$,$pat$kind not in ('classic','racing','tug')$pat$),
jsonb_build_array($pat$seat int; player jsonb; q jsonb; a jsonb; pts int; ms int; duration int;$pat$,$pat$seat int; player jsonb; q jsonb; a jsonb; pts int; hit int; ms int; duration int;$pat$),
jsonb_build_array($pat$pts:=0;
     if public.desk_correct(q,a) then pts:=1000;$pat$,$pat$pts:=0;hit:=0;
     if public.desk_correct(q,a) then pts:=1000;hit:=1;$pat$),
jsonb_build_array($pat$m.answers:=m.answers||jsonb_build_object(seat::text,pts);$pat$,$pat$m.answers:=m.answers||jsonb_build_object(seat::text,pts);
     if m.mode='tug' then m.answers:=m.answers||jsonb_build_object('h'||seat::text,hit); end if;$pat$),
jsonb_build_array($pat$m.round_no:=m.round_no+1; m.answers:='{}';$pat$,$pat$m.round_no:=m.round_no+1; m.answers:='{}';
     if m.mode='tug' then
       for i in 0..jsonb_array_length(m.players)-1 loop
         m.players:=jsonb_set(m.players,array[i::text,'roundHits'],'0'::jsonb);
       end loop;
     end if;$pat$),
jsonb_build_array($pat$m.players:=jsonb_set(m.players,array[i::text,'score'],to_jsonb((m.players->i->>'score')::int+coalesce((m.answers->>i::text)::int,0)));$pat$,$pat$m.players:=jsonb_set(m.players,array[i::text,'score'],to_jsonb((m.players->i->>'score')::int+coalesce((m.answers->>i::text)::int,0)));
       if m.mode='tug' then
         hit:=coalesce((m.answers->>('h'||i::text))::int,0);
         m.players:=jsonb_set(m.players,array[i::text,'hits'],to_jsonb(coalesce((m.players->i->>'hits')::int,0)+hit));
         m.players:=jsonb_set(m.players,array[i::text,'roundHits'],to_jsonb(hit));
       end if;$pat$),
jsonb_build_array($pat$ return output;
end$pat$,$pat$ if m.mode='tug' then output:=output||jsonb_build_object('action',quest_private.public_tug_action(m.players,m.phase)); end if;
 return output;
end$pat$),
jsonb_build_array($pat$m.round_no:=0;m.deadline:=t+interval '20 seconds';$pat$,$pat$m.round_no:=0;m.deadline:=t+interval '60 seconds';$pat$),
jsonb_build_array($pat$jsonb_array_length(m.players)=50 and not exists(select from jsonb_array_elements(m.players) p where p->>'ready'='false')$pat$,$pat$jsonb_array_length(m.players)>=2 and not exists(select from jsonb_array_elements(m.players) p where p->>'ready'='false')$pat$),
jsonb_build_array($pat$if jsonb_array_length(m.players)<2 then m.phase:='cancelled';$pat$,$pat$if m.mode='tug' then
     select coalesce(jsonb_agg(v||jsonb_build_object('team',(n-1)%2,'hits',0,'roundHits',0) order by n),'[]') into m.players
     from jsonb_array_elements(m.players) with ordinality p(v,n);
   end if;
   if jsonb_array_length(m.players)<2 then m.phase:='cancelled';$pat$),
jsonb_build_array($pat$(select count(*) from jsonb_object_keys(m.answers))=jsonb_array_length(m.players)$pat$,$pat$(select count(*) from jsonb_object_keys(m.answers) keys(k) where keys.k~'^[0-9]+=jsonb_array_length(m.players)$pat$));
  else changes:=jsonb_build_array(jsonb_build_array($pat$|| case when b.show_question and m.phase in ('open','reveal') then jsonb_build_object('prompt',left(e.questions->m.round_no->>'text',500)) else '{}'::jsonb end$pat$,$pat$|| case when b.show_question and m.phase in ('open','reveal') then jsonb_build_object('prompt',left(e.questions->m.round_no->>'text',500)) else '{}'::jsonb end
  || case when m.mode='tug' then jsonb_build_object('action',quest_private.public_tug_action(m.players,m.phase)) else '{}'::jsonb end$pat$));
  end if;
  for patch in select v from jsonb_array_elements(changes) p(v) loop
    old:=patch->>0;new:=patch->>1;
    if (length(def)-length(replace(def,old,'')))/length(old)<>1 then raise exception 'Unexpected function definition or ambiguous patch in %',target;end if;
    def:=replace(def,old,new);
  end loop;
  if def=original then raise exception 'No change for %',target;end if;
  execute def;
 end loop;
end $patch$;
-- Existing functions remain security-definer with their exact restricted
-- search_path, token validation, grants, expiry and owner checks.
commit;
)=jsonb_array_length(m.players)$pat$));
  else changes:=jsonb_build_array(jsonb_build_array($pat$|| case when b.show_question and m.phase in ('open','reveal') then jsonb_build_object('prompt',left(e.questions->m.round_no->>'text',500)) else '{}'::jsonb end$pat$,$pat$|| case when b.show_question and m.phase in ('open','reveal') then jsonb_build_object('prompt',left(e.questions->m.round_no->>'text',500)) else '{}'::jsonb end
  || case when m.mode='tug' then jsonb_build_object('action',quest_private.public_tug_action(m.players,m.phase)) else '{}'::jsonb end$pat$));
  end if;
  for patch in select v from jsonb_array_elements(changes) p(v) loop
    old:=patch->>0;new:=patch->>1;
    if (length(def)-length(replace(def,old,'')))/length(old)<>1 then raise exception 'Unexpected function definition or ambiguous patch in %',target;end if;
    def:=replace(def,old,new);
  end loop;
  if def=original then raise exception 'No change for %',target;end if;
  execute def;
 end loop;
end $patch$;
-- Existing functions remain security-definer with their exact restricted
-- search_path, token validation, grants, expiry and owner checks.
commit;

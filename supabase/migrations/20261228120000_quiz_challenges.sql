begin;
alter table public.desk_games add column challenge text not null default 'standard'
 check(challenge in ('standard','remix','survival','quest')),
 add column round_bonus text;
-- Extend the locked classroom transition without copying its auth or rewards paths.
do $patch$
declare
 src text:=pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
 needle text; replacement text;
begin
 for needle,replacement in select * from (values
 ($old$ if op='arena' then$old$,$new$
 if op='challenge' then
   if not host or g.phase<>'lobby' or racing or g.quiz->>'arena' is not null
      or coalesce(args->>'count','') not in ('0','1','2','3') then raise exception 'Choose a Classic lobby challenge'; end if;
   if args->>'count'<>'0' and not exists(select from jsonb_array_elements(g.quiz->'questions') x where x->>'kind' not in ('Poll','Word cloud')) then raise exception 'Add a graded question first'; end if;
   update public.desk_games set challenge=(array['standard','remix','survival','quest'])[(args->>'count')::int+1] where code=g.code;
   return 'true';
 end if;
 if op in ('arena','racing') and host and g.phase='lobby' then
   update public.desk_games set challenge='standard' where code=g.code;
 end if;
 if op='arena' then$new$),
 ($old$if g.phase='open' then g.phase:='reveal';$old$,$new$
 if g.phase='open' then
   g.phase:='reveal';
   if g.challenge='survival' and g.quiz->'questions'->g.idx->>'kind' not in ('Poll','Word cloud') then
     select coalesce(jsonb_agg(p||jsonb_build_object('lives',
       case when p->'answers'->g.idx::text->>'correct'='true' then greatest(1,coalesce((p->>'lives')::int,3))
       when p->'powers'->>'shield'=g.idx::text then coalesce((p->>'lives')::int,3)
       else greatest(0,coalesce((p->>'lives')::int,3)-1) end) order by ord),'[]')
       into g.players from jsonb_array_elements(g.players) with ordinality t(p,ord);
   end if;
 $new$),
 ($old$update public.desk_games set idx=g.idx,phase=g.phase,started=g.started,players=g.players$old$,$new$
 if g.phase='open' and g.challenge<>'standard' then
   -- Draw once per round. Polls, refresh and reconnect never reroll the result.
   g.round_bonus:=case
     when g.quiz->'questions'->g.idx->>'kind' in ('Poll','Word cloud') then null
     when not exists(select from jsonb_array_elements(g.quiz->'questions') with ordinality t(x,n)
       where n>g.idx+1 and x->>'kind' not in ('Poll','Word cloud')) then 'final'
     when g.challenge='remix' and g.idx%3=0 then case when random()<0.5 then 'mystery50' else 'mystery100' end
     when g.challenge='remix' and g.idx%3=1 then 'double'
     when g.challenge='remix' then 'comeback' end;
 end if;
 update public.desk_games set round_bonus=g.round_bonus,idx=g.idx,phase=g.phase,started=g.started,players=g.players$new$),
 ($old$case when racing then p||jsonb_build_object('powers',$old$,$new$case when racing or g.challenge<>'standard' then p||jsonb_build_object('powers',$new$),
 ($old$if racing and me is not null then$old$,$new$if (racing or g.challenge<>'standard') and me is not null then$new$),
 ($old$if not racing or me is null$old$,$new$if (not racing and g.challenge='standard') or me is null$new$),
 ($old$if coalesce(args->>'power','') not in ('double','shield','hint')$old$,$new$
 if args->>'power'='freeze' and g.challenge<>'standard' and g.quiz->>'speed'='true' then
    me:=me||jsonb_build_object('freezeMs',elapsed);
 elsif coalesce(args->>'power','') not in ('double','shield','hint') then raise exception 'Invalid power';
 end if;
 if (args->>'power'='double' and g.round_bonus in ('double','final'))$new$),
 ($old$1.0-0.5*elapsed/duration$old$,$new$1.0-0.5*(case when active_power='freeze' then (me->>'freezeMs')::bigint else elapsed end)/duration$new$),
 ($old$if active_power='double' then pts:=pts*2; end if;$old$,$new$
 if active_power='double' or g.round_bonus in ('double','final') then pts:=pts*2; end if;
 if g.round_bonus='comeback' and exists(select from jsonb_array_elements(g.players) r where (r->>'previous')::int>(me->>'previous')::int) then pts:=pts+250; end if;
 pts:=pts+case g.round_bonus when 'mystery50' then 50 when 'mystery100' then 100 else 0 end;
 if g.challenge='survival' and me->>'lives'='0' then pts:=0; end if;
 $new$),
 ($old$'hits',case when g.quiz->>'arena' in ('boss','tug') then$old$,$new$
 'lives',case when g.challenge='survival' then coalesce((p->>'lives')::int,3) end,
 'hits',case when g.challenge='quest' or g.quiz->>'arena' in ('boss','tug') then$new$),
 ($old$'gradedTotal',case when g.quiz->>'arena' in ('boss','tug') then$old$,$new$
 'challenge',g.challenge,'roundBonus',g.round_bonus,'speedScoring',coalesce((g.quiz->>'speed')::boolean,false),
 'gradedTotal',case when g.challenge='quest' or g.quiz->>'arena' in ('boss','tug') then$new$)
 ) as edits(old_text,new_text)
 loop
   if array_length(string_to_array(src,needle),1) is distinct from 2 then raise exception 'Unexpected classroom definition at %',needle; end if;
   src:=replace(src,needle,replacement);
 end loop;
 execute src;
end $patch$;
commit;

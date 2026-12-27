begin;
-- Keep all transitions inside the existing locked, authenticated classroom RPC.
alter table public.desk_games add column presentation text check(presentation in ('quick','show','learn'));
do $patch$
declare
 src text:=pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
 needle text; replacement text;
begin
 for needle,replacement in select * from (values
 ($old$ if op='auto_settings' then$old$,$new$
 if op='presentation' then
   if not host or g.phase<>'lobby' or coalesce(args->>'count','') not in ('1','2','3') then
     raise exception 'Only the lobby host can set presentation';
   end if;
   update public.desk_games set presentation=(array['quick','show','learn'])[(args->>'count')::int] where code=g.code;
   return 'true';
 end if;
 if op='signal' then
   if me is null or g.phase<>'lobby' or coalesce(args->>'count','') not in ('1','2','3') then
     raise exception 'Join the lobby to react';
   end if;
   update public.desk_games set players=jsonb_set(players,array[pos::text,'signal'],to_jsonb((args->>'count')::int)) where code=g.code;
   return 'true';
 end if;
 if op='auto_settings' then$new$),
 ($old$g.started:=clock_timestamp()+case when g.idx=0 and args->>'countdown'='true' then interval '3 seconds' else interval '0 seconds' end;$old$,$new$
     -- Older clients that omit presentation keep their existing clock.
     if g.idx=0 and g.presentation is null and args->>'presentation'='show' then
       g.presentation:='show';
       update public.desk_games set presentation='show' where code=g.code;
     end if;
     g.started:=clock_timestamp()
       + case when g.idx=0 and args->>'countdown'='true' and g.presentation is distinct from 'quick' then interval '3 seconds' else interval '0 seconds' end
       + case g.presentation when 'show' then interval '3 seconds' when 'learn' then interval '5 seconds' else interval '0 seconds' end;
 $new$),
 ($old$'previous',p->'previous','answered'$old$,$new$
   'signal',case when g.phase='lobby' then p->'signal' end,
   'rounds',case when host and g.phase='finished' then
     (select jsonb_object_agg(ans.key,jsonb_build_array(ans.value->'correct',ans.value->'ms',ans.value->'points'))
       from jsonb_each(p->'answers') ans where ans.value->>'correct' is not null) end,
   'previous',p->'previous','answered'$new$),
 ($old$'q',case when elapsed<0 then null else safe end$old$,$new$
 'presentation',coalesce(g.presentation,case when g.phase='lobby' then 'show' end),
 'gradedRounds',case when host and g.phase='finished' then
    (select coalesce(jsonb_agg(ord-1 order by ord),'[]') from jsonb_array_elements(g.quiz->'questions') with ordinality t(question,ord)
      where question->>'kind' not in ('Poll','Word cloud') and question->>'skipped' is distinct from 'true') end,
 'preview',case when g.phase='open' and elapsed<0 and -elapsed<=case g.presentation when 'learn' then 5000 when 'show' then 3000 else 0 end then q->>'text' end,
 'q',case when elapsed<0 then null else safe end$new$)
 ) as edits(old_text,new_text)
 loop
   if array_length(string_to_array(src,needle),1) is distinct from 2 then raise exception 'Unexpected classroom definition at %',needle; end if;
   src:=replace(src,needle,replacement);
 end loop;
 execute src;
end $patch$;
commit;

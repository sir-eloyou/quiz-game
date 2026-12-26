begin;
-- Keep the existing locked host, team assignment and scoring paths intact.
do $patch$
declare
 src text:=pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
 needle text; replacement text;
begin
 for needle,replacement in select * from (values
 ($old$(args->'quiz')-'teamCount'-'racing'$old$,$new$(args->'quiz')-'teamCount'-'racing'-'arena'$new$),
 ($old$if op='racing' then$old$,$new$
 if op='arena' then
   if not host or g.phase<>'lobby' or coalesce(args->>'count','') not in ('2','3') then
     raise exception 'Only the lobby host can choose an arena';
   end if;
   if not exists(select from jsonb_array_elements(g.quiz->'questions') qn where qn->>'kind' not in ('Poll','Word cloud')) then
     raise exception 'Add a graded question to play this mode';
   end if;
   update public.desk_games set quiz=quiz||jsonb_build_object('racing',false,'arena',
      case when args->>'count'='2' then 'boss' else 'tug' end) where code=g.code;
   args:=args||jsonb_build_object('count',case when args->>'count'='2' then 0 else 2 end);
   op:='teams';
 elsif op='teams' and g.quiz->>'arena' in ('boss','tug') then
   raise exception 'Switch play style before changing teams';
 end if;
 if op='racing' then$new$),
 ($old$jsonb_set(quiz,'{racing}'$old$,$new$jsonb_set(quiz-'arena','{racing}'$new$),
 ($old$'previous',p->'previous','answered'$old$,$new$'hits',case when g.quiz->>'arena' in ('boss','tug') then
   (select count(*) from jsonb_each(p->'answers') ans where ans.value->>'correct'='true'
    and (g.phase<>'open' or ans.key<>g.idx::text)) end,
   'previous',p->'previous','answered'$new$),
 ($old$return jsonb_build_object('racing',racing$old$,$new$return jsonb_build_object('arena',g.quiz->>'arena',
 'gradedTotal',case when g.quiz->>'arena' in ('boss','tug') then
   (select count(*) from jsonb_array_elements(g.quiz->'questions') qn
    where qn->>'kind' not in ('Poll','Word cloud') and qn->>'skipped' is distinct from 'true') end,
 'racing',racing$new$)
 ) as edits(old_text,new_text)
 loop
   if array_length(string_to_array(src,needle),1) is distinct from 2 then raise exception 'Unexpected classroom definition at %',needle; end if;
   src:=replace(src,needle,replacement);
 end loop;
 execute src;
end $patch$;
commit;

-- Roll back web client first, wait for open sessions before restoring legacy state contract.
begin;
set local lock_timeout='5s';
do $patch$
declare src text; needle text; replacement text; expected int;
begin
 src:=pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
 for needle,replacement,expected in select * from (values
 ($old$return classroom_private.lobby_snapshot_v1(jsonb_build_object('arena',g.quiz->>'arena',$old$,$new$return jsonb_build_object('arena',g.quiz->>'arena',$new$,1),
 ($old$'extraTimeUsed',coalesce(g.extra_time_idx=g.idx,false)) else '{}'::jsonb end,args->'lobbySnapshot');$old$,$new$'extraTimeUsed',coalesce(g.extra_time_idx=g.idx,false)) else '{}'::jsonb end;$new$,1)
 ) edits(old_text,new_text,count_expected) loop
  if array_length(string_to_array(src,needle),1) is distinct from expected+1 then raise exception 'Unexpected lobby snapshot engine anchor';end if;
  src:=replace(src,needle,replacement);
 end loop;
 execute src;
 -- Linked calls retain all original identity, roster, PIN-version and current
 -- binding checks. Only the state action may pass the negotiation object.
 src:=pg_get_functiondef('student_identity_private.linked_room_request(text,jsonb)'::regprocedure);
 for needle,replacement,expected in select * from (values
 ($old$(op='state' and (args-'code'-'linkId'-'lobbySnapshot')<>'{}'::jsonb)$old$,$new$(op='state' and (args-'code'-'linkId')<>'{}'::jsonb)$new$,1),
 ($old$if op='state' and args?'lobbySnapshot' then engine_args:=engine_args||jsonb_build_object('lobbySnapshot',args->'lobbySnapshot');
 elsif op='answer' then engine_args:=engine_args||$old$,$new$if op='answer' then engine_args:=engine_args||$new$,1)
 ) edits(old_text,new_text,count_expected) loop
  if array_length(string_to_array(src,needle),1) is distinct from expected+1 then raise exception 'Unexpected linked lobby snapshot anchor';end if;
  src:=replace(src,needle,replacement);
 end loop;
 execute src;
end $patch$;
drop function classroom_private.lobby_snapshot_v1(jsonb,jsonb);
commit;

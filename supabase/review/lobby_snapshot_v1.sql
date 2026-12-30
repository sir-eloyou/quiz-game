-- REVIEW ONLY. Existing authenticated room state is authoritative; this helper
-- receives already-sanitized state and cannot be invoked by browser roles.
begin;
set local lock_timeout='5s';
create function classroom_private.lobby_snapshot_v1(snapshot jsonb, known jsonb)
returns jsonb language plpgsql immutable set search_path=pg_catalog,pg_temp as $$
declare tag text; board_tag text; board jsonb; columns text[]; packed jsonb; result jsonb;
begin
  if snapshot->>'phase' is distinct from 'lobby' or snapshot->>'host' is distinct from 'false'
     or jsonb_typeof(snapshot->'board') is distinct from 'array' then return snapshot; end if;
  board:=snapshot->'board';
  tag:=encode(extensions.digest(snapshot::text,'sha256'),'hex');
  board_tag:=encode(extensions.digest(board::text,'sha256'),'hex');
  result:=snapshot||jsonb_build_object('lobbyVersion',tag,'lobbyBoardVersion',board_tag);
  -- Only clients that obtained a full versioned snapshot can negotiate v1.
  if jsonb_typeof(known) is distinct from 'object' or coalesce(known->>'version','') !~ '^[a-f0-9]{64}$'
     or coalesce(known->>'boardVersion','') !~ '^[a-f0-9]{64}$' then return result; end if;
  if known->>'version'=tag and known->>'boardVersion'=board_tag then
    return jsonb_build_object('phase','lobby','lobbyUnchanged',true,'lobbyVersion',tag,'lobbyBoardVersion',board_tag);
  end if;
  if known->>'boardVersion'=board_tag then
    return (result-'board')||jsonb_build_object('lobbyBoardUnchanged',true);
  end if;
  -- Lossless column dictionary: repeated keys appear once; nulls and order
  -- retained. An unfamiliar, non-uniform shape falls back to a full board.
  if jsonb_array_length(board)>=20 then
    select array_agg(k order by k) into columns from jsonb_object_keys(board->0) k;
    if not exists(select from jsonb_array_elements(board) row
      where (select array_agg(k order by k) from jsonb_object_keys(row) k) is distinct from columns) then
      select jsonb_agg((select jsonb_agg(r.row->k order by pos) from unnest(columns) with ordinality c(k,pos)) order by r.pos)
        into packed from jsonb_array_elements(board) with ordinality r(row,pos);
      if length(packed::text)+length(to_jsonb(columns)::text)+64<length(board::text) then
        return (result-'board')||jsonb_build_object('lobbyBoardColumns',columns,'lobbyBoardRows',packed);
      end if;
    end if;
  end if;
  return result;
end $$;
revoke all on function classroom_private.lobby_snapshot_v1(jsonb,jsonb) from public,anon,authenticated;
do $patch$
declare src text; needle text; replacement text; expected int;
begin
 src:=pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure);
 for needle,replacement,expected in select * from (values
 ($old$return jsonb_build_object('arena',g.quiz->>'arena',$old$,$new$return classroom_private.lobby_snapshot_v1(jsonb_build_object('arena',g.quiz->>'arena',$new$,1),
 ($old$'extraTimeUsed',coalesce(g.extra_time_idx=g.idx,false)) else '{}'::jsonb end;$old$,$new$'extraTimeUsed',coalesce(g.extra_time_idx=g.idx,false)) else '{}'::jsonb end,args->'lobbySnapshot');$new$,1)
 ) edits(old_text,new_text,count_expected) loop
  if array_length(string_to_array(src,needle),1) is distinct from expected+1 then raise exception 'Unexpected lobby snapshot engine anchor';end if;
  src:=replace(src,needle,replacement);
 end loop;
 execute src;
 -- Linked calls retain all original identity, roster, PIN-version and current
 -- binding checks. Only the state action may pass the negotiation object.
 src:=pg_get_functiondef('student_identity_private.linked_room_request(text,jsonb)'::regprocedure);
 for needle,replacement,expected in select * from (values
 ($old$(op='state' and (args-'code'-'linkId')<>'{}'::jsonb)$old$,$new$(op='state' and (args-'code'-'linkId'-'lobbySnapshot')<>'{}'::jsonb)$new$,1),
 ($old$if op='answer' then engine_args:=engine_args||$old$,$new$if op='state' and args?'lobbySnapshot' then engine_args:=engine_args||jsonb_build_object('lobbySnapshot',args->'lobbySnapshot');
 elsif op='answer' then engine_args:=engine_args||$new$,1)
 ) edits(old_text,new_text,count_expected) loop
  if array_length(string_to_array(src,needle),1) is distinct from expected+1 then raise exception 'Unexpected linked lobby snapshot anchor';end if;
  src:=replace(src,needle,replacement);
 end loop;
 execute src;
end $patch$;
commit;

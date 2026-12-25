begin;
-- A room identifies the teacher and class. Check current enrollment and the
-- current PIN even for finished rooms. Share the join endpoint's retry limit.
create function classroom_private.student_progress(args jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog,pg_temp as $$
declare
  cred public.desk_pins;
  sid text:=trim(args->>'student');
  denied constant jsonb:='{"error":"Check your room code, student ID and PIN or try again later."}';
  class_name text;
  history jsonb;
begin
  select d.* into cred from public.desk_games g
    join public.desk_pins d on d.owner=g.owner and d.class_id::text=g.roster->>'id'
    where g.code=args->>'code' and d.student=sid
    for update of d;
  if not found or cred.retry>clock_timestamp() then return denied; end if;
  select data->>'name' into class_name from public.desk_docs
    where owner=cred.owner and id=cred.class_id and kind='class'
      and exists(select from jsonb_array_elements(data->'students') s where s->>'id'=sid);
  if not found then return denied; end if;
  if coalesce(args->>'pin','') !~ '^[0-9]{6,12}$'
    or extensions.crypt(args->>'pin',cred.hash) is distinct from cred.hash then
    update public.desk_pins set failures=(failures+1)%5,
      retry=case when failures>=4 then now()+interval '5 minutes' end
      where owner=cred.owner and class_id=cred.class_id and student=sid;
    return denied;
  end if;
  update public.desk_pins set failures=0,retry=null
    where owner=cred.owner and class_id=cred.class_id and student=sid;

  select coalesce(jsonb_agg(jsonb_build_object(
    'date',g.created,'title',g.quiz->>'title','subject',coalesce(g.quiz->>'subject',''),
    'score',(p->>'score')::int,
    'rank',1+(select count(*) from jsonb_array_elements(g.players) other
              where (other->>'score')::int>(p->>'score')::int),
    'total',(select count(*) from jsonb_array_elements(g.quiz->'questions') q
             where q->>'kind' not in ('Poll','Word cloud') and q->>'skipped' is distinct from 'true'),
    'correct',(select count(*) from jsonb_each(p->'answers') a where a.value->>'correct'='true'),
    'streak',(select coalesce(max((a.value->>'streak')::int),0) from jsonb_each(p->'answers') a)
  ) order by g.created desc,g.code),'[]'::jsonb) into history
  from public.desk_games g cross join lateral jsonb_array_elements(g.players) p
  where g.owner=cred.owner and g.roster->>'id'=cred.class_id::text
    and g.phase='finished' and not g.archived and p->>'student'=sid;
  return jsonb_build_object('className',class_name,'history',history,'xp',cred.xp,
    'coins',cred.coins,'unlocked',cred.unlocked,'look',cred.equipped);
end $$;
revoke all on function classroom_private.student_progress(jsonb) from public;
grant execute on function classroom_private.student_progress(jsonb) to anon,authenticated;
create or replace function public.classroom(op text,args jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select case when op='progress' then classroom_private.student_progress(args)
    else classroom_private.run(op,args) end;
$$;
commit;

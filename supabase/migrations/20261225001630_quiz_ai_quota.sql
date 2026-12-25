begin;
-- Keep usage counters only. No lesson text or generated answers are stored.
create table classroom_private.quiz_ai_usage(
 owner uuid primary key references auth.users(id) on delete cascade,
 day date not null, requests integer not null
);
revoke all on classroom_private.quiz_ai_usage from public,anon,authenticated;
create function classroom_private.reserve_quiz_generation() returns boolean
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 teacher uuid:=auth.uid();
 today date:=(now() at time zone 'UTC')::date;
begin
 if teacher is null then return false; end if;
 insert into classroom_private.quiz_ai_usage as u(owner,day,requests) values(teacher,today,1)
 on conflict(owner) do update set day=today,requests=case when u.day=today then u.requests+1 else 1 end
 where u.day<>today or u.requests<20;
 return found;
end $$;
revoke all on function classroom_private.reserve_quiz_generation() from public,anon;
grant execute on function classroom_private.reserve_quiz_generation() to authenticated;
create function public.reserve_quiz_generation() returns boolean
language sql security invoker set search_path='' as $$
 select classroom_private.reserve_quiz_generation();
$$;
revoke all on function public.reserve_quiz_generation() from public,anon;
grant execute on function public.reserve_quiz_generation() to authenticated;
commit;

-- Compute expensive PIN checks before the room lock. Under both locks,
-- reuse a result only for the exact same owner, roster and credential.
begin;
do $patch$
declare
  target regprocedure := 'classroom_private.run(text,jsonb)'::regprocedure;
  src text := pg_get_functiondef(target);
  anchor text := $a$ if op='state' then
   select * into g from public.desk_games where code=args->>'code';$a$;
  check_pin text := $a$extensions.crypt(coalesce(args->>'pin',''),credential.hash) is distinct from credential.hash$a$;
begin
  if (select md5(prosrc) from pg_proc where oid=target) <> '41d743f0f854cb44d0fa25e59bce9965'
     or strpos(src,anchor)=0 or strpos(src,check_pin)=0 then
    raise exception 'Unexpected classroom implementation';
  end if;
  src := replace(src,' team_count int;', ' checked public.desk_pins; mismatch boolean; team_count int;');
  src := replace(src,anchor,$body$ if op='join' then
   select p.* into checked from public.desk_games d
     join public.desk_pins p on p.owner=d.owner and p.class_id=(d.roster->>'id')::uuid and p.student=sid
     where d.code=args->>'code' and not d.guest_room and d.phase<>'finished'
       and (p.retry is null or p.retry<=clock_timestamp());
   if found then
     mismatch:=extensions.crypt(coalesce(args->>'pin',''),checked.hash) is distinct from checked.hash;
   end if;
 end if;
$body$||anchor);
  src := replace(src,check_pin,$body$(case when mismatch is not null and checked.owner=credential.owner
       and checked.class_id=credential.class_id and checked.student=credential.student
       and checked.hash=credential.hash then mismatch else $body$||check_pin||' end)');
  execute src;
end
$patch$;
commit;

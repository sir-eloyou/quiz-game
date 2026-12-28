begin;
-- Independent, opt-in links. Each seat can revoke its own link.
create table quest_private.broadcasts (
 match_id uuid references quest_private.matches(id) on delete cascade,
 seat smallint check (seat in (0,1)),
 ticket uuid unique not null default gen_random_uuid(),
 primary key (match_id,seat)
);
alter table quest_private.broadcasts enable row level security;
revoke all on quest_private.broadcasts from public,anon,authenticated;

create function public.quest_tv_link(player_token uuid, enabled boolean)
returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 m quest_private.matches;
 pos smallint;
 result uuid;
begin
 select * into m from quest_private.matches
 where first_key=player_token or second_key=player_token for update;
 if not found then return null; end if;
 pos:=case when m.first_key=player_token then 0 else 1 end;
 if (case when pos=0 then m.first_user else m.second_user end) is distinct from auth.uid()
 then return null; end if;
 if enabled is not true then
   delete from quest_private.broadcasts where match_id=m.id and seat=pos;
   return null;
 end if;
 if m.expires<=now() or m.phase in ('cancelled','finished') or not exists (
   select from quest_private.editions e join public.desk_docs d on d.id=e.quiz_id and d.owner=e.owner
   where e.code=m.edition and e.access='public' and (e.expires is null or e.expires>now())
   and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
 ) then return null; end if;
 insert into quest_private.broadcasts(match_id,seat) values(m.id,pos) on conflict do nothing;
 select ticket into result from quest_private.broadcasts where match_id=m.id and seat=pos;
 return result;
end $$;

-- Never invoke the player state machine from a spectator request.
create function public.quest_watch(ticket_id uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select jsonb_build_object(
  'title',e.title,'mode',m.mode,'phase',m.phase,'round',m.round_no+1,
  'total',jsonb_array_length(e.questions),
  'left',greatest(0,round(extract(epoch from (m.deadline-now()))*1000)),
  'players',(select jsonb_agg(jsonb_build_object('name',p->>'name','hero',p->>'hero','score',(p->>'score')::int) order by n)
             from jsonb_array_elements(m.players) with ordinality as seats(p,n)))
 from quest_private.broadcasts b join quest_private.matches m on m.id=b.match_id
 join quest_private.editions e on e.code=m.edition
 join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where b.ticket=ticket_id and m.expires>now() and m.phase<>'cancelled'
 and (m.phase not in ('waiting','ready') or m.deadline>now())
 and e.access='public' and (e.expires is null or e.expires>now())
 and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
$$;
revoke all on function public.quest_watch(uuid),public.quest_tv_link(uuid,boolean) from public;
grant execute on function public.quest_watch(uuid),public.quest_tv_link(uuid,boolean) to anon,authenticated;
commit;

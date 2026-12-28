begin;
alter table quest_private.broadcasts add column show_question boolean not null default false;
create function public.quest_tv_link_display(player_token uuid, enabled boolean, display_question boolean) returns uuid
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result uuid;
begin
 result:=public.quest_tv_link(player_token,enabled);
 if result is not null then
  update quest_private.broadcasts set show_question=display_question is true where ticket=result;
 end if;
 return result;
end $$;
revoke all on function public.quest_tv_link_display(uuid,boolean,boolean) from public;
grant execute on function public.quest_tv_link_display(uuid,boolean,boolean) to anon,authenticated;
create or replace function public.quest_watch(ticket_id uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select jsonb_build_object(
  'title',e.title,'mode',m.mode,'phase',m.phase,'round',m.round_no+1,
  'total',jsonb_array_length(e.questions),
  'left',greatest(0,round(extract(epoch from (m.deadline-now()))*1000)),
  'players',(select jsonb_agg(jsonb_build_object('name',p->>'name','hero',p->>'hero','score',(p->>'score')::int) order by n)
             from jsonb_array_elements(m.players) with ordinality as seats(p,n)))
 || case when b.show_question and m.phase in ('open','reveal') then jsonb_build_object('prompt',left(e.questions->m.round_no->>'text',500)) else '{}'::jsonb end
 from quest_private.broadcasts b join quest_private.matches m on m.id=b.match_id
 join quest_private.editions e on e.code=m.edition
 join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where b.ticket=ticket_id and m.expires>now() and m.phase<>'cancelled'
 and (m.phase not in ('waiting','ready') or m.deadline>now())
 and e.access='public' and (e.expires is null or e.expires>now())
 and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
$$;
alter table quest_private.seats add column show_question boolean not null default false;
create function public.quest_group_link_display(player_token uuid, enabled boolean, display_question boolean) returns uuid
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result uuid;
begin
 result:=public.quest_group_link(player_token,enabled);
 if result is not null then
  update quest_private.seats set show_question=display_question is true where ticket=result;
 end if;
 return result;
end $$;
revoke all on function public.quest_group_link_display(uuid,boolean,boolean) from public;
grant execute on function public.quest_group_link_display(uuid,boolean,boolean) to anon,authenticated;
create or replace function public.quest_group_watch(ticket_id uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select jsonb_build_object(
  'title',e.title,'mode',m.mode,'phase',m.phase,'round',m.round_no+1,
  'total',jsonb_array_length(e.questions),
  'left',greatest(0,round(extract(epoch from (m.deadline-now()))*1000)),
  'players',(select jsonb_agg(jsonb_build_object('name',p->>'name','hero',p->>'hero','ready',p->'ready','score',(p->>'score')::int) order by n)
             from jsonb_array_elements(m.players) with ordinality as seats(p,n)))
 || case when b.show_question and m.phase in ('open','reveal') then jsonb_build_object('prompt',left(e.questions->m.round_no->>'text',500)) else '{}'::jsonb end
 from quest_private.seats b join quest_private.lobbies m on m.id=b.lobby
 join quest_private.editions e on e.code=m.edition
 join public.desk_docs d on d.owner=e.owner and d.id=e.quiz_id
 where b.ticket=ticket_id and exists(select from jsonb_array_elements(m.players) p where p->>'token'=b.token::text) and m.expires>now() and m.phase<>'cancelled'
 -- A player poll advances the lobby. Keep TV connected across that poll boundary.
 and (m.phase<>'ready' or m.deadline+interval '30 seconds'>now())
 and e.access='public' and (e.expires is null or e.expires>now())
 and d.kind='quiz' and not coalesce((d.data->>'archived')::boolean,false)
$$;
commit;

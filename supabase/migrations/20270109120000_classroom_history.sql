-- Rollback after reverting the frontend: drop function public.quest_history(boolean,text,text,timestamptz,text);
begin;
create function public.quest_history(
  archived_only boolean, search_text text default '', status_filter text default '',
  before_time timestamptz default null, before_code text default null
) returns jsonb language sql stable security invoker set search_path='' as $$
  with page as materialized (
    select g.code,g.created,g.phase,g.quiz,g.roster,g.players,g.guest_room
    from public.desk_games g
    where g.owner=(select auth.uid()) and g.archived=archived_only
      and (before_time is null or (g.created,g.code)<(before_time,before_code))
      and (status_filter='' or (status_filter='finished' and g.phase='finished')
        or (status_filter='active' and g.phase<>'finished'))
      and (search_text='' or strpos(lower(concat_ws(' ',g.quiz->>'title',g.quiz->>'subject',g.roster->>'name',g.code)),lower(search_text))>0)
    order by g.created desc,g.code desc limit 26
  ), summaries as (
    select g.created,g.code,jsonb_build_object(
      'code',g.code,'created',g.created,'phase',g.phase,'guest_room',g.guest_room,
      'title',g.quiz->>'title','subject',g.quiz->>'subject','className',g.roster->>'name',
      'racing',g.quiz->'racing','teamCount',g.quiz->'teamCount',
      'questions',jsonb_array_length(g.quiz->'questions'),
      'enrolled',coalesce(jsonb_array_length(g.roster->'students'),0),
      'count',jsonb_array_length(g.players),'total',stats.total,'correct',stats.correct
    ) as item
    from (select * from page order by created desc,code desc limit 25) g
    cross join lateral (
      select count(*) total,count(*) filter(where p->'answers'->((i-1)::text)->'correct'='true'::jsonb) correct
      from jsonb_array_elements(g.quiz->'questions') with ordinality as questions(q,i)
      cross join jsonb_array_elements(g.players) as players(p)
      where g.phase='finished' and q->>'kind' not in ('Poll','Word cloud')
        and (q->'skipped') is distinct from 'true'::jsonb
    ) stats
  )
  select jsonb_build_object('more',(select count(*)>25 from page),
    'rows',coalesce(jsonb_agg(item order by created desc,code desc),'[]'::jsonb)) from summaries;
$$;
revoke all on function public.quest_history(boolean,text,text,timestamptz,text) from public,anon;
grant execute on function public.quest_history(boolean,text,text,timestamptz,text) to authenticated;
commit;

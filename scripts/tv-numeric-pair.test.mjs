import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
import {pgcrypto} from "@electric-sql/pglite/contrib/pgcrypto";
test("numeric TV locators respect the existing spectator capability, expiry and limits",async()=>{
 const db=new PGlite({extensions:{pgcrypto}});
 const val=async(sql,args=[]) => (await db.query(sql,args)).rows[0].v;
 try{
  await db.exec(`create schema extensions; create extension pgcrypto with schema extensions;
    create schema quest_private; create role anon; create role authenticated;
    create table quest_private.allowed(kind text,ticket uuid,primary key(kind,ticket));
    create function public.room_watch(t uuid) returns jsonb language sql stable as $$select '{}'::jsonb from quest_private.allowed where kind='room' and ticket=t$$;
    create function public.quest_watch(t uuid) returns jsonb language sql stable as $$select '{}'::jsonb from quest_private.allowed where kind='match' and ticket=t$$;
    create function public.quest_group_watch(t uuid) returns jsonb language sql stable as $$select '{}'::jsonb from quest_private.allowed where kind='group' and ticket=t$$;
    create table quest_private.short_code_limits(bucket text primary key,until_at timestamptz not null,hits int not null);
    create function quest_private.take_short_limit(p_bucket text,p_max int,p_now timestamptz) returns boolean
    language plpgsql as $$declare n int; begin
     insert into quest_private.short_code_limits as l values(p_bucket,p_now+interval '1 minute',1)
     on conflict(bucket) do update set hits=case when l.until_at<=p_now then 1 else l.hits+1 end,
      until_at=case when l.until_at<=p_now then p_now+interval '1 minute' else l.until_at end returning hits into n;
     return n<=p_max; end $$;`);
  await db.exec(readFileSync("supabase/review/tv_numeric_pairing.sql","utf8"));
  const ticket="123e4567-e89b-12d3-a456-426614174000";
  await db.query("insert into quest_private.allowed values('room',$1)",[ticket]);
  await db.exec("set role anon");
  const code=await val("select public.cq_tv_pair_issue('room',$1) v",[ticket]);
  assert.match(code,/^\d{6}$/);
  assert.equal(await val("select public.cq_tv_pair_issue('room',$1) v",[ticket]),code);
  assert.equal(await val("select public.cq_tv_pair_issue('group',$1) v",[ticket]),null);
  assert.deepEqual(await val("select public.cq_tv_pair_resolve($1) v",[code]),{kind:"room",ticket});
  assert.equal(await val("select public.cq_tv_pair_resolve('bad') v"),null);
  await assert.rejects(db.query("select * from quest_private.tv_pairs"));
  await db.exec("reset role; delete from quest_private.allowed; set role anon");
  assert.equal(await val("select public.cq_tv_pair_resolve($1) v",[code]),null);
  await db.exec("reset role");
  await db.query("insert into quest_private.allowed values('room',$1)",[ticket]);
  await db.exec("update quest_private.tv_pairs set expires=now()-interval '1 second'; set role anon");
  assert.equal(await val("select public.cq_tv_pair_resolve($1) v",[code]),null);
  for(let i=0;i<15;i++) await val("select public.cq_tv_pair_resolve('000000') v");
  await db.exec("reset role; delete from quest_private.short_code_limits");
  assert.equal(await val("select public.cq_tv_pair_resolve($1) v",[code]),null);
 }finally{await db.close()}
});

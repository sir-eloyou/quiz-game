import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {Client}=require(process.env.LOCAL_PG_MODULE||"pg");
const conn={host:"127.0.0.1",port:55437,user:"postgres",database:"postgres"};
const db=new Client(conn);await db.connect();
const q=(sql,args=[])=>db.query(sql,args);
const sql=p=>readFileSync(p,"utf8");
let checks=0;
function ok(v,msg){assert.ok(v,msg);checks++;console.log("PASS",msg);}
const split=(p,marker)=>sql(p).split(marker)[0]+"\ncommit;";
const prefix="supabase/migrations/";
const review="supabase/review/";
const ids=Array.from({length:7},()=>randomUUID());
const sessions=ids.map(()=>randomUUID());
const [owner,a,b,c,d,e,f]=ids;
const seat=(u)=>ids.indexOf(u);
const earned="earned";
const users=[a,b];
const now=()=>new Date();
const days=(n)=>new Date(Date.now()-n*86400000);
async function source(access="public",sourceId=randomUUID(),creator=owner,qs=5){
 const edition=randomUUID();
 await q("insert into public.desk_docs(owner,id,kind,data) values($1,$2,'quiz','{}') on conflict do nothing",[creator,sourceId]);
 await q("insert into quest_private.editions(code,owner,quiz_id,title,questions,access,guests) values($1,$2,$3,'Quiz', $4,$5,true)",[edition,creator,sourceId,JSON.stringify(Array.from({length:qs},()=>({kind:"Multiple choice"}))),access]);
 return {edition,sourceId,creator};
}
async function prepare(src,kind="duel",roster=users,answers=5,correct=5){
 const m=randomUUID(),tokens=roster.map(()=>randomUUID());
 if(kind==="duel"){
  await q("insert into quest_private.matches(id,edition,mode,first_key,second_key,first_user,second_user,players,phase,deadline,expires) values($1,$2,'classic',$3,$4,$5,$6,'[]','finished',now(),now()+interval '1 hour')",[m,src.edition,tokens[0],tokens[1],roster[0],roster[1]]);
 }else{
  await q("insert into quest_private.lobbies values($1,$2,'classic','finished',now(),now()+interval '1 hour',$3,'{}',5)",[m,src.edition,JSON.stringify(tokens.map(token=>({token,score:1800})))]);
  for(let i=0;i<tokens.length;i++)await q("insert into quest_private.seats(token,lobby,member) values($1,$2,$3)",[tokens[i],m,roster[i]]);
 }
 for(let i=0;i<roster.length;i++)if(roster[i])for(let j=0;j<answers;j++)
 await q("insert into quest_rewards_private.rounds(match_kind,match_id,edition,seat,round_no,user_id,session_id,correct) values($1,$2,$3,$4,$5,$6,$7,$8)",[kind,m,src.edition,i,j,roster[i],sessions[seat(roster[i])],j<correct]);
 return {m,kind};
}
async function settle(m,client=db){await client.query("select quest_rewards_private.settle($1,$2)",[m.kind,m.m]);}
async function outcome(m,u=a){return (await q("select status from quest_rewards_private.results where match_kind=$1 and match_id=$2 and user_id=$3",[m.kind,m.m,u])).rows[0]?.status;}
async function old(src,u,when){await q("insert into quest_rewards_private.results values('duel',$1,$2,$3,'earned',20,5,$4,($4::timestamptz at time zone 'Asia/Manila')::date)",[randomUUID(),src.edition,u,when]);}
async function wallet(u){return (await q("select xp,coins from quest_rewards_private.wallets where user_id=$1",[u])).rows[0];}
async function claim(src,u=a){return (await q("select earned_count,last_earned_at from quest_rewards_private.quiz_awards where user_id=$1 and source_owner=$2 and source_quiz=$3",[u,src.creator,src.sourceId])).rows[0];}
async function setClaimAge(src,n,offset=0){await q("update quest_rewards_private.quiz_awards set last_earned_at=clock_timestamp()-make_interval(secs=>$4) where source_owner=$1 and source_quiz=$2 and user_id=any($3::uuid[])",[src.creator,src.sourceId,users,n*86400+offset]);}
async function ageAggregate(roster=users){await q("update quest_rewards_private.results set settled_at=clock_timestamp()-interval '10 minutes',earned_day=(select coalesce(min(x.earned_day),(now() at time zone 'Asia/Manila')::date)-1 from quest_rewards_private.results x where x.user_id=quest_rewards_private.results.user_id and x.edition=quest_rewards_private.results.edition and x.status='earned') where user_id=any($1::uuid[]) and status='earned' and settled_at>clock_timestamp()-interval '10 minutes'",[roster]);}
async function auth(user){await q("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[user,JSON.stringify({sub:user,session_id:sessions[seat(user)],is_anonymous:false})]);}
try{
 await q("create role anon;create role authenticated;create schema auth;create schema extensions;create table auth.users(id uuid primary key,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz);create table auth.sessions(id uuid primary key,user_id uuid references auth.users,not_after timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}')$$");
 // Local DDL uses a preexisting pgcrypto slot; the test doesn't need crypt().
 await q(split(prefix+"0006_classroom.sql","-- Grading").replace("create extension if not exists pgcrypto with schema extensions;",""));
 await q(split(prefix+"20261230120000_quest_sharing.sql","create function public.quest_access"));
 await q(split(prefix+"20261231120000_quest_matches.sql","create function public.quest_match"));
 await q(split(prefix+"20270102120000_quest_groups.sql","create function public.quest_group"));
 const identity=sql(review+"student_identity.sql").split("create function student_identity_private.current_user_id()")[1].split("-- Any existing teacher PIN")[0];
 await q("create schema student_identity_private;create function student_identity_private.current_user_id()"+identity);
 const cost=sql(review+"linked_hero_unlock.sql").split("create function classroom_private.hero_shop_cost(look jsonb)")[1].split("CREATE OR REPLACE FUNCTION student_identity_private.linked_rewards_request")[0];
 await q("create schema classroom_private;create function classroom_private.hero_shop_cost(look jsonb)"+cost);
 await q(split(review+"public_account_rewards.sql","-- Exact guarded existing production match engine patches."));
 const h=async name=>(await q("select md5(pg_get_functiondef($1::regprocedure)) as h",[name])).rows[0].h;
 ok(await h("quest_rewards_private.settle(text,uuid)")==="d612305420f93e7caf7c078d0c5e5c14","exact live settlement baseline");
 ok(await h("quest_rewards_private.own_result(text,uuid,uuid)")==="325afa68c114c8a503858941e46eb961","exact live own-result baseline");
 for(let i=0;i<ids.length;i++){await q("insert into auth.users values($1,now(),null,null)",[ids[i]]);await q("insert into auth.sessions values($1,$2,null)",[sessions[i],ids[i]]);}
 const src=await source(),republished=await source("public",src.sourceId),legacy=await source(),legacy2=await source("revoked",legacy.sourceId);
 await q("insert into quest_rewards_private.wallets(user_id,xp,coins) values($1,40,210),($2,0,200)",[a,b]);
 await old(legacy,a,days(30));await old(legacy2,a,days(15));
 const classId=randomUUID();
 await q("insert into public.desk_docs values($1,$2,'class','{}')",[owner,classId]);
 await q("insert into public.desk_pins(owner,class_id,student,hash) values($1,$2,'synthetic','class-fixture')",[owner,classId]);
 const snapshot=JSON.stringify((await q("select * from quest_rewards_private.wallets order by user_id")).rows);
 await q(sql(review+"public_reward_lifetime_quiz.sql"));
 ok(await h("quest_rewards_private.settle(text,uuid)")==="479d2fff81c3900b0cbf1900b5d44e32","exact revised settlement installed locally");
 ok(await h("quest_rewards_private.own_result(text,uuid,uuid)")==="1ef3074e0d0f95f90ac060d4e6959e21","exact revised own-result installed locally");
 ok(JSON.stringify((await q("select * from quest_rewards_private.wallets order by user_id")).rows)===snapshot,"manual credit and prior wallets unchanged by backfill");
 ok((await claim(legacy)).earned_count==="2","legacy history on public/revoked editions counted");
 ok(Math.abs(new Date((await claim(legacy)).last_earned_at).getTime()-days(15).getTime())<5000,"backfill takes latest genuine earned timestamp");
 const first=await prepare(src);await settle(first);
 ok(await outcome(first)===earned&&await outcome(first,b)===earned,"first qualifying match earns for both accounts");
 ok((await wallet(a)).coins===215&&(await wallet(b)).coins===205,"exact +5 coins and prior balances kept");
 ok((await wallet(a)).xp===60&&(await wallet(b)).xp===20,"exact +20 XP");
 await settle(first);ok((await wallet(a)).coins===215,"same match idempotent");
 const replay=await prepare(republished,"group");await settle(replay);ok(await outcome(replay)==="edition_cap","immediate republished edition group cannot reward");
 await auth(a);let own=(await q("select quest_rewards_private.own_result($1,$2,$3) as r",[replay.kind,replay.m,a])).rows[0].r;
 ok(own.quizRewardsEarned===1&&own.quizRewardsRemaining===4&&!!own.quizNextRewardAt,"owned replay progress and date");
 const чуж=(await q("select quest_rewards_private.own_result($1,$2,$3) as r",[replay.kind,replay.m,b])).rows[0].r;
 ok(чуж.status==="sign_in"&&!("quizRewardsEarned" in чуж),"cannot read another claimant reward progress");
 const guest=(await q("select quest_rewards_private.own_result('group',$1,null) as r",[replay.m])).rows[0].r;
 ok(guest.status==="guest"&&!("quizRewardsEarned" in guest),"guest has no personal reward progress");
 await ageAggregate();await setClaimAge(src,7,-10);
 const before=await prepare(republished);await settle(before);ok(await outcome(before)==="edition_cap","168-hour boundary minus 10 seconds denied");
 await setClaimAge(src,7,10);
 const after=await prepare(republished);await settle(after);ok(await outcome(after)===earned&&(await claim(src)).earned_count==="2","168-hour boundary plus 10 seconds earned");
 // Third, fourth and fifth rewards after a fresh rolling seven-day interval.
 for(let i=3;i<=5;i++){await ageAggregate();await setClaimAge(src,7,10);let m=await prepare(i%2?src:republished,i%2?"duel":"group");await settle(m);ok(await outcome(m)===earned&&Number((await claim(src)).earned_count)===i,"earned completion "+i);}
 await ageAggregate();await setClaimAge(src,50);
 const final=await prepare(src);await settle(final);ok(await outcome(final)==="edition_cap","sixth completion denied after 50 days");
 const cap=(await q("select quest_rewards_private.own_result($1,$2,$3) as r",[final.kind,final.m,a])).rows[0].r;
 ok(cap.quizRewardsEarned===5&&cap.quizRewardsRemaining===0&&cap.quizNextRewardAt===null,"lifetime cap response exposes no misleading eligibility date");
 const csrc=await source(),csrc2=await source("public",csrc.sourceId);
 const firstConcurrent=await prepare(csrc,"duel"),secondConcurrent=await prepare(csrc2,"group");
 const x=new Client(conn),y=new Client(conn);await x.connect();await y.connect();
 try{
  await x.query("begin");await settle(firstConcurrent,x);
  let pending=settle(secondConcurrent,y);
  await new Promise(r=>setTimeout(r,250));
  ok((await q("select count(*)::int as n from pg_stat_activity where wait_event_type='Lock' and query like 'select quest_rewards_private.settle%'")).rows[0].n>=1,"concurrent group waits on wallet lock");
  await x.query("commit");await pending;
  ok(await outcome(firstConcurrent)===earned&&await outcome(secondConcurrent)==="edition_cap"&&(await claim(csrc)).earned_count==="1","cross-edition concurrent duel/group only one award");
 }finally{await x.end();await y.end();}
 const distinct=await source();const tooSoon=await prepare(distinct);await settle(tooSoon);
 ok(await outcome(tooSoon)==="cooldown","five-minute aggregate cooldown preserved across distinct sources");
 await ageAggregate();
 for(let i=0;i<6;i++){const s=await source();await old(s,a,new Date(Date.now()-i*1000));}
 const daily=await prepare(await source());await settle(daily);ok(await outcome(daily)==="daily_cap","six earned matches per Manila day capped");
 const privateSrc=await source("link",src.sourceId);const priv=await prepare(privateSrc);await settle(priv);ok(await outcome(priv)==="not_eligible","private link cannot award");
 const classSrc=await source("class",src.sourceId);const cls=await prepare(classSrc);await settle(cls);ok(await outcome(cls)==="not_eligible","class edition cannot award public rewards");
 for(const attempt of [priv,cls]){const v=(await q("select quest_rewards_private.own_result($1,$2,$3) as r",[attempt.kind,attempt.m,a])).rows[0].r;ok(!("quizRewardsEarned" in v),"private/class outcome hides public reward progress even for same creator source");}
 const short=await prepare(await source("public",randomUUID(),owner,4));await settle(short);ok(await outcome(short)==="not_eligible","fewer than 5 graded rounds denied");
 const incomplete=await prepare(await source(),"duel",users,3,3);await settle(incomplete);ok(await outcome(incomplete)==="not_eligible","below 75 percent answered denied");
 const low=await prepare(await source(),"duel",users,5,2);await settle(low);ok(await outcome(low)==="not_eligible","below three correct denied");
 const one=await prepare(await source(),"duel",[c,null]);await settle(one);ok(await outcome(one,c)==="need_signed_players","guest opponent cannot produce persistent award");
 ok(!(await q("select has_table_privilege('authenticated','quest_rewards_private.quiz_awards','select') as a,has_table_privilege('anon','quest_rewards_private.quiz_awards','select') as g")).rows[0].a,"authenticated cannot read private ledger directly");
 ok((await q("select hash from public.desk_pins where student='synthetic'")).rows[0].hash==="class-fixture","class data unchanged");
 await auth(a);
 const eligibility=(await q("select public.quest_public_reward_eligibility($1) as v",[JSON.stringify([src.edition,republished.edition,distinct.edition,privateSrc.edition,classSrc.edition])])).rows[0].v;
 ok(eligibility[src.edition].status==="complete"&&eligibility[republished.edition].earned===5&&eligibility[republished.edition].remaining===0,"batch card reports stable source count across republished editions");
 ok(eligibility[distinct.edition].status==="daily_cap","card respects daily limit");
 ok(!(privateSrc.edition in eligibility)&&!(classSrc.edition in eligibility),"private/class editions omitted from eligibility read");
 ok(Object.values(eligibility).every(v=>Object.keys(v).sort().join(",")==="earned,nextRewardAt,remaining,status"),"only own eligibility fields, no private source IDs or answer data");
 await q("select set_config('request.jwt.claim.sub','',false),set_config('request.jwt.claims','{}',false)");
 const guestRead=(await q("select public.quest_public_reward_eligibility($1) as v",[JSON.stringify([src.edition])])).rows[0].v;
 ok(!!guestRead.error,"guest eligibility read denied");
 const beforeRollback=JSON.stringify((await q("select * from quest_rewards_private.wallets order by user_id")).rows);
 const countBefore=(await q("select count(*) from quest_rewards_private.results")).rows[0].count;
 await q(sql("supabase/rollback/public_reward_lifetime_quiz.sql"));
 ok(await h("quest_rewards_private.settle(text,uuid)")==="d612305420f93e7caf7c078d0c5e5c14","rollback exact original settlement restored");
 ok(await h("quest_rewards_private.own_result(text,uuid,uuid)")==="325afa68c114c8a503858941e46eb961","rollback exact original own-result restored");
 ok(beforeRollback===JSON.stringify((await q("select * from quest_rewards_private.wallets order by user_id")).rows),"rollback preserves all balances");
 ok(countBefore===(await q("select count(*) from quest_rewards_private.results")).rows[0].count,"rollback preserves all reward results");
 console.log("PASSED",checks,"synthetic checks");
}finally{await db.end();}

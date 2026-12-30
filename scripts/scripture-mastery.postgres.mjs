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
 await q(split(review+"student_identity.sql","-- Any existing teacher PIN"));
 const cost=sql(review+"linked_hero_unlock.sql").split("create function classroom_private.hero_shop_cost(look jsonb)")[1].split("CREATE OR REPLACE FUNCTION student_identity_private.linked_rewards_request")[0];
 await q("create schema classroom_private;create function classroom_private.hero_shop_cost(look jsonb)"+cost);
 await q(split(review+"public_account_rewards.sql","-- Exact guarded existing production match engine patches."));
 const h=async name=>(await q("select md5(pg_get_functiondef($1::regprocedure)) as h",[name])).rows[0].h;
 ok(await h("quest_rewards_private.settle(text,uuid)")==="d612305420f93e7caf7c078d0c5e5c14","exact live settlement baseline");
 ok(await h("quest_rewards_private.own_result(text,uuid,uuid)")==="325afa68c114c8a503858941e46eb961","exact live own-result baseline");
 for(let i=0;i<ids.length;i++){await q("insert into auth.users values($1,now(),null,null)",[ids[i]]);await q("insert into auth.sessions values($1,$2,null)",[sessions[i],ids[i]]);}
 // Create the exact five whitelisted source pairs using synthetic quiz contents.
 const verified=[["e052aeab-9ba8-4e57-9b58-37f68ca31a64",randomUUID()],["6dea511c-8763-430e-bdce-137997ee49e5",randomUUID()],["5cd3d6e7-ab29-4afb-a2e1-cf50ba1a0073",randomUUID()],["62c0387a-8be9-406b-9de5-947758afbe37",randomUUID()],["0db09fa3-77d6-4ccf-979e-1e9098b4f398",randomUUID()]];
 const sources=[];
 for(const [edition,sourceId] of verified){
  await q("insert into public.desk_docs values($1,$2,'quiz','{}')",[owner,sourceId]);
  await q("insert into quest_private.editions(code,owner,quiz_id,title,questions,access,guests) values($1,$2,$3,'Synthetic review quiz',$4,'public',true)",[edition,owner,sourceId,JSON.stringify(Array.from({length:15},()=>({kind:"Multiple choice"})))]);
  sources.push({edition,sourceId,creator:owner});
 }
 await q(split(review+"personal_hero_collection_phase1.sql","create or replace function hero_collection_private.snapshot()"));
 await q(split(review+"personal_hero_collection_phase2.sql","-- Server-owned price/slot registry"));
 const vault=sql(review+"unified_hero_vault.sql");
 await q(vault.split("create or replace function hero_collection_private.hero_owned")[0]+"commit;");
 const playDefinition=vault.split("create or replace function hero_collection_private.play(op text,args jsonb)")[1].split("revoke all on function hero_collection_private.play(text,jsonb)")[0];
 await q("create or replace function hero_collection_private.play(op text,args jsonb)"+playDefinition);
 ok(await h("hero_collection_private.play(text,jsonb)")==="4d3228d08b7d874fb325d58109d32a15","exact live hero play predecessor");
 await q("insert into quest_rewards_private.wallets(user_id,coins,unlocked,equipped) values($1,200,array['dragon'],'dragon'),($2,0,'{}','fox')",[a,b]);
 await q("insert into hero_collection_private.personal_defaults(user_id,hero) values($1,'dragon')",[a]);
 await q(sql(review+"public_reward_lifetime_quiz.sql"));
 const baseline=JSON.stringify((await q("select * from quest_rewards_private.wallets order by user_id")).rows);
 await q(sql("supabase/review/scripture_mastery_variants.sql"));
 ok(JSON.stringify((await q("select * from quest_rewards_private.wallets order by user_id")).rows)===baseline,"manual credit, classic entitlement, original equipped state retained");
 ok(await h("quest_rewards_private.settle(text,uuid)")==="3c15f1ad57c7862d35a38e3be15d1bd3","exact mastery settlement");
 ok(await h("quest_rewards_private.hero_allowed(uuid,text)")==="03c58504e81348fc40e4ec0092289429","exact public-only admission");
 ok(await h("hero_collection_private.play(text,jsonb)")==="58a82a9127143b94b3da3949ee9d3198","exact public main override");
 const rare="mastery-esther-courage",epic="mastery-moses-covenant",legend="mastery-paul-witness";
 const mastery=async(op="read",args={})=>(await q("select public.quest_scripture_mastery($1,$2) as r",[op,JSON.stringify(args)])).rows[0].r;
 const unlock=async sku=>mastery("unlock",{sku,expectedAccount:a});
 const variant=(r,sku)=>r.variants.find(v=>v.sku===sku);
 const play=async(op,args)=>(await q("select hero_collection_private.play($1,$2) as r",[op,JSON.stringify(args)])).rows[0].r;
 await auth(a);
 ok((await mastery()).variants.every(v=>v.mastered===0&&!v.owned),"no fabricated legacy mastery");
 ok(!!(await unlock(rare)).error&&(await wallet(a)).coins===200,"coins alone cannot unlock rare");
 ok(!!(await mastery("unlock",{sku:rare,expectedAccount:b})).error,"wrong expected account rejected");
 ok(!!(await mastery("unlock",{sku:rare,expectedAccount:a,cost:0})).error,"untrusted client price rejected");
 const playFinished=async(src,correct,kind="duel",roster=users,answers=15)=>{const m=await prepare(src,kind,roster,answers,correct);await settle(m);return m;};
 // 12/15 = 80%, 13/15 = 86.67%, 14/15 = 93.33%. Exact integer ratio, not rounded UI.
 await playFinished(sources[0],12);
 ok(variant(await mastery(),rare).mastered===1&&variant(await mastery(),epic).mastered===0,"80 percent counts only rare");
 const repub=await source("public",sources[0].sourceId,owner,15);
 const replay=await playFinished(repub,14,"group");
 ok(await outcome(replay)==="edition_cap","within-seven-day replay earns no extra coins");
 ok(variant(await mastery(),rare).mastered===1&&variant(await mastery(),legend).mastered===1,"same source improves accuracy but distinct count not duplicated");
 await playFinished(sources[1],12);
 ok(variant(await mastery(),rare).mastered===2,"two qualifying distinct scripture sources");
 const beforeRare=(await wallet(a)).coins;let r=await unlock(rare);
 ok(variant(r,rare).owned&&(await wallet(a)).coins===beforeRare-10,"rare exact public cost and mastery unlock");
 await unlock(rare);ok((await wallet(a)).coins===beforeRare-10,"repeat purchase idempotent");
 ok(!(await q("select quest_rewards_private.hero_cost($1) as cost",[rare])).rows[0].cost,"class/legacy public shop price registry unchanged; variant not purchasable there");
 ok((await q("select quest_rewards_private.hero_allowed($1,$2) as ok",[a,rare])).rows[0].ok,"owned public variant admitted");
 ok(!(await q("select quest_rewards_private.hero_allowed(null,$1) as ok",[rare])).rows[0].ok,"guest cannot use premium variant");
 ok(!(await q("select quest_rewards_private.hero_allowed($1,$2) as ok",[b,rare])).rows[0].ok,"other claimant cannot use owner variant");
 ok((await play("read",{context:"public"})).eligible.includes(rare),"public picker includes unlocked variant");
 let main=await play("set_main",{context:"public",hero:rare,expectedAccount:a});
 ok(main.mainHero===rare&&main.selected===rare,"explicit public-only main override");
 ok((await q("select hero from hero_collection_private.personal_defaults where user_id=$1",[a])).rows[0].hero==="dragon","personal/class default unchanged");
 const other=await source("public",randomUUID(),owner,15);await playFinished(other,15);
 ok(variant(await mastery(),legend).mastered===1,"lookalike title or unrelated public quiz not whitelisted");
 const privateEdition=await source("link",sources[1].sourceId,owner,15);await playFinished(privateEdition,15);
 ok(variant(await mastery(),legend).mastered===1,"private edition cannot improve mastery");
 await playFinished(sources[1],13,"group");await playFinished(sources[2],13);
 ok(variant(await mastery(),epic).mastered===3&&variant(await mastery(),legend).mastered===1,"three at 85 percent achieved; 90 percent still separate");
 const beforeEpic=(await wallet(a)).coins;
 const first=new Client(conn),second=new Client(conn);await first.connect();await second.connect();
 const setIdentity=async client=>client.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[a,JSON.stringify({sub:a,session_id:sessions[seat(a)]})]);
 try{await setIdentity(first);await setIdentity(second);
  const buy=client=>client.query("select public.quest_scripture_mastery('unlock',$1)",[JSON.stringify({sku:epic,expectedAccount:a})]);
  await first.query("begin");await buy(first);const queued=buy(second);await new Promise(r=>setTimeout(r,200));
  await first.query("commit");await queued;
  ok((await wallet(a)).coins===beforeEpic-20&&variant(await mastery(),epic).owned,"concurrent epic purchases debit once");
 }finally{await first.end();await second.end();}
 for(let j=1;j<5;j++)await playFinished(sources[j],14);
 ok(variant(await mastery(),legend).mastered===5,"five different eligible scripture quizzes at 90 percent");
 const beforeLegend=(await wallet(a)).coins;await unlock(legend);ok((await wallet(a)).coins===beforeLegend-30&&variant(await mastery(),legend).owned,"legendary exact purchase");
 await auth(b);ok(!(await mastery()).variants.some(v=>v.owned),"other user cannot read owned variants");
 const oldb=await wallet(b);await q("update quest_rewards_private.wallets set coins=0 where user_id=$1",[b]);
 ok(!!(await mastery("unlock",{sku:rare,expectedAccount:b})).error,"mastery without coins cannot unlock");
 await q("select set_config('request.jwt.claim.sub','',false),set_config('request.jwt.claims','{}',false)");
 ok(!!(await mastery()).error,"guest denied private mastery read");
 const beforeRollback=JSON.stringify((await q("select * from quest_rewards_private.wallets order by user_id")).rows);
 const receipts=(await q("select count(*) from quest_rewards_private.scripture_unlocks")).rows[0].count;
 await q(sql("supabase/rollback/scripture_mastery_variants.sql"));
 ok(await h("quest_rewards_private.settle(text,uuid)")==="479d2fff81c3900b0cbf1900b5d44e32","rollback restores exact reward cadence predecessor");
 ok(await h("quest_rewards_private.hero_allowed(uuid,text)")==="60b0cb67ca2609735883af08c974950c","rollback preserves classic admission");
 ok(await h("hero_collection_private.play(text,jsonb)")==="4d3228d08b7d874fb325d58109d32a15","rollback restores personal/class main behavior");
 ok(beforeRollback===JSON.stringify((await q("select * from quest_rewards_private.wallets order by user_id")).rows),"rollback cannot silently refund/debit balances");
 ok(receipts===(await q("select count(*) from quest_rewards_private.scripture_unlocks")).rows[0].count,"rollback retains paid ownership receipts");
 console.log("PASSED",checks,"synthetic scripture mastery checks");
}finally{await db.end();}

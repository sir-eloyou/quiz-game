import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
const api=process.env.API_URL||"http://127.0.0.1:54321",db=process.env.DB_URL||"",anon=process.env.ANON_KEY,service=process.env.SERVICE_ROLE_KEY;
assert.match(api,/^https?:\/\/(127\.0\.0\.1|localhost):\d+$/);assert.match(db,/^postgres(?:ql)?:\/\/[^@]+@(127\.0\.0\.1|localhost):\d+\//);assert.ok(anon&&service);
const sql=q=>execFileSync("psql",[db,"-X","-qAt","-v","ON_ERROR_STOP=1"],{input:q,encoding:"utf8",stdio:["pipe","pipe","pipe"]}).trim();
const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
const req=async(path,token=anon,{method="POST",body,profile}={})=>{
 const r=await fetch(api+path,{method,headers:{apikey:token===service?service:anon,Authorization:"Bearer "+token,"content-type":"application/json",...(profile?{"Accept-Profile":profile,"Content-Profile":profile}:{})},...(method==="GET"?{}:{body:JSON.stringify(body??{})}),signal:AbortSignal.timeout(12000)});
 const t=await r.text();let data;try{data=JSON.parse(t)}catch{data=t}return {status:r.status,data};
};
const ok=(r,label)=>{assert.ok(r.status<300,label+" HTTP "+r.status+" "+JSON.stringify(r.data?.message??r.data?.error??""));assert.ok(!r.data?.error,label+" "+r.data?.error);return r.data};
const deny=async(p,label)=>{const r=await p;assert.ok(r.status>=400||r.data?.error,label+" must deny");return r.data?.error??r.data?.message;};
const rpc=(name,op,args,token)=>req("/rest/v1/rpc/"+name,token,{body:{op,args}});
const call=(op,args,token)=>rpc("quest_linked_room",op,args,token);
const action=async(op,args,token)=>ok(await call(op,args,token),op);
const classroom=async(op,args,token)=>ok(await rpc("classroom",op,args,token),"engine "+op);
const identity=async(op,args,token)=>ok(await rpc("quest_student_identity",op,args,token),"identity "+op);
async function user(label){
 const email=label+"-"+randomUUID()+"@example.invalid",password=randomUUID()+"-aA9!";
 const a=ok(await req("/auth/v1/admin/users",service,{body:{email,password,email_confirm:true}}),"synthetic local user");
 const session=ok(await req("/auth/v1/token?grant_type=password",anon,{body:{email,password}}),"actual local confirmed login");
 assert.equal(session.user.id,a.id);return {id:a.id,token:session.access_token,sessionId:JSON.parse(Buffer.from(session.access_token.split(".")[1],"base64url")).session_id};
}
const teacher=await user("teacher"),linked=await user("linked"),attacker=await user("attacker"),peer=await user("peer"),otherTeacher=await user("other-teacher");
const classMake=async(owner,name,entries)=>{
 const id=randomUUID();ok(await req("/rest/v1/rpc/quiz_roster_cards",owner.token,{body:{args:{action:"add",id,name,create:true,entries}}}),"actual roster");
 return {id,name,entries};
};
const A=await classMake(teacher,"Fixture Science",[{id:"0011",name:"Synthetic Linked Student",pin:"123456"},{id:"0012",name:"Synthetic Legacy Student",pin:"987654"}]);
const B=await classMake(teacher,"Fixture History",[{id:"0011",name:"Synthetic Linked Student",pin:"654321"}]);
const C=await classMake(otherTeacher,"Fixture Other Teacher",[{id:"0011",name:"Same name, different class",pin:"123456"}]);
const D=await classMake(teacher,"Fixture Revocation",[{id:"0022",name:"Synthetic Revocation Student",pin:"112233"}]);
const q={id:"q1",kind:"Multiple choice",text:"Which planet is closest to the Sun?",options:[{id:"a",text:"Mercury",match:""},{id:"b",text:"Venus",match:""}],key:["a"],seconds:30,points:1000,note:"Mercury",bank:[]};
const quiz={id:randomUUID(),title:"Original linked classroom quiz",subject:"Science",questions:[q],speed:false,bonus:false,mix:false,shuffle:false};
const quizOther={...quiz,id:randomUUID()};
for(const [u,v] of [[teacher,quiz],[otherTeacher,quizOther]])sql("insert into public.desk_docs(owner,id,kind,data) values("+lit(u.id)+","+lit(v.id)+",'quiz',"+lit(JSON.stringify(v))+"::jsonb)");
const host=async(c,u,qu)=>classroom("host",{classId:c.id,quiz:qu},u.token);
const a=await host(A,teacher,quiz),b=await host(B,teacher,quiz),c=await host(C,otherTeacher,quizOther),d=await host(D,teacher,quiz);
const guest="8765432";sql("insert into public.desk_games(code,owner,quiz,roster,guest_room) values("+lit(guest)+","+lit(teacher.id)+","+lit(JSON.stringify(quiz))+"::jsonb,"+lit(JSON.stringify({id:randomUUID(),name:"Guest fixture",students:[]}))+"::jsonb,true)");
const look={characterId:"fox",color:"blue",item:"none"};
sql("update public.desk_pins set xp=120,coins=120 where owner="+lit(teacher.id)+" and class_id="+lit(A.id)+" and student='0011'");
const engineBefore=sql("select pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure)");
const unchangedQuery="select md5(string_agg(pg_get_functiondef(p.oid),'' order by p.oid::regprocedure::text)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('classroom','quest_match','quest_group','quest_live_activity','quest_student_identity')";
sql(readFileSync("supabase/review/public_live_activity.sql","utf8")+"\n");
sql(readFileSync("supabase/review/student_identity.sql","utf8")+"\nnotify pgrst,'reload schema';");
await new Promise(r=>setTimeout(r,2000));
const unchangedBefore=sql(unchangedQuery);
const attach=async(owner,cl,user,sid,pin)=>{const code=(await identity("teacher_code",{classId:cl.id},owner.token)).code;return (await identity("link",{code,student:sid,pin},user.token)).id;};
const la=await attach(teacher,A,linked,"0011","123456"),lb=await attach(teacher,B,linked,"0011","654321"),ld=await attach(teacher,D,peer,"0022","112233");
sql(readFileSync("supabase/review/linked_room_admission.sql","utf8")+"\nnotify pgrst,'reload schema';");
await new Promise(r=>setTimeout(r,1000));
sql(readFileSync("supabase/review/public_match_tug_wait.sql","utf8")+"\nnotify pgrst,\'reload schema\';");
const original=sql("select pg_get_functiondef('classroom_private.student_progress(jsonb)'::regprocedure)");
const engineLinked=sql("select pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure)");
const allPriorFunctions="select md5(string_agg(pg_get_functiondef(p.oid)||coalesce(p.proacl::text,\'\'),\'\' order by n.nspname,p.oid::regprocedure::text)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.prokind in (\'f\',\'p\') and n.nspname in (\'public\',\'classroom_private\',\'quest_private\',\'quest_activity_private\',\'student_identity_private\') and not(n.nspname=\'classroom_private\' and p.proname in(\'student_progress\',\'student_progress_core\')) and not(n.nspname=\'student_identity_private\' and p.proname=\'linked_rewards_request\') and not(n.nspname=\'public\' and p.proname=\'quest_linked_rewards\')";
const unaffected=sql(allPriorFunctions);
sql(readFileSync("supabase/review/linked_student_rewards.sql","utf8")+"\nnotify pgrst,'reload schema';");
await new Promise(r=>setTimeout(r,2000));
const rewards=(op,args,token)=>rpc("quest_linked_rewards",op,args,token);
const reward=async(op,args,token)=>ok(await rewards(op,args,token),op);
sql(readFileSync("supabase/review/linked_hero_unlock.sql","utf8")+"\nnotify pgrst,'reload schema';");
await new Promise(r=>setTimeout(r,1000));
const oldDuel=sql("select pg_get_functiondef('public.quest_match(text,jsonb)'::regprocedure)"),oldGroup=sql("select pg_get_functiondef('public.quest_group(text,jsonb)'::regprocedure)");
sql("update public.desk_pins set unlocked=array[\'dragon\'] where owner="+lit(teacher.id)+" and class_id="+lit(A.id)+" and student=\'0011\'");
const classBefore=sql("select md5(to_jsonb(p)::text) from public.desk_pins p where owner="+lit(teacher.id)+" and class_id="+lit(A.id)+" and student='0011'");
const classEngine=sql("select pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure)");
const classRewards=sql("select pg_get_functiondef('student_identity_private.linked_rewards_request(text,jsonb)'::regprocedure)");
const makeEdition=(n=5,poll=false)=>{
 const id=randomUUID(),code=randomUUID(),questions=Array.from({length:n},(_,i)=>({...q,id:"q"+i,text:"Fixture graded "+i}));
 if(poll)questions.push({...q,id:"poll",kind:"Poll",text:"Synthetic poll"});
 sql("insert into public.desk_docs(owner,id,kind,data) values("+lit(teacher.id)+","+lit(id)+",'quiz',"+lit(JSON.stringify({...quiz,id,questions}))+"::jsonb)");
 sql("insert into quest_private.editions(code,owner,quiz_id,title,questions,access,guests) values("+lit(code)+","+lit(teacher.id)+","+lit(id)+",'Synthetic public quiz',"+lit(JSON.stringify(questions))+"::jsonb,'public',true)");return {code,n,questions};
};
const play=(group,token,user,op,params={})=>rpc(group?"quest_group":"quest_match",op,{token,...params},user?.token||anon);
const game=async(group,token,user,op,params={})=>ok(await play(group,token,user,op,params),op);
const oldEdition=makeEdition();const oldToken=randomUUID();
assert.equal((await game(false,oldToken,null,"find",{code:oldEdition.code,mode:"classic",nickname:"Old Guest",hero:"dragon"})).players[0].hero,"dragon");
sql(readFileSync("supabase/review/public_account_rewards.sql","utf8")+"\nnotify pgrst,'reload schema';");
await new Promise(r=>setTimeout(r,2000));
assert.equal((await game(false,oldToken,null,"state")).players[0].hero,"dragon","existing active guest premium preserved");
await game(false,oldToken,null,"leave");
const publicCall=(op,args,user)=>rpc("quest_public_rewards",op,args,user?.token||anon);
const wallet=async(user)=>ok(await publicCall("read",{},user),"public wallet");
const buy=async(op,heroId,user)=>ok(await publicCall(op,{heroId},user),"hero "+op);
assert.deepEqual(await wallet(linked),{xp:0,coins:0,unlocked:[],equipped:null,dailyEarned:0,dailyCap:6,lastAward:null,day:sql("select (now() at time zone 'Asia/Manila')::date")});
await deny(publicCall("read",{},null),"guest wallet denied");
await deny(publicCall("credit",{amount:999},linked),"client reward grant forbidden");
await deny(publicCall("unlock",{heroId:"dragon",amount:0},linked),"client price forbidden");
await deny(publicCall("unlock",{heroId:"dragon",linkId:la},linked),"class wallet parameter forbidden");
await deny(publicCall("unlock",{heroId:"dragon"},linked),"insufficient public coins");
await deny(publicCall("equip",{heroId:"dragon"},linked),"premium not owned");
await deny(publicCall("equip",{heroId:"fake"},linked),"forged hero");
let e=makeEdition();let wrong=await play(false,randomUUID(),null,"find",{code:e.code,mode:"classic",nickname:"Guest Hero",hero:"dragon"});assert.ok(wrong.data?.error);
wrong=await play(true,randomUUID(),linked,"find",{code:e.code,mode:"classic",nickname:"Locked Hero",hero:"dragon"});assert.ok(wrong.data?.error,"class-owned hero cannot transfer to public");
wrong=await play(true,randomUUID(),null,"find",{code:e.code,mode:"classic",nickname:"Guest Group",hero:"dragon"});assert.ok(wrong.data?.error);
await deny(req("/rest/v1/rpc/settle",linked.token,{profile:"quest_rewards_private",body:{kind:"duel",match:randomUUID()}}),"private settlement never exposed");
const locate=(group,token)=>sql(group?"select lobby from quest_private.seats where token="+lit(token):"select id from quest_private.matches where first_key="+lit(token)+" or second_key="+lit(token));
const advance=(group,id,phase)=>sql("update quest_private."+(group?"lobbies":"matches")+" set deadline=clock_timestamp()-interval '1 second' where id="+lit(id)+" and phase="+lit(phase));
async function playMatch({edition,players,group=false,mode="classic",answerPlan=(i,n)=>["a"],leaveAt,revokedAt}){
 const tokens=players.map(()=>randomUUID());
 for(const [i,u] of players.entries()){const st=await game(group,tokens[i],u,"find",{code:edition.code,mode,nickname:"Player "+String.fromCharCode(65+i),hero:"fox"});assert.equal(st.players.length,i+1);}
 const id=locate(group,tokens[0]);assert.match(id,/^[0-9a-f-]{36}$/);
 for(const [i,u] of players.entries())await game(group,tokens[i],u,"ready");
 advance(group,id,"countdown");let start=await game(group,tokens[0],players[0],"state");assert.equal(start.phase,"open");
 const active=players.map(()=>true);
 for(let n=0;n<edition.questions.length;n++){
  if(revokedAt&&revokedAt.n===n){const u=players[revokedAt.i];sql("delete from auth.sessions where id="+lit(u.sessionId)+" and user_id="+lit(u.id));}
  if(leaveAt&&leaveAt.n===n){const i=leaveAt.i;await game(group,tokens[i],players[i],"leave");active[i]=false;if(!group)return {id,tokens,finished:[]};}
  for(let i=0;i<players.length;i++){if(!active[i])continue;const ans=answerPlan(i,n);if(ans){let seen=await game(group,tokens[i],players[i],"answer",{round:n,answer:ans});assert.ok(seen.phase==="open"||seen.phase==="reveal");}}
  advance(group,id,"open");let rev=await game(group,tokens[0],players[0],"state");assert.equal(rev.phase,"reveal");
  advance(group,id,"reveal");if(n===edition.questions.length-1&&active[1]){const both=await Promise.all([game(group,tokens[0],players[0],"state"),game(group,tokens[1],players[1],"state")]);assert(both.every(x=>x.phase==="finished"),"concurrent final transition");}else{let next=await game(group,tokens[0],players[0],"state");assert.equal(next.phase,n===edition.questions.length-1?"finished":"open");}
 }
 const finished=await Promise.all(players.map((u,i)=>active[i]?game(group,tokens[i],u,"state"):Promise.resolve(null)));
 return {id,tokens,finished};
}
const first=await playMatch({edition:e,players:[linked,attacker],mode:"tug"});
for(const info of first.finished){assert.equal(info.phase,"finished");assert.deepEqual(info.publicReward,{status:"earned",xp:20,coins:5});}
assert.equal((await wallet(linked)).coins,5);assert.equal((await wallet(attacker)).xp,20);
const replays=await Promise.all(Array.from({length:4},()=>game(false,first.tokens[0],linked,"state")));
assert(replays.every(x=>x.publicReward.status==="earned"));assert.equal((await wallet(linked)).coins,5);
const forged=await game(false,first.tokens[0],attacker,"state");assert.equal(forged.phase,"expired");
assert.equal(sql("select count(*) from quest_rewards_private.results where match_id="+lit(first.id)+" and status='earned'"),"2");
assert.equal(sql("select count(*) from quest_rewards_private.rounds where match_id="+lit(first.id)),"0");
const duplicateEdition=await playMatch({edition:e,players:[linked,attacker]});assert(duplicateEdition.finished.every(x=>x.publicReward.status==="edition_cap"));
const cooldown=await playMatch({edition:makeEdition(),players:[linked,attacker],mode:"racing"});assert(cooldown.finished.every(x=>x.publicReward.status==="cooldown"));
const guestGame=await playMatch({edition:makeEdition(),players:[linked,null]});assert.equal(guestGame.finished[0].publicReward.status,"need_signed_players");assert.equal(guestGame.finished[1].publicReward.status,"guest");
const bad=await playMatch({edition:makeEdition(6),players:[linked,attacker,peer],group:true,answerPlan:(i,n)=>i===2?["b"]:["a"]});
assert.equal(bad.finished[2].publicReward.status,"not_eligible");
const exactThreshold=await playMatch({edition:makeEdition(5),players:[otherTeacher,peer],group:true,answerPlan:(i,n)=>n<3?["a"]:n===3?["b"]:null});assert(exactThreshold.finished.every(x=>x.publicReward.status==="earned"),"4/5 accepted and 3 correct qualifies");
const short=await playMatch({edition:makeEdition(4,true),players:[linked,attacker]});assert(short.finished.every(x=>x.publicReward.status==="not_eligible"));
const timedOut=await playMatch({edition:makeEdition(5),players:[linked,attacker],answerPlan:(i,n)=>n<2?["a"]:null});assert(timedOut.finished.every(x=>x.publicReward.status==="not_eligible"));
const cancelled=await playMatch({edition:makeEdition(),players:[linked,attacker],leaveAt:{i:1,n:0}});assert.equal(cancelled.finished.length,0);assert.equal(sql("select count(*) from quest_rewards_private.results where match_id="+lit(cancelled.id)),"0");
const noShow=makeEdition(),ns1=randomUUID(),ns2=randomUUID();await game(true,ns1,linked,"find",{code:noShow.code,mode:"classic",nickname:"Ready Player",hero:"fox"});await game(true,ns2,attacker,"find",{code:noShow.code,mode:"classic",nickname:"No Show",hero:"fox"});await game(true,ns1,linked,"ready");const nsId=locate(true,ns1);advance(true,nsId,"ready");assert.equal((await game(true,ns1,linked,"state")).phase,"cancelled");assert.equal(sql("select count(*) from quest_rewards_private.results where match_id="+lit(nsId)),"0");
const expiredToken=randomUUID();await game(false,expiredToken,linked,"find",{code:makeEdition().code,mode:"classic",nickname:"Expired Player",hero:"fox"});const expiredId=locate(false,expiredToken);sql("update quest_private.matches set expires=clock_timestamp()-interval \'1 second\' where id="+lit(expiredId));assert.equal((await game(false,expiredToken,linked,"state")).phase,"expired");assert.equal(sql("select count(*) from quest_rewards_private.results where match_id="+lit(expiredId)),"0");
const revoked=await user("revoked");const revokedGame=await playMatch({edition:makeEdition(),players:[linked,revoked],revokedAt:{i:1,n:4}});assert.equal(revokedGame.finished[0].publicReward.status,"need_signed_players");assert.equal(revokedGame.finished[1].publicReward.status,"sign_in");
await deny(publicCall("read",{},revoked),"revoked wallet session");
assert.equal((await wallet(linked)).coins,5);
for(let i=1;i<6;i++){
 sql("update quest_rewards_private.results set settled_at=clock_timestamp()-interval '6 minutes' where status='earned'");
 const earned=await playMatch({edition:makeEdition(),players:[linked,attacker],group:i%2===0,mode:i%2===0?"tug":"racing"});
 assert(earned.finished.every(x=>x.publicReward.status==="earned"));assert.equal((await wallet(linked)).coins,(i+1)*5);
}
assert.equal((await wallet(linked)).dailyEarned,6);assert.equal((await wallet(linked)).xp,120);
sql("update quest_rewards_private.results set settled_at=clock_timestamp()-interval '6 minutes' where status='earned'");
const cap=await playMatch({edition:makeEdition(),players:[linked,attacker]});assert(cap.finished.every(x=>x.publicReward.status==="daily_cap"));assert.equal((await wallet(linked)).coins,30);
const [u1,u2]=await Promise.all([buy("unlock","dragon",linked),buy("unlock","dragon",linked)]);assert.equal(u1.coins,0);assert.equal(u2.coins,0);assert.deepEqual(u2.unlocked,["dragon"]);assert.equal(u2.equipped,"dragon");
assert.equal((await buy("equip","fox",linked)).coins,0);assert.equal((await buy("equip","dragon",linked)).equipped,"dragon");
await deny(publicCall("unlock",{heroId:"bear"},linked),"post-purchase insufficient");
const ownEdition=makeEdition();const owned=await game(false,randomUUID(),linked,"find",{code:ownEdition.code,mode:"classic",nickname:"Owned Hero",hero:"dragon"});assert.equal(owned.players[0].hero,"dragon");
const cross=await play(true,randomUUID(),attacker,"find",{code:ownEdition.code,mode:"classic",nickname:"Other Hero",hero:"dragon"});assert.ok(cross.data?.error);
assert.equal(sql("select md5(to_jsonb(p)::text) from public.desk_pins p where owner="+lit(teacher.id)+" and class_id="+lit(A.id)+" and student='0011'"),classBefore,"class wallet/inventory untouched");
assert.equal(sql("select pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure)"),classEngine);assert.equal(sql("select pg_get_functiondef('student_identity_private.linked_rewards_request(text,jsonb)'::regprocedure)"),classRewards);
assert.equal(sql("select bool_and(c.relrowsecurity and not has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') and not has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='quest_rewards_private' and c.relkind='r'"),"t");
assert.equal(sql("select has_function_privilege('anon','public.quest_public_rewards(text,jsonb)','execute')::int||':'||has_function_privilege('authenticated','public.quest_public_rewards(text,jsonb)','execute')::int"),"0:1");
assert.equal(sql("select count(*) from quest_rewards_private.results where status='earned' and user_id="+lit(linked.id)),"6");
const walletHash=sql("select md5(to_jsonb(w)::text) from quest_rewards_private.wallets w where user_id="+lit(linked.id));
sql("begin;"+oldDuel+";"+oldGroup+";revoke execute on function public.quest_public_rewards(text,jsonb) from authenticated;commit;");
assert.equal(sql("select pg_get_functiondef('public.quest_match(text,jsonb)'::regprocedure)"),oldDuel);assert.equal(sql("select pg_get_functiondef('public.quest_group(text,jsonb)'::regprocedure)"),oldGroup);
assert.equal(sql("select md5(to_jsonb(w)::text) from quest_rewards_private.wallets w where user_id="+lit(linked.id)),walletHash);
console.log("PASS actual local Supabase: public duel/group signed seat verified rounds, exactly-once awards, replay/foreign token/cancellation/short/wrong/guest/revocation, edition/cooldown/daily cap, public premium guest lock/owned selection/atomic purchase, class wallet isolation, private RLS and exact rollback preserving earned wallet.");

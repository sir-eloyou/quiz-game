import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PGlite} from "@electric-sql/pglite";
import {bossView,tugView} from "../src/lib/tvAction.ts";
test("TV arena read models",()=>{
 assert.deepEqual(bossView({kind:"boss",health:10,hits:3,roundHits:2}),{remaining:7,defeated:false,percent:70});
 assert.equal(tugView({kind:"tug",sides:[{players:2,hits:6,roundHits:2,hero:"fox"},{players:1,hits:1,roundHits:0,hero:"cat"}]}).lead,0);
});
test("live spectator permission and released actions",async()=>{
 const db=new PGlite();
 try {
 await db.exec(`create role anon; create role authenticated; create schema auth; create schema quest_private;
 create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as 'select nullif(current_setting(''app.uid'',true),'''')::uuid';
 create table public.desk_games(code text primary key,owner uuid,archived boolean,quiz jsonb,idx int,phase text,started timestamptz,paused_at timestamptz,players jsonb,challenge text);
 create table public.games(id uuid primary key,host_id uuid,join_code text,status text,current_question_index int,quiz_id uuid,question_started_at timestamptz);
 create table public.questions(id uuid,quiz_id uuid,position int,text text,time_limit int);
 create table public.answers(game_id uuid,player_id uuid,question_id uuid,points int);
 create table public.players(id uuid,game_id uuid,joined_at timestamptz,character_id text,score int);`);
 for(const name of ["20270103120000_room_tv.sql","20270109120000_room_watch_action.sql"]) await db.exec(await readFile("supabase/migrations/"+name,"utf8"));
 const owner="11111111-1111-4111-8111-111111111111", stranger="22222222-2222-4222-8222-222222222222";
 await db.query("insert into auth.users values ($1),($2)",[owner,stranger]);
 const players=[{name:"PRIVATE_NAME",seat:"PRIVATE_TOKEN",team:0,look:{characterId:"fox"},previous:800,score:1800,answers:{"0":{correct:true,answer:"PRIVATE_ANSWER"},"1":{correct:true,answer:"PRIVATE_ANSWER"}}},{name:"PRIVATE_NAME_2",team:1,look:{characterId:"cat"},previous:0,score:1000,answers:{"1":{correct:true,answer:"PRIVATE_ANSWER"}}}];
 const questions=[{kind:"Multiple choice",points:1000,text:"QUESTION",seconds:30,key:["PRIVATE_KEY"]},{kind:"Multiple choice",points:1000,text:"QUESTION_2",seconds:30,key:["PRIVATE_KEY"]}];
 for(const [i,mode] of ["Racing","Boss Battle","Tug of War"].entries()){
 const pin="123456"+i, quiz={questions,racing:mode==="Racing",arena:mode==="Boss Battle"?"boss":mode==="Tug of War"?"tug":null};
 await db.query("insert into desk_games values($1,$2,false,$3,1,'open',now(),null,$4,'standard')",[pin,owner,quiz,players]);
 const scalar=async(sql,args=[]) => (await db.query(sql,args)).rows[0].v;
 await db.query("select set_config('app.uid',$1,false)",[stranger]);
 assert.equal(await scalar("select room_tv_link($1,true) v",[pin]),null);
 await db.query("select set_config('app.uid',$1,false)",[owner]);
 const ticket=await scalar("select room_tv_link($1,true) v",[pin]);
 await db.exec("set role anon");
 let f=await scalar("select room_watch_action($1) v",[ticket]); 
 assert.equal(f.mode,mode);assert.equal(f.players[0].score,800);assert.equal(f.prompt,null);assert(!JSON.stringify(f).includes("PRIVATE_"));
 if(i===0){assert.equal(f.action.distance,2000);assert.equal(f.action.previous[0].score,800)}
 if(i===1){assert.equal(f.action.hits,1);assert.equal(f.action.roundHits,0)}
 if(i===2){assert.equal(f.action.sides[0].hits,1);assert.equal(f.action.sides[1].hits,0)}
 assert.equal(await scalar("select room_watch_action($1) v",[stranger]),null);
 await db.exec("reset role");
 assert.equal(await scalar("select room_tv_link($1,true,true) v",[pin]),ticket);
 f=await scalar("select room_watch_action($1) v",[ticket]);assert.equal(f.prompt,"QUESTION_2");assert(!JSON.stringify(f).includes("PRIVATE_"));
 await db.query("update desk_games set paused_at=now() where code=$1",[pin]);
 f=await scalar("select room_watch_action($1) v",[ticket]);assert.equal(f.phase,"paused");
 if(i===1)assert.equal(f.action.hits,1);
 await db.query("update desk_games set phase='reveal',paused_at=null where code=$1",[pin]);
 f=await scalar("select room_watch_action($1) v",[ticket]);assert.equal(f.players[0].score,1800);assert(!JSON.stringify(f).includes("PRIVATE_"));
 if(i===1){assert.equal(f.action.hits,3);assert.equal(f.action.roundHits,2)}
 if(i===2){assert.equal(f.action.sides[0].hits,2);assert.equal(f.action.sides[1].hits,1)}
 await db.query("update desk_games set archived=true where code=$1",[pin]);assert.equal(await scalar("select room_watch_action($1) v",[ticket]),null);
 await db.query("update desk_games set archived=false where code=$1",[pin]);await scalar("select room_tv_link($1,false) v",[pin]);assert.equal(await scalar("select room_watch_action($1) v",[ticket]),null);
 }
 }finally{await db.close()}
});

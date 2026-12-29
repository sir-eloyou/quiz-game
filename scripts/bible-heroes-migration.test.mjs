import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { SCRIPTURE_HEROES as roster } from "../src/lib/scriptureHeroes.ts";
const db=new PGlite({extensions:{pgcrypto}});
const teacher=crypto.randomUUID(),classId=crypto.randomUUID(),quizId=crypto.randomUUID(),classicRoom=crypto.randomUUID();
await db.exec(`create schema auth; create schema extensions; create role anon; create role authenticated; create table auth.users(id uuid primary key); insert into auth.users values('${teacher}'); create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$; grant usage on schema auth to authenticated; create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$; create publication supabase_realtime;`);
const dir="supabase/migrations", newest="20261227140000_quiz_bible_heroes.sql";
const migrations=readdirSync(dir).filter(n=>n.endsWith(".sql")).sort();
for(const name of migrations.filter(n=>n<newest))await db.exec(readFileSync(dir+"/"+name,"utf8"));
const migration=readFileSync(dir+"/"+newest,"utf8");
const snapshot=async()=>(await db.query("select md5(pg_get_functiondef('public.join_game(text,text,text,text,text)'::regprocedure)) as classic, md5(pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure)) as classroom, pg_get_constraintdef(oid) as definition from pg_constraint where conrelid='public.players'::regclass and conname='players_character_id_check'")).rows;
const before=await snapshot();await db.exec(migration.replace(/commit;\s*$/i,"rollback;"));assert.deepEqual(await snapshot(),before);
await db.exec(migration);assert.notDeepEqual(await snapshot(),before);
// Apply later migrations in their actual deployment order before exercising current behavior.
for(const name of migrations.filter(n=>n>newest))await db.exec(readFileSync(dir+"/"+name,"utf8"));
await db.query("insert into public.quizzes(id, owner, title) values($1,$2,$3)",[quizId,teacher,"Synthetic migration quiz"]);
await db.query("insert into public.games(id,quiz_id,host_id,join_code) values($1,$2,$3,$4)",[classicRoom,quizId,teacher,"123456"]);
await db.exec("set role anon");
for(const [i,id] of ["fox",...roster.map(h=>h.id)].entries()){
 const {rows:[row]}=await db.query("select public.join_game($1,$2,$3,$4,$5) as data",["123456","Fixture-"+i,id,"orange","none"]);
 assert.equal(row.data.character_id,id);
}
await assert.rejects(db.query("select public.join_game($1,$2,$3,$4,$5)",["123456","Fixture-invalid","invalid-hero","orange","none"]));
await db.exec("reset role");
const as=uid=>db.exec(`set role ${uid?"authenticated":"anon"}; set test.uid='${uid}'`);
const rpc=async(op,args)=>(await db.query("select classroom($1,$2) as data",[op,JSON.stringify(args)])).rows[0].data;
const students=roster.map((h,i)=>({id:String(i+1).padStart(3,"0"),name:"Student "+i}));
const pins=students.map(s=>({id:s.id,pin:"123456"}));
await as(teacher);await rpc("roster",{id:classId,name:"Synthetic",students,pins});
const classroomQuiz={id:quizId,title:"Synthetic",bonus:false,speed:false,questions:[{kind:"Multiple choice",seconds:90,points:1000,options:[{id:"a",text:"A"},{id:"b",text:"B"}],key:["a"]}]};
await db.query("insert into desk_docs(id,kind,data) values($1,'quiz',$2)",[quizId,JSON.stringify(classroomQuiz)]);
const code=await rpc("host",{classId,quiz:classroomQuiz});
await as("");
for(const [i,hero] of roster.entries()){
 const token=await rpc("join",{code,name:"Fixture "+i,student:students[i].id,pin:"123456",look:{characterId:hero.id,color:"purple",item:"glasses",hair:"buns",outfit:"scarf",face:"111111"}});
 assert.equal(typeof token,"string");
 const state=await rpc("state",{code,token});
 assert.ok(state.board.some(p=>p.look.characterId===hero.id&&p.look.color==="purple"&&p.look.hair==="buns"&&p.look.outfit==="scarf"&&p.look.item==="glasses"&&p.look.face==="111111"));
}
console.log("PASS migration rollback; 32 scripture IDs + legacy Fox accepted in Classic; all 32 free in classroom; invalid ID rejected");
await db.close();

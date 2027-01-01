import {PGlite} from "@electric-sql/pglite";
import {pgcrypto} from "@electric-sql/pglite/contrib/pgcrypto";
import {readFileSync,readdirSync} from "node:fs";
export async function connectionFixture({deferPrivateLinkSunset=false}={}){
 const db=new PGlite({extensions:{pgcrypto}});
 await db.exec(`create schema auth;create schema extensions;create role anon;create role authenticated;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz);create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('test.session',true),'email_confirmed_at','2026-01-01')$$;
 grant usage on schema auth to anon,authenticated;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);
 create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
 create publication supabase_realtime;`);
 for(const name of readdirSync("supabase/migrations").filter(x=>x.endsWith(".sql")).sort()){
   if(deferPrivateLinkSunset&&name==="20270114120000_private_quiz_link_sunset.sql")continue;
   try{await db.exec(readFileSync("supabase/migrations/"+name,"utf8"))}catch(e){throw Error(name+": "+e.message,{cause:e})}
 }
 for(const name of ["student_identity","linked_room_admission","linked_student_rewards","linked_hero_unlock"]){
  try{await db.exec(readFileSync("supabase/review/"+name+".sql","utf8"))}catch(e){throw Error(name+": "+e.message,{cause:e})}
 }
 return db;
}

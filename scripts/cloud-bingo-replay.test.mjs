import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PGlite} from "@electric-sql/pglite";

test("winning cards are owner-only, TV opt-in, scoped and revocable",async()=>{
 const db=new PGlite(),q=async(s,a=[])=>(await db.query(s,a)).rows;
 const one=async(s,a=[])=>Object.values((await q(s,a))[0])[0];
 const owner="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222",
  player="33333333-3333-4333-8333-333333333333",ticket="44444444-4444-4444-8444-444444444444",
  sid="55555555-5555-4555-8555-555555555555";
 try{
 await db.exec(`
 create role anon;create role authenticated;
 create schema auth;create schema classroom_private;create schema quest_private;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table public.desk_games(code text primary key,owner uuid,archived boolean default false,phase text,quiz jsonb,players jsonb);
 create table classroom_private.bingo_rooms(code text primary key,session_id uuid,team_count int default 0,phase text default 'complete');
 create table classroom_private.bingo_seats(code text,player uuid,card int[],card2 int[],card3 int[],extra_status text,drawn int[],won_at timestamptz);
 create table classroom_private.bingo_teams(code text,team int,card int[],drawn int[],won_at timestamptz);
 create table classroom_private.bingo_bonuses(session_id uuid,player uuid,coins int);
 create table quest_private.room_screens(ticket uuid,room text,viewer_owner uuid,expires timestamptz);
 create function public.room_watch_action(ticket_id uuid) returns jsonb language sql stable as
 $$select '{}'::jsonb from quest_private.room_screens where ticket=ticket_id and expires>now()$$;
 create function quest_private.screen_hero(candidate text) returns text language sql immutable as
 $$select case when candidate='fox' then candidate else 'fox' end$$;
 `);
 const base=await readFile("supabase/review/classroom_bingo.sql","utf8");
 const line=base.match(/create function classroom_private\.bingo_line\([\s\S]*?\n\$\$;/)?.[0];
 assert.ok(line);await db.exec(line);
 await db.exec(await readFile("supabase/review/bingo_winning_cards.sql","utf8"));
 assert.equal(await one("select has_function_privilege('anon','public.bingo_share_winners(text,boolean)','execute')"),false);
 assert.equal(await one("select has_function_privilege('authenticated','public.bingo_share_winners(text,boolean)','execute')"),true);
 assert.equal(await one("select has_function_privilege('anon','public.bingo_winning_cards(text,uuid)','execute')"),true);
 const card=Array.from({length:25},(_,i)=>Math.floor(i%5)*15+Math.floor(i/5)+1);
 await q("insert into public.desk_games values('1234567',$1,false,'finished',$2::jsonb,$3::jsonb)",[owner,JSON.stringify({bingo:true}),JSON.stringify([{id:player,name:"Private Name",student:"Private ID",token:"secret",look:{characterId:"fox"}}])]);
 await q("insert into classroom_private.bingo_rooms(code,session_id) values('1234567',$1)",[sid]);
 await q("insert into classroom_private.bingo_seats values('1234567',$1,$2,$2,null,'none',$3,now())",[player,card,card.slice(0,5)]);
 await q("insert into classroom_private.bingo_bonuses values($1,$2,50)",[sid,player]);
 await q("insert into quest_private.room_screens values($1,'1234567',$2,now()+interval '1 hour')",[ticket,owner]);
 const read=async(code,t)=>one("select public.bingo_winning_cards($1,$2)",[code,t]);
 const uid=async(id)=>q("select set_config('test.uid',$1,false)",[id]);
 assert.deepEqual(await read(null,ticket),[]);
 assert.deepEqual(await read("1234567",null),[]);
 await uid(other);
 assert.deepEqual(await read("1234567",null),[]);
 await assert.rejects(()=>one("select public.bingo_share_winners('1234567',true)"),/unavailable/);
 await uid(owner);
 const own=await read("1234567",null);
 assert.equal(own.length,1);assert.equal(own[0].coins,50);assert.deepEqual(own[0].card,card);
 assert.doesNotMatch(JSON.stringify(own),/Private Name|Private ID|secret|33333333/);
 assert.deepEqual(await read(null,ticket),[]);
 assert.equal(await one("select public.bingo_share_winners('1234567',true)"),true);
 assert.deepEqual(await read(null,ticket),own);
 assert.deepEqual(await read("1234567",ticket),[]);
 assert.equal(await one("select public.bingo_share_winners('1234567',false)"),false);
 assert.deepEqual(await read(null,ticket),[]);
 await one("select public.bingo_share_winners('1234567',true)");
 await q("update quest_private.room_screens set expires=now()-interval '1 second'");
 assert.deepEqual(await read(null,ticket),[]);
 // Team cards must come from the verified team, not an individual card.
 await q("update classroom_private.bingo_rooms set team_count=1");
 await q("update public.desk_games set players=jsonb_set(players,'{0,team}','0')");
 await q("insert into classroom_private.bingo_teams values('1234567',0,$1,$2,now())",[card,card.slice(0,5)]);
 const team=await read("1234567",null);
 assert.equal(team.length,1);assert.deepEqual(team[0].card,card);
 await q("update classroom_private.bingo_teams set drawn='{}'");
 assert.deepEqual(await read("1234567",null),[]);
 await q("update classroom_private.bingo_rooms set phase='open'");
 assert.deepEqual(await read("1234567",null),[]);
 await assert.rejects(()=>one("select public.bingo_share_winners('1234567',true)"),/unavailable/);
 await q("update public.desk_games set phase='open'");
 assert.deepEqual(await read("1234567",null),[]);
 await assert.rejects(()=>one("select public.bingo_share_winners('1234567',true)"),/unavailable/);
 assert.equal(await one("select count(*)::int from classroom_private.bingo_bonuses"),1);
 }finally{await db.close()}
});

import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {fixture} from './quest-fixture.mjs';
const f=await fixture(),{db,as,sql,owner,member,reviewer,id,classId,source,run,share}=f;
const api=async(fn,...args)=>(await db.query('select public.'+fn+' as v',args)).rows[0].v;
const resolve=(code,purpose)=>api('cq_resolve_short_code($1,$2)',code,purpose);
const quizCodes=(ids)=>api('cq_public_quiz_codes($1::uuid[])',ids);
const roomCode=code=>api('cq_room_short_code($1)',code);
const classroom=(op,args)=>api('classroom($1,$2)',op,JSON.stringify(args));
const shape=/^(?=.*[A-Z])(?=.*[2-9])[A-HJ-KM-NP-Z2-9]{6}$/;
try{
 await as(owner);const oldPublic=await share('pending');await as(reviewer);await run('approve',{code:oldPublic});
 await db.exec('reset role;create publication supabase_realtime;');
 for(const name of ['0001_quiz_editor','0002_game_lobby','0003_question_loop','0004_scoring','0005_character_avatars','20261224175247_quiz_stage'])await db.exec(sql(name));
 await db.exec("alter table desk_games add guest_room boolean not null default false, add challenge text default 'standard';");
 const oldClassic=crypto.randomUUID(),classicQuiz=crypto.randomUUID();
 await db.query("insert into quizzes(id,owner,title) values($1,$2,'Legacy classic')",[classicQuiz,owner]);
 await db.query("insert into games(id,quiz_id,host_id,join_code,status) values($1,$2,$3,'123456','lobby')",[oldClassic,classicQuiz,owner]);
 const roster={id:classId,name:'Synthetic classroom',students:[{id:'synthetic-student',name:'Fictional Student'}]};
 const quiz={...source,questions:source.questions.map(q=>({...q,seconds:30,points:1000}))};
 await db.query("insert into desk_games(code,owner,quiz,roster) values('1234567',$1,$2,$3)",[owner,JSON.stringify(quiz),JSON.stringify(roster)]);
 await db.exec(sql('20270103120000_room_tv'));
 await db.exec(sql('20270111120000_public_game_short_codes'));
 await as();const alias=(await quizCodes([oldPublic]))[oldPublic];assert.match(alias,shape);assert.equal(await resolve(alias.toLowerCase(),'quiz'),oldPublic);assert.equal(await resolve(alias.slice(0,3)+'-'+alias.slice(3),'quiz'),oldPublic);
 assert.equal(await resolve(alias,'game'),null);assert.equal(await resolve(alias,'history'),null);assert.equal(await resolve('OOOOO2','quiz'),null);assert.equal(await resolve('ABCDEFG','quiz'),null);assert.equal(await resolve('123456','game'),null);
 assert.equal((await run('open',{code:oldPublic})).title,'Clouds');assert.equal((await run('open',{code:await resolve(alias,'quiz')})).title,'Clouds');assert(!JSON.stringify(await run('open',{code:oldPublic})).includes('rain'));
 await assert.rejects(db.query('select * from quest_private.short_codes'));await assert.rejects(db.query('select * from quest_private.short_code_limits'));await assert.rejects(db.query('select quest_private.random_short_code()'));await assert.rejects(roomCode('1234567'));
 await as(owner);assert.equal(await roomCode('1234567'),null);assert.equal(await roomCode('123456'),null);
 // New pending is not public; approval creates a new alias and revokes old public.
 const next=await share('pending');await as();assert.deepEqual(await quizCodes([next]),{});await as(reviewer);await run('approve',{code:next});
 await as();const alias2=(await quizCodes([next]))[next];assert.match(alias2,shape);assert.notEqual(alias2,alias);assert.equal(await resolve(alias,'quiz'),null);assert.equal(await resolve(alias2,'quiz'),next);
 // Expiry and archived source are checked again on every resolution.
 await db.exec("reset role;update quest_private.editions set expires=now()-interval '1 second' where code='"+next+"'");await as();assert.equal(await resolve(alias2,'quiz'),null);assert.deepEqual(await quizCodes([next]),{});
 await db.exec("reset role;update quest_private.editions set expires=null where code='"+next+"';update desk_docs set data=data||'{\"archived\":true}' where id='"+id+"'");await as();assert.equal(await resolve(alias2,'quiz'),null);assert.deepEqual(await quizCodes([next]),{});
 await db.exec("reset role;update desk_docs set data=data-'archived' where id='"+id+"'");await as(owner);const link=await share('link',true);const privateCode=await share('class');const invite=await run('invite',{classId});await as();assert.deepEqual(await quizCodes([link,privateCode,invite]),{});assert.equal(await resolve(alias2,'quiz'),null);assert.equal(await resolve(invite,'quiz'),null);await assert.rejects(run('open',{code:privateCode}));
 // Canonical IDs/credentials remain valid, and link-only editions never get aliases.
 await as(owner);const guestLink=await share('link',true);await as();assert.deepEqual(await quizCodes([guestLink]),{});assert.equal((await run('open',{code:guestLink})).title,'Clouds');
 await as(member);await run('join',{code:invite});await assert.rejects(run('join',{code:invite}));
 // New room aliases are unique and map only to canonical IDs; host-only display.
 const newClassic=crypto.randomUUID();
 await db.exec('reset role');
 await db.query("insert into games(id,quiz_id,host_id,join_code,status) values($1,$2,$3,'345678','lobby')",[newClassic,classicQuiz,owner]);
 await db.query("insert into desk_games(code,owner,quiz,roster,guest_room) values('3456789',$1,$2,$3,false),('4567890',$1,$2,$3,true)",[owner,JSON.stringify(quiz),JSON.stringify(roster)]);
 await db.query("insert into desk_pins(owner,class_id,student,hash) values($1,$2,'synthetic-student',extensions.crypt('363636',extensions.gen_salt('bf',4)))",[owner,classId]);
 await as(owner);const classic=await roomCode('345678'),classRoom=await roomCode('3456789'),guestRoom=await roomCode('4567890');for(const x of [classic,classRoom,guestRoom])assert.match(x,shape);assert.equal(new Set([classic,classRoom,guestRoom,alias,alias2]).size,5);
 await as(member);assert.equal(await roomCode('3456789'),null);await as();assert.equal(await resolve(classRoom,'game'),'3456789');assert.equal(await resolve(guestRoom.toLowerCase(),'game'),'4567890');assert.equal(await resolve(classic,'game'),'345678');assert.equal(await resolve(classRoom,'quiz'),null);assert.equal(await resolve(guestRoom,'history'),null);
 const look={characterId:'fox',color:'orange',item:'none'};const resolved=await resolve(classRoom,'game');
 const wrong=await classroom('join',{code:resolved,student:'synthetic-student',pin:'010101',name:'Student',look});assert(wrong.error);
 const token=await classroom('join',{code:resolved,student:'synthetic-student',pin:'363636',name:'Student',look});assert.match(token,/^[0-9a-f-]{36}$/i);assert.notEqual(token,classRoom);assert.equal(await classroom('join',{code:resolved,student:'synthetic-student',pin:'363636',name:'Student',look}),token);
 assert((await classroom('state',{code:resolved,token})).mine);await assert.rejects(classroom('state',{code:resolved,token:classRoom}));
 assert((await api('join_game($1,$2,$3,$4,$5)',await resolve(classic,'game'),'Guest','fox','orange','none')).player_id);
 await as(owner);const ticket=await api('room_tv_link($1,$2)',resolved,true);assert.match(ticket,/^[0-9a-f-]{36}$/i);assert.notEqual(ticket,classRoom);await as();assert(await api('room_watch($1)',ticket));assert.equal(await resolve(ticket,'game'),null);
 await db.exec("reset role;update desk_games set phase='finished' where code='3456789';update games set status='finished' where join_code='345678'");await as();assert.equal(await resolve(classRoom,'game'),null);assert.equal(await resolve(classRoom,'history'),'3456789');assert.equal(await resolve(classic,'game'),null);
 await db.exec("reset role;update desk_games set archived=true where code='3456789';delete from desk_games where code='4567890';insert into desk_games(code,owner,quiz,roster,guest_room) values('4567890','"+owner+"','{}','{}',true)");await as();assert.equal(await resolve(classRoom,'history'),null);assert.equal(await resolve(guestRoom,'game'),null);await as(owner);assert.notEqual(await roomCode('4567890'),guestRoom);
 // Forced collision and repeated issuance: existing alias must be retained, not overwritten.
 await db.exec(`reset role;create sequence quest_private.short_collision_seq;create or replace function quest_private.random_short_code() returns text language sql volatile set search_path=pg_catalog,pg_temp as $$select case nextval('quest_private.short_collision_seq') when 1 then '${classic}' else 'K7F3QX' end$$;`);
 await db.query("insert into desk_games(code,owner,quiz,roster,guest_room) values('5678901',$1,'{}','{}',true)",[owner]);await as(owner);assert.equal(await roomCode('5678901'),'K7F3QX');assert.equal(await roomCode('345678'),classic);
 await db.exec("reset role;select quest_private.assign_short_code('room','5678901',null,null)");
 // Native PostgreSQL only: genuine independent connections exercise unique-index races.
 if(process.env.QUEST_TEST_PG_URL){const {Client}=await import('pg');await db.exec(`reset role;create sequence quest_private.short_concurrent_seq;create or replace function quest_private.random_short_code() returns text language sql volatile set search_path=pg_catalog,pg_temp as $$select (array['Y7K4MN','Y7K4MN','T2ABCD','T3ABCD','T4ABCD','T5ABCD','T6ABCD','T7ABCD','T8ABCD','T9ABCD','U2ABCD','U3ABCD'])[nextval('quest_private.short_concurrent_seq')]$$`);const clients=Array.from({length:8},()=>new Client({connectionString:process.env.QUEST_TEST_PG_URL}));await Promise.all(clients.map(c=>c.connect()));try{await Promise.all(clients.map((c,i)=>c.query("insert into public.desk_games(code,owner,quiz,roster,guest_room) values($1,$2,'{}','{}',true)",[String(6000000+i),owner])));const rows=(await db.query("select code,room_code from quest_private.short_codes where room_code between '6000000' and '6000007'")).rows;assert.equal(rows.length,8);assert.equal(new Set(rows.map(r=>r.code)).size,8);assert(rows.every(r=>shape.test(r.code)));console.log('PASS native PostgreSQL 8 independent connections, forced simultaneous alias collision, unique retry');}finally{await Promise.all(clients.map(c=>c.end()));}}
 // Non-owner request guessing is capped; account remains under separate bucket.
 await db.exec('reset role;truncate quest_private.short_code_limits');await as(member);for(let i=0;i<30;i++)assert.equal(await resolve('K7F3QX','game'),'5678901');assert.equal(await resolve('K7F3QX','game'),null);
 await db.exec('reset role;'+readFileSync('supabase/rollback/20270111120000_public_game_short_codes.sql','utf8'));
 await as();assert.equal((await run('open',{code:guestLink})).title,'Clouds');assert((await api('join_game($1,$2,$3,$4,$5)','123456','Legacy guest','fox','orange','none')).player_id);const oldSeat=await classroom('join',{code:'1234567',student:'synthetic-student',pin:'363636',name:'Legacy Student',look});assert.match(oldSeat,/^[0-9a-f-]{36}$/i);assert((await classroom('state',{code:'1234567',token:oldSeat})).mine);assert(await api('room_watch($1)',ticket)===null);
 console.log('PASS isolated rollback retains canonical classic, quiz and classroom token paths (archived TV remains denied)');
 console.log('PASS short-code shape, collision/retry, unique mapping, tombstones, public-only issuance, expired/revoked/private isolation, legacy/UUID links, classroom PIN and token reconnect, TV ticket separation, wrong purpose, owner-only display, account rate limit');
}finally{await db.close()}

// Local test-only fake server; never receives credentials or connects externally.
import http from "node:http";
export const ownerId="00000000-0000-4000-8000-000000000099";
export const quizId="00000000-0000-4000-8000-000000000001";
export const gameId="00000000-0000-4000-8000-000000000002";
const q={id:"q1",kind:"Multiple choice",text:"Which planet is closest to the Sun?",note:"Mercury follows the innermost orbit.",key:["a"],options:[{id:"a",text:"Mercury",match:""},{id:"b",text:"Venus",match:""}],seconds:30,points:1000};
const quiz={id:quizId,title:"Synthetic science review",grade:"6",subject:"Science",quarter:"1",speed:true,bonus:false,mix:false,shuffle:false,questions:[q]};
const group={id:"00000000-0000-4000-8000-000000000003",name:"Fixture class",students:[{id:"0011",name:"Sample Student A"},{id:"0012",name:"Sample Student B"}]};
const secondGroup={id:"00000000-0000-4000-8000-000000000004",name:"Fixture other section",students:[{id:"0021",name:"Sample Student C"}]};
const emptyGroup={id:"00000000-0000-4000-8000-000000000005",name:"Fixture no graded results",students:[]};
const look={characterId:"ot-deborah",color:"blue",item:"none"};
const date="2026-12-20T10:00:00Z";
const deskGame={code:"0000001",created:date,phase:"finished",quiz,roster:group,archived:false,players:group.students.map((s,i)=>({id:"p"+i,student:s.id,name:s.name,score:1000-i*100,streak:1,look,answers:{0:{value:["a"],ms:2500,points:1000-i*100,correct:i===0,streak:i===0?1:0}}}))};
const priorDeskGame={...deskGame,code:"0000002",created:"2026-11-15T10:00:00Z",players:deskGame.players.map(p=>({...p,score:0,answers:{0:{value:["b"],ms:2500,points:0,correct:false,streak:0}}}))};
const secondDeskGame={...deskGame,code:"0000003",roster:secondGroup,players:[{id:"other-p1",student:"0021",name:"Sample Student C",score:1000,streak:1,look,answers:{0:{value:["a"],ms:2500,points:1000,correct:true,streak:1}}}]};
const classicQuestion={id:"q1",text:q.text,time_limit:30,position:0,options:[{id:"a",text:"Mercury",is_correct:true,position:0},{id:"b",text:"Venus",is_correct:false,position:1}]};
const classicQuestions=Array.from({length:10},(_,i)=>({...classicQuestion,id:"q"+(i+1),position:i,text:i===0?classicQuestion.text:"Synthetic question "+(i+1),options:classicQuestion.options.map(o=>({...o,id:o.id+(i+1)}))}));
const classicGame={id:gameId,quiz_id:quizId,join_code:"000001",status:"lobby",host_id:ownerId,current_question_index:0,question_started_at:null,created_at:date,quizzes:{title:quiz.title}};
const user={id:ownerId,aud:"authenticated",role:"authenticated",email:"fixture@example.invalid",email_confirmed_at:date,created_at:date,updated_at:date,app_metadata:{provider:"email",providers:["email"]},user_metadata:{},identities:[]};
const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
const token=`${b64({alg:"HS256",typ:"JWT"})}.${b64({sub:ownerId,exp:Math.floor(Date.now()/1000)+86400,role:"authenticated",aud:"authenticated"})}.synthetic-test-only`;
export const cookieValue="base64-"+b64({access_token:token,refresh_token:"synthetic-test",token_type:"bearer",expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86400,user});
export let populated=false;
let teacherFixture=null;
export const setTeacherFixture=value=>{teacherFixture=value};
export const setPopulated=(value)=>{populated=value};
// Explicitly opt into synthetic editor question lists without changing other fixture runs.
export const setEditorQuestions=(questions)=>{quiz.questions=questions};
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,"http://127.0.0.1:54321");
 res.setHeader("Access-Control-Allow-Origin","http://127.0.0.1:3000");
 res.setHeader("Access-Control-Allow-Headers","*");
 res.setHeader("Access-Control-Allow-Methods","GET, OPTIONS, POST");
 res.setHeader("Content-Type","application/json");
 if(req.method==="OPTIONS"){res.writeHead(204);return res.end()}
 if(req.method==="POST"&&url.pathname==="/rest/v1/rpc/quest_student_identity"&&teacherFixture){
   let raw="";for await(const chunk of req)raw+=chunk;let body;try{body=JSON.parse(raw)}catch{body={}};
   if(body.op==="teacher_classes")return res.end(JSON.stringify({classes:[teacherFixture]}));
 }
 if(req.method==="POST"&&url.pathname==="/rest/v1/rpc/quest_access"){
   let raw="";for await(const chunk of req)raw+=chunk;
   let body;try{body=JSON.parse(raw)}catch{body={}};
   if(body.op==="library"||body.op==="queue"){
     const entries=body.op==="library"&&populated?[{title:"Synthetic public science quiz",code:quizId,count:10,access:"public",guests:true,accountCount:0,guestCount:0,questions:[q]}]:[];
     return res.end(JSON.stringify(entries));
   }
 }
 if(req.method!=="GET"&&req.method!=="HEAD"){res.writeHead(405);return res.end(JSON.stringify({message:"Fixture is read-only; no writes"}))}
 let body=[];
 if(url.pathname==="/auth/v1/user")body=user;
 else if(url.pathname==="/rest/v1/desk_docs")body=[{kind:"quiz",data:quiz},{kind:"class",data:group},{kind:"class",data:secondGroup},{kind:"class",data:emptyGroup}];
 else if(url.pathname==="/rest/v1/desk_games")body=[deskGame,priorDeskGame,secondDeskGame];
 else if(url.pathname==="/rest/v1/quizzes")body=url.searchParams.has("id")?{id:quizId,title:quiz.title,questions:classicQuestions}:[{id:quizId,title:quiz.title,updated_at:date,questions:[{count:10}]}];
 else if(url.pathname==="/rest/v1/games")body=url.searchParams.has("id")?classicGame:[classicGame];
 else if(url.pathname==="/rest/v1/questions")body=classicQuestions;
 else if(url.pathname==="/rest/v1/players")body=group.students.map((s,i)=>({id:"p"+i,nickname:s.name,joined_at:date,score:0,character_id:"ot-deborah",character_color:"blue",character_item:"none"}));
 else {res.writeHead(404);return res.end(JSON.stringify({message:"Unmodeled fixture request"}))}
 res.setHeader("Content-Range",Array.isArray(body)?`0-${Math.max(0,body.length-1)}/${body.length}`:"0-0/1");
 res.end(JSON.stringify(body))
});
export default server;
if(process.argv[1]?.endsWith("responsive-review-fixture.mjs")) server.listen(54321,"127.0.0.1");

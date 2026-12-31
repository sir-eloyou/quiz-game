// Synthetic-only fixture for the two existing owned quiz data models.
import http from "node:http";
export const ownerId="00000000-0000-4000-8000-000000000099";
export const copyId="00000000-0000-4000-8000-000000000001", originalId="00000000-0000-4000-8000-000000000006", archivedId="00000000-0000-4000-8000-000000000007", otherId="00000000-0000-4000-8000-000000000008";
export const shareId="00000000-0000-4000-8000-000000000009",shareCode="K7F3QX";
export const groupId="00000000-0000-4000-8000-000000000003";
const otherOwner="00000000-0000-4000-8000-000000000088", gameId="00000000-0000-4000-8000-000000000002",date="2026-12-20T10:00:00Z";
const q={id:"q1",kind:"Multiple choice",text:"Which planet is closest to the Sun?",note:"Mercury follows the innermost orbit.",key:["a"],options:[{id:"a",text:"Mercury",match:""},{id:"b",text:"Venus",match:""}],seconds:30,points:1000};
const classroom={id:copyId,title:"Synthetic science review",grade:"6",subject:"Science",quarter:"1",speed:true,bonus:false,mix:false,shuffle:false,questions:[q]};
const archived={...classroom,id:archivedId,title:"Archived classroom copy",archived:true};
const group={id:groupId,name:"Fixture class",students:[{id:"0011",name:"Sample Student A"}]};
const docRows=[{kind:"quiz",data:classroom,owner:ownerId},{kind:"quiz",data:archived,owner:ownerId},{kind:"class",data:group,owner:ownerId},{kind:"quiz",data:{...classroom,id:otherId,title:"PRIVATE FOREIGN CLASSROOM"},owner:otherOwner}];
const classicQuestion={id:"q1",text:"What is kindness?",time_limit:30,position:0,options:[{id:"a",text:"Helping",is_correct:true,position:0},{id:"b",text:"Ignoring",is_correct:false,position:1}]};
const originalRows=[{id:originalId,title:"Original scripture quiz",owner:ownerId,updated_at:date,questions:[classicQuestion]},{id:copyId,title:"Original science version",owner:ownerId,updated_at:date,questions:[classicQuestion]},{id:archivedId,title:"Original archived version",owner:ownerId,updated_at:date,questions:[classicQuestion]},{id:otherId,title:"PRIVATE FOREIGN ORIGINAL",owner:otherOwner,updated_at:date,questions:[classicQuestion]}];
const user={id:ownerId,aud:"authenticated",role:"authenticated",email:"fixture@example.invalid",email_confirmed_at:date,created_at:date,updated_at:date,app_metadata:{provider:"email",providers:["email"]},user_metadata:{},identities:[]};
const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
const token=`${b64({alg:"HS256",typ:"JWT"})}.${b64({sub:ownerId,exp:Math.floor(Date.now()/1000)+86400,role:"authenticated",aud:"authenticated"})}.synthetic-test-only`;
export const cookieValue="base64-"+b64({access_token:token,refresh_token:"synthetic-test",token_type:"bearer",expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86400,user});
export const writes=[],reads=[];
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,"http://127.0.0.1:54321"), params=url.searchParams;
 res.setHeader("Access-Control-Allow-Origin","http://127.0.0.1:3000");res.setHeader("Access-Control-Allow-Headers","*");res.setHeader("Access-Control-Allow-Methods","GET,OPTIONS,POST");res.setHeader("Content-Type","application/json");
 if(req.method==="OPTIONS"){res.writeHead(204);return res.end()}
 const fail=(status,message)=>{res.writeHead(status);res.end(JSON.stringify({message}))};
 if(url.pathname==="/auth/v1/user")return res.end(JSON.stringify(user));
 if(req.method==="POST"){
   let raw="";for await(const c of req)raw+=c;const data=JSON.parse(raw);
   // Phase 3 history is a stable, authenticated SELECT RPC, not a mutation.
   if(url.pathname==="/rest/v1/rpc/quest_history"){
     if(req.headers.authorization!=="Bearer "+token)return fail(403,"Owner session required for history");
     if(typeof data.archived_only!=="boolean"||typeof data.search_text!=="string"||typeof data.status_filter!=="string"||!["", "finished", "active"].includes(data.status_filter))return fail(400,"Invalid history query");
     reads.push({path:url.pathname,data});return res.end(JSON.stringify({rows:[],more:false}));
   }
   if(url.pathname==="/rest/v1/rpc/quest_access"){
    if(data.op==="library")return res.end("[]");
    if(data.op==="status")return res.end(JSON.stringify([{code:shareId,access:"link",guests:false,expires:"2027-01-31T00:00:00Z",guestCount:0,accountCount:0}]));
    if(data.op==="open"&&data.args?.code===shareId)return res.end(JSON.stringify({title:"Synthetic shared quiz",access:"link",questions:[]}));
   }
   if(url.pathname==="/rest/v1/rpc/cq_owned_share_codes")return res.end(JSON.stringify({[shareId]:shareCode}));
   if(url.pathname==="/rest/v1/rpc/cq_resolve_short_code")return res.end("null");
   if(url.pathname==="/rest/v1/rpc/cq_resolve_shared_quiz_code")return res.end(JSON.stringify(data.p_code===shareCode?shareId:null));
   if(url.pathname==="/rest/v1/rpc/quest_moderation_role")return res.end("null");
   if(url.pathname==="/rest/v1/rpc/quest_student_identity")return res.end("null");
   writes.push({path:url.pathname,data});
   if(url.pathname==="/rest/v1/rpc/classroom"&&["host","host_unified","arena","racing","teams"].includes(data.op))return res.end(JSON.stringify(data.op==="host"||data.op==="host_unified"?"1234567":true));
   if(url.pathname==="/rest/v1/desk_docs"&&data.id===originalId&&!docRows.some(d=>d.owner===ownerId&&d.data.id===data.id)){docRows.push({...data,owner:ownerId});res.writeHead(201);return res.end(JSON.stringify(null))}
   return fail(405,"Unexpected fixture write");
 }
 if(req.method!=="GET"&&req.method!=="HEAD")return fail(405,"Read only");
 reads.push({path:url.pathname,params:Object.fromEntries(params)});
 let body=[];
 const scope=(field)=>params.get(field)==="eq."+ownerId;
 if(url.pathname==="/rest/v1/desk_docs"){
  if(!scope("owner"))return fail(403,"Explicit owner scope required");
  body=docRows.filter(d=>d.owner===ownerId&&(!params.has("kind")||params.get("kind").startsWith("in.")||params.get("kind")==="eq."+d.kind)&&(!params.has("id")||params.get("id")==="eq."+d.data.id));
  if(params.has("id"))body=body[0]??null;
 }else if(url.pathname==="/rest/v1/desk_games"){if(!scope("owner"))return fail(403,"Explicit owner scope required");}
 else if(url.pathname==="/rest/v1/quizzes"){
  if(!scope("owner"))return fail(403,"Explicit owner scope required");
  const data=originalRows.filter(d=>d.owner===ownerId&&(!params.has("id")||params.get("id")==="eq."+d.id));
  const projected=data.map(d=>({...d,questions:params.get("select")?.includes("questions(count)")?[{count:d.questions.length}]:d.questions}));
  body=params.has("id")?(projected[0]??null):projected;
 }else if(url.pathname==="/rest/v1/games"){
  if(!scope("host_id"))return fail(403,"Explicit host scope required");
  body=[{id:gameId,quiz_id:originalId,join_code:"000001",status:"lobby",created_at:date}];
 }else return fail(404,"Unmodeled fixture request");
 res.setHeader("Content-Range",Array.isArray(body)?`0-${Math.max(0,body.length-1)}/${body.length}`:"0-0/1");
 res.end(JSON.stringify(body));
});
export default server;

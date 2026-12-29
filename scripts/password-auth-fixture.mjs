// Isolated synthetic auth service, local test only. Never logs credentials.
import http from "node:http";
import {randomUUID} from "node:crypto";
const date="2026-12-29T00:00:00Z";
const people=new Map([
 ["existing@example.invalid",{id:"00000000-0000-4000-8000-000000000099",password:"ExistingFixture!123",verified:true}],
 ["magic@example.invalid",{id:"00000000-0000-4000-8000-000000000098",password:null,verified:true}],
]);
const sessions=new Map(), codes=new Map();
const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
function user(email,person){return {id:person.id,aud:"authenticated",role:"authenticated",email,email_confirmed_at:person.verified?date:undefined,created_at:date,updated_at:date,app_metadata:{provider:"email",providers:["email"]},user_metadata:{},identities:[]};}
function session(email,person){const id=randomUUID(), token=b64({alg:"HS256",typ:"JWT"})+"."+b64({sub:person.id,session_id:id,exp:Math.floor(Date.now()/1000)+86400,role:"authenticated",aud:"authenticated"})+".synthetic-test-only";sessions.set(token,email);return {access_token:token,refresh_token:"synthetic-"+id,token_type:"bearer",expires_in:86400,user:user(email,person)};}
let lastAttempt=null;
const server=http.createServer(async(req,res)=>{
const url=new URL(req.url,"http://127.0.0.1:54321");
res.setHeader("Content-Type","application/json");
const answer=(body,status=200)=>{res.writeHead(status);res.end(JSON.stringify(body));};
const error=(code="invalid_credentials",status=400)=>answer({code,error_code:code,msg:"synthetic provider error",message:"synthetic provider error"},status);
const auth=req.headers.authorization?.split(" ")[1];const logged=sessions.get(auth);
let body={};try{const chunks=[];for await(const chunk of req)chunks.push(chunk); if(chunks.length)body=JSON.parse(Buffer.concat(chunks));}catch{return error("bad_json")}
const email=body.email;
if (url.pathname==="/fixture/attempt") return answer({attempt:lastAttempt});
if (url.searchParams.has("redirect_to")) lastAttempt=new URL(url.searchParams.get("redirect_to")).searchParams.get("attempt");
if(url.pathname==="/auth/v1/user"&&req.method==="GET")return logged?answer(user(logged,people.get(logged))):error("bad_jwt",401);
if(url.pathname==="/auth/v1/user"&&req.method==="PUT"&&logged){people.get(logged).password=body.password;return answer(user(logged,people.get(logged)));}
if(url.pathname==="/auth/v1/token"&&url.searchParams.get("grant_type")==="password"){
 const item=people.get(email);return item?.verified&&item.password===body.password?answer(session(email,item)):error();
}
if(url.pathname==="/auth/v1/signup"){
 if(!people.has(email))people.set(email,{id:randomUUID(),password:body.password,verified:false});
 return answer(user(email,people.get(email)));
}
if(url.pathname==="/auth/v1/recover"||url.pathname==="/auth/v1/resend"||url.pathname==="/auth/v1/otp"){
 if(email==="throttle@example.invalid")return error("over_email_send_rate_limit",429);
 if(url.pathname.endsWith("/recover"))return answer({});
 return answer({});
}
if(url.pathname==="/auth/v1/verify"){
 const parts=String(body.token_hash).split("|"), target=parts[1], t=parts[0];
 if(body.type!==t||!people.has(target)||codes.has(body.token_hash))return error("otp_expired");
 codes.set(body.token_hash,true); const p=people.get(target);p.verified=true;
 return answer(session(target,p));
}
if(url.pathname==="/auth/v1/token"&&url.searchParams.get("grant_type")==="pkce"){
 const [type,target]=String(body.auth_code).split("|");
 if(!body.code_verifier||codes.has(body.auth_code)||!people.has(target))return error("otp_expired");
 codes.set(body.auth_code,true);const p=people.get(target);p.verified=true;return answer(session(target,p));
}
if(url.pathname==="/auth/v1/logout"){if(logged)sessions.delete(auth);return answer({});}
if(url.pathname.startsWith("/rest/v1/")){res.setHeader("Content-Range","0-0/0");return answer([]);}
return error("unmodeled_fixture",404);
});
server.listen(54321,"127.0.0.1");

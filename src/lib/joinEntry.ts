// Normalize user-entered codes and trusted Covenant Quest links without navigating to external URLs.
const SHORT=/^(?=.*[A-Z])(?=.*[2-9])[A-HJ-KM-NP-Z2-9]{6}$/;
const ROOM=/^\d{6,7}$/;
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export type JoinEntry={kind:"room"|"short"|"id"|"quiz"|"invite";value:string};
export function parseJoinEntry(raw:string,origin="https://covenantquest.vercel.app"):JoinEntry|null{
 let value=raw.trim();if(!value||value.length>400)return null;
 let explicit:"quiz"|"invite"|undefined;
 if(/^https?:\/\//i.test(value)){
  try{
   const url=new URL(value);
   const hosts=new Set([new URL(origin).host,"covenantquest.vercel.app","quiz-game-gold.vercel.app"]);
   if(!hosts.has(url.host)||!["http:","https:"].includes(url.protocol))return null;
   if(url.pathname==="/join"){value=url.searchParams.get("code")||"";}
   else if(url.pathname==="/library"){
    const hash=new URLSearchParams(url.hash.slice(1));
    if(hash.has("invite")){explicit="invite";value=hash.get("invite")||""}
    else if(hash.has("quiz")){explicit="quiz";value=hash.get("quiz")||""}
    else return null;
   }else return null;
  }catch{return null}
 }else if(/^#?(quiz|invite)=/i.test(value)){
  const match=value.match(/^#?(quiz|invite)=(.*)$/i)!;
  explicit=match[1].toLowerCase() as "quiz"|"invite";value=match[2];
 }
 value=value.trim();
 if(explicit==="invite")return UUID.test(value)?{kind:"invite",value:value.toLowerCase()}:null;
 if(explicit==="quiz"&&UUID.test(value))return {kind:"quiz",value:value.toLowerCase()};
 if(UUID.test(value))return {kind:"id",value:value.toLowerCase()};
 const normalized=value.replace(/[\s-]/g,"").toUpperCase();
 if(SHORT.test(normalized))return {kind:explicit==="quiz"?"quiz":"short",value:normalized};
 if(!explicit&&ROOM.test(normalized))return {kind:"room",value:normalized};
 return null;
}

import { db } from "@/classroom/model";
export type TvPairKind = "room" | "match" | "group";
export type TvPair = {kind: TvPairKind | "demo"; ticket: string};
export const TV_CODE = /^\d{6}$/;
export const TV_TICKET = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export function legacyTvPath(kind: TvPairKind, ticket: string) {
  return "/watch#" + (kind === "match" ? "" : kind + ":") + ticket;
}
export async function tvShareUrl(kind: TvPairKind, ticket: string, origin: string) {
  if (!TV_TICKET.test(ticket)) throw Error("Invalid TV ticket");
  const {data,error}=await db().rpc("cq_tv_pair_issue",{p_kind:kind,p_ticket:ticket})
    .abortSignal(AbortSignal.timeout(8000));
  // Existing installations without the additive pairing SQL retain the
  // original, secure capability link rather than an unusable numeric code.
  if (error && ["PGRST202","42883"].includes(error.code ?? "")) return origin+legacyTvPath(kind,ticket);
  if (error || typeof data!=="string" || !TV_CODE.test(data)) throw Error("Could not create TV code");
  return origin+"/tv/"+data;
}
export function newDemoTvCode() {
  const values=new Uint32Array(1);
  // Local-only demo channels, not a server credential.
  for(let i=0;i<20;i++){
    crypto.getRandomValues(values);
    const code=String(values[0]%1000000).padStart(6,"0");
    if(Number(localStorage.getItem("cq.demo.tv."+code)||0)<Date.now())return code;
  }
  throw Error("Could not allocate demo TV code");
}
export function registerDemoTv(code:string,until:number) {
  if(!TV_CODE.test(code))return;
  try{localStorage.setItem("cq.demo.tv."+code,String(until));}catch{}
}
export function localDemoTv(code:string) {
  try{return TV_CODE.test(code)&&Number(localStorage.getItem("cq.demo.tv."+code)||0)>Date.now();}catch{return false}
}
export function unregisterDemoTv(code:string) {
  try{localStorage.removeItem("cq.demo.tv."+code);}catch{}
}

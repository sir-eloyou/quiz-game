import { characterDefaultColor, isCharacterColor, isCharacterId, isCharacterItem, type CharacterLook } from "@/lib/characters";
import type { Row, State } from "@/classroom/model";

export const uuidPattern = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export type SpectatorPlayer = { id?: string; name: string; hero?: string; look?: Partial<CharacterLook>; score: number };
export type SpectatorFeed = {
  title: string; mode: string; phase: string; round: number; total: number; left: number;
  paused?: boolean; activity?: {kind?:string|null;text?:string|null}|null; players: SpectatorPlayer[];
};
export type SpectatorTicket = { kind: "duel"|"room"|"classic"|"demo"; ticket: string };
export function readTicket(hash:string):SpectatorTicket|null {
  const value=hash.replace(/^#/,"");
  if(uuidPattern.test(value))return {kind:"duel",ticket:value};
  const [kind,ticket,extra]=value.split("/");
  return !extra&&(kind==="room"||kind==="classic"||kind==="demo")&&uuidPattern.test(ticket)?{kind,ticket}:null;
}
export function spectatorUrl(kind:SpectatorTicket["kind"],ticket:string,origin:string) {
  return origin+"/watch#"+(kind==="duel"?"":kind+"/")+ticket;
}
export function demoChannel(ticket:string){return "covenant-spectator-demo:"+ticket}
export function lookFor(player:SpectatorPlayer):CharacterLook {
  const raw=player.look;
  const characterId=isCharacterId(raw?.characterId)?raw.characterId:isCharacterId(player.hero)?player.hero:"fox";
  return {characterId,color:isCharacterColor(raw?.color)?raw.color:characterDefaultColor(characterId),item:isCharacterItem(raw?.item)?raw.item:"none",
    ...(raw?.hair?{hair:raw.hair}:{}),...(raw?.outfit?{outfit:raw.outfit}:{}),...(raw?.face&&/^[0-4]{4}[0-3][0-4]$/.test(raw.face)?{face:raw.face}:{})};
}
export function stateForDemo(s:State,displayQuestion:boolean=false):SpectatorFeed {
  return {title:"Host rehearsal · simulated players",mode:s.arena==="boss"?"Boss Battle":s.arena==="tug"?"Tug of War":s.racing?"Racing":s.teamCount?"Team quiz":"Classic quiz",
    phase:s.countdown?"countdown":s.phase,round:Math.max(0,s.idx+1),total:s.total,left:s.countdown||s.left||0,paused:!!s.paused,
    activity:displayQuestion&&!s.countdown&&["open","reveal"].includes(s.phase)&&s.q?{kind:s.q.kind,text:s.q.text.slice(0,500)}:null,
    players:s.board.slice(0,200).map((p,i)=>({id:"seat-"+(i+1),name:"Demo player "+(i+1),look:lookFor({name:"",look:p.look,score:0}),score:s.phase==="open"?p.previous||0:p.score||0}))};
}
export function spectatorRows(feed:SpectatorFeed):Row[] {
  return feed.players.slice(0,200).map((p,i)=>({id:p.id||"seat-"+(i+1),name:p.name,look:lookFor(p),score:p.score,previous:p.score,streak:0,answered:false})).sort((a,b)=>b.score-a.score);
}

import type {State} from "@/classroom/model";
import type {BingoSpotlightData} from "@/components/BingoSpotlight";

export type TvRace = {kind:"race"; distance:number; previous:{name:string;score:number}[]; source?:"public-match"; animate?:boolean};
export type TvBoss = {kind:"boss"; health:number; hits:number; roundHits:number};
export type TvSide = {players:number; hits:number; roundHits:number; hero:string};
export type TvTug = {kind:"tug"; sides:[TvSide,TvSide]};
export type TvBingo = {kind:"bingo";players:number;draws:number;winners:number;signal?:{letters:string[];near:number;progress?:number};spotlight?:BingoSpotlightData|null;winnerHighlights?:import("@/lib/bingoWinnerHighlights").BingoWinnerCard[]};
export type TvAction = TvRace | TvBoss | TvTug | TvBingo;
export type TvPlayer = {name:string;hero:string;score:number;ready?:boolean};
export type TvFeed = {prompt?:string;title:string;mode:string;phase:string;round:number;total:number;left:number;players:TvPlayer[];action?:TvAction;publicMatch?:boolean};

// Demo state already contains the released scores/hits. Never forward raw
// questions, answer values, keys, student IDs, names or seat tokens from it.
export function demoTvAction(s:State):TvAction | undefined {
 if(s.bingo)return {kind:"bingo",players:s.board.length,draws:s.bingo.draws??0,winners:s.bingo.winners.length,...(s.bingo.signal?{signal:s.bingo.signal}:{}),...(["reveal","finished"].includes(s.phase)?{spotlight:s.bingo.spotlight??null,...(s.phase==="finished"?{winnerHighlights:s.bingo.winnerHighlights??[]}: {})}:{})};
 const reveal=s.phase==="reveal"&&!s.q?.skipped;
 const countHits=(p:State["board"][number])=>Math.max(0,p.hits??0);
 if(s.racing&&!s.arena){
  if(!s.distance||s.distance<=0)return;
  return {kind:"race",distance:s.distance,previous:s.board.map((p,i)=>({name:"Player "+(i+1),score:p.previous??0}))};
 }
 if(s.arena==="boss")return {kind:"boss",health:Math.ceil(s.board.length*(s.gradedTotal??0)*.6),hits:s.board.reduce((sum,p)=>sum+countHits(p),0),roundHits:reveal?s.board.filter(p=>p.last?.correct).length:0};
 if(s.arena==="tug"){
  const side=(team:number):TvSide=>{
   const players=s.board.filter(p=>p.team===team);
   return {players:players.length,hits:players.reduce((sum,p)=>sum+countHits(p),0),roundHits:reveal?players.filter(p=>p.last?.correct).length:0,hero:players[0]?.look.characterId??"fox"};
  };
  return {kind:"tug",sides:[side(0),side(1)]};
 }
}
export function bossView(a:TvBoss){
 const remaining=Math.max(0,a.health-a.hits);
 return {remaining,defeated:a.health>0&&remaining===0,percent:a.health?100*remaining/a.health:100};
}
export function tugView(a:TvTug){
 const [blaze,tide]=a.sides.map(s=>s.hits/Math.max(s.players,1));
 const difference=blaze-tide;
 return {blaze,tide,difference,lead:difference===0?null:difference>0?0:1,marker:50-33*difference/Math.max(1,blaze,tide)};
}

import type {TvFeed,TvPlayer} from "@/lib/tvAction";
export type RankedGroup={rank:number;score:number;players:TvPlayer[]};
export function tvRankGroups(players:TvPlayer[]):RankedGroup[]{
 const sorted=[...players].filter(p=>Number.isFinite(p.score)).sort((a,b)=>b.score-a.score),groups:RankedGroup[]=[];
 for(const [i,p] of sorted.entries()){
  const last=groups.at(-1);
  if(last?.score===p.score)last.players.push(p);
  else groups.push({rank:i+1,score:p.score,players:[p]});
 }
 return groups;
}
export function tvPodium(players:TvPlayer[]){
 const groups=tvRankGroups(players);
 return !groups.length||groups[0].score<=0?[]:groups.filter(g=>g.rank<=3).reverse();
}
export function tvFinaleOutcome(feed:TvFeed,tugLead?:number|null){
 const top=tvRankGroups(feed.players)[0],scored=!!top&&top.score>0;
 if(feed.mode==="Racing")return {kind:"race",title:"FINISH LINE!",detail:scored?(top.players.length>1?"Joint finish leaders":top.players[0].name+" leads the final standings"):"Race complete",winner:scored?top:null};
 if(feed.mode==="Tug of War"){
  if(feed.action?.kind==="tug"&&tugLead!==undefined){
   const names=["Blaze","Tide"];
   return {kind:"tug",title:tugLead===null?"IT’S A DRAW!":names[tugLead].toUpperCase()+" WINS!",detail:"Confirmed team hits per player",winner:null};
  }
  return {kind:"tug",title:"TUG OF WAR COMPLETE",detail:"Final individual scores",winner:null};
 }
 if(feed.mode==="Scripture Bingo")return {kind:"quiz",title:feed.action?.kind==="bingo"&&feed.action.winners?"BINGO!":"GAME COMPLETE",detail:feed.action?.kind==="bingo"&&feed.action.winners?"Verified Bingo lines":"No Bingo line verified",winner:null};
 if(feed.mode==="Boss Battle")return {kind:"boss",title:"CLASS SCORES",detail:"Top individual scores",winner:null};
 return {kind:"quiz",title:"QUEST COMPLETE!",detail:feed.mode+" · Final scores",winner:null};
}

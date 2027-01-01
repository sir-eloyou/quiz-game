"use client";
import {useEffect,useState} from "react";
import {BingoSignal,BingoCelebration} from "@/components/BingoSignal";
import {BingoSpotlight} from "@/components/BingoSpotlight";
import {useQuizSounds} from "@/lib/sounds";
import {Monster} from "@/classroom/ArenaStage";
import {useTvBossEffects} from "./useTvBossEffects";
import {RaceRoad,useRaceMotion} from "@/classroom/RaceCameraTrack";
import {RaceHero} from "@/components/RaceHero";
import {TugScene,tugHeroLook} from "@/components/TugScene";
import {tugSideDirection,tugPreviousMarker} from "@/lib/tugMotion";
import {isCharacterId,characterDefaultColor,type CharacterLook} from "@/lib/characters";
import {scorePosition} from "@/lib/race-camera";
import {teams} from "@/classroom/teams";
import {bossView,tugView,type TvFeed,type TvRace,type TvBoss,type TvTug,type TvBingo} from "@/lib/tvAction";
import "@/classroom/circuit.css";

function look(hero:string):CharacterLook {
 const characterId=isCharacterId(hero)?hero:"fox";
 return {characterId,color:characterDefaultColor(characterId),item:"none"};
}
function label(feed:TvFeed){
 return feed.phase==="finished"?"Final result":feed.phase==="lobby"?"Waiting for the start":feed.phase==="reveal"?"Released round results":"Showing last released results";
}
function Race({feed,action}:{feed:TvFeed;action:TvRace}) {
 const sorted=[...feed.players].sort((a,b)=>b.score-a.score), shown=sorted.slice(0,4);
 const previous=new Map(action.previous.map(p=>[p.name,p.score]));
 const reveal=feed.phase==="reveal",final=feed.phase==="finished"||(reveal&&feed.round===feed.total);
 const before=(p:typeof shown[number])=>scorePosition(previous.get(p.name)??p.score,action.distance);
 const after=(p:typeof shown[number])=>{
  const position=scorePosition(p.score,action.distance),peak=scorePosition(sorted[0]?.score??0,action.distance);
  return final&&peak>0?position/peak:position;
 };
 const moved=shown.some(p=>after(p)>before(p));
 // Actual score movement starts once per released round, not on every poll.
 const motion=useRaceMotion("tv:"+feed.round+":"+feed.phase,undefined,reveal,undefined,moved);
 return <section className="tv-action race-camera-stage" aria-label="Live racing action" data-scene="race" data-playback-state={reveal?motion.phase:"settled"}>
  <div className="tv-action-head"><div><small>QUIZ GRAND PRIX</small><h2>{final?"Finish line":"Live race track"}</h2></div><span>{label(feed)}</span></div>
  <p className="tv-action-sub">Lap {Math.max(0,feed.round)} / {feed.total} · Positions reflect released game points.</p>
  {shown.length===0?<p className="tv-action-empty">Racers will appear when they join.</p>:<div className="tv-racing-lanes">
   {shown.map((p,i)=>{
    const position=reveal&&!motion.ready?before(p):after(p),reached=final&&p.score>0&&p.score===sorted[0]?.score;
    return <div className="tv-racing-lane" key={p.name}>
     <div className="tv-racing-driver"><strong>#{i+1} · {p.name}</strong><b>{p.score.toLocaleString()} pt</b></div>
     <RaceRoad name={p.name} look={look(p.hero)} rank={i} position={position} focusPosition={0} view="overview" run={reveal&&motion.moving&&after(p)>before(p)} finish={final} reached={reached} readOnly/>
    </div>;
   })}
  </div>}
  {sorted.length>shown.length&&<p className="tv-action-sub">Top {shown.length} racers here · Full standings alongside.</p>}
 </section>;
}
function Boss({feed,action,onCeremony}:{feed:TvFeed;action:TvBoss;onCeremony?:(active:boolean)=>void}){
 const {remaining,defeated,percent}=bossView(action),reveal=feed.phase==="reveal";
 const cue=useTvBossEffects(feed.phase,action);
 const ceremonyActive=cue.defeat!==null||!!cue.survived;
 useEffect(()=>{onCeremony?.(ceremonyActive);return()=>onCeremony?.(false)},[ceremonyActive,onCeremony]);
 return <><section className="tv-action tv-boss" aria-label="Live Boss Battle action" data-scene="boss">
  <div className="tv-action-head"><div><small>BOSS BATTLE</small><h2>Crystal Titan</h2></div><div className="tv-boss-tools"><span>{label(feed)}</span><button type="button" aria-pressed={cue.sound} onClick={cue.toggleSound} className="tv-effect-toggle">{cue.sound?"Effects on":"Effects off"}</button></div></div>
  <div className="tv-monster" data-impact={cue.hit!==null}><Monster down={defeated} hit={cue.hit!==null}/></div>
  <strong className="tv-health-number" aria-live="polite">{!action.health?"Waiting for the arena":defeated?"Titan defeated!":feed.phase==="finished"?"Titan survived · "+remaining+" HP left":remaining+" HP left"}</strong>
  <div className="hp-meter" role="meter" aria-label="Titan health" aria-valuenow={remaining} aria-valuemin={0} aria-valuemax={action.health||1}><div style={{width:percent+"%"}}/></div>
  <div className="tv-boss-stats"><b>{action.hits} confirmed hits</b><span>{action.health} HP target</span></div>
  {reveal&&<p className="tv-round-signal">+{action.roundHits} hits this round</p>}
  <p className="tv-action-sub">Every correct answer deals one hit after the round is revealed.</p>
 </section>
 {cue.defeat!==null&&<BossBigBang hits={action.hits}/>}
 {cue.survived&&<BossSurvived {...cue.survived}/>}

 </>;
}
function BossBigBang({hits}:{hits:number}){
 // Deterministic radial visuals, independent of scores and game state.
 // One animation run only, as controlled by the confirmed defeat cue.
 const shards=Array.from({length:44},(_,i)=>{
  const angle=i*Math.PI*2/44+(i%4)*.025,dist=.52+(i%7)*.09;
  return {x:Math.cos(angle)*dist*48,y:Math.sin(angle)*dist*48,angle:angle*180/Math.PI,size:12+(i%7)*4,color:["#b28aff","#62f5ff","#ffe3a0","#f3b8ff"][i%4]};
 });
 const sparks=Array.from({length:30},(_,i)=>{
  const angle=(i+.4)*Math.PI*2/30,dist=.78+(i%4)*.08;
  return {x:Math.cos(angle)*dist*52,y:Math.sin(angle)*dist*52,angle:angle*180/Math.PI};
 });
 return <div className="tv-boss-celebration tv-boss-bigbang" role="status" aria-label="Titan defeated celebration" data-duration="5000">
  <div className="tv-boss-nebula" aria-hidden="true"/>
  <div className="tv-boss-energy" aria-hidden="true"><i/><i/><i/></div>
  <div className="tv-boss-final-monster" aria-hidden="true"><Monster down={false} hit={false}/></div>
  <div className="tv-boss-bloom" aria-hidden="true"/>
  <div className="tv-boss-shockwaves" aria-hidden="true"><i/><i/><i/></div>
  <div className="tv-boss-shards" aria-hidden="true">{shards.map((shard,i)=><i key={i} style={{"--dx":shard.x+"cqw","--dy":shard.y+"cqh","--turn":shard.angle+240+"deg","--size":shard.size+"px","--crystal-color":shard.color,"--shape":i%3} as React.CSSProperties}/>)}</div>
  <div className="tv-boss-sparks" aria-hidden="true">{sparks.map((spark,i)=><i key={i} style={{"--dx":spark.x+"cqw","--dy":spark.y+"cqh","--angle":spark.angle+"deg","--spark-length":(18+i%5*10)+"px"} as React.CSSProperties}/>)}</div>
  <div className="tv-boss-celebration-content"><span className="tv-boss-victory-kicker">BOSS BATTLE · CLASS VICTORY</span><strong>TITAN DEFEATED!</strong><span>Team victory · {hits} confirmed hits</span></div>
 </div>;
}
function BossSurvived({hits,health,remaining}:{hits:number;health:number;remaining:number}){
 return <div className="tv-boss-survival" role="status" aria-label="Titan survived result" data-duration="5000">
   <div className="tv-survival-nebula" aria-hidden="true"/>
   <div className="tv-survival-aura" aria-hidden="true"><i/><i/><i/></div>
   <div className="tv-survival-energy" aria-hidden="true">{Array.from({length:20},(_,i)=>{
    const angle=(i+.3)*Math.PI*2/20;
    return <i key={i} style={{"--sx":Math.cos(angle)*47+"cqw","--sy":Math.sin(angle)*44+"cqh","--sa":angle*180/Math.PI+"deg","--spark-size":8+i%5*3+"px"} as React.CSSProperties}/>;
   })}</div>
   <div className="tv-survival-monster" aria-hidden="true"><Monster down={false} hit={false}/></div>
   <div className="tv-survival-result"><span className="tv-survival-kicker">BOSS BATTLE · GAME COMPLETE</span><strong>TITAN SURVIVED!</strong><div className="tv-survival-hp"><span>{remaining} HP LEFT</span><div role="meter" aria-label="Remaining Titan health" aria-valuemin={0} aria-valuemax={health} aria-valuenow={remaining}><i style={{width:100*remaining/health+"%"}}/></div><small>{hits} confirmed hits</small></div><p>Try harder, team!</p><small>Learn together. Come back stronger.</small></div>
 </div>;
}
function Tug({feed,action}:{feed:TvFeed;action:TvTug}){
 const view=tugView(action),reveal=feed.phase==="reveal",finished=feed.phase==="finished";
 const empty=action.sides.every(s=>s.players===0);
 return <section className="tv-action tv-tug rope-stage" aria-label="Live Tug of War action" data-scene="tug">
  <div className="tv-action-head"><div><small>TUG OF WAR</small><h2>Blaze vs Tide</h2></div><span>{label(feed)}</span></div>
  <h3 className="tv-tug-lead" aria-live="polite">{empty?"Waiting for teams":feed.phase==="lobby"?"Pull for your team":view.lead===null?(finished?"It’s a draw!":"Even pull"):(teams[view.lead].name+(finished?" wins!":" leads"))}</h3>
  <TugScene key={feed.round} sides={action.sides.map((side,i)=>({
   name:teams[i].name,detail:side.players+" "+(side.players===1?"player":"players"),
   look:tugHeroLook(side.hero),roundHits:side.roundHits
  })) as [React.ComponentProps<typeof TugScene>["sides"][0],React.ComponentProps<typeof TugScene>["sides"][1]]}
   marker={view.marker} previousMarker={tugPreviousMarker(action.sides)} direction={tugSideDirection(action.sides)} active={reveal}
   finalLeader={finished?view.lead:null}
   markerLabel={"Rope marker · "+(view.lead===null?"Even pull":teams[view.lead].name+" leads")}/>
  <div className="tv-team-metrics">{action.sides.map((side,i)=><div key={i} style={{borderColor:teams[i].color}}><small>{teams[i].name.toUpperCase()}</small><b>{side.hits} hits</b><span>{(i===0?view.blaze:view.tide).toFixed(2)} hits/player</span>{reveal&&<strong>+{side.roundHits} this round</strong>}</div>)}</div>
  <p className="tv-action-sub">Highest average confirmed hits per player leads.</p>
 </section>;
}
function Bingo({feed,action}:{feed:TvFeed;action:TvBingo}){
 const audio=useQuizSounds({initialEnabled:false,persist:false,toggleCue:false});
 const [scope,setScope]=useState("");
 useEffect(()=>{
  const sync=()=>setScope(location.hash.slice(1));
  sync();window.addEventListener("hashchange",sync);return()=>window.removeEventListener("hashchange",sync);
 },[]);
 const ticket=scope.startsWith("room:")?scope.slice(5):undefined;
 return <section className="tv-action tv-bingo" aria-label="Scripture Bingo spectator">
  <div className="tv-action-head"><div><small>NUMBER DRAW</small><h2>Scripture Bingo</h2></div><span>{label(feed)}</span></div>
  <button type="button" className="tv-effect-toggle" aria-pressed={audio.enabled} onClick={audio.toggle}>Bingo sound · {audio.enabled?"On":"Off"}</button>
  <BingoSignal ticket={ticket} local={scope.startsWith("demo:")?action.signal:undefined} localSpotlight={scope.startsWith("demo:")?action.spotlight??null:undefined} revision={feed.phase+":"+feed.round}/>
  {["reveal","finished"].includes(feed.phase)&&<BingoSpotlight ticket={ticket} revision={feed.phase+":"+feed.round} local={scope.startsWith("demo:")?action.spotlight??null:undefined}/>}
  <BingoCelebration persist={!scope.startsWith("demo:")} sound={audio.enabled} eventKey={scope&&["reveal","finished"].includes(feed.phase)&&action.winners?scope+":"+action.winners:undefined}/>
  <div className="tv-team-metrics"><div><small>PLAYERS</small><b>{action.players}</b></div><div><small>RELEASED DRAWS</small><b>{action.draws}</b></div></div>
  <p className="tv-action-sub" aria-live="polite">{action.winners?action.winners+" verified Bingo "+(action.winners===1?"line":"lines"):"Player names stay private · correct answers unlock draws"}</p>
 </section>;
}
export function TvGameAction({feed,onBossCeremony}:{feed:TvFeed;onBossCeremony?:(active:boolean)=>void}){
 const a=feed.action;
 if(feed.mode==="Scripture Bingo"&&a?.kind==="bingo")return <Bingo feed={feed} action={a}/>;
 if(feed.mode==="Racing"&&a?.kind==="race"&&a.distance>0&&Array.isArray(a.previous))return <Race feed={feed} action={a}/>;
 if(feed.mode==="Boss Battle"&&a?.kind==="boss")return <Boss feed={feed} action={a} onCeremony={onBossCeremony}/>;
 if(feed.mode==="Tug of War"&&a?.kind==="tug"&&a.sides?.length===2)return <Tug feed={feed} action={a}/>;
 return <section className="tv-action" aria-label="Game action unavailable"><div className="tv-action-head"><h2>{feed.mode}</h2></div><p>Waiting for the confirmed game action feed. Released standings remain available.</p></section>;
}

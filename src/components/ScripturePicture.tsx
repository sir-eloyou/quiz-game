import type { CSSProperties } from "react";
import { scriptureBlinkOffset } from "@/lib/heroBlink";
import { ShopRewardArt } from "./ShopRewardArt";
import { originalHeroId,type ScriptureHero } from "@/lib/scriptureHeroes";
import { colorHex, type CharacterColorId, type CharacterItemId } from "@/lib/characters";
import { faceCode } from "@/lib/faces";
type Hero=ScriptureHero;
export function ScripturePicture({hero:s,className,title,color,face,hairStyle,outfit,item,rewards}:{hero:Hero;className?:string;title?:string;color?:CharacterColorId;face?:string;hairStyle?:string;outfit?:string;item?:CharacterItemId;rewards?:string}){
  const identity=originalHeroId(s.id);
  const clothColor=color&&color!==s.defaultColor?colorHex(color):s.cloth;
  const code=faceCode(s.id,face);const shape=Number(code[0]),eye=Number(code[1]),mouth=Number(code[5]);
  const effectiveHair=({short:"cropped",tails:"double-braids",buns:"high-bun",spikes:"wavy"} as Record<string,string>)[hairStyle??""]??s.hairStyle;
  const feminine=s.gender==="female";
  const older=["scripture-lehi","scripture-king-benjamin","scripture-moroni","ot-moses","ot-samuel","nt-paul"].includes(identity);
  const long=["long-gray","shoulder","shawl","tied-back","side-braid","double-braids","half-up"].includes(effectiveHair)||(feminine&&effectiveHair==="headband");
  return <svg className={className} viewBox="0 0 120 120" role="img" aria-label={title??s.name} data-scripture-hero={s.id} style={{"--cq-scripture-blink-delay":`-${scriptureBlinkOffset(s.id)}ms`} as CSSProperties}>
    <title>{title??s.name}</title>
    <path fill={clothColor} d="M18 120Q20 91 38 88H82Q100 92 102 120Z"/>
    <path fill={s.trim} d="M33 92L47 87L90 120H69Z"/>
    <path stroke="#5d4632" strokeWidth="6" d="M28 115h65"/>
    <ellipse cx="60" cy="46" rx="34" ry="37" fill={s.hair}/>
    {long&&<path fill={s.hair} d="M27 39Q17 64 27 90L40 91V35ZM93 39Q103 64 93 90L80 91V35Z"/>}
    <ellipse cx="29" cy="60" rx="7" ry="10" fill={s.skin}/><ellipse cx="91" cy="60" rx="7" ry="10" fill={s.skin}/>
    {feminine?<path fill={s.skin} d={shape===1?"M31 53Q31 24 60 21Q89 24 89 53Q88 74 72 86Q60 95 48 86Q32 74 31 53Z":shape===3?"M33 52Q33 20 60 20Q87 20 87 52Q88 75 70 89Q60 97 50 89Q32 75 33 52Z":"M34 53Q32 22 60 21Q88 22 86 53Q88 73 71 86Q60 93 49 86Q32 73 34 53Z"}/>:<ellipse cx="60" cy="56" rx={29+(shape===1?3:shape===2?-3:0)} ry={32+(shape===3?3:0)} fill={s.skin}/>}
    <path fill={s.hair} d={feminine?"M31 46Q24 17 54 16Q71 7 87 26Q94 34 89 47Q78 32 61 31Q46 25 31 46Z":effectiveHair==="cropped"||effectiveHair==="short-gray"?"M31 47Q22 14 60 12Q99 15 89 47L78 31Q60 21 43 32Z":"M31 45Q20 12 61 12Q100 14 89 43L79 30Q62 35 52 29L35 49Z"}/>
    {(["high-bun","low-bun","half-up"].includes(effectiveHair))&&<ellipse cx={feminine&&effectiveHair==="low-bun"?31:s.id==="nt-phoebe"?49:60} cy={effectiveHair==="high-bun"?12:effectiveHair==="low-bun"?68:31} rx="17" ry="14" fill={s.hair}/>}
    {feminine&&["short-curls","high-bun","low-bun","headband"].includes(effectiveHair)&&<g>{[31,89].map(x=><g key={x}>{Array.from({length:effectiveHair==="headband"?4:effectiveHair==="short-curls"?3:2},(_,i)=><ellipse key={i} cx={x} cy={37+i*10} rx="7" ry="8" fill={s.hair}/>)}</g>)}</g>}
    {(["side-braid","double-braids","braided-crown"].includes(effectiveHair))&&<g>{effectiveHair==="braided-crown"?Array.from({length:7},(_,i)=><ellipse key={i} cx={35+i*8.3} cy={23-6*Math.sin(i*Math.PI/6)} rx="6" ry="4.5" fill={s.hair} stroke="#906d4f" strokeOpacity=".34"/>):(effectiveHair==="double-braids"?[30,90]:[s.id==="nt-tabitha"?30:90]).map(x=><g key={x}>{Array.from({length:5},(_,i)=><ellipse key={i} cx={x+(i%2?1:-1)} cy={43+i*10} rx="6" ry="7" fill={s.hair} stroke="#906d4f" strokeOpacity=".34"/>)}</g>)}</g>}
    {effectiveHair==="headband"&&<path d="M29 37Q60 23 91 37L90 42Q60 30 30 42Z" fill={s.trim}/>}
    {effectiveHair==="shawl"&&<path fill={s.trim} d="M23 91Q10 34 33 17Q60 0 87 17Q110 35 98 91L86 89Q94 38 79 26Q59 13 42 26Q28 43 35 89Z"/>}
    {older&&<path fill={s.hair} d="M34 69Q31 90 60 106Q90 89 86 69L74 77Q60 89 46 77Z"/>}
    <path stroke="#3f2c23" strokeWidth={feminine?2:3} strokeLinecap="round" fill="none" d={feminine?"M40 46q6-4 13-1M67 45q7-3 13 1":"M41 46l12-1M67 45l12 1"}/>
    <g className="cq-scripture-eyes-open">{[47,73].map(x=><g key={x}><ellipse cx={x} cy="54" rx={eye===1?9:eye===2?7:8} ry={eye===1?9:eye===3?5:7} fill="#fff8ee"/><circle cx={x} cy="55" r="4.5" fill={s.iris}/><circle cx={x} cy="54" r="2" fill="#2e2018"/><circle cx={x-1} cy="53" r="1" fill="white"/></g>)}</g>
    <path className="cq-scripture-eyes-closed" d="M39 54Q47 60 55 54M65 54Q73 60 81 54" fill="none" stroke="#50372b" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"/>
    <path stroke="#754e37" strokeWidth="2" fill="none" strokeLinecap="round" d={mouth===4?"M59 58l-2 8 4 1M52 73h16":mouth===1?"M59 58l-2 8 4 1M50 72q10 12 20 0":"M59 58l-2 8 4 1M52 73q8 7 16 0"}/>
    {outfit==="armor"&&<path d="M33 91L44 87 60 104 76 87 87 91 92 120H28Z" fill="#5d4632" stroke={s.trim} strokeWidth="2"/>}
    {outfit==="scarf"&&<path d="M30 87Q60 101 91 87L92 98 47 107 32 120Z" fill={s.trim}/>}
    {outfit==="suit"&&<path d="M30 89L16 120H38L47 98ZM90 89L104 120H82L73 98Z" fill={clothColor} stroke={s.trim}/>}
    {item==="hat"&&<path d="M29 34Q60 46 91 34L90 40Q60 52 30 40Z" fill={s.trim}/>}
    {item==="glasses"&&<circle cx="44" cy="96" r="5" fill="#bc944d" stroke="#5d4632"/>}
    {item==="crown"&&<path d="M60 108l5 5-5 6-5-6Z" fill="#bc944d"/>}
    {s.outfitStyle==="patterned-coat"&&<g>{["#ad6253","#ddb969","#658b83","#72678f"].map((c,i)=><path key={c} fill={c} d={`M${30+i*15} 91h12l-4 29H${26+i*15}Z`}/>)}</g>}
    {s.prop==="liahona"?<g><circle cx="95" cy="103" r="12" fill="#c49a52" stroke="#71542c" strokeWidth="2"/><path stroke="#f5e7c9" strokeWidth="2" d="M89 108l11-11m-5 0v9"/></g>:
      ["staff","banner","mallet","straight-staff","scepter"].includes(s.prop)?<g><path d="M99 119V81" stroke="#795634" strokeWidth="4"/>{s.prop==="banner"?<path fill="#d7c6a2" d="M99 79h19v23l-19-4Z"/>:["staff","straight-staff","scepter"].includes(s.prop)?<path d="M99 83Q99 75 108 75Q116 75 116 83" stroke="#795634" strokeWidth="4" fill="none"/>:<rect x="88" y="81" width="23" height="9" rx="2" fill="#795634"/>}</g>:
      s.prop==="plates"?<g>{[0,1,2].map(i=><rect key={i} x="86" y={100+i*4} width="25" height="4" rx="1" fill="#bc944d" stroke="#71542c"/>)}</g>:
      ["basket","bread-basket","fish-basket","serving-tray"].includes(s.prop)?<path d="M86 101Q84 86 99 86Q114 87 112 101M83 99h31l-5 18H88Z" stroke="#83623d" strokeWidth="2" fill="#c09d67"/>:
      s.prop==="grain"||s.prop==="palm-leaf"?<g>{[-1,0,1].map(i=><g key={i}><path d={`M99 117L${99+i*8} 91`} stroke="#795634" strokeWidth="2"/><ellipse cx={99+i*8} cy="87" rx="4" ry="10" fill={s.prop==="grain"?"#d5b363":"#6b9b51"}/></g>)}</g>:
      ["oil-vessel","spice-jar","coin-pouch","satchel"].includes(s.prop)?<g><ellipse cx="99" cy="104" rx="12" ry="13" fill="#bd906a" stroke="#795634"/><rect x="92" y="90" width="14" height="6" rx="2" fill={s.trim}/></g>:
      s.prop==="timbrel"||s.prop==="fishing-net"?<g><circle cx="99" cy="102" r="13" fill="#d7c6a2" stroke="#795634" strokeWidth="3"/><path d="M92 96l14 12m-14 0l14-12" stroke={s.trim}/></g>:
      s.prop==="harp"?<g><path d="M88 114Q84 80 110 88L110 113Z" stroke="#795634" strokeWidth="3" fill="none"/>{[90,95,100,105].map(x=><path key={x} d={`M${x} 93v20`} stroke="#c8a16c"/>)}</g>:
      s.prop==="fabric-bolt"||s.prop==="spindle"||s.prop==="folded-cloth"?<g><rect x="88" y="91" width="24" height="25" rx="4" fill={s.prop==="fabric-bolt"?"#8063a3":s.trim} stroke="#795634"/><path d="M90 97h20m-20 5h20m-20 5h20" stroke="#f0e0b8"/></g>:
      <g><rect x="87" y="88" width="26" height="29" rx="4" fill="#d7c6a2" stroke="#795634"/><path stroke="#9c8059" d="M92 96h15m-15 5h15m-15 5h12"/></g>}
    {s.id==="mastery-esther-courage"&&<g><path d="M38 31 44 18 54 26 60 14 67 26 77 18 82 31Z" fill="#e6bc61" stroke="#f9e1a0" strokeWidth="1.5"/><circle cx="60" cy="25" r="3" fill="#118c9d"/><circle cx="60" cy="102" r="5" fill="#f6d981"/></g>}
    {s.id==="mastery-moses-covenant"&&<g><path d="M23 98h14m45 0h13M21 104h15m49 0h13" stroke="#dab874" strokeWidth="2.5"/><circle cx="99" cy="81" r="6" fill="#e8c475"/><circle cx="99" cy="81" r="3" fill="#dbc7ef"/></g>}
    {s.id==="mastery-paul-witness"&&<g><path d="M24 99h12m-14 6h14" stroke="#e5ba5e" strokeWidth="3"/><circle cx="100" cy="109" r="5" fill="#a74031" stroke="#ecc86b" strokeWidth="1.5"/></g>}
    <ShopRewardArt rewards={rewards} scripture/>
  </svg>;
}


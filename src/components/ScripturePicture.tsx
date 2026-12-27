import { SCRIPTURE_HEROES } from "@/lib/scriptureHeroes";
type Hero = (typeof SCRIPTURE_HEROES)[number];
export function ScripturePicture({hero:s,className,title}:{hero:Hero;className?:string;title?:string}){
  const older=["long-gray","short-gray","shoulder"].includes(s.hairStyle);
  const long=["long-gray","shoulder","shawl","tied-back","side-braid","double-braids","half-up"].includes(s.hairStyle);
  return <svg className={className} viewBox="0 0 120 120" role="img" aria-label={title??s.name}>
    <title>{title??s.name}</title>
    <path fill={s.cloth} d="M18 120Q20 91 38 88H82Q100 92 102 120Z"/>
    <path fill={s.trim} d="M33 92L47 87L90 120H69Z"/>
    <path stroke="#5d4632" strokeWidth="6" d="M28 115h65"/>
    <ellipse cx="60" cy="46" rx="34" ry="37" fill={s.hair}/>
    {long&&<path fill={s.hair} d="M27 39Q17 64 27 90L40 91V35ZM93 39Q103 64 93 90L80 91V35Z"/>}
    <ellipse cx="29" cy="60" rx="7" ry="10" fill={s.skin}/><ellipse cx="91" cy="60" rx="7" ry="10" fill={s.skin}/>
    <ellipse cx="60" cy="56" rx="29" ry="32" fill={s.skin}/>
    <path fill={s.hair} d={s.hairStyle==="cropped"||s.hairStyle==="short-gray"?"M31 47Q22 14 60 12Q99 15 89 47L78 31Q60 21 43 32Z":"M31 45Q20 12 61 12Q100 14 89 43L79 30Q62 35 52 29L35 49Z"}/>
    {(["high-bun","low-bun","half-up"].includes(s.hairStyle))&&<ellipse cx="60" cy={s.hairStyle==="high-bun"?12:31} rx="17" ry="14" fill={s.hair}/>}
    {(["side-braid","double-braids","braided-crown"].includes(s.hairStyle))&&<g>{Array.from({length:6},(_,i)=><ellipse key={i} cx={s.hairStyle==="side-braid"?89:31+i*2} cy={s.hairStyle==="braided-crown"?23+i:-2+i*13+42} rx="7" ry="6" fill={s.hair}/>)}</g>}
    {s.hairStyle==="headband"&&<path d="M29 37Q60 23 91 37L90 42Q60 30 30 42Z" fill={s.trim}/>}
    {s.hairStyle==="shawl"&&<path fill={s.trim} d="M23 91Q10 34 33 17Q60 0 87 17Q110 35 98 91L86 89Q94 38 79 26Q59 13 42 26Q28 43 35 89Z"/>}
    {older&&<path fill={s.hair} d="M34 69Q31 90 60 106Q90 89 86 69L74 77Q60 89 46 77Z"/>}
    <path stroke="#3f2c23" strokeWidth="3" strokeLinecap="round" d="M41 46l12-1M67 45l12 1"/>
    {[47,73].map(x=><g key={x}><ellipse cx={x} cy="54" rx="8" ry="7" fill="#fff8ee"/><circle cx={x} cy="55" r="4.5" fill={s.iris}/><circle cx={x} cy="54" r="2" fill="#2e2018"/><circle cx={x-1} cy="53" r="1" fill="white"/></g>)}
    <path stroke="#754e37" strokeWidth="2" fill="none" strokeLinecap="round" d="M59 58l-2 8 4 1M52 73q8 7 16 0"/>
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
  </svg>;
}


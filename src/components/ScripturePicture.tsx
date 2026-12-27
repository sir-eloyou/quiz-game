import { SCRIPTURE_HEROES } from "@/lib/scriptureHeroes";
type Hero = (typeof SCRIPTURE_HEROES)[number];
export function ScripturePicture({hero:s,className,title}:{hero:Hero;className?:string;title?:string}){
  const older=["long-gray","short-gray","shoulder"].includes(s.hairStyle);
  const long=["long-gray","shoulder","shawl","tied-back"].includes(s.hairStyle);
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
    {s.hairStyle==="shawl"&&<path fill={s.trim} d="M23 91Q10 34 33 17Q60 0 87 17Q110 35 98 91L86 89Q94 38 79 26Q59 13 42 26Q28 43 35 89Z"/>}
    {older&&<path fill={s.hair} d="M34 69Q31 90 60 106Q90 89 86 69L74 77Q60 89 46 77Z"/>}
    <path stroke="#3f2c23" strokeWidth="3" strokeLinecap="round" d="M41 46l12-1M67 45l12 1"/>
    {[47,73].map(x=><g key={x}><ellipse cx={x} cy="54" rx="8" ry="7" fill="#fff8ee"/><circle cx={x} cy="55" r="4.5" fill={s.iris}/><circle cx={x} cy="54" r="2" fill="#2e2018"/><circle cx={x-1} cy="53" r="1" fill="white"/></g>)}
    <path stroke="#754e37" strokeWidth="2" fill="none" strokeLinecap="round" d="M59 58l-2 8 4 1M52 73q8 7 16 0"/>
    {s.prop==="liahona"?<g><circle cx="95" cy="103" r="12" fill="#c49a52" stroke="#71542c" strokeWidth="2"/><path stroke="#f5e7c9" strokeWidth="2" d="M89 108l11-11m-5 0v9"/></g>:
      s.prop==="staff"||s.prop==="banner"||s.prop==="mallet"?<g><path d="M99 119V81" stroke="#795634" strokeWidth="4"/>{s.prop==="banner"?<path fill="#d7c6a2" d="M99 79h19v23l-19-4Z"/>:s.prop==="staff"?<path d="M99 83Q99 75 108 75Q116 75 116 83" stroke="#795634" strokeWidth="4" fill="none"/>:<rect x="88" y="81" width="23" height="9" rx="2" fill="#795634"/>}</g>:
      s.prop==="plates"?<g>{[0,1,2].map(i=><rect key={i} x="86" y={100+i*4} width="25" height="4" rx="1" fill="#bc944d" stroke="#71542c"/>)}</g>:
      s.prop==="basket"?<path d="M86 101Q84 86 99 86Q114 87 112 101M83 99h31l-5 18H88Z" stroke="#83623d" strokeWidth="2" fill="#c09d67"/>:<g><rect x="87" y="88" width="26" height="29" rx="4" fill="#d7c6a2" stroke="#795634"/><path stroke="#9c8059" d="M92 96h15m-15 5h15m-15 5h12"/></g>}
  </svg>;
}


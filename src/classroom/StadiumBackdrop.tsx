"use client";
/** Decorative stadium silhouettes, no external imagery or flashing effects. */
export function StadiumBackdrop({champion,activeRank,shownRanks}:{champion:boolean;activeRank:number|null;shownRanks:number[]}){
  return <div className="podium-stadium" data-champion={champion} aria-hidden="true">
    <svg viewBox="0 0 1440 900" preserveAspectRatio="none" className="podium-stadium-svg" focusable="false">
      <defs>
        <linearGradient id="stage-beam-left" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#80caff" stopOpacity=".48"/><stop offset="1" stopColor="#6176ff" stopOpacity="0"/></linearGradient>
        <linearGradient id="stage-beam-right" x1="1" y1="0" x2="0" y2="1"><stop stopColor="#b59bff" stopOpacity=".43"/><stop offset="1" stopColor="#5e70dc" stopOpacity="0"/></linearGradient>
        <radialGradient id="stage-champion-glow"><stop stopColor="#ffc45c" stopOpacity=".22"/><stop offset="1" stopColor="#ffc45c" stopOpacity="0"/></radialGradient>
      </defs>
      <path d="M0 105 Q720 -30 1440 105 L1440 146 Q720 8 0 146Z" fill="#18294c" opacity=".8"/>
      {Array.from({length:19},(_,i)=>{const x=40+i*75,y=55+Math.abs(i-9)*4;return <g key={i}><rect x={x} y={y} width="34" height="10" rx="5" fill={i%3===0?"#b6d5ff":"#798cc9"} opacity=".8"/><rect x={x+5} y={y+12} width="24" height="4" rx="2" fill="#96a7db" opacity=".45"/></g>;})}
      <g className="stadium-spotlights">{[{rank:1,x:720,color:"#ffe9b2"},{rank:2,x:240,color:"#a5d9ff"},{rank:3,x:1200,color:"#c4b2ff"}].map(({rank,x,color})=><g key={rank} className="stadium-rank-spotlight" data-rank={rank} data-active={activeRank===rank} data-revealed={shownRanks.includes(rank)}>{rank===1?<><path className="champion-beam" d="M520 112H570L895 700H615Z" fill={color} opacity=".28"/><path className="champion-beam" d="M870 112H920L825 700H545Z" fill={color} opacity=".28"/></>:<path d={`M${x-37} 115 H${x+37} L${x+200} 700 H${x-200}Z`} fill={color} opacity=".29"/>}<ellipse cx={x} cy="690" rx="185" ry="38" fill={color} opacity=".11"/><rect x={x-35} y="105" width="70" height="9" rx="4" fill={color} opacity=".8"/></g>)}<ellipse cx="720" cy="570" rx="340" ry="330" fill="url(#stage-champion-glow)" className="stage-winner-glow"/></g>
      {[0,1,2].map(row=><g className="stadium-crowd-row" key={row}>
        <path d={`M0 ${485+row*84} Q720 ${575+row*74} 1440 ${485+row*84} L1440 ${555+row*84} Q720 ${645+row*74} 0 ${555+row*84}Z`} fill={["#132039","#0f1a30","#0a1325"][row]} opacity=".92"/>
        {Array.from({length:51},(_,i)=>{const x=14+i*29,y=494+row*82+48*Math.sin(i/50*Math.PI),color=["#334367","#263b58","#3b4161","#1d3652"][((i+row*3)%4)];return <g key={i} transform={`translate(${x} ${y})`} opacity={.64+row*.08}><circle cy="-8" r={6+row} fill={color}/><path d="M-10 15 Q-11 -1 0 -1 Q11 -1 10 15Z" fill={color}/>{i%3===row&&<path d="M-6 3 -14 -9 M6 3 14 -13" stroke={color} strokeWidth="4.5" strokeLinecap="round" className="stadium-cheer-arm" style={{animationDelay:(i%5)*.12+"s"}}/>}{i%7===row&&<circle cx="10" cy="-17" r="2.5" fill="#83d5ef" opacity=".65"/>}</g>;})}
      </g>)}
      <path d="M0 708 Q720 825 1440 708 L1440 900H0Z" fill="#0a1225" opacity=".92"/>
      <path d="M0 755 Q720 857 1440 755" fill="none" stroke="#6b82d3" strokeOpacity=".28" strokeWidth="3"/>
    </svg>
  </div>;
}

import type { ShopItem } from "@/lib/shopCatalog";

const gold="#edc770",ivory="#fff5e1",ink="#302841",blue="#6299e7",green="#75a96d",purple="#9567e3";
function Star({x=32,y=32,r=17,color=gold}:{x?:number;y?:number;r?:number;color?:string}){
 return <path d={`M${x} ${y-r}L${x+r*.23} ${y-r*.28} ${x+r} ${y} ${x+r*.23} ${y+r*.28} ${x} ${y+r} ${x-r*.23} ${y+r*.28} ${x-r} ${y} ${x-r*.23} ${y-r*.28}Z`} fill={color}/>;
}
/** Standalone illustration of the actual purchasable cosmetic, not a hero avatar. */
export function ShopItemThumbnail({item}:{item:ShopItem}){
 const id=item.id;
 const eyes=<g fill={ink}><circle cx="27" cy="30" r="2.5"/><circle cx="37" cy="30" r="2.5"/></g>;
 let art;
 switch(id){
 case "puff": art=<><path d="M15 28V12l12 10h10l12-10v16Z" fill="#68ecd5"/><ellipse cx="32" cy="35" rx="21" ry="18" fill="#63d9c3"/><ellipse cx="32" cy="42" rx="11" ry="7" fill={ivory}/>{eyes}<circle cx="32" cy="37" r="2" fill="#bd6e9b"/></>;break;
 case "ember": art=<><path d="M32 5Q46 17 44 27Q54 24 54 39Q54 56 32 57Q10 56 10 39Q10 25 21 19Q19 29 25 31Q35 21 32 5Z" fill="#ef8547"/><path d="M33 27Q43 39 39 45Q34 54 26 46Q20 39 33 27Z" fill="#ffdc79"/>{eyes}</>;break;
 case "peace-dove":art=<><path d="M32 35Q15 11 5 14Q4 39 27 46M34 35Q49 11 59 14Q60 39 37 46" fill="#dbe9f8" stroke="#adbfd7" strokeWidth="1.5"/><ellipse cx="32" cy="40" rx="15" ry="12" fill="#f9fcff"/><circle cx="33" cy="25" r="10" fill="#f9fcff"/><circle cx="36" cy="24" r="2" fill={ink}/><path d="M42 26l9 4-9 3Z" fill={gold}/><path d="M22 48l10 10 9-10" fill="#dbe9f8"/></>;break;
 case "little-lamb":art=<><g fill={ivory}>{[[18,33],[26,27],[38,27],[46,33],[17,43],[28,47],[38,47],[47,43]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="10"/>)}</g><ellipse cx="32" cy="26" rx="11" ry="13" fill="#bda088"/><ellipse cx="21" cy="21" rx="6" ry="10" fill="#bda088" transform="rotate(38 21 21)"/><ellipse cx="43" cy="21" rx="6" ry="10" fill="#bda088" transform="rotate(-38 43 21)"/><path d="M23 50v9m18-9v9" stroke="#bda088" strokeWidth="6" strokeLinecap="round"/>{eyes}</>;break;
 case "desert-sparrow":art=<><path d="M26 40L8 51 29 49Z" fill="#886447"/><ellipse cx="32" cy="39" rx="18" ry="14" fill="#bc925e"/><circle cx="44" cy="26" r="12" fill="#caaa79"/><path d="M53 26l8 4-8 4Z" fill={gold}/><circle cx="47" cy="24" r="2.5" fill={ink}/><path d="M31 33Q10 32 20 47Q31 43 36 37Z" fill="#76583f"/><path d="M30 51v6m10-7v7" stroke={gold} strokeWidth="2"/></>;break;
 case "olive-wreath":art=<><path d="M32 54Q8 45 10 13M32 54Q56 45 54 13" fill="none" stroke="#a7b879" strokeWidth="3"/>{[-1,1].flatMap(d=>[0,1,2,3,4].map((n)=><g key={d+":"+n} transform={`translate(${32+d*(20-3*n)} ${14+n*8}) rotate(${d*(28+n*8)})`}><ellipse rx="4.5" ry="9" fill={n%2?green:"#8abc75"}/>{n%2===0&&<circle cx={d*5} cy="5" r="2.5" fill={gold}/>}</g>))}</>;break;
 case "lily-crown":art=<><path d="M9 43Q32 35 55 43" fill="none" stroke={green} strokeWidth="5"/>{[13,23,32,41,51].map((x,i)=><g key={x} transform={`translate(${x} ${27+Math.abs(i-2)*4})`}>{[0,1,2,3,4].map(j=><ellipse key={j} cx="0" cy="-6" rx="3.7" ry="7" fill={ivory} transform={`rotate(${72*j})`}/>)}<circle r="3" fill={gold}/></g>)}</>;break;
 case "sapphire-band":art=<><path d="M7 34Q32 15 57 34v12Q32 29 7 46Z" fill={gold} stroke="#c09b4e" strokeWidth="2"/>{[18,32,46].map((x,i)=><path key={x} d={`M${x} ${i===1?18:24}l7 9-7 9-7-9Z`} fill={blue} stroke="#b7d8ff" strokeWidth="1.5"/>)}</>;break;
 case "comet":art=<><path d="M16 49Q3 27 18 12M24 51Q13 29 29 10M44 49Q56 28 44 12M37 51Q50 29 35 10" fill="none" stroke="#65e9d4" strokeWidth="8" strokeLinecap="round"/><path d="M18 42Q7 27 18 17M44 42Q55 27 44 17" fill="none" stroke={purple} strokeWidth="4"/><Star x={32} y={15} r={7}/></>;break;
 case "orbit":art=<><ellipse cx="32" cy="33" rx="24" ry="11" stroke="#60e4cf" strokeWidth="3" fill="none" transform="rotate(-18 32 33)"/>{[[11,40],[32,18],[52,26]].map(([x,y],i)=><Star key={i} x={x} y={y} r={8} color={i%2?gold:"#6fe4d4"}/>)}</>;break;
 case "mantle":case "jordan-blue":case "cedar-green":case "scarlet-sash":{
 const c=id==="mantle"?purple:id==="jordan-blue"?"#4388cb":id==="cedar-green"?"#4b8a60":"#bc3c52";
 art=id==="scarlet-sash"?<><path d="M14 10L53 49 43 57 5 18Z" fill={c} stroke={gold} strokeWidth="3"/><path d="M10 17l38 34" stroke="#e38691" strokeWidth="2"/><Star x={30} y={33} r={7}/></>:<><path d="M18 13L30 20 34 20 46 13 55 27 49 56 32 48 15 56 9 27Z" fill={c} stroke={gold} strokeWidth="2.5" strokeLinejoin="round"/><path d="M18 28L15 51m31-23 3 23M27 21l5 8 5-8" stroke={gold} strokeWidth="2" fill="none"/><Star x={32} y={31} r={6}/></>;break;
 }
 case "dawn-rays":art=<><circle cx="32" cy="32" r="10" fill={gold}/>{Array.from({length:8},(_,i)=><path key={i} d="M32 5V16" stroke={gold} strokeWidth="4" strokeLinecap="round" transform={`rotate(${45*i} 32 32)`}/>)}</>;break;
 case "bethlehem-star":art=<><Star x={32} y={32} r={25} color={ivory}/><path d="M32 9l5 18 18 5-18 5-5 18-5-18-18-5 18-5Z" fill={gold}/><Star x={12} y={13} r={5}/></>;break;
 case "night-sky":art=<><Star x={14} y={17} r={7} color="#9ea8ff"/><Star x={40} y={12} r={6} color="#b9c9ff"/><Star x={27} y={32} r={12} color="#9999ec"/><Star x={51} y={36} r={7} color={ivory}/><Star x={15} y={49} r={6} color="#b7b5ff"/><Star x={39} y={53} r={5} color="#ded7ff"/></>;break;
 }
 return <svg className="shop-item-thumb" data-item-thumbnail={id} viewBox="0 0 64 64" aria-hidden="true" focusable="false">{art}</svg>;
}

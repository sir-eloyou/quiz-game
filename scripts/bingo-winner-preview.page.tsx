"use client";
import {BingoWinnerHighlights} from "@/classroom/BingoWinnerHighlights";
// Synthetic visual fixture, copied into the app only during the preview workflow.
const players=[
 {name:"Maya",score:1971,characterId:"fox",color:"red"},
 {name:"Noah",score:1948,characterId:"panda",color:"blue"},
 {name:"Leah",score:1810,characterId:"dino",color:"green"},
 {name:"Eli",score:1660,characterId:"cat",color:"purple"},
 {name:"Ava",score:1530,characterId:"robot",color:"blue"}
];
const card=Array.from({length:25},(_,i)=>(i%5)*15+Math.floor(i/5)+1);
const winners=[0,2,3,4].map(i=>({name:players[i].name,card,marked:card.slice(0,5),coins:50,xp:null}));
export default function Preview(){
 return <main style={{maxWidth:1120,margin:"24px auto",padding:"0 20px"}}>
  <p style={{color:"#a6f3dc",fontWeight:800,letterSpacing:".12em"}}>COVENANT QUEST · SAMPLE PREVIEW</p>
  <BingoWinnerHighlights players={players} local={winners}/>
 </main>;
}

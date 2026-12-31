import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const html=readFileSync(new URL("../public/scripture-bingo-demo.html",import.meta.url),"utf8");
const script=html.split("<script>")[1].split("</script>")[0];
function boot(){
 const nodes=new Map();
 const document={getElementById(id){if(!nodes.has(id))nodes.set(id,{innerHTML:"",textContent:"",style:{},classList:{add(){},toggle(){}}});return nodes.get(id);}};
 const ctx=vm.createContext({document,confirm:()=>true});
 vm.runInContext(script,ctx);
 return {run:s=>vm.runInContext(s,ctx),nodes};
}
test("individual: free and optional cards, nonmatching correct answer and verified line",()=>{
 const {run}=boot();
 assert.equal(run('st.phase'),"setup");
 run('toggleExtra(); startGame()');
 assert.equal(run('st.cards.length'),3);
 assert.equal(run('st.coins'),15);
 run('st.players[0].bag=[Array.from({length:75},(_,i)=>i+1).find(n=>!st.cards.flat().includes(n))]; st.selected=st.deck[st.round][0]; submit()');
 assert.equal(run('st.players[0].points'),100);
 assert.equal(run('st.last.newDraw'),true);
 assert.equal(run('st.cards.some(c=>c.includes(st.last.draw))'),false);
 run('next(); st.players[0].drawn=st.cards[0].slice(0,4); st.players[0].bag=[st.cards[0][4]]; st.selected=st.deck[st.round][0]; submit()');
 assert.equal(run('st.winners.includes("You")'),true);
 run('next()');assert.equal(run('st.phase'),"end");assert.equal(run('st.coins'),65);
});
test("team mode and wrong answers stay local",()=>{
 const {run}=boot();run('setup("team"); startGame()');
 assert.equal(run('st.teams.length'),2);
 const wrong=run('st.choices.find(v=>v!==st.deck[st.round][0])');
 run('choose('+JSON.stringify(wrong)+');submit()');
 assert.equal(run('st.players[0].points'),0);
 assert.equal(run('st.coins'),20);
 assert.equal(run('st.mode'),"team");
});
test("demo is self-contained and links back to the library",()=>{
 assert.match(html,/href="\/demos"/);
 assert.doesNotMatch(script,/\b(fetch|XMLHttpRequest|WebSocket)\s*\(/);
 assert.match(html,/prefers-reduced-motion/);
});

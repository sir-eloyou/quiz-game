import assert from "node:assert/strict";
import {scriptureDemoBank} from "../src/lib/scriptureDemo.ts";

// Identify the actual visible randomized demo question and answer it using its
// independently reviewed scripture answer key. No hidden app state is read.
export async function soloPick(page,correct){
 await page.locator(".quest-score").waitFor();
 const headings=await page.getByRole("heading",{level:2}).allTextContents();
 const card=scriptureDemoBank.find(c=>headings.includes(c.prompt+" ("+c.reference+")")&&["Multiple choice","True / false"].includes(c.kind));
 assert.ok(card,"actual scripture solo question is visible: "+headings.join(" | "));
 const answer=correct?card.answers[0]:card.choices.find(c=>!card.answers.includes(c));
 assert.ok(answer);
 await page.getByRole("button",{name:answer,exact:true}).click();
}
export async function solveWordDemo(page,hunt=false){
 await page.getByRole("button",{name:hunt?"Word Hunt":"Find the Answer",exact:true}).click();
 await page.getByRole("group",{name:"Letter grid",exact:true}).waitFor();
 const headings=await page.getByRole("heading",{level:2}).allTextContents();
 const card=scriptureDemoBank.find(c=>c.kind==="Word search"&&headings.includes(c.prompt));
 assert.ok(card,"actual source-verified word puzzle is visible: "+headings.join(" | "));
 const grid=page.getByRole("group",{name:"Letter grid",exact:true}),cells=grid.getByRole("button");
 const letters=await cells.allTextContents(),n=Math.sqrt(letters.length);
 assert.equal(n,6,"default Easy word-search grid");
 assert.equal(card.answers.length>1,hunt);
 for(const word of card.answers){
  let ends;
  for(let a=0;a<letters.length&&!ends;a++)for(const dy of [-1,0,1])for(const dx of [-1,0,1]){
   if(!dx&&!dy)continue;const y=Math.floor(a/n),x=a%n,bx=x+(word.length-1)*dx,by=y+(word.length-1)*dy;
   if(bx<0||bx>=n||by<0||by>=n)continue;
   if(Array.from({length:word.length},(_,i)=>letters[(y+i*dy)*n+x+i*dx]).join("")===word){ends=[a,by*n+bx];break;}
  }
  assert.ok(ends,"answer exists in actual rendered grid: "+word);
  await cells.nth(ends[0]).press("Enter");await cells.nth(ends[1]).press("Enter");
 }
 await page.getByRole("button",{name:"Submit answer"}).click();
 await page.getByText("Correct! · "+[...card.answers].sort().join(" · "),{exact:true}).waitFor();
 return card;
}

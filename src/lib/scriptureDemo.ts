import type { Question, Option } from "../classroom/model";
import type { Board } from "./wordSearch";

// Original, concise reading questions. References point to the actual
// scripture chapters; no quoted passages or copyrighted illustrations.
type Collection = "Old Testament" | "New Testament" | "Book of Mormon";
type Card = {
  id: string; collection: Collection; topics: string[]; kind: Question["kind"];
  prompt: string; reference: string; explanation: string;
  choices?: string[]; answers: string[]; extras?: string[]; hint?: string;
};
export const scriptureDemoBank: Card[] = [
 {id:"noah-ark",collection:"Old Testament",topics:["noah"],kind:"Multiple choice",prompt:"What did God instruct Noah to build?",reference:"Genesis 6:14–22",explanation:"Noah obeyed the instruction to prepare an ark.",choices:["An ark","A palace","A bridge","A tower"],answers:["An ark"]},
 {id:"samaritan",collection:"New Testament",topics:["samaritan"],kind:"Multiple choice",prompt:"In Jesus's parable, who helped the injured traveler?",reference:"Luke 10:30–37",explanation:"A Samaritan showed compassion when others passed by.",choices:["A Samaritan","A priest","A Levite","A merchant"],answers:["A Samaritan"]},
 {id:"nephi-ship",collection:"Book of Mormon",topics:["nephi-ship"],kind:"Multiple choice",prompt:"What did the Lord direct Nephi to build near the sea?",reference:"1 Nephi 17:8–10",explanation:"Nephi was directed to build a ship for the journey.",choices:["A ship","A temple","A tower","A chariot"],answers:["A ship"]},
 {id:"moses-bush",collection:"Old Testament",topics:["moses"],kind:"True / false",prompt:"The bush Moses saw was burning, but it was not consumed.",reference:"Exodus 3:2",explanation:"The unusual sight drew Moses's attention.",choices:["True","False"],answers:["True"]},
 {id:"storm",collection:"New Testament",topics:["storm"],kind:"True / false",prompt:"In Mark's account, the storm continued after Jesus commanded the sea to be still.",reference:"Mark 4:35–41",explanation:"The wind stopped and the water became calm.",choices:["True","False"],answers:["False"]},
 {id:"moroni-pray",collection:"Book of Mormon",topics:["moroni"],kind:"True / false",prompt:"Moroni encouraged readers to ask God with faith and genuine intent.",reference:"Moroni 10:3–5",explanation:"Moroni invites readers to pray sincerely and seek spiritual understanding.",choices:["True","False"],answers:["True"]},
 {id:"noah-family",collection:"Old Testament",topics:["noah"],kind:"Multiple select",prompt:"Which two groups entered Noah's ark? Select both.",reference:"Genesis 7:7–9",explanation:"Noah's family and various animals entered the ark.",choices:["Noah's family","Animals","Pharaoh's army","A group of Roman soldiers"],answers:["Noah's family","Animals"]},
 {id:"two-great",collection:"New Testament",topics:["great-commandments"],kind:"Multiple select",prompt:"Which two commandments did Jesus identify as greatest? Select both.",reference:"Matthew 22:36–40",explanation:"Jesus emphasized love for God and love for one's neighbor.",choices:["Love God","Love your neighbor","Seek fame","Collect wealth"],answers:["Love God","Love your neighbor"]},
 {id:"christ-doctrine",collection:"Book of Mormon",topics:["christ-appearance"],kind:"Multiple select",prompt:"Which two actions did Jesus call people to in 3 Nephi 11:38? Select both.",reference:"3 Nephi 11:38",explanation:"Jesus taught repentance and baptism, with childlike humility.",choices:["Repent","Be baptized","Build a palace","Seek riches"],answers:["Repent","Be baptized"]},
 {id:"daniel-lions",collection:"Old Testament",topics:["daniel"],kind:"Type answer",prompt:"What animals were in the den where Daniel was placed?",reference:"Daniel 6:16–23",explanation:"Daniel was protected in a den of lions.",answers:["lions","lion"]},
 {id:"james-wisdom",collection:"New Testament",topics:["wisdom"],kind:"Type answer",prompt:"What should a person ask God for when lacking it, according to James 1:5?",reference:"James 1:5–6",explanation:"James invites people to pray for wisdom with faith.",answers:["wisdom"]},
 {id:"benjamin-service",collection:"Book of Mormon",topics:["benjamin"],kind:"Type answer",prompt:"King Benjamin taught that serving other people is also serving whom?",reference:"Mosiah 2:17",explanation:"Serving others is a way to serve God.",answers:["God","the Lord","Heavenly Father"]},
 {id:"noah-sequence",collection:"Old Testament",topics:["noah"],kind:"Puzzle",prompt:"Put Noah's story in the order the events occurred.",reference:"Genesis 6:14–22; 7:7–10; 8:15–19",explanation:"Noah prepared the ark, entered it with his household, endured the flood, and later left it.",answers:["Noah builds the ark","His family enters the ark","Floodwaters arrive","The family leaves the ark"]},
 {id:"kindness-sequence",collection:"New Testament",topics:["samaritan"],kind:"Puzzle",prompt:"Arrange the events of the good Samaritan parable.",reference:"Luke 10:30–35",explanation:"The Samaritan gave immediate care, brought the traveler to an inn, and paid for his care.",answers:["A traveler is injured","The Samaritan treats his wounds","He brings him to an inn","He pays the innkeeper"]},
 {id:"bountiful-sequence",collection:"Book of Mormon",topics:["christ-appearance"],kind:"Puzzle",prompt:"Put these events from Jesus's appearance at Bountiful in order.",reference:"3 Nephi 11:3–15",explanation:"The people heard a voice, saw Jesus arrive, heard Him identify Himself, and then felt His wounds.",answers:["The people hear a voice","Jesus descends","Jesus identifies Himself","People feel His wounds"]},
 {id:"ot-match",collection:"Old Testament",topics:["abraham","joseph","esther"],kind:"Matching",prompt:"Match each Old Testament figure to the corresponding event.",reference:"Genesis 22:17; 41:14–36; Esther 4:15–16",explanation:"Abraham received a promise; Joseph interpreted dreams; Esther asked her people to fast.",choices:["Abraham","Joseph","Esther"],answers:["Promised many descendants","Interpreted Pharaoh's dreams","Asked her people to fast"]},
 {id:"nt-match",collection:"New Testament",topics:["peter","zacchaeus","saul"],kind:"Matching",prompt:"Match each New Testament figure to the corresponding event.",reference:"Matthew 4:18–20; Luke 19:1–6; Acts 9:3–6",explanation:"Peter left fishing, Zacchaeus climbed a tree, and Saul encountered Jesus on the road.",choices:["Peter","Zacchaeus","Saul"],answers:["Left his fishing nets","Climbed a tree to see Jesus","Saw a light on the road"]},
 {id:"bom-match",collection:"Book of Mormon",topics:["alma-younger","ammon","helaman"],kind:"Matching",prompt:"Match each Book of Mormon figure to the corresponding event.",reference:"Mosiah 27:11–18; Alma 17:25–39; 56:3–5",explanation:"Alma encountered an angel, Ammon tended the king's flocks, and Helaman led young soldiers.",choices:["Alma the younger","Ammon","Helaman"],answers:["An angel called him to change","Served King Lamoni","Led two thousand young soldiers"]},
 {id:"noah-birds-hunt",collection:"Old Testament",topics:["noah"],kind:"Word search",prompt:"Find the two birds Noah sent out to learn about the floodwaters.",reference:"Genesis 8:7–12",explanation:"Noah released a raven and then a dove.",answers:["RAVEN","DOVE"],extras:["ARK","RAIN"],hint:"One bird is often pictured with an olive leaf."},
 {id:"jonah-find",collection:"Old Testament",topics:["jonah"],kind:"Word search",prompt:"Find the name of the prophet swallowed by a great fish.",reference:"Jonah 1:17",explanation:"Jonah was the prophet described in this account.",answers:["JONAH"],extras:["BOAT","WIND"],hint:"Look for a prophet's five-letter name."},
 {id:"light-find",collection:"New Testament",topics:["light"],kind:"Word search",prompt:"Find the word associated with a lamp in Jesus's teaching in Matthew 5:14–16.",reference:"Matthew 5:14–16",explanation:"Jesus compared visible good works to light that helps others see.",answers:["LIGHT"],extras:["SALT","CITY"],hint:"Think of what a lamp gives."},
 {id:"salt-light-hunt",collection:"New Testament",topics:["light"],kind:"Word search",prompt:"Find both things Jesus calls His disciples: one seasons food and the other helps people see.",reference:"Matthew 5:13–16",explanation:"Jesus compared disciples to salt and light.",answers:["SALT","LIGHT"],extras:["CITY","HILL"],hint:"Think of seasoning and what a lamp gives."},
 {id:"lehi-vision-hunt",collection:"Book of Mormon",topics:["lehi-vision"],kind:"Word search",prompt:"Find the two things Lehi saw in his vision: what bears fruit and what guides people along the path.",reference:"1 Nephi 8:10–19",explanation:"Lehi saw a tree with fruit and an iron rod along the path.",answers:["TREE","ROD"],extras:["SHIP","STONE"],hint:"Think of the fruit and the iron guide."},
 {id:"seed-find",collection:"Book of Mormon",topics:["alma-seed"],kind:"Word search",prompt:"Find what Alma compared the word of God to.",reference:"Alma 32:28",explanation:"Alma used a seed as an illustration of nurturing belief.",answers:["SEED"],extras:["ROOT","SOIL"],hint:"It can grow when planted and nourished."}
];

export function demoRandom(seed: number) {
  let state = seed >>> 0;
  return () => {state = (Math.imul(state,1664525)+1013904223)>>>0; return state/4294967296;};
}
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
function selectCards(seed: number) {
  const random = demoRandom(seed ^ 0x9e3779b9);
  // Five distinct formats per game, with a multiple-choice power-friendly
  // question and a guaranteed Word Search. All three collections feature.
  const formats = ["Multiple choice","Word search",...shuffle(["True / false","Multiple select","Type answer","Puzzle","Matching"],random).slice(0,3)];
  const pools = formats.map(kind=>shuffle(scriptureDemoBank.filter(c=>c.kind===kind),random));
  function choose(i: number, picked: Card[]): Card[] | undefined {
    if(i===pools.length)return new Set(picked.map(c=>c.collection)).size===3?picked:undefined;
    for(const card of pools[i]){
      if(picked.some(c=>c.topics.some(topic=>card.topics.includes(topic))))continue;
      const next=choose(i+1,[...picked,card]);if(next)return next;
    }
  }
  const selected=choose(0,[]);
  if(!selected)throw Error("Scripture demo bank needs more distinct reading topics.");
  return {cards:shuffle(selected,random),random};
}

type GridBuilder = (key:string[],extras:string[],level:string,random:()=>number)=>Board;
export function buildScriptureQuestions(seed: number, makeGrid: GridBuilder, bingo=false): Question[] {
  const {cards,random}=selectCards(seed);
  const deck=bingo?shuffle(scriptureDemoBank.filter(c=>c.kind==="Multiple choice"||c.kind==="True / false"),random).slice(0,5):cards;
  return deck.map(card=>{
    const base:Question={kind:card.kind,text:card.prompt,seconds:12,points:1000,note:card.explanation+" · "+card.reference,options:[],key:[]};
    const opt=(text:string,index:number,match=""):Option=>({id:card.id+"-"+index,text,match});
    if(card.kind==="Word search")return {...base,key:[...card.answers].sort(),distractors:[...card.extras!],difficulty:"Easy",wordHint:card.hint,grid:makeGrid(card.answers,card.extras!,"Easy",random)};
    if(card.kind==="Type answer")return {...base,key:[...card.answers]};
    if(card.kind==="Puzzle"){
      const ordered=card.answers.map((text,i)=>opt(text,i));
      return {...base,key:ordered.map(o=>o.id),options:shuffle(ordered,random)};
    }
    if(card.kind==="Matching"){
      const options=card.choices!.map((text,i)=>opt(text,i,card.answers[i]));
      return {...base,key:[...card.answers],options,bank:shuffle(card.answers,random)};
    }
    const choices=card.choices!.map((text,i)=>opt(text,i));
    return {...base,key:choices.filter(o=>card.answers.includes(o.text)).map(o=>o.id),options:card.kind==="True / false"?choices:shuffle(choices,random)};
  });
}

// Generate valid response shapes in every format. Rehearsal verifies the
// resulting answer against the same practice grading function as real review.
export function demoAnswer(q:Question, correct:boolean, random:()=>number):string[]{
  const pick=<T>(values:T[])=>values[Math.floor(random()*values.length)];
  if(q.kind==="Type answer")return [correct?pick(q.key):"Not sure"];
  if(correct)return [...q.key];
  if(q.kind==="Puzzle"||q.kind==="Matching")return [...q.key.slice(1),q.key[0]];
  if(q.kind==="Word search")return [...q.key.slice(0,-1),pick(q.distractors!)];
  const wrong=q.options.filter(o=>!q.key.includes(o.id));
  if(q.kind==="Multiple select")return [...q.key.slice(0,-1),pick(wrong).id];
  return [pick(wrong).id];
}

/** The single-device player supports only one correct choice. Keep its demo
 * within that contract: one four-choice and one true/false reading question. */
export function buildSoloScriptureQuestions(seed:number) {
  const random=demoRandom(seed);
  const mc=shuffle(scriptureDemoBank.filter(c=>c.kind==="Multiple choice"),random)[0];
  const tf=shuffle(scriptureDemoBank.filter(c=>c.kind==="True / false"&&c.collection!==mc.collection),random)[0];
  return [mc,tf].map(c=>({
    text:c.prompt+" ("+c.reference+")",
    timeLimit:20,
    options:(c.kind==="True / false"?c.choices!:shuffle(c.choices!,random)).map(text=>({text,isCorrect:c.answers.includes(text)}))
  }));
}
/** Standalone word search remains a real interactive word puzzle, with a
 * different source-verified single-answer or multi-word card each new grid. */
export function standaloneWordCard(hunt:boolean,seed:number) {
  const cards=scriptureDemoBank.filter(c=>c.kind==="Word search"&&(c.answers.length>1)===hunt);
  return shuffle(cards,demoRandom(seed))[0];
}

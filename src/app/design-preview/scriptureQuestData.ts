// Authored formative study questions; original paraphrases, never a scripture text edition.
export type QuestChallenge =
 | {kind:"choice";prompt:string;options:readonly string[];correct:number;explain:string;reference:string}
 | {kind:"order";prompt:string;options:readonly string[];correct:readonly number[];explain:string;reference:string};
export type Quest = {id:string;collection:string;title:string;theme:string;accent:string;icon:"river"|"heart"|"record"|"seed";summary:string;reading:readonly {reference:string;url:string}[];challenges:readonly QuestChallenge[];ponder:string};
const source=(reference:string,path:string)=>({reference,url:"https://www.churchofjesuschrist.org/study/scriptures/"+path+"?lang=eng"});
export const quests:readonly Quest[]=[
 {id:"jordan",collection:"Old Testament",title:"Across the Jordan",theme:"Courage · preparation",accent:"#9ed5ff",icon:"river",
 summary:"Joshua prepared Israel to cross the Jordan River. The priests carried the ark ahead, and the people followed. The river stopped flowing at their crossing, allowing everyone to reach the other side.",
 reading:[source("Joshua 3:1–17","ot/josh/3")],
 challenges:[
 {kind:"order",prompt:"Arrange these events from first to last.",options:["The people crossed on dry ground","The people camped at the Jordan","The priests reached the water carrying the ark"],correct:[1,2,0],explain:"Israel arrived at the river before the priests led the crossing. The water stopped and the people crossed last.",reference:"Joshua 3:1, 6, 15–17"},
 {kind:"choice",prompt:"What did the people watch for before following?",options:["A signal from Jericho","The ark carried by the priests","A bridge built by soldiers"],correct:1,explain:"The ark led the way across an unfamiliar route.",reference:"Joshua 3:3–4"},
 {kind:"choice",prompt:"What happened when the priests entered the river?",options:["The water stopped flowing at the crossing","The people returned to camp","The ark was left on the bank"],correct:0,explain:"The river's water was cut off, and the priests stood on dry ground.",reference:"Joshua 3:15–17"},
 {kind:"choice",prompt:"How long did the priests remain in the riverbed?",options:["Until Joshua crossed alone","Until sunset","Until all Israel had crossed"],correct:2,explain:"They remained in place until the entire group had made it across.",reference:"Joshua 3:17"}],
 ponder:"What helps you prepare when facing something unfamiliar?"},
 {id:"neighbor",collection:"New Testament",title:"A Neighbor in Need",theme:"Mercy · practical help",accent:"#f9a9cc",icon:"heart",
 summary:"Jesus told a story about a wounded traveler. Two people passed by, but a Samaritan stopped, cared for the traveler, and arranged further help. The story invites readers to think about compassion in action.",
 reading:[source("Luke 10:25–37","nt/luke/10")],
 challenges:[
 {kind:"order",prompt:"Put the Samaritan's acts of help in order.",options:["He arranged continued care","He noticed the wounded traveler","He cared for the traveler's injuries"],correct:[1,2,0],explain:"First the Samaritan saw the traveler, then tended his wounds, then arranged care at the inn.",reference:"Luke 10:33–35"},
 {kind:"choice",prompt:"Who stopped to help in Jesus's story?",options:["The priest","The Samaritan","A group of thieves"],correct:1,explain:"Unlike the two earlier travelers, the Samaritan stopped and provided help.",reference:"Luke 10:31–34"},
 {kind:"choice",prompt:"Where did the Samaritan take the traveler?",options:["An inn","A marketplace","The temple"],correct:0,explain:"The inn gave the wounded traveler a place to recover.",reference:"Luke 10:34"},
 {kind:"choice",prompt:"What action made the Samaritan a neighbor in the story?",options:["Traveling a long distance","Having a prestigious role","Showing mercy to someone in need"],correct:2,explain:"Jesus emphasized compassionate action rather than a person's status.",reference:"Luke 10:36–37"}],
 ponder:"If you wish, consider one practical way to help someone this week."},
 {id:"brass-plates",collection:"Book of Mormon",title:"Nephi and the Brass Plates",theme:"Persistence · preserving records",accent:"#d6f787",icon:"record",
 summary:"Lehi sent his sons back to Jerusalem for records held by Laban. Their early attempts failed, but Nephi continued the mission. The account ends with the records and Zoram joining the family in the wilderness. Chapter 4 contains a difficult and violent episode; this quest focuses on the records, sequence and context, not reenacting harm.",
 reading:[source("1 Nephi 3:1–31","bofm/1-ne/3"),source("1 Nephi 4:1–38","bofm/1-ne/4")],
 challenges:[
 {kind:"order",prompt:"Arrange the mission's main events in order.",options:["The group left Jerusalem with the records","Lehi asked his sons to return to Jerusalem","Laman's first request was refused"],correct:[1,2,0],explain:"Lehi gave the instruction, Laman's request failed, and the records were eventually obtained.",reference:"1 Nephi 3:2–13; 4:38"},
 {kind:"choice",prompt:"Why did the family seek the brass plates?",options:["To learn the family history and preserve prophetic teachings","To trade them for livestock","To decorate their tents"],correct:0,explain:"The records carried family history and teachings the family wanted to preserve for future generations.",reference:"1 Nephi 3:3, 19–20"},
 {kind:"choice",prompt:"What did the brothers offer during a later attempt?",options:["Their tents","Their property and valuable possessions","A new set of records"],correct:1,explain:"They gathered valuables, hoping Laban would accept them in exchange for the records.",reference:"1 Nephi 3:22–26"},
 {kind:"choice",prompt:"Who agreed to travel with the family from Jerusalem?",options:["Laban","The innkeeper","Zoram"],correct:2,explain:"Zoram agreed to join the group, and they departed with the records.",reference:"1 Nephi 4:34–38"}],
 ponder:"What kind of family story or knowledge would you like to preserve?"},
 {id:"service",collection:"Doctrine and Covenants",title:"Called to Serve",theme:"Service · developing character",accent:"#e3b7ff",icon:"seed",
 summary:"Section 4 records a revelation given to Joseph Smith Sr. It describes wholehearted service through an image of a field ready for harvest, and encourages qualities that support faithful work.",
 reading:[source("Doctrine and Covenants 4:1–7","dc-testament/dc/4")],
 challenges:[
 {kind:"choice",prompt:"Match the image of a ready field with its meaning in the section.",options:["An opportunity to serve","A description of farmland prices","A rule about planting crops"],correct:0,explain:"The harvest image illustrates a work that is ready for people to contribute to.",reference:"Doctrine and Covenants 4:3–4"},
 {kind:"choice",prompt:"Which pair of qualities appears in the section's list?",options:["Popularity and wealth","Patience and humility","Speed and strength"],correct:1,explain:"Patience and humility are among the listed character qualities.",reference:"Doctrine and Covenants 4:6"},
 {kind:"choice",prompt:"What does verse 3 identify as a starting point for service?",options:["Owning land","Having a public title","Wanting to serve God"],correct:2,explain:"The revelation identifies the desire to serve as a call to the work.",reference:"Doctrine and Covenants 4:3"},
 {kind:"choice",prompt:"Match the section's concluding invitation with the action described.",options:["Seek and ask","Collect rewards","Wait silently for a title"],correct:0,explain:"The conclusion encourages an active approach to seeking what is needed.",reference:"Doctrine and Covenants 4:7"}],
 ponder:"Which quality mentioned in this passage would you like to practice? This is a private reflection, not a test."}
];
export type QuestProgress=Record<string,{steps:number;complete:boolean}>;
export const QUEST_PROGRESS_KEY="covenant-quest-study-progress-v1";
export const questXp=40;
export function normalizeQuestProgress(raw:unknown):QuestProgress{
 const safe:QuestProgress={};if(typeof raw!=="object"||!raw)return safe;
 for(const quest of quests){const item=(raw as Record<string,unknown>)[quest.id];if(!item||typeof item!=="object")continue;
 const data=item as {steps?:unknown;complete?:unknown};
 if(!Number.isInteger(data.steps)||Number(data.steps)<0||Number(data.steps)>quest.challenges.length)continue;
 const steps=Number(data.steps);safe[quest.id]={steps,complete:data.complete===true&&steps===quest.challenges.length};
 }return safe;
}
export function advanceQuest(progress:QuestProgress,quest:Quest,steps:number,complete=false):QuestProgress{
 const prior=progress[quest.id]??{steps:0,complete:false};const next=Math.max(prior.steps,Math.min(quest.challenges.length,Math.max(0,Math.trunc(steps))));
 return {...progress,[quest.id]:{steps:next,complete:prior.complete||(complete&&next===quest.challenges.length)}};
}
export function localQuestXp(progress:QuestProgress){return quests.filter(q=>progress[q.id]?.complete).length*questXp;}
export function correctQuestAnswer(challenge:QuestChallenge,answer:readonly number[]):boolean{
 return challenge.kind==="choice"?answer.length===1&&answer[0]===challenge.correct:answer.length===challenge.correct.length&&answer.every((n,i)=>n===challenge.correct[i]);
}

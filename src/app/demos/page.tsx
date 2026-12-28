import type {Metadata} from "next";
import Link from "next/link";
import {Header} from "@/components/Header";
import styles from "./demos.module.css";

export const metadata:Metadata={title:"Demos | Covenant Quest",description:"Explore sample game modes, classroom tools and scripture practice without changing real grades or progress."};
type DemoLink={title:string;description:string;href:string;tag:string;accent:string;icon:string};
const icons={
 classic:"M8 4h8v3H8z M6 6H4v14h16V6h-2 M8 12h8 M8 16h5",
 racing:"M4 3v18 M4 5h15l-2 5 2 5H4 M9 5v5h8 M9 15v-5",
 boss:"M12 2 21 7v5q0 6-9 10-9-4-9-10V7z M8 12l3 3 5-6",
 tug:"M2 12h20 M5 8l-4 4 4 4 M19 8l4 4-4 4 M8 8l8 8 M16 8l-8 8",
 solo:"M7 4h10v16H7z M9 7h6 M10 16h4",
 creator:"M4 4h12v16H4z M8 9h4 M8 13h3 M14 14l6-6 2 2-6 6-3 1z",
 roster:"M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M2 21v-2a7 6 0 1 1 14 0v2 M18 4v8 M14 8h8",
 analytics:"M4 3v17h17 M8 16v-5 M12 16V7 M16 16V5 M20 16v-7",
 progress:"M6 3h12v6a6 6 0 0 1-12 0z M6 5H2q0 7 5 7 M18 5h4q0 7-5 7 M12 15v6 M7 21h10",
 scripture:"m3 4 9 2 9-2v16l-9-2-9 2z M12 6v12",
 quests:"M12 2 9 9 2 12l7 3 3 7 3-7 7-3-7-3z",
 verse:"M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5",
 ponder:"M3 4h18v13H9l-6 4z M7 8h10 M7 12h6",
};
const modes:DemoLink[]=[
{title:"Classic",description:"Rehearse questions, scoring and the final podium with simulated players.",href:"/demo?mode=classic",tag:"Simulated classroom",accent:"#91e5ce",icon:icons.classic},
{title:"Racing Mode",description:"Watch the hero race and try powers as the rounds progress.",href:"/demo?mode=racing",tag:"Simulated classroom",accent:"#ffd074",icon:icons.racing},
{title:"Boss Battle",description:"See the class work together to defeat the Crystal Titan.",href:"/demo?mode=boss",tag:"Simulated classroom",accent:"#bda5ff",icon:icons.boss},
{title:"Tug of War",description:"Watch Team Blaze and Team Tide compete with correct answers.",href:"/demo?mode=tug",tag:"Simulated classroom",accent:"#ff9db3",icon:icons.tug},
];
const presentations:DemoLink[]=[
{title:"Quick Play",description:"Start answering without a reading delay, with short round results and final special awards.",href:"/demo?mode=classic&presentation=quick",tag:"Simulated classroom",accent:"#91e5ce",icon:icons.classic},
{title:"Game Show",description:"Try a three-second reading stage, answer recap, animated leaderboard and special awards.",href:"/demo?mode=classic&presentation=show",tag:"Simulated classroom",accent:"#ffd074",icon:icons.quests},
{title:"Learning Mode",description:"Take five seconds to read, then review explanations at your own pace before the leaderboard.",href:"/demo?mode=classic&presentation=learn",tag:"Simulated classroom",accent:"#8cccf7",icon:icons.scripture},
];
const teacher:DemoLink[]=[
{title:"Learning games",description:"Play Speed Hunt, Mystery Word, Word Scramble and Memory Match.",href:"/demo?set=learning",tag:"4 rounds",accent:"#ffdc80",icon:icons.creator},
{title:"Learning games practice",description:"Pick one game and adjust the timer for solo practice.",href:"/demo/learning-games",tag:"Local demo",accent:"#ffdc80",icon:icons.creator},
{title:"Word Search",description:"Trace hidden answers or find several words in one puzzle.",href:"/demo/word-search",tag:"Local demo",accent:"#85e8d4",icon:icons.creator},
{title:"Smart quiz creator",description:"Try the question-drafting workflow with sample material and temporary drafts.",href:"/demo/creator",tag:"Local demo",accent:"#e1d2ff",icon:icons.creator},
{title:"Student cards",description:"Make fictional learner cards and test the roster interface. Demo IDs cannot join real games.",href:"/demo/classes",tag:"Fictional records",accent:"#91e5ce",icon:icons.roster},
{title:"Class analytics",description:"Explore reporting with fictional class scores and patterns.",href:"/demo/analytics",tag:"Sample results",accent:"#8cccf7",icon:icons.analytics},
{title:"Student progress",description:"Preview achievements, quiz history and learner statistics.",href:"/student?demo=1",tag:"Sample results",accent:"#ffd074",icon:icons.progress},
];
const study:DemoLink[]=[
{title:"Scripture study preview",description:"Explore the interactive study arena and try sample questions.",href:"/design-preview",tag:"Interactive trial",accent:"#91e5ce",icon:icons.scripture},
{title:"Scripture Quests",description:"Answer story questions to unlock the next practice stage.",href:"/design-preview?track=quests",tag:"Temporary trial",accent:"#bda5ff",icon:icons.quests},
{title:"Verse Mastery",description:"Match a scripture passage with its meaning and review your understanding.",href:"/design-preview?track=verse",tag:"Temporary trial",accent:"#8cccf7",icon:icons.verse},
{title:"Ponder & Apply",description:"Read a passage and reflect privately. Your reflection is not stored or submitted.",href:"/design-preview?track=ponder",tag:"Private trial",accent:"#ff9db3",icon:icons.ponder},
];
function DemoCard({item,studentPlayable=false}:{item:DemoLink;studentPlayable?:boolean}){
 const descriptionId="demo-"+item.href.replace(/[^a-z0-9]+/gi,"-");
 const card=<Link href={item.href} aria-label={item.title+" · "+item.tag} aria-describedby={descriptionId} className={styles.card} style={{"--demo-accent":item.accent} as React.CSSProperties}>
   <div className={styles.cardIconRow}><span className={styles.icon}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={item.icon}/></svg></span><span className={styles.tag}>{item.tag}</span></div>
   <strong className={styles.cardTitle}>{item.title}</strong><span className={styles.description} id={descriptionId}>{item.description}</span><span className={styles.action}>{studentPlayable?"Host Demo":"Open demo"}</span>
 </Link>;
 if(!studentPlayable)return card;
 return <div className={styles.playCard}>{card}<Link className={styles.studentAction} href={item.href.replace("/demo?","/demo/student?")} prefetch={false} aria-label={"Play as Student · "+item.title}>Play as Student <span aria-hidden="true">→</span></Link></div>;
}
export default function Demos(){
 return <><Header/><main className={styles.hub}>
   <Link className={styles.back} href="/">← Back to Covenant Quest</Link>
   <header className={styles.intro}><div><p className={styles.eyebrow}>TRY BEFORE YOU PLAY</p><h1>Demo library</h1><p>Explore Covenant Quest at your own pace. Try a game mode, classroom tools, and scripture study without using real learner records.</p></div><aside className={styles.safe}><strong>Practice only</strong><span>No live room codes, no real student grades. Sample results and temporary practice stay separate from your actual classroom.</span></aside></header>
   <section className={styles.section} aria-labelledby="presentation-demos"><div className={styles.sectionTitle}><h2 id="presentation-demos">Presentation styles</h2><span>Choose how the quiz flows</span></div><div className={styles.grid}>{presentations.map(item=><DemoCard key={item.href} item={item} studentPlayable/>)}</div></section>
   <section className={styles.section} aria-labelledby="game-demos"><div className={styles.sectionTitle}><h2 id="game-demos">Game modes</h2><span>Four simulated classroom modes</span></div><div className={styles.grid}>{modes.map(item=><DemoCard key={item.href} item={item} studentPlayable/>)}</div>
     <Link href="/demo/local-play" className={styles.solo}><span className={styles.soloIcon}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d={icons.solo}/></svg></span><div><strong>Solo practice</strong><p>Play Classic, Racing, Boss Battle or take turns in Tug of War on this device. No room code or grades submitted.</p></div><span className={styles.soloAction}>Open practice</span></Link>
   </section>
   <section className={styles.section} aria-labelledby="teacher-demos"><div className={styles.sectionTitle}><h2 id="teacher-demos">Classroom & learner tools</h2><span>Fictional or temporary examples</span></div><div className={styles.grid}>{teacher.map(item=><DemoCard key={item.href} item={item} studentPlayable={item.href==="/demo?set=learning"}/>)}</div></section>
   <section className={styles.section} aria-labelledby="study-demos"><div className={styles.sectionTitle}><h2 id="study-demos">Scripture study</h2><span>Private, interactive previews</span></div><div className={styles.grid}>{study.map(item=><DemoCard key={item.href} item={item}/>)}</div></section>
 </main></>
}

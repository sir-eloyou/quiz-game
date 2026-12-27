"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { CHARACTERS, DEFAULT_LOOK, characterCategory, heroesForCategory, type CharacterLook } from "@/lib/characters";
import { HERO_CATEGORIES, scriptureHero, type HeroCategory } from "@/lib/scriptureHeroes";
import styles from "./preview.module.css";
import { StudyTrial } from "./StudyTrial";
import { useHeroVoice } from "@/components/useHeroVoice";
import { HeroVoiceCaption } from "@/components/HeroVoiceCaption";

const HeroModel = dynamic(() => import("@/components/CharacterPicker").then(m => m.HeroModel), {
  ssr: false, loading: () => <div className={styles.modelLoading}>Loading your hero…</div>,
});

const icons = {
  spark: "M12 2 9 9 2 12l7 3 3 7 3-7 7-3-7-3z",
  home: "m3 10 9-7 9 7v10H4z M9 20v-7h6v7",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  back: "M19 12H5m6 6-6-6 6-6",
  classic: "M7 4h10v16H7z M10 8h4m-4 4h4m-4 4h2",
  racing: "m3 3 2 18M5 5q5-3 9 0t7 0v10q-3 3-7 0t-8 0",
  boss: "M12 2 3 7v5q0 6 9 10 9-4 9-10V7z M9 12l2 2 4-4",
  tug: "M3 12h18M6 8l-4 4 4 4m12-8 4 4-4 4M9 9l6 6m0-6-6 6",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-2a7 6 0 0 1 14 0v2M16 4a4 4 0 0 1 0 7m2 3q4 1 4 7",
  trophy: "M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7M18 5h4q0 7-5 7M12 15v6M7 21h10",
  check: "m5 12 4 4L19 6",
  chevron: "m9 18 6-6-6-6",
} as const;
function Icon({name}: {name:keyof typeof icons}) {return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]}/></svg>}
const modes = [
  {id:"classic",name:"Classic",desc:"Think fast. Find the right answer.",number:"01",accent:"#b8a6ff"},
  {id:"racing",name:"Racing Mode",desc:"Every correct answer moves you ahead.",number:"02",accent:"#68e2c4"},
  {id:"boss",name:"Boss Battle",desc:"Take on the challenge, one answer at a time.",number:"03",accent:"#ffd37b"},
  {id:"tug",name:"Tug of War",desc:"Pull your side to victory with correct answers.",number:"04",accent:"#ff9dbb"},
] as const;
type Mode = typeof modes[number]["id"];
const questions = [
  {prompt:"Which planet is known as the Red Planet?",answers:["Earth","Mars","Jupiter","Venus"],correct:1,explain:"Mars looks red because of iron oxides on its surface."},
  {prompt:"What is the largest planet in our solar system?",answers:["Mercury","Neptune","Jupiter","Saturn"],correct:2,explain:"Jupiter is the largest planet in our solar system."},
  {prompt:"What is Earth’s natural satellite?",answers:["The Moon","The Sun","Mars","A comet"],correct:0,explain:"The Moon is Earth’s natural satellite."},
];
const categories = HERO_CATEGORIES;
type Screen = "arena"|"heroes"|"practice"|"quests"|"verse"|"ponder";
export default function DesignPreview() {
  const [screen,setScreen] = useState<Screen>("arena");
  const [mode,setMode] = useState<Mode>("classic");
  const [category,setCategory] = useState<HeroCategory>(characterCategory(DEFAULT_LOOK.characterId));
  const [look,setLook] = useState<CharacterLook>(DEFAULT_LOOK);
  const [index,setIndex] = useState(0);
  const [answer,setAnswer] = useState<number|null>(null);
  const [score,setScore] = useState(0);
  const [done,setDone] = useState(false);
  const hero = CHARACTERS.find(c=>c.id===look.characterId) ?? CHARACTERS[0];
  const voice=useHeroVoice(hero.id);
  useEffect(()=>{const track=new URLSearchParams(location.search).get("track");if(track==="quests"||track==="verse"||track==="ponder")setScreen(track)},[]);
  useEffect(()=>{voice.stop()},[screen,voice.stop]);
  const list = heroesForCategory(category);
  const active = modes.find(m=>m.id===mode)!;
  const q=questions[index];
  function start() {setIndex(0);setAnswer(null);setScore(0);setDone(false);setScreen("practice")}
  function selectHero(id: typeof hero.id) {const h=CHARACTERS.find(c=>c.id===id)!;setLook({characterId:id,color:h.defaultColor,item:"none"})}
  function choose(a:number) {if(answer!==null||done)return;setAnswer(a);if(a===q.correct)setScore(n=>n+1)}
  function next() {if(index===questions.length-1)setDone(true);else{setIndex(i=>i+1);setAnswer(null)}}
  const nav = [{id:"arena",name:"Arena",icon:"home"},{id:"heroes",name:"Heroes",icon:"spark"},{id:"practice",name:"Practice",icon:"classic"}] as const;
  return <div className={styles.shell}>
    <header className={styles.top}>
      <Link href="/" className={styles.brand}><span className={styles.logo}><Icon name="spark"/></span><span>Covenant Quest<small>EXPLORE • LEARN • BECOME</small></span></Link>
      <span className={styles.badge}>Scripture study · trial</span>
      <Link className={styles.back} href="/"><Icon name="back"/> Back to Covenant Quest</Link>
    </header>
    <div className={styles.layout}>
      <aside className={styles.side}>
        <p className={styles.eyebrow}>Explore</p>
        <nav aria-label="Trial navigation" className={styles.nav}>{nav.map(n=><button key={n.id} aria-current={screen===n.id?"page":undefined} onClick={()=>n.id==="practice"?start():setScreen(n.id)}><Icon name={n.icon}/>{n.name}<span className={styles.navArrow}><Icon name="chevron"/></span></button>)}</nav>
        <div className={styles.sideNote}><Icon name="trophy"/><strong>Learn at your pace.</strong><p>Try the entire flow safely. Your real progress and classroom data won't change.</p></div>
        <p className={styles.eyebrow}>Original features</p>
        <div className={styles.liveLinks}><Link href="/join">Join a room <Icon name="arrow"/></Link><Link href="/classroom">Teacher desk <Icon name="arrow"/></Link><Link href="/student">My progress <Icon name="arrow"/></Link><Link href="/heroes">Hero Studio <Icon name="arrow"/></Link></div>
      </aside>
      <main className={styles.main}>
        <p className={styles.notice}><span/> Interactive preview · Sample questions, no saved scores or live room</p>
        {screen==="arena" && <>
          <section className={styles.hero}>
            <div className={styles.heroCopy}><p className={styles.eyebrow}>Your next quest</p><h1>Seek wisdom.<br/><em>Take the quest.</em></h1><p>Discover heroes, deepen your understanding, and make every question part of your quest.</p><div className={styles.ctas}><button className={styles.primary} onClick={start}>Start practice <Icon name="arrow"/></button><button className={styles.secondary} onClick={()=>setScreen("heroes")}>Choose hero</button></div><div className={styles.miniStats}><span><strong>52</strong> heroes</span><span><strong>4</strong> play styles</span><span><strong>0</strong> room codes</span></div></div>
            <div className={styles.stage}>
              <div className={styles.orbit} aria-hidden/><div className={styles.plinth} aria-hidden/>
              <div className={styles.model}><HeroModel value={look} onTap={voice.play}/></div>
              <div className={styles.heroLabel}><span>READY TO PLAY</span><strong>{hero.name}</strong><small>{characterCategory(hero.id)}</small></div>
            </div>
          </section>
          <HeroVoiceCaption voice={voice}/>
          <section className={styles.section}><div className={styles.heading}><div><p className={styles.eyebrow}>01 · Game mode</p><h2>Pick your play style</h2></div><span className={styles.muted}>No room code needed</span></div><div className={styles.modeGrid}>{modes.map(m=><button key={m.id} aria-pressed={mode===m.id} className={styles.modeCard} onClick={()=>setMode(m.id)} style={{"--mode":m.accent} as React.CSSProperties}><div className={styles.cardTop}><span className={styles.modeIcon}><Icon name={m.id}/></span><span className={styles.cardNum}>{mode===m.id?<Icon name="check"/>:m.number}</span></div><strong>{m.name}</strong><p>{m.desc}</p><span className={styles.choose}>{mode===m.id?"Selected":"Select mode"} <Icon name="chevron"/></span></button>)}</div></section>
          <section className={styles.section}><div className={styles.heading}><div><p className={styles.eyebrow}>02 · Deepen your study</p><h2>Grow through scripture</h2></div><span className={styles.muted}>New interactive trial features</span></div><div className={styles.modeGrid}>{([{id:"quests",name:"Scripture Quests",desc:"Unlock story stages, one correct answer at a time.",icon:"spark",color:"#b8a6ff"},{id:"verse",name:"Verse Mastery",desc:"Match scripture references to their meaning and review.",icon:"classic",color:"#68e2c4"},{id:"ponder",name:"Ponder & Apply",desc:"Reflect privately and connect scripture to your life.",icon:"trophy",color:"#ffd37b"}] as const).map(s=><button key={s.id} className={styles.modeCard} style={{"--mode":s.color} as React.CSSProperties} onClick={()=>setScreen(s.id)}><span className={styles.modeIcon}><Icon name={s.icon}/></span><strong>{s.name}</strong><p>{s.desc}</p><span className={styles.choose}>Explore <Icon name="chevron"/></span></button>)}</div></section><section className={styles.footerCard}><div><strong>Bring the quest to your classroom.</strong><p>All your Covenant Quest classroom features are still available.</p></div><Link href="/demo">Classroom demo <Icon name="arrow"/></Link></section>
        </>}
        {screen==="heroes" && <section className={styles.section}><div className={styles.heading}><div><p className={styles.eyebrow}>02 · Hero collection</p><h1 className={styles.pageTitle}>Choose your hero</h1><p className={styles.muted}>52 familiar characters. Four collections. Trial selection only.</p></div><button className={styles.secondary} onClick={()=>setScreen("arena")}><Icon name="back"/> Arena</button></div>
          <div className={styles.heroPicker}><div className={styles.pickerStage}><div className={styles.orbit} aria-hidden/><div className={styles.plinth} aria-hidden/><div className={styles.model}><HeroModel value={look} onTap={voice.play}/></div><div className={styles.heroLabel}><strong>{hero.name}</strong><small>{scriptureHero(hero.id)?.trait??"Classic hero"}</small></div></div>
          <div className={styles.heroList}><div className={styles.tabs} aria-label="Hero collections">{categories.map(c=><button key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}>{c}<small>{heroesForCategory(c).length}</small></button>)}</div><div className={styles.roster} aria-label={category+" heroes"}>{list.map(h=><button key={h.id} aria-pressed={h.id===hero.id} onClick={()=>selectHero(h.id)}><span>{h.name}</span>{h.id===hero.id&&<Icon name="check"/>}</button>)}</div><p className={styles.muted}>Collectible Classic heroes keep their existing unlock rules in the real app. Trial choices are temporary.</p><button className={styles.primary} onClick={()=>setScreen("arena")}>Use {hero.name} in trial <Icon name="arrow"/></button><Link className={styles.back} href="/heroes">Customize in Hero Studio</Link></div></div><HeroVoiceCaption voice={voice}/>
        </section>}
        {screen==="practice" && <section className={styles.quiz}>
          <div className={styles.heading}><div><p className={styles.eyebrow}>03 · Sample practice</p><h1 className={styles.pageTitle}>{active.name}</h1></div><button className={styles.secondary} onClick={()=>setScreen("arena")}><Icon name="back"/> Arena</button></div>
          <div className={styles.progressRow}><span>Question {index+1} of {questions.length}</span><strong>{score} / {questions.length} correct</strong></div>
          <div className={styles.track} role="progressbar" aria-label="Practice progress" aria-valuemin={0} aria-valuemax={3} aria-valuenow={done?3:index+(answer!==null?1:0)}><span style={{width:((done?3:index+(answer!==null?1:0))/3*100)+"%"}}/></div>
          {mode!=="classic"&&<div className={styles.simulation}><Icon name={mode}/><div><strong>{mode==="racing"?"Race distance":mode==="boss"?"Boss challenge":"Team pull"}</strong><div className={styles.track}><span style={{width:(score/3*100)+"%",background:active.accent}}/></div></div><b>{score}/3</b></div>}
          {done?<div className={styles.question}><Icon name="trophy"/><h2>Practice complete!</h2><p>You answered {score} of 3 questions correctly. No scores were saved.</p><button className={styles.primary} onClick={start}>Play again <Icon name="arrow"/></button></div>:<><div className={styles.question}><p className={styles.eyebrow}>Science · Sample quiz</p><h2>{q.prompt}</h2></div><div className={styles.answers}>{q.answers.map((a,i)=><button key={a} disabled={answer!==null} data-state={answer===null?"":i===q.correct?"correct":answer===i?"incorrect":"other"} onClick={()=>choose(i)}><span>{String.fromCharCode(65+i)}</span>{a}{answer!==null&&i===q.correct&&<Icon name="check"/>}</button>)}</div>{answer!==null&&<div className={styles.feedback} role="status"><div><strong>{answer===q.correct?"Correct!":"Good try!"}</strong><p>{q.explain}</p></div><button className={styles.primary} onClick={next}>{index===2?"See results":"Next question"} <Icon name="arrow"/></button></div>}</>}
        </section>}
        {(screen==="quests"||screen==="verse"||screen==="ponder")&&<StudyTrial track={screen} key={screen} onBack={()=>setScreen("arena")}/>}
      </main>
    </div>
  </div>
}

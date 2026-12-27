import Link from "next/link";
const current="https://quiz-game-gold.vercel.app";
const studyTrial="https://quiz-game-3zqogxlch-angelobcaringal-6117s-projects.vercel.app/design-preview";
const routes=[
 {name:"Home & navigation",desc:"Compare the existing quiz lobby with the proposed brand, quieter palette, stronger headings, and direct practice entry.",path:"/"},
 {name:"Join and choose a hero",desc:"Compare David's preview, categories, outfit controls and Join game. The targeted alignment fix is already live in both designs.",path:"/join?hero=ot-david"},
 {name:"Hero Studio",desc:"All 52 heroes, four collections, original face, hair, outfit and accessory controls.",path:"/heroes"},
 {name:"No-room practice",desc:"Try the actual Classic, Racing Mode, Boss Battle and Tug of War question, reveal and result screens. No grades are submitted.",path:"/demo/local-play"},
 {name:"Classroom rehearsal",desc:"Play with fictional students in the live classroom demo. Test the same four game modes safely.",path:"/demo"},
 {name:"Quiz creator demo",desc:"Create sample questions locally. Never include personal student information or use a paid API for this review.",path:"/demo/creator"},
 {name:"Class cards demo",desc:"Use fictional student names only; demo PINs cannot join real classes.",path:"/demo/classes"},
 {name:"Class analytics demo",desc:"Compare charts, filters and question analysis with synthetic results.",path:"/demo/analytics"},
 {name:"Student progress demo",desc:"Compare badges, missions, history and hero collection using sample results only.",path:"/student?demo=1"},
];
export const metadata={title:"Compare current & new design · Covenant Quest"};
export default function CompareDesign(){
 return <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
  <nav aria-label="Design comparison navigation" className="mb-6 flex flex-wrap items-center justify-between gap-3"><a href={current} className="inline-flex min-h-11 items-center font-bold text-teal-200">← Current Quiz Game</a><Link href="/" className="inline-flex min-h-11 items-center font-bold text-teal-200">New design home →</Link></nav>
  <div className="rounded-3xl border border-white/15 bg-stage-800 p-6 sm:p-10">
   <p className="text-sm font-extrabold uppercase tracking-widest text-sun-400">Review only · No production redesign</p>
   <h1 className="mt-3 font-display text-4xl font-bold sm:text-6xl">Current design <span className="text-sun-400">vs.</span> new design</h1>
   <p className="mt-4 max-w-3xl text-lg leading-relaxed text-white/80">Try the same underlying features in two separate versions. Your current live Quiz Game remains the default, and Covenant Quest is a protected preview. Choose the layout you prefer before any broader release.</p>
   <div className="mt-6 grid gap-3 sm:grid-cols-2"><a href={current} className="flex min-h-14 items-center justify-center rounded-xl border border-white/25 px-5 font-bold">Open current site ↗</a><Link href="/" className="flex min-h-14 items-center justify-center rounded-xl bg-sun-400 px-5 font-bold text-stage-900">Open new design →</Link></div>
  </div>
  <h2 className="mt-9 font-display text-3xl font-bold">Compare the actual screens</h2>
  <p className="mt-2 text-white/75">Each pair opens the same screen in the current and proposed versions. Use the demos for classroom and student review, not real records.</p>
  <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{routes.map((r,i)=><article key={r.path} className="flex flex-col rounded-2xl border border-white/15 bg-stage-800 p-5"><p className="text-xs font-extrabold tracking-wider text-sun-400">0{i+1}</p><h3 className="mt-1 font-display text-2xl font-bold">{r.name}</h3><p className="my-3 flex-1 text-white/75">{r.desc}</p><div className="grid grid-cols-2 gap-2"><a href={current+r.path} target="_blank" rel="noreferrer" className="flex min-h-12 items-center justify-center rounded-xl border border-white/25 px-2 text-center font-bold">Current ↗</a><Link href={r.path} className="flex min-h-12 items-center justify-center rounded-xl bg-sun-400 px-2 text-center font-bold text-stage-900">New →</Link></div></article>)}</div>
  <section className="mt-8 rounded-2xl border border-teal-400/40 bg-stage-800 p-5"><h2 className="font-display text-2xl font-bold">Explore the interactive scripture-study trial</h2><p className="mt-2 text-white/75">Scripture Quests, Verse Mastery, and Ponder &amp; Apply are a separate clickable prototype with temporary sample study content. Neither live grades nor student records are written.</p><a href={studyTrial} className="mt-4 inline-flex min-h-12 items-center rounded-xl bg-sun-400 px-5 font-bold text-stage-900" target="_blank" rel="noreferrer">Try the study demo ↗</a></section>
  <p className="mt-6 text-sm text-white/75">Teacher desk and authenticated quiz-editing comparisons are included in the private screenshot report with read-only fixture data. To compare publicly without signing in, use the paired classroom demos above. Access to the protected preview may require signing into your Vercel account.</p>
 </main>
}

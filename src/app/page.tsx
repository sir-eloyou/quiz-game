import Link from "next/link";
import { Arena } from "@/components/Arena";
import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/supabase/server";

const steps = [
  ["Build your quiz", "Add questions, choose answers and set a timer for each round.", "M5 3h14v18H5z M9 8h6M9 12h6M9 16h3"],
  ["Bring everyone in", "Share the game code so players can join on their phones.", "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-2a7 6 0 0 1 14 0v2M16 4a4 4 0 0 1 0 7M18 14q4 1 4 7"],
  ["Claim the podium", "Answer quickly and correctly to earn points and reach the top three.", "M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7M18 5h4q0 7-5 7M12 15v6M7 21h10"],
];

export default async function HomePage() {
  const user = await getCurrentUser();
  return <>
    <Header />
    <main className="mx-auto w-full max-w-6xl px-4 pb-14 sm:px-6">
      <Arena signedIn={!!user} />
      <h2 className="mt-8 mb-4 font-display text-2xl font-bold">How to play</h2>
      <ol className="steps grid gap-4 md:grid-cols-3">
        {steps.map(([title, body, icon]) => (
          <li key={title}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icon}/></svg>
            <div><h3 className="font-display text-xl font-semibold">{title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-white/75">{body}</p></div>
          </li>
        ))}
      </ol>
      <section className="mt-8 rounded-3xl border border-white/20 bg-stage-800 p-5 sm:p-7" aria-label="Scripture study preview">
        <p className="text-sm font-extrabold tracking-widest text-teal-300 uppercase">Private practice · Preview</p><h2 className="mt-2 font-display text-3xl font-semibold">Grow through scripture</h2><p className="mt-1 text-white/75">Try three guided ways to learn, remember and apply scripture. No grades or reflections are submitted.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">{[["Scripture Quests","Unlock story stages","quests"],["Verse Mastery","Match meaning and review","verse"],["Ponder & Apply","Reflect privately","ponder"]].map(([title,description,track])=><Link key={track} href={`/design-preview?track=${track}`} className="grid min-h-24 gap-2 rounded-2xl border border-white/20 bg-stage-900 p-4 text-white hover:border-sun-400"><strong className="font-display text-xl">{title} <span aria-hidden>→</span></strong><span className="text-sm text-white/75">{description}</span></Link>)}</div>
      </section>
    </main>
  </>;
}

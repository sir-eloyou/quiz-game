import { PublicShelf } from "@/components/PublicShelf";
import { PublicRewardsLink } from "@/components/PublicRewardsLink";
import "./home.css";
import { ContinuePlaying } from "@/components/ContinuePlaying";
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
    <Header home />
    <main className="mx-auto w-full max-w-6xl px-4 pb-14 sm:px-6">
      <ContinuePlaying account={user?.id ?? "guest"} />
      <Arena signedIn={!!user} account={user?.id} />
      <PublicShelf signedIn={!!user&&!user.is_anonymous} account={user&&!user.is_anonymous?user.id:undefined} />
      <div className="quest-home-links">
        <a href="/heroes">Explore Heroes →</a>
        <a href="/student">My progress →</a>
        <PublicRewardsLink signedIn={!!user} compact/>
      </div>
      <details className="mt-6">
      <summary className="cursor-pointer font-display text-xl font-semibold py-3">How to play</summary>
      <ol className="steps grid gap-4 md:grid-cols-3">
        {steps.map(([title, body, icon]) => (
          <li key={title}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icon}/></svg>
            <div><h3 className="font-display text-xl font-semibold">{title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-white/75">{body}</p></div>
          </li>
        ))}
      </ol>
      </details>
    </main>
  </>;
}

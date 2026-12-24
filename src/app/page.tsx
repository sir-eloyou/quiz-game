import Link from "next/link";
import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/supabase/server";

const STEPS = [
  {
    n: "1",
    title: "Build your quiz",
    body: "Write questions with 2 to 4 answers. Pick the correct one. Set the timer.",
    color: "bg-answer-red",
  },
  {
    n: "2",
    title: "Host on the big screen",
    body: "Show each question on the projector. Players join from their phones.",
    color: "bg-answer-blue",
  },
  {
    n: "3",
    title: "See who wins",
    body: "Fast correct answers earn more points. The top 3 take the podium.",
    color: "bg-answer-green",
  },
];

export default async function HomePage() {
  const user = await getCurrentUser();

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-5xl px-4 pb-20 sm:px-6">
        <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-stage-800/70 px-6 py-10 shadow-2xl shadow-black/40 backdrop-blur sm:px-10 sm:py-14">
          <div className="pointer-events-none absolute -top-16 -right-10 hidden rotate-12 grid-cols-2 gap-3 opacity-90 sm:grid" aria-hidden="true">
            <span className="flex h-20 w-28 items-center justify-center rounded-2xl bg-answer-red text-white shadow-lg shadow-black/30">
              <svg viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor">
                <path d="M12 3.5 21.5 20h-19L12 3.5Z" />
              </svg>
            </span>
            <span className="flex h-20 w-28 translate-y-8 items-center justify-center rounded-2xl bg-answer-yellow text-[#2a1500] shadow-lg shadow-black/30">
              <svg viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor">
                <circle cx="12" cy="12" r="9.5" />
              </svg>
            </span>
            <span className="flex h-20 w-28 -translate-y-2 items-center justify-center rounded-2xl bg-answer-blue text-white shadow-lg shadow-black/30">
              <svg viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor">
                <path d="M12 2.5 21.5 12 12 21.5 2.5 12 12 2.5Z" />
              </svg>
            </span>
            <span className="flex h-20 w-28 translate-y-6 items-center justify-center rounded-2xl bg-answer-green text-white shadow-lg shadow-black/30">
              <svg viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor">
                <rect x="3" y="3" width="18" height="18" rx="2.5" />
              </svg>
            </span>
          </div>

          <div className="relative max-w-xl">
            <p className="font-display text-sm font-semibold tracking-[0.2em] text-sun-400 uppercase">Live quiz show</p>
            <h1 className="mt-3 font-display text-4xl leading-[1.05] font-bold text-white sm:text-6xl">
              Ask. Tap. <span className="text-sun-400">Cheer.</span>
            </h1>
            <p className="mt-4 max-w-md text-lg text-white/75">
              A game-show quiz for your class, party or team night. You host on the big screen. Everyone plays on a
              phone.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {user ? (
                <>
                  <Link
                    href="/quizzes/new"
                    className="rounded-2xl bg-sun-400 px-6 py-3.5 font-display text-lg font-bold text-stage-900 shadow-[0_5px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-1 active:shadow-none"
                  >
                    Create a quiz
                  </Link>
                  <Link
                    href="/quizzes"
                    className="rounded-2xl border-2 border-white/15 bg-white/5 px-6 py-3.5 font-display text-lg font-bold text-white transition hover:bg-white/10"
                  >
                    My quizzes
                  </Link>
                </>
              ) : (
                <Link
                  href="/login"
                  className="rounded-2xl bg-sun-400 px-6 py-3.5 font-display text-lg font-bold text-stage-900 shadow-[0_5px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-1 active:shadow-none"
                >
                  Host sign in
                </Link>
              )}
            </div>
            {!user ? (
              <p className="mt-4 text-sm text-white/55">Free for hosts. No password — we email you a sign-in link.</p>
            ) : (
              <p className="mt-4 text-sm text-white/55">Signed in as {user.email}.</p>
            )}
          </div>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-3">
          {STEPS.map((step) => (
            <div key={step.n} className="rounded-3xl border border-white/10 bg-stage-800/55 p-5">
              <span
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${step.color} font-display text-lg font-bold text-white shadow-md shadow-black/30`}
              >
                {step.n}
              </span>
              <h2 className="mt-3 font-display text-xl font-semibold text-white">{step.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-white/70">{step.body}</p>
            </div>
          ))}
        </section>
      </main>
    </>
  );
}

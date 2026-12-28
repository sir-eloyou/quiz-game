import Link from "next/link";
import { signOutAction } from "@/app/auth/actions";
import { getCurrentUser } from "@/lib/supabase/server";

export async function Header() {
  const user = await getCurrentUser();

  return (
    <header className={`quest-header mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-5 sm:px-6${user ? "" : " quest-header-guest-compact"}`}>
      <Link href="/" className="quest-brand group flex items-center gap-2 sm:gap-3">
        <span className="grid grid-cols-2 gap-0.5 rounded-lg bg-white/10 p-1.5 ring-1 ring-white/15 transition group-hover:rotate-6">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-answer-red" />
          <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-answer-blue" />
          <span className="h-2.5 w-2.5 rounded-full bg-answer-yellow" />
          <span className="h-2.5 w-2.5 rounded-[3px] bg-answer-green" />
        </span>
        <span className="font-display text-base sm:text-2xl font-bold tracking-tight text-white">Covenant Quest<small>Explore. Learn. Become.</small></span>
      </Link>

      <nav className="flex min-w-0 items-center gap-1 text-xs font-bold sm:gap-2 sm:text-sm">
        <Link
          href="/join"
          className={`rounded-full px-2.5 py-2 text-white/80 transition hover:bg-white/10 hover:text-white sm:px-3`}
        >
          Join game
        </Link>
        <Link href="/library" className="rounded-full px-3 py-2">Play</Link>
        {user ? (
          <>
            <Link
              href="/classroom"
              className="rounded-full px-3 py-2 text-white/80 transition hover:bg-white/10 hover:text-white"
            >
              My Quizzes
            </Link>
            <Link
              href="/classroom?tab=classes"
              className="quest-primary rounded-full bg-sun-400 px-3.5 py-2 text-stage-900 shadow-[0_3px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-0.5 active:shadow-none"
            >
              My Classes
            </Link>
            <Link href="/profile" className="rounded-full px-3 py-2">Profile</Link>
            <form action={signOutAction}>
              <button
                type="submit"
                title={user.email ?? "Sign out"}
                className="rounded-full px-3 py-2 text-white/70 transition hover:bg-white/10 hover:text-white"
              >
                Sign out
              </button>
            </form>
          </>
        ) : (
          <Link
            href="/login"
            className="rounded-full bg-sun-400 px-2 sm:px-4 py-2 text-stage-900 shadow-[0_3px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-0.5 active:shadow-none"
          >
            Sign in
          </Link>
        )}
      </nav>
    </header>
  );
}

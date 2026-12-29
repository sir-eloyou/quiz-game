import Link from "next/link";
import { signOutAction } from "@/app/auth/actions";
import { getCurrentUser } from "@/lib/supabase/server";

export async function Header({ home = false }: { home?: boolean }) {
  const user = await getCurrentUser();

  return (
    <header className={`quest-header mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-5 sm:px-6${user ? "" : home ? " quest-home-guest" : " quest-header-guest-compact"}`}>
      <Link href="/" className="quest-brand group flex items-center gap-2 sm:gap-3">
        <img src="/guiding-star.svg" alt="" width="40" height="40" className="shrink-0" />
        <span className="font-display text-base sm:text-2xl font-bold tracking-tight text-white">Covenant Quest<small>Explore. Learn. Become.</small></span>
      </Link>

      <nav className="flex min-w-0 items-center gap-1 text-xs font-bold sm:gap-2 sm:text-sm">
        {!home && (
          <>
            <Link
              href="/join"
              className={`rounded-full px-2.5 py-2 text-white/80 transition hover:bg-white/10 hover:text-white sm:px-3`}
            >
              Join game
            </Link>
            <Link href="/library" className="rounded-full px-3 py-2">Play</Link>
          </>
        )}
        {user ? (
          <>
            <Link
              href="/classroom"
              className="quest-primary rounded-full bg-sun-400 px-3.5 py-2 text-stage-900 shadow-[0_3px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-0.5 active:shadow-none"
            >
              My Classroom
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

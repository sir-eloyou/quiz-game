import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { LoginForm } from "@/components/LoginForm";
import { getCurrentUser, isSupabaseConfigured } from "@/lib/supabase/server";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser();
  const next = params.next && params.next.startsWith("/") && !params.next.startsWith("//") ? params.next : "/classroom";

  if (user) redirect(next);

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-md px-4 pt-8 pb-20 sm:px-6">
        <div className="animate-pop rounded-3xl border border-white/10 bg-stage-800/80 p-6 shadow-2xl shadow-black/40 backdrop-blur sm:p-8">
          <p className="font-display text-sm font-semibold tracking-widest text-sun-400 uppercase">Host sign in</p>
          <h1 className="mt-2 font-display text-3xl font-bold text-white">Welcome back, quizmaster</h1>
          <p className="mt-2 text-white/70">
            Enter your email. We send you a magic link. No password to remember.
          </p>

          {!isSupabaseConfigured() ? (
            <p className="mt-5 rounded-2xl border border-answer-red/40 bg-answer-red/15 p-4 text-sm text-white">
              Sign-in is not set up yet. Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to the environment, then reload this page.
            </p>
          ) : (
            <LoginForm next={next} initialError={params.error === "link" ? "That sign-in link is expired or already used. Send a new one." : null} />
          )}

          <p className="mt-6 text-center text-sm text-white/55">
            <Link href="/" className="underline decoration-white/30 underline-offset-4 hover:text-white">
              Back to home
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}

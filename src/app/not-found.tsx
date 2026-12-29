import Link from "next/link";
import { Header } from "@/components/Header";

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-md px-4 pt-10 pb-20 text-center">
        <div className="rounded-3xl border border-white/10 bg-stage-800/70 p-8">
          <p className="font-display text-6xl font-bold text-sun-400">404</p>
          <h1 className="mt-3 font-display text-2xl font-semibold text-white">This quiz is not here</h1>
          <p className="mt-2 text-white/65">It may have been deleted, or it belongs to another host.</p>
          <Link
            href="/classroom"
            className="mt-6 inline-block rounded-2xl bg-sun-400 px-5 py-3 font-display text-base font-bold text-stage-900 shadow-[0_4px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-1 active:shadow-none"
          >
            Back to my quizzes
          </Link>
        </div>
      </main>
    </>
  );
}

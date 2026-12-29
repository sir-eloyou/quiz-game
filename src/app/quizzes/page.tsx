import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { HostQuizButton } from "@/components/HostQuizButton";
import { DeleteQuizButton, DeleteClassicGame } from "@/components/DeleteQuizButton";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

type QuizRow = {
  id: string;
  title: string;
  updated_at: string;
  questions: { count: number }[];
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default async function QuizzesPage() {
  if (!isSupabaseConfigured()) redirect("/login");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/quizzes");

  const { data } = await supabase
    .from("quizzes")
    .select("id, title, updated_at, questions(count)")
    .eq("owner",user.id)
    .order("updated_at", { ascending: false });

  const {data:games,error:gamesError}=await supabase.from("games").select("id,quiz_id,join_code,status,created_at").eq("host_id",user.id).order("created_at",{ascending:false});
  const quizzes = (data ?? []) as unknown as QuizRow[];

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-5xl px-4 pb-20 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link href="/classroom" className="text-sm font-bold text-sun-400">← My classroom · Quizzes</Link>
            <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">My quizzes</h1>
            <p className="mt-1 text-white/65">Choose a saved quiz for any play style, or create a new one. New live rooms appear in Teacher Desk history.</p>
          </div>
          <Link
            href="/quizzes/new"
            className="rounded-2xl bg-sun-400 px-5 py-3 font-display text-base font-bold text-stage-900 shadow-[0_4px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-1 active:shadow-none"
          >
            + New quiz
          </Link>
        </div>

        {quizzes.length === 0 ? (
          <div className="mt-8 rounded-3xl border-2 border-dashed border-white/15 bg-stage-800/40 px-6 py-14 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 text-3xl">🎯</div>
            <h2 className="mt-4 font-display text-2xl font-semibold text-white">No quizzes yet</h2>
            <p className="mx-auto mt-1 max-w-sm text-white/65">
              Your saved quizzes show up here. Make your first one and add a few questions.
            </p>
            <Link
              href="/quizzes/new"
              className="mt-6 inline-block rounded-2xl bg-sun-400 px-5 py-3 font-display text-base font-bold text-stage-900 shadow-[0_4px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-1 active:shadow-none"
            >
              Create your first quiz
            </Link>
          </div>
        ) : (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {quizzes.map((quiz, i) => {
              const count = quiz.questions?.[0]?.count ?? 0;
              const accents = ["bg-answer-red", "bg-answer-blue", "bg-answer-yellow", "bg-answer-green"];
              return (
                                 <li key={quiz.id} className="flex flex-col gap-3">
                   <Link
                     href={`/quizzes/${quiz.id}`}
                     className="group flex h-full flex-col rounded-3xl border border-white/10 bg-stage-800/70 p-5 transition hover:-translate-y-0.5 hover:border-sun-400/50 hover:bg-stage-700/70"
                   >
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${accents[i % accents.length]}`} />
                      <span className="text-xs font-bold tracking-wider text-white/50 uppercase">Edit quiz</span>
                    </div>
                    <h2 className="mt-2 font-display text-2xl leading-snug font-semibold text-white group-hover:text-sun-400">
                      {quiz.title}
                    </h2>
                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/60">
                      <span>
                        {count} {count === 1 ? "question" : "questions"}
                      </span>
                      <span>Updated {formatDate(quiz.updated_at)}</span>
                                         </div>
                   </Link>
                   <div className="flex flex-wrap justify-end gap-2">
                     <DeleteQuizButton quizId={quiz.id} title={quiz.title} />
                     <Link href={`/quizzes/${quiz.id}?play=local`} className="rounded-2xl border border-white/25 px-4 py-2.5 font-bold text-white hover:bg-white/10">Play on this device</Link>
                     <HostQuizButton quizId={quiz.id} />
                   </div>
                 </li>
              );
            })}
          </ul>
        )}
        {gamesError && <p role="alert">Could not load classic game history.</p>}
        {!!games?.length && <section className="mt-8 space-y-3 text-white">
          <h2 className="font-display text-2xl font-bold">Classic game history</h2>
          {games.map(game=>{
            const name=(quizzes.find(q=>q.id===game.quiz_id)?.title||"Quiz")+" · "+game.join_code;
            return <div key={game.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/5 p-4">
              <Link className="grow wrap-anywhere" href={"/games/"+game.id}>{name} · {game.status} · {formatDate(game.created_at)}</Link>
              <DeleteClassicGame id={game.id} name={name}/>
            </div>
          })}
        </section>}
      </main>
    </>
  );
}

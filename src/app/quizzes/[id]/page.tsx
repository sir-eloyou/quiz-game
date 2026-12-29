import { notFound, redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { QuizEditor } from "@/components/QuizEditor";
import {
  DEFAULT_TIME_LIMIT,
  MAX_OPTIONS,
  MIN_OPTIONS,
  makeKey,
  type QuestionDraft,
  type QuizDraft,
} from "@/lib/quiz";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

type OptionRow = { id: string; text: string; is_correct: boolean; position: number };
type QuestionRow = {
  id: string;
  text: string;
  time_limit: number;
  position: number;
  options: OptionRow[] | null;
};
type QuizRow = {
  id: string;
  title: string;
  questions: QuestionRow[] | null;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toDraft(quiz: QuizRow): QuizDraft {
  const questions: QuestionDraft[] = [...(quiz.questions ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((q) => {
      const opts = [...(q.options ?? [])].sort((a, b) => a.position - b.position).slice(0, MAX_OPTIONS);
      const correctIndex = Math.max(
        0,
        opts.findIndex((o) => o.is_correct),
      );
      const list = opts.map((o) => ({ key: makeKey("o"), text: o.text }));
      while (list.length < MIN_OPTIONS) list.push({ key: makeKey("o"), text: "" });
      return {
        key: makeKey("q"),
        text: q.text,
        timeLimit: q.time_limit || DEFAULT_TIME_LIMIT,
        options: list,
        correctIndex,
      };
    });

  return { id: quiz.id, title: quiz.title, questions };
}

export default async function EditQuizPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ play?: string | string[] }> }) {
  const { id } = await params;
  if (!isSupabaseConfigured()) redirect("/login");
  if (!UUID_RE.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/quizzes/${id}`);

  const { data } = await supabase
    .from("quizzes")
    .select("id, title, questions(id, text, time_limit, position, options(id, text, is_correct, position))")
    .eq("id", id)
    .eq("owner",user.id)
    .maybeSingle();

  if (!data) notFound();

  return (
    <>
      <Header />
      <QuizEditor initial={toDraft(data as unknown as QuizRow)} startLocal={(await searchParams).play === "local"} />
    </>
  );
}

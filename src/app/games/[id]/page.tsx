import { DeleteClassicGame } from "@/components/DeleteQuizButton";
import { redirect, notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { HostLobby } from "@/components/HostLobby";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

type PlayerRow = {
  id: string;
  nickname: string;
  joined_at: string;
  score: number;
  character_id: string;
  character_color: string;
  character_item: string;
};
type GameRow = {
  id: string;
  quiz_id: string;
  join_code: string;
  status: string;
  host_id: string;
  current_question_index: number;
  question_started_at: string | null;
  quizzes: { title: string } | null;
};
type QuestionOption = { id: string; text: string; is_correct: boolean; position: number };
type QuestionRow = { id: string; text: string; time_limit: number; position: number; options: QuestionOption[] | null };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isSupabaseConfigured()) redirect("/login");
  if (!UUID_RE.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/games/${id}`);

  const { data: game } = await supabase
    .from("games")
    .select("id, quiz_id, join_code, status, host_id, current_question_index, question_started_at, quizzes(title)")
    .eq("id", id)
    .maybeSingle();

  if (!game) notFound();
  const g = game as unknown as GameRow;
  if (g.host_id !== user.id) notFound();

  const { data: players } = await supabase
    .from("players")
    .select("id, nickname, joined_at, score, character_id, character_color, character_item")
    .eq("game_id", id)
    .order("joined_at", { ascending: true });

  const { data: questions } = await supabase
    .from("questions")
    .select("id, text, time_limit, position, options(id, text, is_correct, position)")
    .eq("quiz_id", g.quiz_id)
    .order("position", { ascending: true })
    .order("position", { referencedTable: "options", ascending: true });

  return (
    <>
      <Header />
      <HostLobby
        gameId={g.id}
        joinCode={g.join_code}
        status={g.status}
        quizTitle={g.quizzes?.title ?? "Quiz"}
        currentQuestionIndex={g.current_question_index ?? 0}
        questionStartedAt={g.question_started_at}
        initialPlayers={(players ?? []) as PlayerRow[]}
        questions={(questions ?? []) as QuestionRow[]}
      />
    <div className="mx-auto max-w-5xl p-5"><DeleteClassicGame id={g.id} name={(g.quizzes?.title || "Quiz")+" · "+g.join_code} leave/></div>
    </>
  );
}

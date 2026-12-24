import { redirect, notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { HostLobby } from "@/components/HostLobby";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

type PlayerRow = { id: string; nickname: string; joined_at: string; score: number };
type GameRow = {
  id: string;
  quiz_id: string;
  join_code: string;
  status: string;
  host_id: string;
  quizzes: { title: string } | null;
};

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
    .select("id, quiz_id, join_code, status, host_id, quizzes(title)")
    .eq("id", id)
    .maybeSingle();

  if (!game) notFound();
  const g = game as unknown as GameRow;
  if (g.host_id !== user.id) notFound();

  const { data: players } = await supabase
    .from("players")
    .select("id, nickname, joined_at, score")
    .eq("game_id", id)
    .order("joined_at", { ascending: true });

  return (
    <>
      <Header />
      <HostLobby
        gameId={g.id}
        joinCode={g.join_code}
        status={g.status}
        quizTitle={g.quizzes?.title ?? "Quiz"}
        initialPlayers={(players ?? []) as PlayerRow[]}
      />
    </>
  );
}
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type CreateGameResult = { ok: true; gameId: string; code: string } | { ok: false; error: string };

export async function createGameAction(quizId: string): Promise<CreateGameResult> {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return { ok: false, error: "Sign-in is not set up yet." };
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Your session ended. Sign in again." };

  const { data, error } = await supabase.rpc("create_game", { p_quiz_id: quizId });
  if (error) {
    return { ok: false, error: error.message || "Could not start a game. Try again." };
  }
  const row = (data ?? {}) as { game_id?: string; join_code?: string };
  if (!row.game_id || !row.join_code) {
    return { ok: false, error: "Could not start a game. Try again." };
  }
  return { ok: true, gameId: String(row.game_id), code: String(row.join_code) };
}

export async function endGameAction(gameId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: "Your session ended. Sign in again." };
    const { error } = await supabase
      .from("games")
      .update({ status: "finished", ended_at: new Date().toISOString() })
      .eq("id", gameId);
    if (error) return { ok: false, error: error.message || "Could not end the game." };
    revalidatePath(`/games/${gameId}`);
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not end the game." };
  }
}
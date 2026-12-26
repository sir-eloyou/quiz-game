"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { validateSaveInput, type SaveQuizInput } from "@/lib/quiz";

export type SaveResult = { ok: true; quizId: string } | { ok: false; error: string };

export async function saveQuizAction(input: SaveQuizInput): Promise<SaveResult> {
  const validationError = validateSaveInput(input);
  if (validationError) return { ok: false, error: validationError };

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

  const payload = input.questions.map((q) => ({
    text: q.text.trim(),
    time_limit: q.timeLimit,
    options: q.options.map((o) => ({ text: o.text.trim(), is_correct: o.isCorrect })),
  }));

  const { data, error } = await supabase.rpc("save_quiz", {
    p_quiz_id: input.quizId,
    p_title: input.title.trim(),
    p_questions: payload,
  });

  if (error) {
    return { ok: false, error: error.message || "Could not save the quiz. Try again." };
  }
  if (!data) return { ok: false, error: "Could not save the quiz. Try again." };

  const quizId = String(data);
  revalidatePath("/quizzes");
  revalidatePath(`/quizzes/${quizId}`);
  return { ok: true, quizId };
}

export async function deleteQuizAction(quizId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: "Your session ended. Sign in again." };

    const { error, data } = await supabase.from("quizzes").delete().eq("owner",user.id).eq("id", quizId).select("id").maybeSingle();
    if(!data && !error) return {ok:false,error:"Quiz unavailable. Refresh before deleting."};
    if (error) return { ok: false, error: error.message || "Could not delete the quiz." };
    revalidatePath("/quizzes");
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not delete the quiz." };
  }
}

export async function deleteClassicGame(id:string) {
  const client=await createClient();
  const {data:{user}}=await client.auth.getUser();
  if(!user)return {ok:false,error:"Sign in again."};
  const {data,error}=await client.from("games").delete().eq("host_id",user.id).eq("id",id).select("id").maybeSingle();
  if(error||!data)return {ok:false,error:error?.message || "Game unavailable. Refresh before deleting."};
  revalidatePath("/quizzes");
  return {ok:true};
}

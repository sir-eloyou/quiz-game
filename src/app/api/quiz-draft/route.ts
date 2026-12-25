import { requestGemini, GeminiError } from "@/lib/gemini";
import { instructions } from "@/classroom/draftPrompt";
import { z } from "zod";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
export const maxDuration = 60;
const kinds = z.enum([
  "Multiple choice",
  "True / false",
  "Type answer",
  "Multiple select",
]);
const input = z.object({
  source: z.string().trim().min(30).max(24000),
  count: z.number().int().min(1).max(15),
  language: z.enum(["English", "Filipino"]),
  grade: z.string().max(50),
  difficulty: z.enum(["Easy", "Medium", "Hard"]),
  kind: kinds,
});
const fail = (error: string, status: number) =>
  Response.json({ error }, { status });
export async function POST(req: Request) {
  if (!(await getCurrentUser()))
    return fail("Sign in to the teacher desk first.", 401);
  if (
    !req.headers.get("content-type")?.includes("application/json") ||
    Number(req.headers.get("content-length")) > 150000
  )
    return fail("Check your lesson size.", 400);
  const body = input.safeParse(await req.json().catch(() => null));
  if (!body.success)
    return fail("Check the lesson, grade and question settings.", 400);
  const key = req.headers.get("x-quiz-gemini-key")?.trim();
  if (
    !key ||
    !/^[A-Za-z0-9_-]{20,250}$/.test(key) ||
    req.headers.get("x-quiz-free-tier") !== "confirmed"
  )
    return fail("Enter a Gemini key for a project with billing disabled.", 400);
  const { source, grade, count } = body.data;
  const { data, error } = await (
    await createClient()
  ).rpc("reserve_quiz_generation");
  if (error)
    return fail("Could not check AI usage. Try local generation.", 503);
  if (!data)
    return fail(
      "Daily limit of 20 AI requests reached. Try local generation.",
      429,
    );
  try {
    const questions = await requestGemini(
      key,
      instructions(body.data),
      source,
      grade,
      count,
    );
    return Response.json(
      { questions },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    if (e instanceof GeminiError) return fail(e.message, e.status);
    return fail(
      "No usable Gemini response. Try fewer questions or generate locally.",
      502,
    );
  }
}

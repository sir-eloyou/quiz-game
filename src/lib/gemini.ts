import { z } from "zod";
const draft = z.object({
  questions: z.array(
    z.object({
      text: z.string(),
      choices: z.array(z.string()),
      answers: z.array(z.string()),
      explanation: z.string(),
    }),
  ),
});
export class GeminiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export async function requestGemini(
  key: string,
  system: string,
  lesson: string,
  grade: string,
  count: number,
) {
  const endpoint =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent";
  const { $schema: _, ...responseJsonSchema } = z.toJSONSchema(draft);
  const res = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [
        { role: "user", parts: [{ text: JSON.stringify({ grade, lesson }) }] },
      ],
      generationConfig: {
        maxOutputTokens: 6500,
        responseMimeType: "application/json",
        responseJsonSchema,
      },
    }),
    signal: AbortSignal.timeout(53000),
  });
  if (res.status === 429)
    throw new GeminiError(
      "Gemini quota reached. Try later, import a ChatGPT reply or generate locally.",
      429,
    );
  if (res.status === 401 || res.status === 403)
    throw new GeminiError(
      "Google denied this key or project. Check free-tier access in Google AI Studio.",
      403,
    );
  if (res.status === 400)
    throw new GeminiError(
      "Google rejected the request. Check the key and lesson, then try again.",
      400,
    );
  if (!res.ok)
    throw new GeminiError("Gemini is unavailable. Try local generation.", 503);
  const result = await res.json();
  const candidate = result.candidates?.[0];
  if (candidate?.finishReason !== "STOP")
    throw new GeminiError(
      "Gemini could not finish this quiz. Try fewer questions or a different lesson.",
      422,
    );
  const raw = candidate.content?.parts
    ?.filter((p: { thought?: boolean }) => !p.thought)
    .map((p: { text?: string }) => p.text)
    .join("");
  const parsed = draft.parse(JSON.parse(raw));
  return parsed.questions.slice(0, count);
}

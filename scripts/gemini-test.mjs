import assert from "node:assert/strict";
import { requestGemini } from "../src/lib/gemini.ts";
import { chatPrompt, parseReply } from "../src/classroom/draftPrompt.ts";
const lesson = "Mars is known as the red planet.";
const settings = {
  count: 1,
  grade: "7",
  kind: "Multiple choice",
  difficulty: "Medium",
  language: "Filipino",
};
const prompt = chatPrompt(settings, lesson);
assert.ok(prompt.includes("Filipino") && prompt.includes(lesson));
const question = {
  text: "Alin ang pulang planeta?",
  choices: ["Mars", "Earth", "Venus", "Jupiter"],
  answers: ["Mars"],
  explanation: "Kilala ang Mars bilang pulang planeta.",
};
const reply = JSON.stringify({ questions: [question] });
assert.deepEqual(parseReply("```json\n" + reply + "\n```"), [question]);
assert.throws(() => parseReply("not JSON"));
const key = "synthetic-unit-test-key-only";
const generate = () => requestGemini(key, "system", lesson, "7", 1);
const original = globalThis.fetch;
try {
  globalThis.fetch = async (url, options) => {
    assert.equal(
      url,
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
    );
    assert.equal(options.headers["x-goog-api-key"], key);
    assert.ok(!options.body.includes(key));
    const body = JSON.parse(options.body);
    assert.equal(
      body.generationConfig.responseJsonSchema.properties.questions.type,
      "array",
    );
    assert.equal(JSON.parse(body.contents[0].parts[0].text).lesson, lesson);
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [{ thought: true, text: "ignore" }, { text: reply }],
          },
        },
      ],
    });
  };
  assert.deepEqual(await generate(), [question]);
  for (const status of [400, 403, 429, 503]) {
    globalThis.fetch = async () => new Response(key, { status });
    await assert.rejects(
      generate(),
      (err) => err.status === status && !err.message.includes(key),
    );
  }
  for (const candidates of [
    [],
    [{ finishReason: "MAX_TOKENS" }],
    [{ finishReason: "STOP", content: { parts: [{ text: "{}" }] } }],
  ]) {
    globalThis.fetch = async () => Response.json({ candidates });
    await assert.rejects(generate());
  }
} finally {
  globalThis.fetch = original;
}
console.log(
  "ChatGPT prompt and import, simulated Gemini success and failure paths passed.",
);

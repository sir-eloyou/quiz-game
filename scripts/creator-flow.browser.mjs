// Local built app and synthetic owner only. No database or AI service.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import server, { cookieValue, quizId } from "./ui-audit-fixture.mjs";
const base = "http://127.0.0.1:3000",
  mock = "http://127.0.0.1:54321";
const browser = await chromium.launch({
  executablePath: process.env.QUIZ_TEST_BROWSER,
  args: ["--no-sandbox", "--disable-webgl"],
});
await new Promise((resolve) => server.listen(54321, "127.0.0.1", resolve));
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  await context.addCookies([
    { name: "sb-127-auth-token", url: base, value: cookieValue },
  ]);
  const writes = [];
  await context.route("**/*", async (r) => {
    const req = r.request(),
      url = new URL(req.url());
    if (
      url.origin === mock &&
      url.pathname === "/rest/v1/desk_docs" &&
      req.method() === "POST"
    ) {
      writes.push(req.postDataJSON());
      const ok = writes.length > 1;
      return r.fulfill({
        status: ok ? 201 : 400,
        headers: { "Access-Control-Allow-Origin": base },
        json: ok ? {} : { message: "Synthetic save failed" },
      });
    }
    if ([base, mock].includes(url.origin) && url.pathname !== "/api/quiz-draft")
      return r.continue();
    return r.abort();
  });
  const page = await context.newPage();
  await page.goto(base + "/classroom");
  await page
    .locator("article")
    .filter({ hasText: "Synthetic science review" })
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  await page.getByRole("button", { name: /Smart quiz creator/ }).click();
  const smart = page.locator(".smart");
  await smart.getByText("Question bank", { exact: true }).click();
  await smart.getByLabel("Search question bank").fill("closest");
  assert(
    await smart.locator(".bank-list button").first().isDisabled(),
    "existing prompt cannot be imported twice",
  );
  await smart.getByText("Lesson", { exact: true }).click();
  await smart
    .getByPlaceholder(/Paste a lesson/)
    .fill(
      "Mercury orbits the Sun in just eighty-eight days. Venus has an atmosphere rich in carbon dioxide. Neptune has extremely powerful winds. Mars has two small moons. Saturn has beautiful rings of ice.",
    );
  await smart.getByText("Generate locally").click();
  const prompt = smart.getByLabel("Prompt 1", { exact: true });
  await prompt.fill("Which planet has two small moons?");
  await smart.getByRole("button", { name: /Add to quiz/ }).click();
  await page.getByText("Synthetic save failed", { exact: true }).waitFor();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].id, quizId);
  assert(
    writes[0].data.questions.some(
      (q) => q.text === "Which planet has two small moons?",
    ),
  );
  await page.getByRole("button", { name: /Save & close/ }).click();
  await page
    .getByRole("heading", { name: "Synthetic science review" })
    .waitFor();
  assert.deepEqual(writes, [writes[0], writes[0]]);
  console.log(
    "PASS existing question excluded, local generation, edited preview, failed autosave retained and identical manual retry",
  );
} finally {
  await browser.close();
  server.close();
}

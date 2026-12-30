// Local built app and synthetic owner only. No database or AI service.
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { columns } from "../src/classroom/smart.ts";
import { chromium } from "playwright";
import server, { cookieValue, quizId } from "./ui-audit-fixture.mjs";
const base = "http://127.0.0.1:"+Number(process.env.CREATOR_PORT||3000),
  mock = "http://127.0.0.1:"+Number(process.env.CREATOR_MOCK_PORT||54321);
const browser = await chromium.launch({
  executablePath: process.env.QUIZ_TEST_BROWSER,
  args: ["--no-sandbox", "--disable-webgl"],
});
await new Promise((resolve) => server.listen(Number(new URL(mock).port), "127.0.0.1", resolve));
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
  page.setDefaultTimeout(90000);
  page.on("pageerror",e=>console.error(e.message.slice(0,160)));
  page.setDefaultNavigationTimeout(180000);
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
  await smart.getByText("Excel", {exact:true}).click();
  const upload = smart.locator('input[accept=".xlsx"]');
  async function workbook(text, type="True / false") {
    const book = new ExcelJS.Workbook();
    book.addWorksheet("Questions").addRows([
      columns, [type,text,"True","False","","","","","A","Example","Easy",20],
    ]);
    await upload.setInputFiles({
      name:"practice.xlsx",
      mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer:Buffer.from(await book.xlsx.writeBuffer()),
    });
  }
  const prompt = smart.getByLabel("Prompt 1", { exact: true });
  await workbook("The Moon orbits Earth.");
  await prompt.fill("Edited Moon question");
  await workbook("Bad question", "Invalid format");
  await smart.getByText(/No valid questions found/).waitFor();
  assert.equal(await prompt.inputValue(),"Edited Moon question");
  await workbook("Which planet is closest to the Sun?");
  await smart.getByText(/All prompts already exist/).waitFor();
  assert.equal(await prompt.inputValue(),"Edited Moon question");
  await workbook("Earth has one moon.");
  const confirm = smart.getByRole("dialog");
  await confirm.waitFor();
  if (process.env.PREVIEW_SCREENSHOT)
    await page.screenshot({path:process.env.PREVIEW_SCREENSHOT});
  await confirm.getByText("Keep preview").click();
  assert.equal(await prompt.inputValue(),"Edited Moon question");
  await workbook("Earth has one moon.");
  await confirm.getByText("Replace preview").click();
  assert.equal(await prompt.inputValue(),"Earth has one moon.");
  await page.reload();
  await page.getByRole("button",{name:"Restore copy"}).click();
  assert.equal(await prompt.inputValue(),"Earth has one moon.");
  const lesson=smart.getByText("Lesson", {exact:true});
  await lesson.click();
  await confirm.waitFor();
  await page.keyboard.press("Escape");
  await confirm.waitFor({state:"hidden"});
  assert.equal(await prompt.inputValue(),"Earth has one moon.");
  await lesson.click();
  await confirm.getByText("Replace preview").click();
  console.log("PASS XLSX valid, invalid, duplicate, cancel, replace, refresh and Escape");
  await smart
    .getByPlaceholder(/Paste a lesson/)
    .fill(
      "Mercury orbits the Sun in just eighty-eight days. Venus has an atmosphere rich in carbon dioxide. Neptune has extremely powerful winds. Mars has two small moons. Saturn has beautiful rings of ice.",
    );
  const grade = smart.getByPlaceholder("Grade 6", {exact:true});
  await grade.fill("Grade 8");
  await smart.getByRole("combobox", {name:/Difficulty/}).selectOption("Hard");
  await smart.getByRole("combobox", {name:/Language/}).selectOption("Filipino");
  await smart.getByText("Generate locally").click();
  await prompt.fill("Which planet has two small moons?");
  await page.reload();
  const restore=page.getByRole("button",{name:"Restore copy"});
  await restore.waitFor();
  if(process.env.CREATOR_SCREENSHOT)await page.screenshot({path:process.env.CREATOR_SCREENSHOT,fullPage:true});
  await restore.click();
  assert.equal(await grade.inputValue(), "Grade 8");
  assert.equal(await smart.getByRole("combobox", {name:/Difficulty/}).inputValue(), "Hard");
  assert.equal(await smart.getByRole("combobox", {name:/Language/}).inputValue(), "Filipino");
  assert.equal(await smart.getByPlaceholder(/Paste a lesson/).inputValue(), "");
  assert.equal(await prompt.inputValue(),"Which planet has two small moons?");
  assert.equal(writes.length,0);
  await smart.getByRole("button", { name: /Add to quiz/ }).click();
  await page.reload();
  await restore.click();
  assert.equal(writes.length,0);
  await page.getByRole("button",{name:/Save & close/}).click();
  await page.getByText("Synthetic save failed", { exact: true }).waitFor();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].data.grade,"Grade 8");
  assert.notEqual(writes[0].id, quizId);
  assert(
    writes[0].data.questions.some(
      (q) => q.text === "Which planet has two small moons?",
    ),
  );
  await page.getByRole("button", { name: /Save & close/ }).click();
  await page
    .getByRole("heading", { name: /Synthetic science review .*recovered/ })
    .waitFor();
  assert.deepEqual(writes, [writes[0], writes[0]]);
  assert.equal(await restore.count(),0);
  console.log(
    "PASS bank duplicate guard, local generation, preview reload, pre-autosave reload, separate copy, failed save and identical retry",
  );
} finally {
  await browser.close();
  server.close();
}

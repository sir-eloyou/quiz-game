import { columns, fromCells } from "./smart";
import type { Question } from "./model";
async function bytes(file: File) {
  if (!file.size || file.size > 10 * 1024 * 1024)
    throw Error("Choose a nonempty file up to 10 MB.");
  return new Uint8Array(await file.arrayBuffer());
}
async function archive(data: Uint8Array, include: (name: string) => boolean) {
  const { unzipSync } = await import("fflate");
  let total = 0,
    entries = 0;
  return unzipSync(data, {
    filter: (f) => {
      total += f.originalSize;
      if (++entries > 3000 || total > 40 * 1024 * 1024)
        throw Error("This document is too large when expanded.");
      return include(f.name);
    },
  });
}
export async function readLesson(file: File) {
  const data = await bytes(file);
  const ext = file.name.split(".").pop()?.toLowerCase();
  const chunks: string[] = [];
  if (ext === "pdf") {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = "/quiz-pdf.worker.min.mjs";
    const task = pdf.getDocument({ data });
    try {
      const doc = await task.promise;
      if (doc.numPages > 120) throw Error("Use up to 120 PDF pages at once.");
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        chunks.push(
          content.items
            .map((item) => ("str" in item ? item.str : ""))
            .join(" "),
        );
        page.cleanup();
      }
    } finally {
      await task.destroy();
    }
  } else if (ext === "docx" || ext === "pptx") {
    const parts = await archive(data, (n) =>
      ext === "docx"
        ? n === "word/document.xml"
        : /^ppt\/slides\/slide\d+\.xml$/.test(n),
    );
    for (const name of Object.keys(parts).sort((a, b) =>
      a.localeCompare(b, "en", { numeric: true }),
    )) {
      const xml = new TextDecoder().decode(parts[name]);
      if (/<!DOCTYPE/i.test(xml)) throw Error("Unsupported XML document.");
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      if (doc.querySelector("parsererror"))
        throw Error("Invalid document XML.");
      for (const p of Array.from(doc.getElementsByTagNameNS("*", "p"))) {
        const line = Array.from(
          p.getElementsByTagNameNS("*", "t"),
          (t) => t.textContent,
        )
          .join("")
          .trim();
        if (line) chunks.push(line);
      }
    }
  } else throw Error("Choose a PDF, DOCX or PPTX.");
  const text = chunks.join("\n").trim();
  if (!text)
    throw Error(
      "No readable text. For scanned pages or images, paste the lesson text.",
    );
  return text;
}
export async function template() {
  const { Workbook } = await import("exceljs");
  const book = new Workbook(),
    sheet = book.addWorksheet("Questions");
  sheet.addRows([
    columns,
    [
      "Multiple choice",
      "Which planet is known as the Red Planet?",
      "Mars",
      "Earth",
      "Venus",
      "Mercury",
      "",
      "",
      "A",
      "Iron oxides give Mars its red color.",
      "Easy",
      30,
    ],
    [
      "True / false",
      "A square has four sides.",
      "True",
      "False",
      "",
      "",
      "",
      "",
      "A",
      "A square has four equal sides.",
      "Easy",
      20,
    ],
    [
      "Multiple select",
      "Which numbers are prime?",
      "2",
      "4",
      "5",
      "9",
      "",
      "",
      "A|C",
      "Only 2 and 5 have exactly two factors.",
      "Medium",
      45,
    ],
    [
      "Type answer",
      "What is 15% of 200?",
      "",
      "",
      "",
      "",
      "",
      "",
      "30",
      "Multiply 200 by 0.15.",
      "Hard",
      45,
    ],
  ]);
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.columns.forEach((c, i) => (c.width = [1, 9].includes(i) ? 52 : 21));
  sheet.getRow(1).eachCell((c) => {
    c.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF483588" },
    };
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
  });
  const help = book.addWorksheet("Instructions");
  help.getColumn(1).width = 108;
  for (const line of [
    "Replace the sample questions on the first sheet. Keep the headings. Up to 200 rows.",
    "Enter 2–6 choices in order. Answer uses the choice letter. Separate multiple answers with |.",
    "For Type answer, leave choices empty. Separate accepted spellings with |.",
    "Use Easy, Medium or Hard and 5–120 seconds. Explanation is optional.",
  ])
    help.addRow([line]);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
  a.download = "quiz-questions.xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export async function readSheet(file: File) {
  const data = await bytes(file);
  await archive(data, () => false);
  const { Workbook } = await import("exceljs");
  const book = new Workbook();
  await book.xlsx.load(data.buffer as ArrayBuffer);
  const sheet = book.worksheets[0];
  if (!sheet || sheet.rowCount > 201)
    throw Error("Use one sheet with up to 200 questions.");
  const row = (i: number) =>
    columns.map((_, j) => sheet.getCell(i, j + 1).text.trim());
  if (row(1).join("|") !== columns.join("|"))
    throw Error("Keep the column headings from the Excel template.");
  const questions: Question[] = [],
    errors: string[] = [];
  for (let i = 2; i <= sheet.rowCount; i++) {
    const fields = row(i);
    if (!fields.some(Boolean)) continue;
    try {
      questions.push(fromCells(fields));
    } catch (e) {
      errors.push("Row " + i + " · " + (e as Error).message);
    }
  }
  return { questions, errors };
}

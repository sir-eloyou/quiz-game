import type { Lesson } from "./lessonRange";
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
function parseXml(data: Uint8Array) {
  const xml = new TextDecoder().decode(data);
  if (/<!DOCTYPE/i.test(xml)) throw Error("Unsupported XML document.");
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) throw Error("Invalid document XML.");
  return doc;
}

// PowerPoint preserves slide filenames when slides are moved.
function slideOrder(parts: Record<string, Uint8Array>) {
  const presentation = parts["ppt/presentation.xml"];
  const relations = parts["ppt/_rels/presentation.xml.rels"];
  if (!presentation || !relations)
    throw Error("Missing PowerPoint slide order.");
  const paths = new Map<string, string>();
  for (const rel of parseXml(relations).getElementsByTagNameNS(
    "*",
    "Relationship",
  )) {
    const target = rel.getAttribute("Target") ?? "";
    if (
      !rel.getAttribute("Type")?.endsWith("/slide") ||
      rel.getAttribute("TargetMode") === "External"
    )
      continue;
    const path = target.startsWith("/")
      ? target.slice(1)
      : "ppt/" + target.replace(/^\.\//, "");
    if (/^ppt\/slides\/slide\d+\.xml$/.test(path))
      paths.set(rel.getAttribute("Id") ?? "", path);
  }
  const list = parseXml(presentation).getElementsByTagNameNS(
    "*",
    "sldIdLst",
  )[0];
  if (!list) throw Error("Missing PowerPoint slide order.");
  const slides = new Set<string>();
  for (const slide of list.children) {
    if (slide.localName !== "sldId") continue;
    const id = Array.from(slide.attributes).find(
      (a) => a.localName === "id" && a.namespaceURI?.endsWith("/relationships"),
    )?.value;
    const path = id && paths.get(id);
    if (!path || !parts[path] || slides.has(path))
      throw Error("Invalid PowerPoint slide reference.");
    slides.add(path);
  }
  return Array.from(slides);
}

export async function readLesson(
  file: File,
  signal?: AbortSignal,
): Promise<Lesson> {
  signal?.throwIfAborted();
  const data = await bytes(file);
  signal?.throwIfAborted();
  const ext = file.name.split(".").pop()?.toLowerCase();
  const chunks: string[] = [];
  if (ext === "pdf") {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = "/quiz-pdf.worker.min.mjs";
    signal?.throwIfAborted();
    const task = pdf.getDocument({ data });
    try {
      const doc = await task.promise;
      if (doc.numPages > 120) throw Error("Use up to 120 PDF pages at once.");
      for (let i = 1; i <= doc.numPages; i++) {
        signal?.throwIfAborted();
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        chunks.push(
          content.items
            .map((item) => ("str" in item ? item.str : ""))
            .join(" ")
            .trim(),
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
        : n === "ppt/presentation.xml" ||
          n === "ppt/_rels/presentation.xml.rels" ||
          /^ppt\/slides\/slide\d+\.xml$/.test(n),
    );
    signal?.throwIfAborted();
    const names = ext === "pptx" ? slideOrder(parts) : Object.keys(parts);
    let lastYield = performance.now();
    for (const name of names) {
      const doc = parseXml(parts[name]);
      const lines: string[] = [];
      function flush() {
        chunks.push(lines.join("\n"));
        lines.length = 0;
      }
      for (const p of Array.from(doc.getElementsByTagNameNS("*", "p"))) {
        if (performance.now() - lastYield > 16) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          signal?.throwIfAborted();
          lastYield = performance.now();
        }
        const line = Array.from(
          p.getElementsByTagNameNS("*", "t"),
          (t) => t.textContent,
        )
          .join("")
          .trim();
        if (ext === "docx") {
          const style = p.getElementsByTagNameNS("*", "pStyle")[0];
          const heading =
            style &&
            /^heading/i.test(
              style.getAttributeNS(style.namespaceURI, "val") ?? "",
            );
          if (lines.length && (heading || lines.length >= 12)) flush();
        }
        if (line) lines.push(line);
        if (
          ext === "docx" &&
          lines.length &&
          Array.from(p.getElementsByTagNameNS("*", "br")).some(
            (br) => br.getAttributeNS(br.namespaceURI, "type") === "page",
          )
        )
          flush();
      }
      if (lines.length || ext === "pptx") flush();
    }
  } else throw Error("Choose a PDF, DOCX or PPTX.");
  signal?.throwIfAborted();
  if (!chunks.some(Boolean))
    throw Error(
      "No readable text. For scanned pages or images, paste the lesson text.",
    );
  return {
    name: file.name,
    unit: ext === "pdf" ? "page" : ext === "pptx" ? "slide" : "section",
    units: chunks,
  };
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

import type { Student } from "./model";
export type Login = Student & { pin: string };
export function newPin() {
  const n = new Uint32Array(1);
  do crypto.getRandomValues(n);
  while (n[0] >= 4294000000);
  return String(n[0] % 1000000).padStart(6, "0");
}
export function prepareRoster(
  text: string,
  manual: boolean,
  students: Student[],
  retired: string[] = [],
) {
  const ids = new Set([...students.map((s) => s.id), ...retired]);
  const pins = new Set<string>();
  const result: Login[] = [];
  let next = 1;
  for (const row of text.split(/\r?\n/)) {
    if (!row.trim()) continue;
    if (
      !manual &&
      (row.includes("\t") || /,.*?,/.test(row) || /,\s*\d{6,12}\s*$/.test(row))
    )
      throw Error(
        "Paste one name per line or switch to ID, name and PIN for multiple columns.",
      );
    const parts = manual
      ? row.split(row.includes("\t") ? "\t" : ",").map((x) => x.trim())
      : ["", row.trim(), ""];
    let [id, name, pin] = parts;
    if (
      !result.length &&
      (manual
        ? /^(student )?id$/i.test(id)
        : /^(student |full )?name$/i.test(name))
    )
      continue;
    if (!manual) {
      while (ids.has(String(next).padStart(4, "0"))) next++;
      id = String(next++).padStart(4, "0");
      do pin = newPin();
      while (pins.has(pin));
    }
    if (parts.length !== 3 || !id || !name || !/^\d{6,12}$/.test(pin))
      throw Error("Use an ID, name and 6–12 digit PIN for each row.");
    if (retired.includes(id))
      throw Error("ID " + id + " is retired. Use a new ID.");
    if (ids.has(id))
      throw Error(
        "ID " +
          id +
          " already exists. Use Reset PIN on that student’s card to change access.",
      );
    if (result.length >= 100) throw Error("Add up to 100 students per batch.");
    ids.add(id);
    pins.add(pin);
    result.push({ id, name, pin });
  }
  if (!result.length) throw Error("Enter at least one student name.");
  return result;
}

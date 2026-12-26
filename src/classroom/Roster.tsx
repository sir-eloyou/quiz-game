"use client";
import { DeleteAction } from "@/components/DeleteAction";
import { removeItem } from "./delete";

import { useEffect, useState } from "react";
import { CharacterAvatar } from "@/components/CharacterAvatar";
import { starters, type CharacterLook } from "@/lib/characters";
import { db, type Group, type Student, type Game } from "./model";
import { newPin, prepareRoster, type Login } from "./roster";
import { download } from "./Reports";
import "./roster.css";

type Card = {
  id: string;
  xp: number;
  locked: boolean;
  look: CharacterLook | null;
};
async function request<T>(args: object): Promise<T> {
  const { data, error } = await db().rpc("quiz_roster_cards", { args });
  if (error) throw Error(error.message);
  return data;
}
function Pin({ value }: { value: string }) {
  const [visible, reveal] = useState(false);
  useEffect(() => {
    if (visible) {
      const timer = setTimeout(() => reveal(false), 15000);
      return () => clearTimeout(timer);
    }
  }, [visible]);
  return (
    <button type="button" onClick={() => reveal(!visible)}>
      {visible ? value + " · Hide" : "•••••• · Show"}
    </button>
  );
}
export function Roster({
  group,
  save,
  close,
  demo = false,
  games = [],
}: {
  group: Group;
  save: (c: Group) => void;
  close: () => void;
  demo?: boolean;
  games?: Game[];
}) {
  const [name, set] = useState(group.name),
    [text, write] = useState(""),
    [manual, mode] = useState(false),
    [preview, stage] = useState<Login[]>([]),
    [fresh, remember] = useState<Login[]>([]),
    [cards, update] = useState<Card[]>([]),
    [search, filter] = useState(""),
    [error, warn] = useState(""),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const existing = !!group.name;
  useEffect(() => {
    let live = true;
    if (existing && !demo)
      request<Card[]>({ action: "list", id: group.id })
        .then((c) => {
          if (live) update(c);
        })
        .catch((e) => {
          if (live) warn(e.message);
        });
    return () => {
      live = false;
    };
  }, [group, demo, existing]);
  useEffect(() => {
    if (!fresh.length) return;
    const timer = setTimeout(() => remember([]), 15 * 60 * 1000);
    return () => clearTimeout(timer);
  }, [fresh]);
  function change(value: string) {
    write(value);
    stage([]);
    warn("");
    say("");
  }
  async function upload(file: File) {
    try {
      if (file.size > 2000000) throw Error("Choose a spreadsheet under 2 MB.");
      if (file.name.toLowerCase().endsWith(".xlsx")) {
        const { Workbook } = await import("exceljs");
        const book = new Workbook();
        await book.xlsx.load(await file.arrayBuffer());
        if (!manual && book.worksheets[0].actualColumnCount > 1)
          throw Error(
            "Choose one column of names or switch to ID, name and PIN.",
          );
        const lines: string[] = [];
        book.worksheets[0].eachRow((row) =>
          lines.push(
            (manual ? [1, 2, 3] : [1])
              .map((i) => row.getCell(i).text)
              .join("\t"),
          ),
        );
        change(lines.join("\n"));
      } else change(await file.text());
    } catch (e) {
      warn((e as Error).message);
    }
  }
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      say(label + " copied. Share privately.");
      warn("");
    } catch {
      warn("Clipboard unavailable. Reveal the PIN and copy it manually.");
    }
  }
  async function submit(student?: Student) {
    if (busy) return;
    if (
      student &&
      !confirm(
        "Replace the PIN for " +
          student.name +
          " (" +
          student.id +
          ")? The old PIN will stop working.",
      )
    )
      return;
    wait(true);
    warn("");
    say("");
    try {
      const entries = student ? [{ ...student, pin: newPin() }] : preview;
      if (!student && !name.trim()) throw Error("Name the class.");
      if (!student && text.trim() && !preview.length)
        throw Error("Preview the new students first.");
      const saved = demo
        ? {
            ...group,
            name: name.trim(),
            students: student
              ? group.students
              : [
                  ...group.students,
                  ...entries.map(({ name, id }) => ({ name, id })),
                ],
          }
        : await request<Group>(
            student
              ? {
                  action: "reset",
                  id: group.id,
                  studentId: student.id,
                  pin: entries[0].pin,
                }
              : {
                  action: "add",
                  create: !existing,
                  id: group.id,
                  name: name.trim(),
                  entries,
                },
          );
      if (!student) {
        write("");
        stage([]);
      }
      remember((prev) => [
        ...entries,
        ...prev.filter((x) => !entries.some((n) => n.id === x.id)),
      ]);
      if (entries.length && !student) filter("");
      save(saved);
      say(
        student
          ? "New PIN ready for " + student.name
          : demo
            ? "Demo updated on this page only."
            : "Class saved.",
      );
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const query = search.trim().toLowerCase();
  const played = new Map<string, CharacterLook>();
  for (const game of games)
    if (game.roster.id === group.id)
      for (const p of game.players)
        if (!played.has(p.student)) played.set(p.student, p.look);
  const served = new Map(cards.map((c) => [c.id, c]));
  const visible = group.students.filter((s) =>
    (s.id + " " + s.name).toLowerCase().includes(query),
  );
  const names = group.students.map((s) => s.name.trim().toLowerCase());
  const repeated = preview.filter((s, i) =>
    [
      ...names,
      ...preview.slice(0, i).map((p) => p.name.toLowerCase()),
    ].includes(s.name.toLowerCase()),
  );
  return (
    <section className="sheet stack roster-panel">
      <div className="line">
        <h2>{existing ? group.name : "New class"}</h2>
        {!demo && (
          <button disabled={busy} onClick={close}>
            Close
          </button>
        )}
      </div>
      <details key={String(existing)} open={!existing} className="roster-add">
        <summary>Add students or rename class</summary>
        <fieldset disabled={busy} className="stack">
          <label>
            Class name
            <input
              placeholder="Grade 7 – Rizal"
              value={name}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <div className="line">
            {["Names only", "ID, name and PIN"].map((title, i) => (
              <button
                key={title}
                aria-pressed={manual === !!i}
                onClick={() => {
                  if (manual !== !!i) {
                    mode(!!i);
                    change("");
                  }
                }}
              >
                {title}
              </button>
            ))}
          </div>
          <p>
            {manual
              ? "One row per student. Use text cells for IDs and 6–12 digit PINs."
              : "One name per line, or upload a single column of names. We’ll generate a unique student ID and a six-digit PIN for each student."}
          </p>
          <input
            aria-label="Import class list"
            type="file"
            accept=".xlsx,.csv,.tsv,.txt"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
              e.target.value = "";
            }}
          />
          <textarea
            aria-label="Student list"
            rows={4}
            value={text}
            placeholder={
              manual
                ? "001, Juan Cruz, 629173"
                : "Juan Dela Cruz\nMaria Santos\nAna Garcia"
            }
            onChange={(e) => change(e.target.value)}
          />
          {!!text.trim() && !preview.length && (
            <button
              onClick={() => {
                try {
                  stage(
                    prepareRoster(
                      text,
                      manual,
                      group.students,
                      group.retiredIds,
                    ),
                  );
                } catch (e) {
                  warn((e as Error).message);
                }
              }}
            >
              Preview students
            </button>
          )}
          {!!preview.length && (
            <>
              <strong>Preview · {preview.length} new students</strong>
              {!!repeated.length && (
                <p role="alert">
                  Check repeated names before saving.{" "}
                  {repeated.map((s) => s.name).join(", ")} will receive separate
                  IDs.
                </p>
              )}
              <div className="login-preview">
                {preview.map((s) => (
                  <div key={s.id}>
                    <strong>
                      {s.id} · {s.name}
                    </strong>
                    <Pin value={s.pin} />
                  </div>
                ))}
              </div>
            </>
          )}
          <button
            className="primary"
            disabled={!!text.trim() && !preview.length}
            onClick={() => submit()}
          >
            Save class
          </button>
        </fieldset>
      </details>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {!!fresh.length && (
        <div className="roster-access stack">
          <strong>
            {fresh.length} new login {fresh.length === 1 ? "card" : "cards"}
          </strong>
          <p>
            Copy or download now. New PINs disappear when you leave this roster
            or after 15 minutes. Keep the file private.
          </p>
          <div className="line">
            <button
              onClick={() =>
                download(
                  [
                    ["Student ID", "Name", "PIN"],
                    ...fresh.map((s) => [s.id, s.name, s.pin]),
                  ],
                  true,
                  "private-student-logins",
                ).catch(() => warn("Download failed. Use Copy login."))
              }
            >
              Download logins (.xlsx)
            </button>
            <button onClick={() => remember([])}>Hide all PINs</button>
          </div>
        </div>
      )}
      {existing && (
        <>
          <div className="line">
            <h2>{group.students.length} students</h2>
            <input
              aria-label="Find student"
              placeholder="Search name or ID"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
          </div>
          <p>
            Saved PINs are protected. Reset a PIN only if a student needs a new
            one.
          </p>
          {!visible.length && (
            <small>
              {search
                ? "No matching students."
                : "Add names above to create login cards."}
            </small>
          )}
          <div className="roster-cards">
            {visible.map((s) => {
              const card = served.get(s.id),
                pin = fresh.find((x) => x.id === s.id)?.pin;
              const hero =
                starters[group.students.indexOf(s) % starters.length];
              return (
                <article key={s.id} className="login-card">
                  <div className="student-info">
                    <CharacterAvatar
                      {...(card?.look ??
                        played.get(s.id) ?? {
                          characterId: hero.id,
                          color: hero.defaultColor,
                          item: "none",
                        })}
                      size={58}
                    />
                    <div>
                      <h3>{s.name}</h3>
                      <small>
                        ID {s.id} · Level{" "}
                        {Math.floor((card?.xp ?? 0) / 100) + 1}
                      </small>
                    </div>
                  </div>
                  <div className="pin-row">
                    <b>PIN</b>
                    {pin ? (
                      <Pin key={pin} value={pin} />
                    ) : (
                      <span>
                        {card?.locked
                          ? "Temporarily locked"
                          : card || demo
                            ? "•••••• · Set"
                            : cards.length
                              ? "Not set"
                              : "Protected"}
                      </span>
                    )}
                  </div>
                  <div className="line">
                    <DeleteAction
                      kind="student"
                      name={s.name + " · " + s.id}
                      disabled={busy}
                      impact={`Removes this student from ${group.name}, deletes their PIN and hero profile, and ends room access. Past results stay. This ID cannot be reused in this class.`}
                      onDelete={async () => {
                        const saved = demo
                          ? {
                              ...group,
                              students: group.students.filter(
                                (x) => x.id !== s.id,
                              ),
                              retiredIds: [...(group.retiredIds || []), s.id],
                            }
                          : await removeItem({
                              kind: "student",
                              id: group.id,
                              student: s.id,
                              expected: group,
                            });
                        if (!saved) throw Error("Student removal failed.");
                        remember((prev) => prev.filter((x) => x.id !== s.id));
                        update((prev) => prev.filter((x) => x.id !== s.id));
                        stage([]);
                        save(saved);
                        say("Student deleted.");
                      }}
                    />
                    <button onClick={() => copy(s.id, "ID")}>Copy ID</button>
                    {pin && (
                      <>
                        <button onClick={() => copy(pin, "PIN")}>
                          Copy PIN
                        </button>
                        <button
                          className="primary"
                          onClick={() =>
                            copy(
                              [
                                group.name,
                                s.name,
                                "Student ID " + s.id,
                                "PIN " + pin,
                                location.origin + "/join",
                              ].join("\n"),
                              "Login",
                            )
                          }
                        >
                          Copy login
                        </button>
                      </>
                    )}
                    <button disabled={busy} onClick={() => submit(s)}>
                      Reset PIN
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

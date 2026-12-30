"use client";
import { PublicQuizEmpty } from "@/components/PublicQuizEmpty";
import {CopyButton,PracticeDisplay} from "@/components/tv/Share";
import { useEffect, useRef, useState } from "react";
import {
  db,
  issue,
  prepare,
  type Quiz,
  type Group,
  type Question,
} from "./model";
import { Response } from "./Question";
import { HeroModel } from "@/components/CharacterPicker";
import { CHARACTERS, DEFAULT_LOOK } from "@/lib/characters";
import "./sharing.css";
import { ReviewPreview } from "./ReviewPreview";
import { AdminReview } from "./AdminReview";
import { LivePublicCards } from "./LivePublicCards";
import {SHORT_CODE,UUID_CODE,normalizeShort,resolveShortCode,usePublicQuizShortCodes} from "@/lib/shortCodes";
import { usePracticePresence } from "./liveActivity";

type Entry = {
  title: string;
  code: string;
  classId?: string;
  count: number;
  access: string;
  guests: boolean;
  accountCount: number;
  guestCount: number;
  expires?: string;
  questions: Question[];
};
type Result = { guest: boolean; points: number; total: number };
async function request<T>(op: string, args: object = {}): Promise<T> {
  const { data, error } = await db().rpc("quest_access", { op, args });
  if (error) throw Error(error.message);
  return data;
}
function useTask() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const running = useRef(false);
  async function run(fn: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return {
    run,
    busy,
    message: error ? (
      <p role="alert">{error}</p>
    ) : busy ? (
      <p role="status">Please wait…</p>
    ) : null,
  };
}
function CopyCode({
  code,
  invite = false,
  publicQuiz = false,
}: {
  code: string;
  invite?: boolean;
  publicQuiz?: boolean;
}) {
  const aliases=usePublicQuizShortCodes(publicQuiz?[code]:[]);
  const short=aliases[code];
  const link =
    location.origin + "/library#" + (invite ? "invite" : "quiz") + "=" + code;
  return (
    <div className="share-code">
      <textarea
        rows={short?1:2}
        readOnly
        aria-label="Access code"
        value={short||code}
        onFocus={(e) => e.target.select()}
      />
      <CopyButton value={link} label={invite?"Copy class invite":"Copy quiz link"} primary/>
      <CopyButton value={short||code} label={invite?"Copy class code":"Copy quiz code"}/>
      {short&&<small>Six-character public quiz code. Share link still uses the original ID.</small>}
    </div>
  );
}
export function Sharing({
  quiz,
  group,
  groups = [],
}: {
  quiz?: Quiz;
  group?: Group;
  groups?: Group[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { run, busy, message } = useTask();
  const [mode, choose] = useState("class"),
    [guest, allow] = useState(false),
    [cid, pick] = useState(""),
    [invite, setInvite] = useState("");
  const [versions, list] = useState<Entry[]>([]),
    [members, show] = useState<string[]>([]);
  const active = groups.filter((g) => !g.archived);
  async function reload() {
    if (group) show(await request("members", { classId: group.id }));
    if (quiz) list(await request("status", { id: quiz.id }));
  }
  async function share() {
    if (!quiz) return;
    if (!quiz.questions.length || !quiz.title.trim())
      throw Error("Save a titled quiz with at least one question.");
    const questions = quiz.questions.map((q, i) => {
      const problem = issue(q);
      if (problem) throw Error("Question " + (i + 1) + " · " + problem);
      if (
        q.path ||
        q.image ||
        q.options.some((o) => o.image || o.path) ||
        ["Poll", "Word cloud", "Pin image", "Image quiz"].includes(q.kind)
      )
        throw Error(
          "Share text or puzzle questions only. Use live hosting for images, polls and word clouds.",
        );
      return prepare(q, quiz.mix);
    });
    await request("share", {
      id: quiz.id,
      source: quiz,
      questions,
      classId: mode === "class" ? cid : undefined,
      access: mode,
      guests: mode === "link" && guest,
    });
    await reload();
  }
  return (
    <>
      <button
        onClick={() => {
          dialog.current?.showModal();
          void run(reload);
        }}
      >
        {group ? "Class access" : "Share"}
      </button>
      <dialog
        ref={dialog}
        className="quest-modal"
        aria-label={group ? "Class access" : "Share quiz"}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="line">
          <h2 className="grow">{group?.name || quiz?.title}</h2>
          <button disabled={busy} onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        <fieldset className="stack" disabled={busy}>
          {group ? (
            <>
              <p>
                One account per invite. Expires in seven days. Creating a new
                link cancels the previous unused invite.
              </p>
              <button
                className="primary"
                onClick={() =>
                  run(async () =>
                    setInvite(await request("invite", { classId: group.id })),
                  )
                }
              >
                Create single-use invite
              </button>
              {invite && <CopyCode code={invite} invite />}
              <button
                onClick={() =>
                  run(async () => {
                    await request("uninvite", { classId: group.id });
                    setInvite("");
                  })
                }
              >
                Revoke unused invite
              </button>
              <h3>Joined accounts · {members.length}</h3>
              <small>
                Membership gives assignment access only. Student IDs and
                official grades remain separate.
              </small>
              {members.map((member) => (
                <details key={member}>
                  <summary>Member · {member.slice(0, 8)}</summary>
                  <p>This account will lose access to private assignments.</p>
                  <button
                    onClick={() =>
                      run(async () => {
                        await request("remove", { classId: group.id, member });
                        await reload();
                      })
                    }
                  >
                    Confirm removal
                  </button>
                </details>
              ))}
            </>
          ) : (
            <>
              <label>
                Quiz visibility
                <select value={mode} onChange={(e) => choose(e.target.value)}>
                  <option value="class">Private class only</option>
                  <option value="link">Anyone with link or code</option>
                  <option value="pending">Public · requires review</option>
                </select>
              </label>
              {mode === "class" && (
                <label>
                  Assign to
                  <select value={cid} onChange={(e) => pick(e.target.value)}>
                    <option value="">Choose class</option>
                    {active.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {mode === "link" && (
                <label>
                  <input
                    type="checkbox"
                    checked={guest}
                    onChange={(e) => allow(e.target.checked)}
                  />{" "}
                  Allow guests without an account
                </label>
              )}
              <small>
                {mode === "pending"
                  ? "Approval replaces current access. A reviewer will see all questions and answers."
                  : "Saving replaces previous access, including public listings and pending reviews. Links expire in 30 days."}{" "}
                Shared quizzes are untimed practice. Keep private information
                out of questions.
              </small>
              <button
                className="primary"
                disabled={mode === "class" && !cid}
                onClick={() => run(share)}
              >
                {mode === "pending"
                  ? "Submit for review"
                  : mode === "class"
                    ? "Assign to class"
                    : "Create share link"}
              </button>
              {versions.map((v) => (
                <div className="sheet stack" key={v.code}>
                  <b>
                    {v.access === "link"
                      ? v.guests
                        ? "Guests allowed"
                        : "Sign-in required"
                      : v.access === "class"
                        ? "Private assignment"
                        : v.access === "pending"
                          ? "Pending review"
                          : "Published"}
                  </b>
                  {v.expires && (
                    <small>
                      Expires {new Date(v.expires).toLocaleDateString()}
                    </small>
                  )}
                  {["link", "public"].includes(v.access) && (
                    <CopyCode code={v.code} publicQuiz={v.access==="public"} />
                  )}
                  <small>
                    {v.guestCount} guest attempts · {v.accountCount} account
                    attempts
                  </small>
                  <button
                    onClick={() =>
                      run(async () => {
                        await request("revoke", { id: quiz?.id, code: v.code });
                        await reload();
                      })
                    }
                  >
                    Revoke access
                  </button>
                </div>
              ))}
            </>
          )}
        </fieldset>
        {message}
      </dialog>
    </>
  );
}

export function AccessCode({ invite = false }: { invite?: boolean }) {
  const [value, set] = useState("");
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const code = value
          .trim()
          .split("#" + (invite ? "invite" : "quiz") + "=")
          .pop()!;
        const normalized=!invite&&SHORT_CODE.test(normalizeShort(code))?normalizeShort(code):code;
        location.assign(
          "/library#" +
            (invite ? "invite" : "quiz") +
            "=" +
            encodeURIComponent(normalized),
        );
      }}
    >
      <label>
        {invite ? "Class invite" : "Quiz link or code"}
        <input
          required
          maxLength={400}
          value={value}
          onChange={(e) => set(!invite&&e.target.value.length<=8&&!e.target.value.includes(":")?e.target.value.toUpperCase():e.target.value)}
          placeholder={invite?"Paste the class invite":"K7F3QX or paste a quiz link"}
          autoCapitalize={invite?"none":"characters"}
          spellCheck={false}
        />
      </label>
      <small>
        {invite
          ? "Sign in to join a private class."
          : "Public quizzes have a six-character code. Your host decides whether private links allow guests."}
      </small>
      <button className="primary">Continue</button>
    </form>
  );
}
export function Joined() {
  const [classes, set] = useState<Group[]>([]);
  const { message, run } = useTask();
  useEffect(() => {
    void run(async () => set(await request("joined")));
  }, []);
  return (
    <div className="sheet stack">
      <h2>Joined classes</h2>
      {message}
      {classes.map((c) => (
        <a key={c.id} href={"/library?class=" + c.id}>
          {c.name} · View assignments →
        </a>
      ))}
      <a href="/join?type=class">Join with a class invite →</a>
    </div>
  );
}
export function Library({
  signedIn,
  classId,
}: {
  signedIn: boolean;
  classId?: string;
}) {
  const [code, setCode] = useState(""),
    [inviting, invite] = useState(false),
    [entries, list] = useState<Entry[]>([]),
    [review, setReview] = useState<Entry[]>([]);
  const [libraryLoaded,setLibraryLoaded]=useState(false);
  const [quiz, open] = useState<Entry>(),
    [answers, save] = useState<string[][]>([]),
    [result, finish] = useState<Result>(),
    [status, say] = useState("");
  const [name, nick] = useState("Blue Comet"),
    [hero, pick] = useState("Default"),
    [started, start] = useState(false);
  usePracticePresence(!classId && quiz?.access==="public"&&!result ? code : undefined);
  const { message, busy, run } = useTask();
  useEffect(() => {
    const params = new URLSearchParams(location.hash.slice(1));
    const key = params.get("invite") || params.get("quiz") || "";
    setCode(key);
    invite(params.has("invite"));
    void run(async () => {
      if (key) {
        let canonical=key;
        if(!params.has("invite")&&SHORT_CODE.test(normalizeShort(key)))canonical=await resolveShortCode(key,"quiz");
        if(!UUID_CODE.test(canonical))throw Error("Check the code and try again.");
        setCode(canonical);
        if (!params.has("invite")) open(await request("open", { code: canonical }));
      } else {
        list(await request("library"));
        setLibraryLoaded(true);
        if (signedIn) setReview(await request("queue"));
      }
    });
  }, []);
  const login =
    "/login?next=" +
    encodeURIComponent(
      "/library" +
        (code ? "#" + (inviting ? "invite" : "quiz") + "=" + code : ""),
    );
  const items = entries.filter((v) => !classId || classId === v.classId);
  const current = quiz?.questions[answers.length];
  const chosen = CHARACTERS.find((c) => c.name === hero);
  return (
    <main className="desk stack quest-library">
      {message}
      {status && <p role="status">{status}</p>}
      {inviting ? (
        <section className="sheet stack">
          <h1>Join a private class</h1>
          <p>
            Get access to class assignments. Your teacher still verifies your
            roster ID for official grades.
          </p>
          {signedIn ? (
            <button
              disabled={busy}
              className="primary"
              onClick={() =>
                run(async () => {
                  await request("join", { code });
                  location.assign("/classroom?tab=classes");
                })
              }
            >
              Accept invitation
            </button>
          ) : (
            <a href={login}>Sign in to join →</a>
          )}
        </section>
      ) : code ? (
        <section className="sheet stack">
          {quiz ? (
            <>
              <small>
                {signedIn ? "Account" : "Guest"} · Untimed practice · No
                official grades
              </small>
              <h1>{quiz.title}</h1>
              {!signedIn && (!started || result) && (
                <div className="guest-preview">
                  <HeroModel
                    value={
                      chosen
                        ? {
                            characterId: chosen.id,
                            color: chosen.defaultColor,
                            item: "none",
                          }
                        : DEFAULT_LOOK
                    }
                  />
                </div>
              )}
              {result ? (
                <>
                  <h2>
                    {result.points.toLocaleString()} /{" "}
                    {result.total.toLocaleString()} points
                  </h2>
                  <PracticeDisplay score={result.points.toLocaleString()+" / "+result.total.toLocaleString()+" points"}/>
                  <p>
                    {result.guest
                      ? "Guest attempt · " + name
                      : "Account attempt"}{" "}
                    · Saved separately from class grades.
                  </p>
                </>
              ) : !started ? (
                <>
                  <p>
                    {quiz.questions.length}{" "}
                    {quiz.questions.length === 1 ? "question" : "questions"} ·
                    Up to 1,000 points each
                  </p>
                  {!signedIn && (
                    <>
                      <label>
                        Nickname
                        <select
                          value={name}
                          onChange={(e) => nick(e.target.value)}
                        >
                          {["Blue Comet", "Sunny Owl", "Mint Fox"].map((n) => (
                            <option key={n}>{n}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Hero (optional)
                        <select
                          value={hero}
                          onChange={(e) => pick(e.target.value)}
                        >
                          {["Default", "Fox", "Panda", "Robot"].map((n) => (
                            <option key={n}>{n}</option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}
                  <button className="primary" onClick={() => start(true)}>
                    Start practice
                  </button>
                </>
              ) : (
                current && (
                  <>
                    <small>
                      {!signedIn && name + " · " + hero + " · "}Question{" "}
                      {answers.length + 1} of {quiz.questions.length}
                    </small>
                    <Response
                      key={answers.length}
                      q={current}
                      locked={busy}
                      send={(v) => {
                        const next = [...answers, v];
                        if (next.length === quiz.questions.length)
                          void run(async () =>
                            finish(
                              await request("submit", { code, answers: next }),
                            ),
                          );
                        else save(next);
                      }}
                    />
                  </>
                )
              )}
              {quiz.access === "public" &&
                (signedIn ? (
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await request("report", { code });
                        say("Reported for review.");
                      })
                    }
                  >
                    Report quiz
                  </button>
                ) : (
                  <a href={login}>Sign in to report</a>
                ))}
            </>
          ) : (
            !signedIn && <a href={login}>Sign in for restricted quizzes →</a>
          )}
          <a href="/library">Back to library</a>
        </section>
      ) : (
        <>
          <section className="sheet stack">
            <h1>{classId ? "Class assignments" : "Quiz library"}</h1>
            <p>
              Play at your own pace. Practice scores stay separate from official
              grades.
            </p>
            <div className="line">
              <a href="/join?type=quiz">Use a quiz code →</a>
              <a href="/demo/learning-games">Solo learning games →</a>
            </div>
          </section>
          {signedIn && <AdminReview count={review.length} refresh={async()=>{setReview(await request("queue"));list(await request("library"));}}>
          {review.map((v) => (
            <details id={"review-" + v.code} key={v.code} className="sheet">
              <summary>
                {v.access === "pending" ? "Review" : "Reported"} · {v.title}
              </summary>
              <ReviewPreview questions={v.questions}/>
              <div className="line">
                {["approve", "reject"].map((op) => (
                  <button
                    key={op}
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await request(op, { code: v.code });
                        setReview(await request("queue"));
                        list(await request("library"));
                      })
                    }
                  >
                    {v.access === "pending"
                      ? op === "approve"
                        ? "Approve"
                        : "Reject"
                      : op === "approve"
                        ? "Dismiss report"
                        : "Unpublish"}
                  </button>
                ))}
              </div>
            </details>
          ))}
          </AdminReview>}
          {!libraryLoaded&&!message&&<p role="status">Loading quizzes…</p>}
          {libraryLoaded && !busy && !message && !items.length && (classId ? <p>No assignments here yet.</p> : <PublicQuizEmpty signedIn={signedIn}/>)}
          {!classId && items.some(v=>v.access==="public")&&<LivePublicCards items={items.filter(v=>v.access==="public")} onSolo={(code)=>{location.hash="quiz="+code;location.reload();}}/>}
          {items.filter(v=>classId||v.access!=="public").map((v) => (
            <div key={v.code} className="sheet line">
              <div className="grow">
                <small>
                  {v.access === "class" ? "Class assignment" : "Public"} ·{" "}
                  {v.count} {v.count === 1 ? "question" : "questions"}
                </small>
                <h2>{v.title}</h2>
                {v.access==="public" && <a href={"/match?quiz="+v.code}>Find Match →</a>}
              </div>
              <button
                className="primary"
                onClick={() => {
                  location.hash = "quiz=" + v.code;
                  location.reload();
                }}
              >
                Play solo
              </button>
            </div>
          ))}
        </>
      )}
    </main>
  );
}

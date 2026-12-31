"use client";
import {PublicQuizRewardCard,usePublicRewardEligibility} from "@/components/PublicQuizRewardCard";
import {useStudyGuideAvailability} from "@/lib/useStudyGuideAvailability";
import {studyGuideIssue} from "@/lib/studyGuide";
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
import {PracticeHeroPicker,usePracticeHero} from "@/components/PracticeHeroPicker";
import {characterName} from "@/lib/characters";
import "./sharing.css";
import { LivePublicCards } from "./LivePublicCards";
import { QuizReportDialog } from "./QuizReportDialog";
import {SHORT_CODE,UUID_CODE,normalizeShort,resolveShortCode,useOwnedShareShortCodes} from "@/lib/shortCodes";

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
  shortCode,
}: {
  code: string;
  invite?: boolean;
  shortCode?: string;
}) {
  const link =
    location.origin + "/library#" + (invite ? "invite" : "quiz") + "=" + (shortCode || code);
  return (
    <div className="share-code">
      <textarea
        rows={2}
        readOnly
        aria-label="Access code"
        value={invite ? code : (shortCode || "Short code unavailable")}
        onFocus={(e) => e.target.select()}
      />
      <CopyButton value={link} label={invite?"Copy class invite":"Copy quiz link"} primary/>
      {(invite||shortCode)&&<CopyButton value={invite?code:shortCode!} label={invite?"Copy class code":"Copy quiz code"}/>}
    </div>
  );
}
export function Sharing({
  quiz,
  group,
  groups = [],
  initialMode="class",buttonLabel,
}: {
  quiz?: Quiz;
  group?: Group;
  groups?: Group[];
  initialMode?:"class"|"link"|"pending";buttonLabel?:string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { run, busy, message } = useTask();
  const [mode, choose] = useState<string>(initialMode),
    [guest, allow] = useState(false),
    [cid, pick] = useState(""),
    [invite, setInvite] = useState("");
  const [shareNotice,setShareNotice]=useState("");
  const [versions, list] = useState<Entry[]>([]),
    [members, show] = useState<string[]>([]);
  const shareCodes=useOwnedShareShortCodes(versions.filter(v=>v.access==="link").map(v=>v.code));
  const active = groups.filter((g) => !g.archived);
  async function reload() {
    if (group) show(await request("members", { classId: group.id }));
    if (quiz) list(await request("status", { id: quiz.id }));
  }
  async function share() {
    if (!quiz) return;
    setShareNotice("");
    if(mode==="pending"&&quiz.studyGuide){const error=studyGuideIssue(quiz.studyGuide,quiz.questions);if(error)throw Error(error);}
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
    setShareNotice(mode==="pending"?(quiz.studyGuide?"Submitted for public review. The questions and Study Guide remain private until approved.":"Submitted for public review. The quiz remains private until approved."):(mode==="class"?"Private assignment created.":"Private share link created."));
    await reload();
  }
  return (
    <>
      <button
        onClick={() => {
          setShareNotice("");
          dialog.current?.showModal();
          void run(reload);
        }}
      >
        {group ? "Class invitations" : buttonLabel||"Share"}
      </button>
      <dialog
        ref={dialog}
        className="quest-modal"
        aria-label={group ? "Class invitations" : "Share quiz"}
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
                  ? "Submit for Review"
                  : mode === "class"
                    ? "Assign to class"
                    : "Create share link"}
              </button>
              {mode==="pending"&&quiz?.studyGuide&&<p className="study-guide-note">Study Guide included in this exact public submission: overview, {quiz.studyGuide.readings.length} reading links and {quiz.studyGuide.reflection.length} reflections. The reviewer checks both.</p>}
              {mode==="pending"&&<small>After approval, browse it in Quiz Library. Manage your own published or pending editions in <a href="/classroom/public">My Public Quizzes</a>.</small>}
              {mode!=="pending"&&versions.filter(v=>v.access==="link"||v.access==="class").map((v) => (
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
                  {v.access==="link" && (
                    <CopyCode code={v.code} shortCode={shareCodes[v.code]} />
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
        {shareNotice&&<p role="status">{shareNotice}</p>}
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
        {invite ? "Class invite" : "Existing quiz link or code"}
        <input
          required
          maxLength={400}
          value={value}
          onChange={(e) => set(!invite&&e.target.value.length<=8&&!e.target.value.includes(":")?e.target.value.toUpperCase():e.target.value)}
          placeholder={invite?"Paste the class invite":"Paste your saved quiz link or legacy code"}
          autoCapitalize={invite?"none":"characters"}
          spellCheck={false}
        />
      </label>
      <small>
        {invite
          ? "Sign in to join a private class."
          : "Previously shared links and codes remain supported. Browse Quiz Library for public quizzes."}
      </small>
      <button className="primary">Continue</button>
    </form>
  );
}
export function Library({
  signedIn,
  account,
  classId,
}: {
  signedIn: boolean;
  account?:string;
  classId?: string;
}) {
  const [code, setCode] = useState(""),
    [inviting, invite] = useState(false),
    [entries, list] = useState<Entry[]>([]);
  const [libraryLoaded,setLibraryLoaded]=useState(false);
  const [quiz, open] = useState<Entry>(),
    [answers, save] = useState<string[][]>([]),
    [result, finish] = useState<Result>();
  const [name, nick] = useState("Blue Comet"),[started, start] = useState(false);
  const practiceHero=usePracticeHero(signedIn?account:undefined,!!quiz&&quiz.access!=="public");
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
  const reward=usePublicRewardEligibility(quiz?.access==="public"&&code?[code]:[],signedIn,account);
  const current = quiz?.questions?.[answers.length];
  const studyGuides=useStudyGuideAvailability(quiz?.access==="public"?[{code,title:quiz.title,access:quiz.access}]:[]);
  const hero=characterName(practiceHero.look.characterId);
  return (
    <main className="desk stack quest-library">
      {message}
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
                  location.assign("/my-classes");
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
        <section className={"sheet stack"+(quiz?.access==="public"?" cq-public-detail":"")}>
          {quiz?.access==="public" ? (
            <>
              <div className="cq-public-detail-top"><a href="/library" className="cq-public-detail-back">← Back to library</a><small>PUBLIC · MATCH ONLY</small></div>
              <h1>{quiz.title}</h1>
              <p>{quiz.count??quiz.questions?.length??0} questions · Find an opponent or group to play.</p>
              <div className="cq-public-detail-actions">
                <a className="cq-public-match-action" href={"/match?quiz="+encodeURIComponent(code)}>Find match <span aria-hidden="true">→</span></a>
                <a className="cq-public-study-action" href={"/bingo/host/"+encodeURIComponent(code)}>Host Bingo <span aria-hidden="true">→</span></a>
                {studyGuides.has(code)&&<a className="cq-public-study-action" href={"/study/"+code}>Study guide <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg></a>}
              </div>
              <PublicQuizRewardCard value={reward.data[code]} status={reward.status} loginNext={"/library#quiz="+code}/>
              <div className="cq-public-detail-footer">
                {signedIn&&account?<QuizReportDialog key={code+account} code={code} title={quiz.title} account={account} disabled={busy}/>:<a className="cq-public-report-action" href={login}>Sign in to report</a>}
              </div>
            </>
          ) : quiz ? (
            <>
              <small>
                {signedIn ? "Account" : "Guest"} · Untimed practice · No
                official grades
              </small>
              <h1>{quiz.title}</h1>
              {result&&<div className="guest-preview"><HeroModel value={practiceHero.look}/></div>}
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
                    </>
                  )}
                  <PracticeHeroPicker state={practiceHero}/>
                  <button className="primary" disabled={practiceHero.loading} onClick={() => start(true)}>
                    Start practice
                  </button>
                </>
              ) : (
                current && (
                  <>
                    <small>
                      {(!signedIn?name+" · ":"")+hero+" · "}Question{" "}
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
            </>
          ) : (
            !signedIn && <a href={login}>Sign in for restricted quizzes →</a>
          )}
          {quiz?.access!=="public"&&<a href="/library">Back to library</a>}
        </section>
      ) : (
        <>
          <section className="sheet stack">
            <h1>{classId ? "Class assignments" : "Quiz library"}</h1>
            <p>
              {classId?"Practice at your own pace. Practice scores stay separate from official grades.":"Find a live match in public quizzes. Class assignments and private quizzes retain practice."}
            </p>
          </section>
          {!libraryLoaded&&!message&&<p role="status">Loading quizzes…</p>}
          {libraryLoaded && !busy && !message && !items.length && (classId ? <p>No assignments here yet.</p> : <PublicQuizEmpty signedIn={signedIn}/>)}
          {!classId && items.some(v=>v.access==="public")&&<LivePublicCards items={items.filter(v=>v.access==="public")} signedIn={signedIn} account={account}/>}
          {items.filter(v=>v.access!=="public").map((v) => (
            <div key={v.code} className="sheet line">
              <div className="grow">
                <small>
                  {v.access === "class" ? "Class assignment" : "Public"} ·{" "}
                  {v.count} {v.count === 1 ? "question" : "questions"}
                </small>
                <h2>{v.title}</h2>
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

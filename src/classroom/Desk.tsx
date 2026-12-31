"use client";
import { History, type Summary } from "./History";
import { useGames } from "./useGames";
import { sections, sectionFor, sectionUrl } from "./tabs";
import { Sharing } from "./Sharing";
import { DeleteAction } from "@/components/DeleteAction";
import {FeedbackNotice,type FeedbackTone} from "@/components/FeedbackNotice";
import { DeleteQuizButton, DeleteClassicGame } from "@/components/DeleteQuizButton";
import Link from "next/link";
import { removeItem } from "./delete";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  blank,
  question,
  option,
  db,
  graded,
  launch,
  type Quiz,
  type Game,
  type Group,
} from "./model";
import { Roster } from "./Roster";
import { FollowUp } from "./FollowUp";
import { QuizProgress } from "./QuizProgress";
import { Editor } from "./Question";
import {backups,checkpoint,type Backup} from "./creatorRecovery";
import { Insights } from "./Insights";
import "./insights.css";
import { Book, Report } from "./Reports";
const settings = "00000000-0000-4000-8000-000000000001";
type OriginalQuiz={id:string;title:string;updated_at:string;questions:{count:number}[]};
type OriginalGame={id:string;quiz_id:string;join_code:string;status:string;created_at:string};
export default function Desk({
  email,
  ownerId,
  initialTab,
  initialClassId,
  report,
  create,
}: {
  email: string;
  ownerId: string;
  initialTab: string;
  initialClassId?:string;
  report?: string;
  create: boolean;
}) {
  const [quizzes, setQ] = useState<Quiz[]>([]),
    [originals,setOriginals] = useState<OriginalQuiz[]>([]),
    [originalGames,setOriginalGames] = useState<OriginalGame[]>([]),
    [originalWarning,setOriginalWarning] = useState(""),
    [groups, setG] = useState<Group[]>([]),
    [revision, refresh] = useState(0),
    [overview, expand] = useState(false),
    [policy, rule] = useState("Highest");
  const [tab, go] = useState(
      report && initialTab !== "Archive" ? "History" : initialTab,
    ),
    [editing, edit] = useState<Quiz>(),
    [group, roster] = useState<Group>(),
    [selected, pick] = useState(""),
    [code, view] = useState(report);
  const sectionBar = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = sectionBar.current;
    const currentTab = bar?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!bar || !currentTab) return;
    const viewport = bar.getBoundingClientRect(), current = currentTab.getBoundingClientRect();
    if (current.left < viewport.left) bar.scrollBy({left: current.left - viewport.left - 6});
    else if (current.right > viewport.right) bar.scrollBy({left: current.right - viewport.right + 6});
  }, [tab, editing]);
  const [loaded,setLoaded] = useState(false);
  const openedInitial=useRef(false);
  useEffect(()=>{if(loaded&&!openedInitial.current&&initialTab==="Classes"&&initialClassId){openedInitial.current=true;const c=groups.find(c=>c.id===initialClassId&&!c.archived);if(c)roster(c);}},[loaded,groups,initialClassId,initialTab]);
  const [drafts,setDrafts]=useState<Backup[]>([]);
  const [restored,restore]=useState<Backup>();
  const recoveryPanel=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(!editing&&drafts.length)recoveryPanel.current?.scrollIntoView({block:"start"});
  },[drafts,editing]);
  const [notice,setNotice]=useState<{text:string;tone:FeedbackTone}>({text:"Loading your classroom…",tone:"info"});
  function warn(text:string,tone:FeedbackTone="success"){setNotice({text,tone});}
  const msg=notice.text;
  const [search, filter] = useState(""), [busy, wait] = useState(false);
  async function load() {
    try {
      const client = db();
      const [{data,error},originalRows,gameRows] = await Promise.all([
        client.from("desk_docs").select("kind,data").eq("owner",ownerId).order("id"),
        client.from("quizzes").select("id,title,updated_at,questions(count)").eq("owner",ownerId).order("updated_at",{ascending:false}),
        client.from("games").select("id,quiz_id,join_code,status,created_at").eq("host_id",ownerId).order("created_at",{ascending:false}),
      ]);
      if(originalRows.error||gameRows.error)setOriginalWarning("Some original quizzes or sessions could not load. You can still open the saved-quiz library.");else setOriginalWarning("");
      setOriginals((originalRows.data??[]) as OriginalQuiz[]);
      setOriginalGames((gameRows.data??[]) as OriginalGame[]);
      if (error) throw error;
      const docs = data || [];
      setQ(docs.filter((r) => r.kind === "quiz").map((r) => r.data));
      const classes: Group[] = docs
        .filter((r) => r.kind === "class")
        .map((r) => r.data);
      setG(classes);
      pick(classes.find((c) => !c.archived)?.id || "");
      rule(docs.find((r) => r.kind === "settings")?.data.policy || "Highest");
      const sessions: Game[] = [];
      setLoaded(true);
      warn("");
      const pending=backups(ownerId);
      setDrafts(pending);
      if (create && !pending.length) edit(blank());
    } catch (e) {
      warn((e as Error).message||"Please try again.","error");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function run(fn: () => Promise<void>) {
    wait(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn((e as Error).message||"Please try again.","error");
    } finally {
      wait(false);
    }
  }
  async function store<T extends { id: string }>(kind: string, data: T) {
    const { error } = await db()
      .from("desk_docs")
      .upsert({ id: data.id, kind, data }, { onConflict: "owner,id" });
    if (error) throw error;
  }
  async function save(q: Quiz) {
    await store("quiz", q);
    setQ((prev) => [q, ...prev.filter((x) => x.id !== q.id)]);
  }
  function updateGroup(c: Group) {
    setG((prev) => [c, ...prev.filter((x) => x.id !== c.id)]);
    roster(undefined);
    pick(c.archived ? "" : c.id);
  }
  async function copyOriginal(id:string) {
    if(quizzes.some(q=>q.id===id))throw Error("A classroom copy already exists. Open its existing version.");
    const {data:old,error}=await db().from("quizzes")
      .select("id,title,questions(text,time_limit,position,options(text,position,is_correct))")
      .eq("owner",ownerId).eq("id",id).maybeSingle();
    if(error||!old)throw Error("Original quiz unavailable. Refresh before copying.");
    if(!old.questions?.length)throw Error("Add at least one question before copying.");
    const quiz:Quiz={...blank(),id:old.id,title:old.title,
      questions:[...old.questions].sort((a,b)=>a.position-b.position).map(q=>{
        const opts=[...q.options].sort((a,b)=>a.position-b.position),choices=opts.map(o=>option(o.text));
        return {...question(),text:q.text,seconds:q.time_limit,options:choices,key:choices.filter((_,i)=>opts[i].is_correct).map(o=>o.id)};
      })
    };
    // A deliberate copy only; never bulk import, auto-migrate, or overwrite a
    // concurrently-created copy. The original relational record is unchanged.
    const result=await db().from("desk_docs").insert({id:quiz.id,kind:"quiz",data:quiz});
    if(result.error)throw Error("Could not create copy. Refresh to check whether one already exists.");
    setQ(prev=>[quiz,...prev.filter(q=>q.id!==id)]);
    edit(quiz);
    warn("Classroom copy created. Original quiz remains available.");
  }
  const visibleOriginals=originals.filter(old=>!quizzes.some(q=>q.id===old.id&&!q.archived));
  const originalById=new Map(originals.map(q=>[q.id,q]));
  const archived = tab === "Archive";
  const aggregate = tab === "Gradebook" || tab === "Analytics";
  const scope = code
    ? "report:" + code
    : group?.name
      ? "class:" + group.id
      : aggregate || overview
        ? "aggregate"
        : "";
  const { games, error: gameError, loading, retry } = useGames(scope, revision, ownerId);
  const session = code ? games.find((g) => g.code === code) : undefined;
  // Default a rematch to the original active class; never silently select an unrelated class.
  useEffect(()=>{if(session){pick(groups.some(c=>!c.archived&&c.id===session.roster?.id)?session.roster.id:"");}},[session?.code,groups]);
  const stats = useMemo(() => {
    let total = 0,
      correct = 0;
    if (overview && scope === "aggregate")
      for (const g of games) {
        total += g.players.length * g.quiz.questions.filter(graded).length;
        for (const p of g.players)
          for (const answer of Object.values(p.answers))
            if (answer.correct) correct++;
      }
    return { total, correct };
  }, [games, overview, scope]);
  function changeTab(next: string, result?: string, push = true) {
    if (push && (tab !== next || result !== code))
      window.history.pushState(null, "", sectionUrl(next, result));
    go(next);
    view(result);
    roster(undefined);
    filter("");
    edit(undefined);
    restore(undefined);
    setDrafts(backups(ownerId));
    expand(false);
  }
  useEffect(() => {
    function back() {
      const params = new URLSearchParams(location.search);
      const result = params.get("report") || "";
      const next = sectionFor(params.get("tab"));
      changeTab(
        result && next !== "Archive" ? "History" : next,
        /^\d{7}$/.test(result) ? result : undefined,
        false,
      );
    }
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  if (editing)
    return (
      <main className="desk">
        <Editor
          key={editing.id}
          ownerId={ownerId}
          recovery={restored}
          initial={editing}
          library={quizzes}
          save={save}
          reviewShare={q=><Sharing quiz={q} groups={groups} initialMode="pending" buttonLabel="Submit for public review"/>}
          back={() => {
            restore(undefined);
            setDrafts(backups(ownerId));
            edit(undefined);
            window.history.replaceState(null, "", sectionUrl(tab, code));
          }}
        />
      </main>
    );
  function deleteResult(g: Summary | Game) {
    return (
      <DeleteAction
        kind="game"
        name={
          ("quiz" in g
            ? g.quiz.title + " · " + g.roster.name
            : g.title + " · " + g.className) +
          " · " +
          g.code
        }
        disabled={busy}
        impact={
          (g.phase === "finished" ? "" : "Ends this room for everyone. ") +
          "Deletes this session’s answers, scores and gradebook results. The quiz, class and earned rewards stay."
        }
        onDelete={async () => {
          await removeItem({ kind: "game", code: g.code, created: g.created });
          refresh((n) => n + 1);
          view(undefined);
          if (code) window.history.replaceState(null, "", sectionUrl(tab));
          warn("Game deleted.");
        }}
      />
    );
  }
  const chooser = (
    <label>
      Host for
      <select value={selected} onChange={(e) => pick(e.target.value)}>
        <option value="">Choose class</option>
        {groups
          .filter((c) => !c.archived)
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
      </select>
    </label>
  );
  return (
    <main className="desk stack cq-classroom-desk">
      {drafts.map((b,index)=><section ref={index===0?recoveryPanel:undefined} key={b.quiz.id} className="sheet stack" aria-label="Unsaved quiz">
        <strong>Unsaved in this tab · {b.quiz.title||"Untitled quiz"}</strong>
        <p>{b.quiz.questions.length} questions · {b.staged?.items.length||0} in preview. Restore as a copy to keep the saved version intact.</p>
        <div className="line">
          <button className="primary" onClick={()=>{
            restore(b);
            edit({...b.quiz,id:crypto.randomUUID(),title:(b.quiz.title||"Untitled quiz").replace(/ \(recovered\)$/,"")+" (recovered)"});
          }}>Restore copy</button>
          <button onClick={()=>{if(window.confirm("Discard these unsaved edits from this tab?")){checkpoint(ownerId,b.quiz,false);setDrafts(backups(ownerId))}}}>Discard draft</button>
        </div>
      </section>)}
      <section className="banner stack noPrint cq-classroom-banner">
        <div className="cq-classroom-heading">
          <div className="cq-classroom-identity">
            <small>{email}</small>
            <h1>My classroom</h1>
          </div>
          <button className="primary cq-classroom-create" onClick={() => edit(blank())}>
            ＋ Create quiz
          </button>
        </div>
        <div className="cq-classroom-links">
          <a href="/demo">Try demo →</a>
        </div>
        <details className="cq-classroom-overview" open={overview} onToggle={e=>expand(e.currentTarget.open)} hidden={!!code || !!group}>
          <summary>Classroom overview</summary>
        <div className="stats">
          {[
            [quizzes.filter((q) => !q.archived).length+visibleOriginals.length, "Quizzes"],
            [
              groups
                .filter((c) => !c.archived)
                .reduce((n, c) => n + c.students.length, 0),
              "Students",
            ],
            [loading || gameError ? "—" : games.length, "Completed games"],
            [
              stats.total ? Math.round(100*stats.correct/stats.total)+"%" : "—",
              "Class accuracy",
            ],
          ].map(([v, k]) => (
            <div key={k}>
              <b>{v}</b>
              <small>{k}</small>
            </div>
          ))}
        </div>
        </details>
      </section>
      <nav ref={sectionBar} aria-label="Classroom sections" className="class-sections noPrint">
        {sections.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => changeTab(t)}>
            {t}
          </button>
        ))}
      </nav>

      {loading && <p role="status">Loading results…</p>}
      {gameError && (
        <FeedbackNotice tone="error" message={gameError}>
          <button onClick={retry}>Retry</button>
          {code && <button onClick={() => changeTab(tab)}>Back to {tab}</button>}
        </FeedbackNotice>
      )}
      {msg && (
        <FeedbackNotice tone={notice.tone} message={msg} onDismiss={()=>warn("")}>
          {msg === "Quiz archived." && tab === "Quizzes" && (
            <button onClick={() => changeTab("Archive")}>View in Archive</button>
          )}
        </FeedbackNotice>
      )}
      {originalWarning&&(tab==="Quizzes"||tab==="History")&&<FeedbackNotice tone="warning" message={originalWarning}><Link href="/quizzes">Open saved-quiz library</Link></FeedbackNotice>}
      {tab === "Quizzes" && <div className="line"><Link href="/classroom/public">My Public Quizzes →</Link></div>}
      {tab === "Quizzes" && (
        <div className="quiz-toolbar cq-unified-toolbar">
          {chooser}
          <input
            aria-label="Search quizzes"
            placeholder="Search quizzes"
            title="Search by title, grade, subject or quarter"
            value={search}
            onChange={(e) => filter(e.target.value)}
          />
        </div>
      )}
      {archived && (
        <section className="stack">
          <h2>Archived quizzes</h2>
          {!quizzes.some((q) => q.archived) &&
            msg !== "Loading your classroom…" && (
              <p>
                No archived quizzes. Choose Archive on a quiz in Quizzes to move
                it here.
              </p>
            )}
        </section>
      )}
      {(tab === "Quizzes" || archived) && (
        <div className="tiles">
          {quizzes
            .filter(
              (q) =>
                !!q.archived === archived &&
                [q.title, q.grade, q.subject, q.quarter, originalById.get(q.id)?.title]
                  .join(" ")
                  .toLowerCase()
                  .includes(search.toLowerCase()),
            )
            .map((q) => (
              <article className="sheet stack" key={q.id}>
                <small>
                  {[q.subject, q.grade, q.quarter]
                    .filter(Boolean)
                    .join(" · ") || "Quiz"}{" "}
                  · {q.questions.length} questions
                </small>
                <h2>{q.title || "Untitled draft"}</h2>
                {originalById.has(q.id)&&<div className="cq-original-version"><small>Classroom copy · original saved separately</small><Link href={"/quizzes/"+q.id}>Original: {originalById.get(q.id)?.title} →</Link></div>}
                <div className="line">
                  {!archived && (
                    <>
                      <button onClick={() => edit(q)}>Edit</button>
                      <Sharing quiz={q} groups={groups} />
                      <button
                        onClick={() =>
                          run(() =>
                            save({
                              ...q,
                              id: crypto.randomUUID(),
                              title: q.title + " copy",
                            }),
                          )
                        }
                      >
                        Duplicate
                      </button>
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => run(() => launch(q, selected))}
                      >
                        Host →
                      </button>
                    </>
                  )}
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await save({ ...q, archived: !archived });
                        if (!archived) warn("Quiz archived.");
                      })
                    }
                  >
                    {archived ? "Restore" : "Archive"}
                  </button>
                  <DeleteAction
                    kind="quiz"
                    name={q.title || "Untitled draft"}
                    disabled={busy}
                    impact="Deletes all its questions. Saved game results and classic originals stay available."
                    onDelete={async () => {
                      await removeItem({ kind: "quiz", id: q.id, expected: q });
                      setQ((prev) => prev.filter((x) => x.id !== q.id));
                      warn("Quiz deleted.");
                    }}
                  />
                </div>
              </article>
            ))}
          {!archived&&visibleOriginals.filter(q=>q.title.toLowerCase().includes(search.toLowerCase())).map(q=>
            <article key={"original-"+q.id} className="sheet stack cq-original-quiz">
              <small>Original saved quiz · {q.questions?.[0]?.count??0} questions</small>
              <h2>{q.title}</h2>
              <div className="line">
                <Link className="cq-quiz-link" href={"/quizzes/"+q.id}>Edit</Link>
                <Link className="cq-quiz-link cq-primary-link" href={"/quizzes/"+q.id+"/host"}>Host →</Link>
                {!quizzes.some(copy=>copy.id===q.id)&&<button disabled={busy||!(q.questions?.[0]?.count)} onClick={()=>run(()=>copyOriginal(q.id))}>Copy to classroom editor</button>}
                <DeleteQuizButton compact quizId={q.id} title={q.title} disabled={busy} after={()=>{setOriginals(prev=>prev.filter(x=>x.id!==q.id));setOriginalGames(prev=>prev.filter(x=>x.quiz_id!==q.id));warn("Original quiz deleted.");}}/>
              </div>
            </article>)}
        </div>
      )}
      {tab === "Quizzes" && loaded && !quizzes.length && !originals.length && (
        <section className="sheet stack">
          <h2>Start your first classroom game</h2>
          <p>
            Add a roster in Classes, then create your first quiz. Host a new session for each section or retake.
          </p>
        </section>
      )}
      {tab === "Classes" && (
        <div className="line">
          <button
            className="primary"
            onClick={() =>
              roster({ name: "", id: crypto.randomUUID(), students: [] })
            }
          >
            ＋ New class
          </button>
        </div>
      )}
      {group && (
        <Roster
          key={group.id}
          group={group}
          games={games}
          close={() => roster(undefined)}
          save={(c) => {
            updateGroup(c);
            roster(c);
          }}
        />
      )}
      {archived && groups.some((c) => c.archived) && <h2>Archived classes</h2>}
      {(tab === "Classes" || archived) &&
        groups
          .filter((c) => !!c.archived === archived)
          .map((c) => (
            <div className="sheet cq-class-card" key={c.id}>
              <div className="cq-class-card-head">
                <div><h2>{c.name}</h2><p>{c.students.length} students</p></div>
                {!archived && <Link className="cq-student-links-cta" href={"/classroom/classes/"+encodeURIComponent(c.id)+"?tab=links"}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2"/></svg>
                  <span>Student Links</span><span aria-hidden="true">→</span>
                </Link>}
              </div>
              <div className="line cq-class-card-actions">
              <button
                onClick={() => {
                  roster(c);
                  window.scrollTo(0, 0);
                }}
              >
                Students & PINs
              </button>
              <button
                onClick={() => {
                  pick(c.id);
                  changeTab("Gradebook");
                  roster(undefined);
                }}
              >
                Grades
              </button>
              <button
                onClick={() =>
                  run(async () => {
                    const next = { ...c, archived: !archived };
                    const { error } = await db()
                      .from("desk_docs")
                      .update({ data: next })
                      .eq("id", c.id)
                      .eq("kind", "class")
                      .select("id")
                      .single();
                    if (error)
                      throw Error(
                        "Class changed or unavailable. Refresh before archiving or restoring.",
                      );
                    updateGroup(next);
                  })
                }
              >
                {archived ? "Restore" : "Archive"}
              </button>
              <DeleteAction
                kind="class"
                name={c.name}
                disabled={busy}
                impact={`Deletes the roster (${c.students.length} students), PINs and hero profiles. Students lose room access. Saved game results stay available.`}
                onDelete={async () => {
                  await removeItem({ kind: "class", id: c.id, expected: c });
                  setG((prev) => prev.filter((x) => x.id !== c.id));
                  if (group?.id === c.id) roster(undefined);
                  if (selected === c.id) pick("");
                  warn("Class deleted.");
                }}
              />
              </div>
            </div>
          ))}
      {loaded && !loading && !gameError && tab === "Analytics" && (
        <Insights
          games={games}
          onClass={pick}
          groups={groups}
          initial={selected}
          edit={(q, classId) => {
            pick(
              groups.some((g) => g.id === classId && !g.archived)
                ? classId
                : "",
            );
            changeTab("Quizzes");
            edit(q);
            window.scrollTo(0, 0);
          }}
        />
      )}
      {loaded && !loading && !gameError && tab === "Gradebook" && (
        <Book
          groups={groups}
          all={games}
          onClass={pick}
          defaultGroup={selected}
          policy={policy}
          change={(policy) =>
            run(async () => {
              await store("settings", { id: settings, policy });
              rule(policy);
            })
          }
        />
      )}
      {(tab === "History" || archived) && (
        <div hidden={!!code}>
          <History
            key={tab}
            archived={archived}
            revision={revision}
            busy={busy}
            remove={deleteResult}
            choose={() => changeTab("Quizzes")}
            open={(id) => {
              changeTab(tab, id);
              window.scrollTo(0, 0);
            }}
            archive={(g) =>
              run(async () => {
                const { error } = await db()
                  .from("desk_games")
                  .update({ archived: !archived }).eq("owner",ownerId)
                  .eq("code", g.code)
                  .eq("created", g.created)
                  .eq("archived", archived)
                  .select("code")
                  .single();
                if (error) throw error;
                refresh((n) => n + 1);
                warn(archived ? "Game restored." : "Game archived.");
              })
            }
          />
        </div>
      )}
      {tab==="History"&&!code&&!!originalGames.length&&<section className="stack cq-original-history"><h2>Existing game sessions</h2>{originalGames.map(g=>{const name=(originalById.get(g.quiz_id)?.title??"Quiz")+" · "+g.join_code;return <article key={g.id} className="sheet line"><Link className="grow" href={"/games/"+g.id}>{name} · {g.status} · {new Date(g.created_at).toLocaleDateString()}</Link><DeleteClassicGame id={g.id} name={name} after={()=>setOriginalGames(prev=>prev.filter(x=>x.id!==g.id))}/></article>})}</section>}
      {session && (
        <>
          <div className="quiz-toolbar report-toolbar noPrint">
            <button onClick={() => changeTab(tab)}>
              ← {archived ? "Archive" : "History"}
            </button>
            {chooser}
            <button
              disabled={busy||!selected}
              onClick={() =>
                run(async () => {
                  const quiz = quizzes.find((q) => q.id === session.quiz.id&&!q.archived);
                  if (!quiz) throw Error("Original quiz is unavailable.");
                  if(!groups.some(c=>c.id===selected&&!c.archived))throw Error("Choose an active class before the rematch.");
                  await launch(quiz, selected);
                })
              }
            >
              Rematch · Play latest version
            </button>
          </div>
          <div className="line noPrint">{deleteResult(session)}</div>
          <QuizProgress ownerId={ownerId} key={"compare-" + session.code} game={session} />
          <FollowUp
            key={session.code}
            game={session}
            create={(draft) => {
              edit(draft);
              window.scrollTo(0, 0);
            }}
          />
          <Report g={session} />
        </>
      )}
    </main>
  );
}

"use client";
import type {ReactNode} from "react";
import {StudyGuideEditor} from "./StudyGuideEditor";
import {studyGuideIssue} from "@/lib/studyGuide";
import { readDraft, writeDraft, type Draft } from "./recovery";
import { DeleteAction } from "@/components/DeleteAction";
import {LearningGame,GameSettings} from "./LearningGames";
import type {SoundName} from "@/lib/sounds";
import {WordGrid,WordSettings} from "./WordSearch";
import Smart from "./Smart";
import {checkpoint,type Backup,type Staged} from "./creatorRecovery";
import QuestionGuide from "./QuestionGuide";
import { preparePicture, pictureError } from "./pictureUpload";
import { useEffect, useRef, useState } from "react";
import {
  db,
  describe,
  graded,
  issue,
  kinds,
  option,
  prepare,
  question,
  signImages,
  type Kind,
  type Question,
  type Quiz,
} from "./model";
export function Picture({
  src,
  point,
  mark,
}: {
  src: string;
  point?: string[];
  mark?: (v: string[]) => void;
}) {
  const [big, expand] = useState(false);
  return (
    <div className={big ? "zoomed" : ""}>
      <div
        className="target"
        role={mark?"button":undefined}
        tabIndex={mark?0:undefined}
        aria-label={mark?"Select a location on the picture. Arrow keys move the marker.":undefined}
        onKeyDown={e=>{
          if(!mark)return;
          const move:Record<string,[number,number]>={ArrowLeft:[-5,0],ArrowRight:[5,0],ArrowUp:[0,-5],ArrowDown:[0,5],Enter:[0,0]," ":[0,0]};
          const delta=move[e.key];if(!delta)return;
          e.preventDefault();
          const x=point?.length===2?Number(point[0]):50,y=point?.length===2?Number(point[1]):50;
          mark([Math.min(100,Math.max(0,x+delta[0])).toFixed(2),Math.min(100,Math.max(0,y+delta[1])).toFixed(2)]);
        }}
        onClick={(e) => {
          if (!mark) return expand(!big);
          const r = e.currentTarget.getBoundingClientRect();
          mark([
            (((e.clientX - r.left) / r.width) * 100).toFixed(2),
            (((e.clientY - r.top) / r.height) * 100).toFixed(2),
          ]);
        }}
      >
        <img src={src} alt="Question illustration" />
        {point?.length === 2 && (
          <i style={{ left: point[0] + "%", top: point[1] + "%" }} />
        )}
      </div>
      <button type="button" onClick={() => expand(!big)}>
        {big ? "Close" : "Expand"}
      </button>
    </div>
  );
}
type Transfer = { message: string; cancel?: () => void };
function Upload({ uploading, path, change, label }: {
  uploading: (busy: Transfer|null) => void;
  path?: string;
  change: (v?: string) => void;
  label: string;
}) {
  const [url,set]=useState(""),[err,error]=useState(""),[crop,toggle]=useState(false),[retryFile,setRetry]=useState<File>();
  const active=useRef(false);
  const preview=useRef<{path:string;url:string}|null>(null);
  useEffect(()=>()=>{if(preview.current) URL.revokeObjectURL(preview.current.url);},[]);
  useEffect(() => {
    let live=true;set("");
    if(preview.current&&preview.current.path===path){set(preview.current.url);return;}
    if(preview.current){URL.revokeObjectURL(preview.current.url);preview.current=null;}
    if(path) db().storage.from("quiz-media").createSignedUrl(path,3600).then(({data})=>{if(live)set(data?.signedUrl||"");});
    return ()=>{live=false;};
  },[path]);
  async function load(file?:File) {
    if(!file || active.current) return;
    active.current=true;error("");setRetry(undefined);
    const controller=new AbortController();
    uploading({message:"Preparing and compressing picture…",cancel:()=>controller.abort()});
    try {
      const prepared=await preparePicture(file,crop,controller.signal);
      if(controller.signal.aborted) throw Error("Upload cancelled. Your draft is unchanged.");
      const {data:{user}}=await db().auth.getUser();
      if(!user)throw Error("Sign in again before uploading a picture.");
      if(controller.signal.aborted) throw Error("Upload cancelled. Your draft is unchanged.");
      uploading({message:`Uploading optimized picture (${Math.ceil(prepared.blob.size/1000)} KB)…`});
      const key=user.id+"/"+crypto.randomUUID()+"."+prepared.extension;
      const result=await db().storage.from("quiz-media").upload(key,prepared.blob,{contentType:prepared.blob.type,upsert:false});
      if(result.error)throw result.error;
      // Preview only after successful storage upload; keep the original on failure.
      if(preview.current) URL.revokeObjectURL(preview.current.url);
      preview.current={path:key,url:URL.createObjectURL(prepared.blob)};
      set(preview.current.url);change(key);error("Picture uploaded.");
    } catch(e) {
      error(pictureError(e));
      if(!controller.signal.aborted && file.size<=20_000_000) setRetry(file);
    } finally {active.current=false;uploading(null);}
  }
  return <div className="upload" role="group" aria-label={label} tabIndex={0}
    onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void load(e.dataTransfer.files[0]);}}
    onPaste={e=>{const file=e.clipboardData.files[0];if(file){e.preventDefault();void load(file);}}}>
    {url&&<img src={url} alt="Attachment" onError={()=>{set("");error("Picture is saved, but its preview could not load. Reopen the editor to retry the preview.");}}/>}
    <label>＋ {path?"Replace":"Picture"}<input hidden type="file" aria-label={label} accept="image/jpeg,image/png,image/webp,.heic,.heif" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";void load(file);}}/></label>
    <label><input type="checkbox" checked={crop} onChange={()=>toggle(!crop)}/> Square crop</label>
    {path&&<button type="button" onClick={()=>{change();error("");setRetry(undefined);}}>Remove</button>}
    {retryFile&&<button type="button" onClick={()=>void load(retryFile)}>Retry picture</button>}
    {err&&<small role="status">{err}</small>}
  </div>;
}
export function Response({
  q,
  send,
  locked = false,
  draft,play,left,headerGuide=false,
}: {
  play?:(sound:SoundName)=>void;left?:number;
  draft?: Draft;
  headerGuide?: boolean;
  q: Question;
  send: (v: string[]) => void;
  locked?: boolean;
}) {
  const [v, change] = useState<string[]>(() =>
    draft ? readDraft(draft, q) : [],
  );
  const [saved, markSaved] = useState(v.some(Boolean));
  function set(values: string[]) {
    change(values);
    if (draft) markSaved(writeDraft(draft, values));
  }
  const puzzle = q.kind === "Puzzle",
    match = q.kind === "Matching",
    multi = q.kind === "Multiple select";
  const autoSent=useRef(false);
  useEffect(()=>{
    if(q.kind==="Speed Hunt"&&left!==undefined&&left>0&&left<=1800&&!locked&&v.length&&!autoSent.current){
      autoSent.current=true;send([...v].sort());
    }
  },[q.kind,left,locked,v,send]);
  const valid = q.kind==="Memory Match"?v.length*2===q.bank?.length:
    q.kind==="Mystery Word"||q.kind==="Word Scramble"?v[0]?.length===q.wordLength:
    q.kind==="Word search"?v.length===q.grid?.count:
    match || puzzle
      ? v.filter(Boolean).length === q.options.length
      : !!v[0]?.trim();
  return (
    <fieldset disabled={locked} className="stack question-response">
      {!headerGuide&&<div className="qguide-anchor-row qguide-label"><strong>{q.kind}</strong><QuestionGuide key={q.kind} kind={q.kind} timed={!!draft}/></div>}
      <h2>{q.text}</h2>
      {q.image && (
        <Picture
          src={q.image}
          point={q.kind==="Pin image"?v:undefined}
          mark={q.kind === "Pin image" && !locked ? set : undefined}
        />
      )}
      {["Type answer", "Word cloud"].includes(q.kind) && (
        <label className="question-text-input">Your {q.kind==="Word cloud"?"word or phrase":"answer"}
          <input maxLength={120} placeholder="Your answer" value={v[0]||""} onChange={e=>set([e.target.value])}/>
          <small>{(v[0]||"").length}/120 characters</small>
        </label>
      )}

      {["Memory Match","Mystery Word","Word Scramble"].includes(q.kind)&&<LearningGame q={q} value={v} set={set} play={play}/>}
      {q.kind==="Speed Hunt"&&<small>Submit as many as you can. {left!==undefined&&"Your selection auto-submits with about 2 seconds left."}</small>}
      {["Word search","Speed Hunt"].includes(q.kind)&&q.grid&&<WordGrid speed={q.kind==="Speed Hunt"} board={q.grid} selected={v} change={next=>{set(next);if(next.length>v.length)play?.("tick")}} hint={q.wordHint} locked={locked}/>}
      {puzzle&&<div className="question-progress">
        <div className="question-action-row"><strong>Sequence · {v.length}/{q.options.length}</strong><button type="button" onClick={()=>set([])} disabled={!v.length}>Restart</button></div>
        <div className="question-sequence" aria-live="polite">{v.length?v.map((id,index)=><span key={id}>{index+1}. {q.options.find(o=>o.id===id)?.text||"Picture"}</span>):"Tap the first item."}</div>
      </div>}
      {multi&&<small className="question-progress" role="status">{v.length} selected</small>}
      {match&&<small className="question-progress" role="status">{v.filter(Boolean).length}/{q.options.length} matched</small>}
      {q.kind==="Pin image"&&<small className="question-progress" role="status">{v.length===2?"Location selected. Adjust if needed.":"No location selected yet."} Keyboard: arrow keys move the marker.</small>}
      {q.options.length>0&&<div className="choices question-choices" data-kind={q.kind} role="group" aria-label="Answer choices">
        {q.options.map((o, i) =>
          match ? (
            <label key={o.id}>
              {o.image && <img src={o.image} alt="Match" />}
              {o.text}
              <select
                aria-label={"Match "+(o.text||"choice "+(i+1))}
                value={v[i] || ""}
                onChange={(e) => {
                  const next = [...v];
                  next[i] = e.target.value;
                  set(next);
                }}
              >
                <option value="">Choose a pair</option>
                {q.bank?.map((s) => (
                  <option key={s} disabled={v.includes(s) && s !== v[i]}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <button
              key={o.id}
              type="button"
              className={"question-choice"+(o.image?" has-image":"")}
              aria-pressed={v.includes(o.id)}
              onClick={() =>
                set(
                  multi || puzzle
                    ? v.includes(o.id)
                      ? v.filter((t) => t !== o.id)
                      : [...v, o.id]
                    : [o.id],
                )
              }
            >
              {o.image && <img src={o.image} alt={"Option " + (i + 1)} />}
              {v.includes(o.id)&&<span className="question-number" aria-hidden="true">{puzzle?v.indexOf(o.id)+1:"✓"}</span>}
              <span>{o.text}</span>
            </button>
          ),
        )}
      </div>}
      {draft && v.some(Boolean) && (
        <small role="status">
          {saved
            ? "Draft saved in this tab · Not submitted"
            : "Draft unavailable after refresh · Not submitted"}
        </small>
      )}
      <button
        className="primary question-submit"
        type="button"
        disabled={!valid || locked}
        onClick={() => send(["Word search","Memory Match","Speed Hunt"].includes(q.kind)?[...v].sort():v)}
      >
        Submit answer
      </button>
    </fieldset>
  );
}
export function Editor({
  ownerId,recovery,reviewShare,
  library,
  initial,
  save,
  back,
}: {
  library: Quiz[];
  reviewShare?: (quiz:Quiz)=>ReactNode;
  ownerId?: string;
  recovery?: Backup;
  initial: Quiz;
  save: (q: Quiz) => Promise<void>;
  back: () => void;
}) {
  const [smart, openSmart] = useState(!!recovery?.staged);
  const [panel,setPanel]=useState<"details"|"questions"|"study"|"review">("questions");
  const staged=useRef<Staged|undefined>(recovery?.staged);
  const [backupFailed,failed]=useState(false);
  const recovered=useRef(recovery);
  function backup(dirty:boolean){
    if(!ownerId)return;
    const ok=checkpoint(ownerId,current.current,dirty,staged.current);
    failed(!ok);
    if(ok&&recovered.current){
      checkpoint(ownerId,recovered.current.quiz,false);
      recovered.current=undefined;
    }
  }
  const [transferring, uploading] = useState<Transfer|null>(null);
  const [quiz, set] = useState(initial),
    [i, select] = useState(0),
    [msg, status] = useState(""),
    [preview, show] = useState<Question>(),
    [seen, reveal] = useState(false),
    [src, image] = useState("");
  const current = useRef(quiz),
    queue = useRef(Promise.resolve()),
    drag = useRef(0),
    saved = useRef(initial),
    timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const q = quiz.questions[i];
  function edit(p: Partial<Quiz>) {
    current.current = { ...current.current, ...p };
    backup(true);
    set(current.current);
    status("Unsaved changes");
  }
  function update(p: Partial<Question>, idx = i) {
    edit({
      questions: current.current.questions.map((old, j) =>
        j === idx ? { ...old, ...p } : old,
      ),
    });
  }
  function persist(doc: Quiz) {
    status("Saving…");
    queue.current = queue.current.catch(() => {}).then(() => save(doc));
    return queue.current
      .then(() => {
        saved.current=doc;
        if (current.current === doc) {backup(false);status("Saved");}
      })
      .catch((e) => {
        status(e.message);
        throw e;
      });
  }
  useEffect(() => {
    if (quiz === saved.current) return;
    const timer = setTimeout(() => void persist(quiz).catch(() => {}), 900);
    timerRef.current = timer;
    return () => clearTimeout(timer);
  }, [quiz]);
  useEffect(() => {
    let live = true;
    image("");
    if (q.image && q.kind === "Pin image")
      db()
        .storage.from("quiz-media")
        .createSignedUrl(q.image, 3600)
        .then(({ data }) => {
          if (live) image(data?.signedUrl || "");
        });
    return () => {
      live = false;
    };
  }, [q.image, q.kind]);
  function move(from: number, to: number) {
    const questions = quiz.questions.slice();
    questions.splice(to, 0, ...questions.splice(from, 1));
    edit({ questions });
    select(to);
  }
  function add(next: Question) {
    edit({ questions: [...quiz.questions, next] });
    select(quiz.questions.length);
  }
  const multi = q.kind === "Multiple select";
  const guideIssue=studyGuideIssue(quiz.studyGuide,quiz.questions);
  const reviewIssue=!quiz.title.trim()?"Name your quiz.":quiz.questions.map((q,n)=>issue(q)?"Question "+(n+1)+" · "+issue(q):"").find(Boolean)||guideIssue;
  const savedForReview=quiz===saved.current;
  return (
    <>
    <div className="stack" inert={!!transferring} aria-busy={!!transferring}>
      <div className="line">
        <button
          onClick={() =>
            void (clearTimeout(timerRef.current),persist(quiz))
              .then(()=>{if(current.current===quiz)back()})
              .catch(() => {})
          }
        >
          ← Save & close
        </button>
        <span role="status">{msg}</span>
        {backupFailed&&<p role="alert">Tab backup unavailable. Save before refreshing.</p>}
        {panel==="questions"&&<button
          className="primary"
          onClick={() => {
            if (issue(q)) return status(issue(q));
            reveal(false);
            signImages(quiz)
              .then((copy) => show(prepare(copy.questions[i], quiz.mix)))
              .catch((e) => status(e.message));
          }}
        >
          Student preview
        </button>}
        {panel==="questions"&&<button aria-expanded={smart} onClick={() => openSmart(!smart)}>
          ✦ Smart quiz creator
        </button>}
      </div>
      <nav className="cq-editor-tabs" aria-label="Quiz editor sections">{([["details","Details"],["questions","Questions · "+quiz.questions.length],["study","Study Guide"],["review","Review"]] as const).map(([k,label])=><button type="button" key={k} aria-pressed={panel===k} onClick={()=>setPanel(k)}>{label}</button>)}</nav>
      {(panel==="details"||panel==="questions")&&<section className="sheet stack">
        <input
          className="titleField"
          placeholder="Name your quiz"
          value={quiz.title}
          onChange={(e) => edit({ title: e.target.value })}
        />
        <div className="line">
          {(["subject", "grade", "quarter"] as const).map((k) => (
            <label key={k}>
              {k}
              <input
                value={quiz[k]}
                onChange={(e) => edit({ [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <div className="line">
          {(["speed", "bonus", "mix", "shuffle"] as const).map((k, n) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={quiz[k]}
                onChange={() => edit({ [k]: !quiz[k] })}
              />{" "}
              {
                [
                  "Speed points",
                  "Streak bonus",
                  "Shuffle answers",
                  "Shuffle questions",
                ][n]
              }
            </label>
          ))}
        </div>
      </section>}
      {panel==="study"&&<StudyGuideEditor title={quiz.title} guide={quiz.studyGuide} questions={quiz.questions} onChange={g=>edit({studyGuide:g})} busy={!!transferring} onReview={()=>{clearTimeout(timerRef.current);void persist(current.current).then(()=>setPanel("review")).catch(()=>{});}}/>}
      {panel==="review"&&<section className="sheet stack cq-study-review-summary"><h2>Review your quiz</h2><h3>{quiz.title||"Untitled quiz"}</h3><p>{quiz.questions.length} questions · {quiz.studyGuide?"Study Guide included":"No Study Guide"}</p>{quiz.studyGuide&&<p className="study-guide-note">The exact saved Study Guide will be submitted with the questions. A reviewer checks both before public publication.</p>}{reviewIssue&&<p role="alert">{reviewIssue}</p>}{!savedForReview&&<button type="button" onClick={()=>{clearTimeout(timerRef.current);void persist(current.current).catch(()=>{});}}>Save draft before sharing</button>}{savedForReview&&!reviewIssue&&reviewShare?.(quiz)}<p>Public submissions remain pending until approved. Private sharing stays separate.</p><button onClick={()=>setPanel("study")}>Back to Study Guide</button></section>}
      {panel==="questions"&&<><div hidden={!smart}>
        <Smart
          restored={recovery?.staged}
          onStage={value=>{
            if(!value&&!staged.current)return;
            staged.current=value;
            backup(current.current!==saved.current||!!recovered.current);
          }}
          active={smart}
          library={library}
          existing={quiz.questions}
          grade={quiz.grade}
          append={(items, grade) => {
            const first = quiz.questions[0];
            const empty =
              quiz.questions.length === 1 &&
              !first.text &&
              !first.note &&
              !first.key.length &&
              !first.image &&
              !first.options.some((o) => o.text || o.image || o.match);
            const base = empty ? [] : quiz.questions;
            edit({
              questions: [...base, ...items],
              grade: grade || quiz.grade,
            });
            select(base.length);
          }}
        />
      </div>
      <div className="studio">
        <aside className="question-index" aria-label="Quiz questions">
          <div className="question-index-list">
            {quiz.questions.map((item, n) => (
              <button
                key={n}
                type="button"
                className="question-index-card"
                draggable
                onDragStart={() => (drag.current = n)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => move(drag.current, n)}
                aria-pressed={i === n}
                onClick={() => select(n)}
              >
                <span className="question-index-kind">
                  {n + 1}. {item.kind}
                  {issue(item) && <span className="question-index-issue" aria-label="Needs attention"> •</span>}
                </span>
                <small className="question-index-text">{item.text || "Untitled question"}</small>
              </button>
            ))}
          </div>
          <button type="button" className="primary question-index-add" onClick={() => add(question())}>
            ＋ Question
          </button>
        </aside>
        <section className="sheet stack" key={i}>
          <div className="line">
            <label>
              <span className="qguide-anchor-row qguide-label">Question type <QuestionGuide key={q.kind} kind={q.kind} teacher/></span>
              <select aria-label="Question type"
                value={q.kind}
                onChange={(e) => {
                  if (
                    q.options.some((o) => o.text || o.image) ||
                    q.key.length
                  ) {
                    if (!confirm("Replace the current choices and key?"))
                      return;
                  }
                  const next = question(e.target.value as Kind);
                  update({kind:next.kind,options:next.options,key:[],grid:undefined,wordLength:undefined,bank:undefined,distractors:undefined,wordHint:undefined,difficulty:["Word search","Speed Hunt"].includes(next.kind)?"Medium":q.difficulty==="Expert"?"":q.difficulty});
                }}
              >
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Difficulty
              <select
                value={q.difficulty || ""}
                onChange={(e) => update({ difficulty: e.target.value })}
              >
                <option value="">Standard</option>
                <option>Easy</option>
                <option>Medium</option>
                <option>Hard</option>
                {["Word search","Speed Hunt"].includes(q.kind)&&<option>Expert</option>}
              </select>
            </label>
            <label>
              Seconds
              <input
                type="number"
                min={5}
                max={120}
                value={q.seconds}
                onChange={(e) => update({ seconds: +e.target.value })}
              />
            </label>
            {graded(q) && (
              <label>
                Points
                <select
                  value={q.points}
                  onChange={(e) => update({ points: +e.target.value })}
                >
                  <option value={1000}>Standard</option>
                  <option value={2000}>Double</option>
                </select>
              </label>
            )}
          </div>
          <textarea
            placeholder="Ask your question…"
            value={q.text}
            onChange={(e) => update({ text: e.target.value })}
          />
          <p>
            Drop, paste or upload a picture. Choose square crop before
            uploading.
          </p>
          <Upload
            uploading={uploading}
            label="Question picture"
            path={q.image}
            change={(v) =>
              update({
                image: v,
                ...(q.kind === "Pin image" ? { key: [] } : {}),
              })
            }
          />
          {src && (
            <Picture src={src} point={q.key} mark={(key) => update({ key })} />
          )}
          {["Memory Match","Word Scramble","Mystery Word"].includes(q.kind)&&<GameSettings q={q} update={update}/>}
          {["Speed Hunt","Word search"].includes(q.kind)&&<WordSettings q={q} update={update}/>}
          {q.kind === "Type answer" && (
            <input
              placeholder="Accepted answers separated by |"
              value={q.key.join("|")}
              onChange={(e) => update({ key: e.target.value.split("|") })}
            />
          )}
          {q.kind === "Puzzle" && (
            <p>
              Enter items in the correct sequence. Students receive shuffled
              items.
            </p>
          )}
          {q.options.map((o, n) => {
            const patch = (values: Partial<typeof o>) =>
              update({
                options: current.current.questions[i].options.map((x) =>
                  x.id === o.id ? { ...x, ...values } : x,
                ),
              });
            return (
              <div className="option stack" key={o.id}>
                <div className="line">
                  {graded(q) && !["Puzzle", "Matching"].includes(q.kind) && (
                    <label>
                      <input
                        type={multi ? "checkbox" : "radio"}
                        checked={q.key.includes(o.id)}
                        onChange={() =>
                          update({
                            key: multi
                              ? q.key.includes(o.id)
                                ? q.key.filter((k) => k !== o.id)
                                : [...q.key, o.id]
                              : [o.id],
                          })
                        }
                      />{" "}
                      Correct
                    </label>
                  )}
                  <input
                    disabled={q.kind === "True / false"}
                    placeholder={"Choice " + (n + 1)}
                    value={o.text}
                    onChange={(e) => patch({ text: e.target.value })}
                  />
                  {q.kind === "Matching" && (
                    <input
                      placeholder="Pair"
                      value={o.match}
                      onChange={(e) => patch({ match: e.target.value })}
                    />
                  )}
                  {q.options.length > 2 && (
                    <button
                      onClick={() =>
                        update({
                          options: q.options.filter((x) => x !== o),
                          key: q.key.filter((k) => k !== o.id),
                        })
                      }
                    >
                      Remove
                    </button>
                  )}
                </div>
                <Upload
                  uploading={uploading}
                  label={"Choice "+(n+1)+" picture"}
                  path={o.image}
                  change={(image) => patch({ image })}
                />
              </div>
            );
          })}
          {!!q.options.length &&
            q.kind !== "True / false" &&
            q.options.length < 6 && (
              <button
                onClick={() => update({ options: [...q.options, option()] })}
              >
                ＋ Add choice
              </button>
            )}
          <textarea
            placeholder="Explanation after reveal"
            value={q.note}
            onChange={(e) => update({ note: e.target.value })}
          />
          <p>{issue(q) || "✓ Ready to play"}</p>
          <div className="line">
            <button disabled={!i} onClick={() => move(i, i - 1)}>
              ↑
            </button>
            <button
              disabled={i === quiz.questions.length - 1}
              onClick={() => move(i, i + 1)}
            >
              ↓
            </button>
            <button onClick={() => add(structuredClone(q))}>Duplicate</button>
            <DeleteAction
              kind="question"
              name={q.text || "Question " + (i + 1)}
              impact="Removes this question and its answers from the quiz. Changes are saved automatically."
              disabled={quiz.questions.length === 1}
              onDelete={async () => {
                const doc = {
                  ...quiz,
                  questions: quiz.questions.filter((_, n) => n !== i),
                };
                clearTimeout(timerRef.current);
                await persist(doc);
                saved.current = current.current = doc;
                backup(false);
                set(doc);
                status("Saved");
                select(Math.max(0, i - 1));
              }}
            />
          </div>
        </section>
      </div></>}
      {preview && (
        <div className="overlay question-preview-overlay">
          <section className="sheet stack question-preview-shell">
            <button type="button" className="question-preview-close" onClick={() => show(undefined)}>Close preview</button>
            <Response q={preview} send={() => reveal(true)} />
            {seen && (
              <p>
                Key · {describe(preview, preview.key) || "Ungraded"}{" "}
                {preview.note}
              </p>
            )}
          </section>
        </div>
      )}
    </div>
    {transferring&&<div className="overlay" role="dialog" aria-modal="true" aria-label="Picture upload">
      <section className="sheet stack"><p role="status">{transferring.message}</p>
        {transferring.cancel?<button type="button" autoFocus onClick={()=>{transferring.cancel?.();uploading({message:"Cancelling picture preparation…"});}}>Cancel preparation</button>:<p>Finishing safely. Please wait.</p>}
      </section>
    </div>}
    </>
  );
}

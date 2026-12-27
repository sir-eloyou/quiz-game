"use client";
import { readDraft, writeDraft, type Draft } from "./recovery";
import { DeleteAction } from "@/components/DeleteAction";
import Smart from "./Smart";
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
  draft,
}: {
  draft?: Draft;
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
  const valid =
    match || puzzle
      ? v.filter(Boolean).length === q.options.length
      : !!v[0]?.trim();
  return (
    <fieldset disabled={locked} className="stack">
      <h2>{q.text}</h2>
      {q.image && (
        <Picture
          src={q.image}
          point={v}
          mark={q.kind === "Pin image" && !locked ? set : undefined}
        />
      )}
      {["Type answer", "Word cloud"].includes(q.kind) && (
        <input
          maxLength={120}
          placeholder="Your answer"
          value={v[0] || ""}
          onChange={(e) => set([e.target.value])}
        />
      )}
      {puzzle && (
        <p>
          Tap in order · {describe(q, v)}{" "}
          <button onClick={() => set([])}>Restart</button>
        </p>
      )}
      {multi && <p>Select all correct answers.</p>}
      {q.kind === "Pin image" && <p>Tap the target on the picture.</p>}
      <div className="choices">
        {q.options.map((o, i) =>
          match ? (
            <label key={o.id}>
              {o.image && <img src={o.image} alt="Match" />}
              {o.text}
              <select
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
              {v.includes(o.id)
                ? (puzzle ? v.indexOf(o.id) + 1 : "✓") + " "
                : ""}
              {o.text}
            </button>
          ),
        )}
      </div>
      {draft && v.some(Boolean) && (
        <small role="status">
          {saved
            ? "Draft saved in this tab · Not submitted"
            : "Draft unavailable after refresh · Not submitted"}
        </small>
      )}
      <button
        className="primary"
        disabled={!valid || locked}
        onClick={() => send(v)}
      >
        Submit answer
      </button>
    </fieldset>
  );
}
export function Editor({
  library,
  initial,
  save,
  back,
}: {
  library: Quiz[];
  initial: Quiz;
  save: (q: Quiz) => Promise<void>;
  back: () => void;
}) {
  const [smart, openSmart] = useState(false);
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
        if (current.current === doc) status("Saved");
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
  return (
    <>
    <div className="stack" inert={!!transferring} aria-busy={!!transferring}>
      <div className="line">
        <button
          onClick={() =>
            void persist(quiz)
              .then(back)
              .catch(() => {})
          }
        >
          ← Save & close
        </button>
        <span role="status">{msg}</span>
        <button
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
        </button>
        <button aria-expanded={smart} onClick={() => openSmart(!smart)}>
          ✦ Smart quiz creator
        </button>
      </div>
      <section className="sheet stack">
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
      </section>
      <div hidden={!smart}>
        <Smart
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
        <aside className="stack">
          {quiz.questions.map((item, n) => (
            <button
              key={n}
              draggable
              onDragStart={() => (drag.current = n)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => move(drag.current, n)}
              aria-pressed={i === n}
              onClick={() => select(n)}
            >
              {n + 1}. {item.kind} {issue(item) ? "•" : ""}
              <small>{item.text.slice(0, 34)}</small>
            </button>
          ))}
          <button className="primary" onClick={() => add(question())}>
            ＋ Question
          </button>
        </aside>
        <section className="sheet stack" key={i}>
          <div className="line">
            <label>
              Question type
              <select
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
                  update({ kind: next.kind, options: next.options, key: [] });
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
                set(doc);
                status("Saved");
                select(Math.max(0, i - 1));
              }}
            />
          </div>
        </section>
      </div>
      {preview && (
        <div className="overlay">
          <section className="sheet stack">
            <button onClick={() => show(undefined)}>Close preview</button>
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

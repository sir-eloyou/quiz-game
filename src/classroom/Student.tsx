"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CharacterAvatar } from "@/components/CharacterAvatar";
import { HeroCategoryTabs } from "@/components/HeroCategoryTabs";
import { scriptureHero, type HeroCategory } from "@/lib/scriptureHeroes";
import { CharacterPicture } from "@/components/CharacterPicture";
import {
  CHARACTERS,
  characterCategory,
  heroesForCategory,
  DEFAULT_LOOK,
  freeHeroes,
  heroCost,
  type CharacterLook,
} from "@/lib/characters";
import {
  sectionKeys,
  studentSections,
  type StudentSection,
} from "./studentSections";
import { db, rpc } from "./model";
import {SHORT_CODE,normalizeGameEntry,resolveShortCode} from "@/lib/shortCodes";
import { linkedRewardsRpc, linkedRewardsIdentity, linkedRewardsDenied, type RewardsIdentity } from "./linkedRewards";
import { ClassHeroCollection } from "./ClassHeroCollection";
import { Progress, type Profile } from "./Studio";

import { Rewards, styleFor, type RewardData } from "./Rewards";
type Attempt = {
  title: string;
  date: string;
  subject: string;
  rank: number;
  score: number;
  correct: number;
  total: number;
  streak: number;
  fastest: number | null;
  climb: number;
};
export type RecordCard = Profile &
  RewardData & {
    className: string;
    studentName?: string;
    history: Attempt[];
    look: CharacterLook | null;
  };
const sample: RecordCard = {
  className: "Grade 6 · Orion",
  xp: 1275,
  day: "demo",
  daily: { finish: 1, correct: 10, streak: 10 },
  claims: {},
  gear: {},
  inventory: [],
  seasons: ["week", "month", "quarter"].flatMap((period, i) =>
    Array.from({ length: 5 }, (_, n) => ({
      period,
      rank: n + 1,
      me: n === i,
      points: (9700 - n * 550) * (i + 1),
      games: i + 1,
      size: 30,
    })),
  ),
  coins: 435,
  unlocked: ["dragon", "bee", "lotus"],
  look: {
    characterId: "dragon",
    hair: "tails",
    outfit: "armor",
    color: "teal",
    item: "halo",
  },
  history: [
    "Solar system",
    "Fractions",
    "Oceans",
    "Angles",
    "Ecosystems",
    "Decimals",
  ].map((title, i) => ({
    title,
    date: "2026-11-" + (24 - 2 * i) + "T05:00:00Z",
    subject: i % 2 ? "Math" : "Science",
    rank: [1, 1, 4, 2, 3, 5][i],
    score: [9700, 8700, 5920, 7410, 6300, 4400][i],
    correct: [10, 9, 6, 8, 7, 5][i],
    total: 10,
    fastest: 2100,
    climb: i === 1 ? 3 : 0,
    streak: [10, 6, 3, 4, 5, 2][i],
  })),
};
const percent = (n: number, d: number) =>
  d ? Math.round((n * 100) / d) + "%" : "—";
const date = (q: Attempt) =>
  new Date(q.date).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
function Dashboard({
  card: initial,
  identity,
  section,
  change,
  onAccessLost,
}: {
  card: RecordCard;
  section: StudentSection;
  change: (v: StudentSection) => void;
  identity?: RewardsIdentity;
  onAccessLost?: (message:string)=>void;
}) {
  const [card, update] = useState(initial);
  useEffect(()=>{update(initial)},[initial]);
  const [heroCategory, setHeroCategory] = useState<HeroCategory>(() =>
    initial.look
      ? characterCategory(initial.look.characterId)
      : "Old Testament",
  );
  const [subject, filter] = useState(""),
    [count, show] = useState(6),
    [selected, choose] = useState<Attempt | null>(null);
  const { history, unlocked } = card;
  const owns = (c: (typeof CHARACTERS)[number]) =>
    freeHeroes.includes(c) || unlocked.includes(c.id);
  const [saving, setSaving] = useState(false);
  const studentLabel = linkedRewardsIdentity(identity) ? identity.studentName : identity
    ? "Student ••" +
      (identity.student.length > 2 ? identity.student.slice(-2) : "")
    : "Sample student";
  const graded = history.filter((q) => q.total);
  const wins = graded.findIndex((q) => q.rank !== 1 || !q.correct);
  const streak = wins < 0 ? graded.length : wins;
  const best = graded.reduce((n, q) => Math.max(n, q.streak), 0);
  const badges = [
    {
      title: "Fast thinker",
      goal: "Correct in 3 seconds or less",
      earned: graded.some((q) => q.fastest != null && q.fastest <= 3000),
      icon: "↯",
    },
    {
      title: "Comeback king",
      goal: "Climb 3 places on the final question",
      earned: graded.some((q) => q.climb >= 3),
      icon: "↑",
    },
    {
      title: "First steps",
      goal: "Finish a quiz",
      earned: !!graded.length,
      icon: "★",
    },
    {
      title: "On fire",
      goal: "5 correct in a row",
      earned: best >= 5,
      icon: "⚡",
    },
    {
      title: "Flawless",
      goal: "Get a perfect score",
      earned: graded.some((q) => q.total === q.correct),
      icon: "◎",
    },
    {
      title: "Champion",
      goal: "Finish in first place",
      earned: graded.some((q) => q.rank === 1 && q.correct > 0),
      icon: "◆",
    },
    {
      title: "Collector",
      goal: "Unlock 3 heroes",
      earned: unlocked.length >= 3,
      icon: "✦",
    },
  ];
  const rows = history.filter((q) => !subject || q.subject === subject);
  const results = rows.filter((q) => q.total);
  const recent = results.slice(0, 8).reverse();
  const accuracy = percent(
    results.reduce((n, q) => n + q.correct, 0),
    results.reduce((n, q) => n + q.total, 0),
  );
  const delta =
    recent.length >= 2
      ? Math.round(
          100 *
            (recent.at(-1)!.correct / recent.at(-1)!.total -
              recent[0].correct / recent[0].total),
        )
      : null;
  return (
    <>
      <section className="banner student-summary">
        <CharacterAvatar
          {...(card.look ?? DEFAULT_LOOK)}
          rewards={styleFor(card)}
          size={128}
          turn
        />
        <div>
          <small>
            {identity ? "Verified" : "Demo"} · {studentLabel}
          </small>
          <h2>{card.className}</h2>
          <Progress profile={card} />
        </div>
        {section === "progress" && (
          <div className="student-counts">
            {[
              [graded.length, "Quizzes"],
              [streak, "Win streak"],
              [best, "Best answer streak"],
            ].map(([n, label]) => (
              <div key={label}>
                <b>{n}</b>
                <small>{label}</small>
              </div>
            ))}
          </div>
        )}
      </section>
      <nav aria-label="Class rewards" className="student-sections">
        {sectionKeys.map((key) => (
          <button
            key={key}
            disabled={saving}
            aria-pressed={section === key}
            onClick={() => change(key)}
          >
            {studentSections[key]}
          </button>
        ))}
      </nav>
      {section !== "collection" && (
        <Rewards
          key={section}
          shopOnly={section === "shop"}
          studentLabel={studentLabel}
          busy={saving}
          setBusy={setSaving}
          card={card}
          identity={identity}
          onAccessLost={onAccessLost}
          update={update}
          openCollection={()=>change("collection")}
        />
      )}
      {section === "progress" && (
        <>
          <section className="sheet stack">
            <div className="line">
              <h2>Achievements</h2>
              <strong className="gold">
                {badges.filter((b) => b.earned).length} / {badges.length} earned
              </strong>
            </div>
            <div className="badges">
              {badges.map((b) => (
                <div key={b.title} data-earned={b.earned}>
                  <span aria-hidden>{b.icon}</span>
                  <strong>{b.title}</strong>
                  <small>{b.goal}</small>
                  <small>{b.earned ? "✓ Earned" : "Locked"}</small>
                </div>
              ))}
            </div>
          </section>
          <section className="sheet stack">
            <div className="line">
              <h2>Quiz history</h2>
              <select
                aria-label="Filter by subject"
                value={subject}
                onChange={(e) => {
                  filter(e.target.value);
                  choose(null);
                  show(6);
                }}
              >
                <option value="">All subjects</option>
                {Array.from(
                  new Set(history.map((q) => q.subject).filter(Boolean)),
                ).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            {recent.length > 0 && (
              <>
                <div>
                  <h2 className="gold">{accuracy} accuracy</h2>
                  <small>
                    All graded questions in this selection, including retakes
                  </small>
                </div>
                <figure>
                  <div className="trend">
                    {recent.map((q, i) => (
                      <button
                        type="button"
                        key={i}
                        aria-label={
                          q.title +
                          " · " +
                          date(q) +
                          " · " +
                          percent(q.correct, q.total)
                        }
                        aria-pressed={selected === q}
                        onClick={() => choose(selected === q ? null : q)}
                      >
                        <b>{percent(q.correct, q.total)}</b>
                        <div
                          style={{
                            height: Math.max(
                              2,
                              Math.round((100 * q.correct) / q.total),
                            ),
                          }}
                        />
                        <small>{i + 1}</small>
                      </button>
                    ))}
                  </div>
                  <figcaption>
                    <p aria-live="polite">
                      {selected
                        ? selected.title +
                          " · " +
                          date(selected) +
                          " · " +
                          selected.correct +
                          "/" +
                          selected.total +
                          " correct"
                        : "Select a bar for quiz details"}
                    </p>
                    Last {recent.length} graded{" "}
                    {recent.length === 1 ? "quiz" : "quizzes"}, oldest to newest
                    {delta !== null && (
                      <strong>
                        {" "}
                        · {delta > 0 ? "+" : ""}
                        {delta} percentage points
                      </strong>
                    )}
                  </figcaption>
                </figure>
              </>
            )}
            {!rows.length && (
              <p>Finish a classroom game to see your results here.</p>
            )}
            {rows.slice(0, count).map((q, i) => (
              <article className="attempt" key={i}>
                <div>
                  <strong>{q.title}</strong>
                  <small>
                    {date(q)} · {q.subject || "General"}
                  </small>
                </div>
                {q.total ? (
                  <>
                    <div>
                      <strong>
                        {q.correct}/{q.total}
                      </strong>
                      <small>Correct</small>
                    </div>
                    <div>
                      <strong>#{q.rank}</strong>
                      <small>Rank</small>
                    </div>
                    <div>
                      <strong>{q.score.toLocaleString()}</strong>
                      <small>Points</small>
                    </div>
                  </>
                ) : (
                  <span>Ungraded</span>
                )}
              </article>
            ))}
            {rows.length > count && (
              <button onClick={() => show(count + 6)}>Show more results</button>
            )}
            <small>
              Archived games, skipped questions and polls don’t affect accuracy.
              A first-place tie counts as a win with at least one correct
              answer.
            </small>
          </section>
        </>
      )}
      {section === "collection" && (linkedRewardsIdentity(identity)?<ClassHeroCollection card={card} identity={identity} busy={saving} setBusy={setSaving} update={update} onAccessLost={onAccessLost}/>: (
        <section className="sheet stack">
          <div className="line">
            <h2>My Collection</h2>
            <span className="gold">
              {CHARACTERS.filter(owns).length} / {CHARACTERS.length} owned
            </span>
          </div>
          <HeroCategoryTabs
            category={heroCategory}
            onChange={setHeroCategory}
          />
          <div className="collection">
            {heroesForCategory(heroCategory).map((c) => {
              const own = owns(c);
              return (
                <div key={c.id} data-owned={own}>
                  <CharacterPicture
                    characterId={c.id}
                    className="size-12 mx-auto"
                  />
                  <b>{c.name}</b>
                  <small>
                    {!own
                      ? "Locked · " + heroCost + " coins"
                      : card.look?.characterId === c.id
                        ? "Equipped"
                        : freeHeroes.includes(c)
                          ? "Free"
                          : "Owned"}
                  </small>
                </div>
              );
            })}
          </div>
          <p>
            Unlock and equip heroes in a classroom lobby.{" "}
            <Link href="/heroes">Preview styles →</Link>
          </p>
        </section>
      ))}
    </>
  );
}
export default function Student({
  initialSection = "progress",
  code,
  demo,
  linkId,
}: {
  initialSection?: StudentSection;
  code: string;
  demo: boolean;
  linkId?: string;
}) {
  const [identity, setIdentity] = useState<RewardsIdentity>();
  const [card, display] = useState<RecordCard | null>(demo ? sample : null),
    [error, warn] = useState(""),
    [busy, pending] = useState(false);
  const [section, change] = useState(initialSection);
  const [linkedMode,setLinkedMode]=useState(!!linkId);
  const generation = useRef(0);
  function endAccess() {
    generation.current++;
    setIdentity(undefined);
    display(null);
    warn("");
    pending(false);
  }
  useEffect(()=>{if(!linkId||demo||!linkedMode)return;const attempt=++generation.current;pending(true);warn("");display(null);linkedRewardsRpc("read",{linkId}).then(result=>{if(generation.current!==attempt)return;setIdentity({linkId,studentName:result.studentName||"Verified student"});display(result);}).catch(e=>{if(generation.current===attempt)warn((e as Error).message)}).finally(()=>{if(generation.current===attempt)pending(false)});return()=>{generation.current++}},[linkId,demo,linkedMode]);
  useEffect(() => {
    window.addEventListener("pagehide", endAccess);
    let unsubscribe: (() => void) | undefined;
    if (
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ) {
      let previous: string | null | undefined;
      const {
        data: { subscription },
      } = db().auth.onAuthStateChange((event, session) => {
        const user = session?.user.id ?? null;
        if (
          event === "SIGNED_OUT" ||
          (previous !== undefined && user !== previous)
        )
          endAccess();
        previous = user;
      });
      unsubscribe = () => subscription.unsubscribe();
    }
    return () => {
      generation.current++;
      unsubscribe?.();
      window.removeEventListener("pagehide", endAccess);
    };
  }, []);
  useEffect(()=>{if(!linkedRewardsIdentity(identity)||!card)return;let active=true;const check=async()=>{if(document.hidden)return;try{await linkedRewardsRpc("read",{linkId:identity.linkId});}catch(e){if(active&&linkedRewardsDenied((e as Error).message)){endAccess();warn((e as Error).message);}}};const timer=setInterval(check,30000);window.addEventListener("focus",check);return()=>{active=false;clearInterval(timer);window.removeEventListener("focus",check)}},[identity,card]);
  useEffect(() => {
    if (!card||linkedRewardsIdentity(identity)) return;
    const timer = setTimeout(endAccess, 15 * 60 * 1000);
    return () => clearTimeout(timer);
  }, [card]);
  return (
    <main className="desk stack student">
      <nav className="line">
        <Link href={linkedMode?"/my-classes":"/"}>{linkedMode?"← My Classes":"← Home"}</Link>
        <Link href="/join" className="ml-auto">
          Join game →
        </Link>
        {card && (
          <button onClick={()=>{endAccess();if(linkedMode)setLinkedMode(false)}}>
            {card === sample ? "Exit demo" : "End access"}
          </button>
        )}
      </nav>
      {card ? (
        <>
          {card === sample && (
            <strong className="gold">Demo · Sample results only</strong>
          )}
          <Dashboard
            section={section}
            change={change}
            card={card}
            identity={card === sample ? undefined : identity}
            onAccessLost={message=>{endAccess();warn(message);}}
          />
        </>
      ) : linkedMode ? (
        <section className="sheet student-login" aria-label="Linked class rewards access">
          <h1>{studentSections[section]}</h1><p>Open your verified class rewards with your signed-in account.</p>
          {busy?<p role="status">Checking linked class…</p>:<><p role="alert">{error||"Linked class rewards unavailable. Reopen a verified class."}</p><Link className="primary" href="/my-classes">Choose my class</Link><button type="button" onClick={()=>{endAccess();setLinkedMode(false)}}>Use Student ID &amp; PIN instead</button></>}
        </section>
      ) : (
        <section className="sheet student-login">
          <CharacterAvatar {...sample.look} size={145} turn />
          <h1>{studentSections[section]}</h1>
          <small>Verify student access · Class rewards only</small>
          <p>
            Use the six-character or existing seven-digit room code from a current or past game in your
            class.
          </p>
          <form
            method="post"
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const data = new FormData(e.currentTarget);
              e.currentTarget.querySelector<HTMLInputElement>(
                "[name=pin]",
              )!.value = "";
              pending(true);
              warn("");
              const attempt = ++generation.current;
              try {
                const entered=normalizeGameEntry(String(data.get("code")||""));
                const canonical=SHORT_CODE.test(entered)?await resolveShortCode(entered,"history"):entered;
                if(!/^\d{7}$/.test(canonical))throw Error("Check the room code and try again.");
                data.set("code",canonical);
                const result = await rpc<RecordCard>(
                  "progress", Object.fromEntries(data),
                );
                if (attempt !== generation.current) return;
                setIdentity({
                  code: String(data.get("code")),
                  student: String(data.get("student")).trim(),
                });
                display(result);
              } catch (e) {
                if (attempt === generation.current) warn((e as Error).message);
              } finally {
                if (attempt === generation.current) pending(false);
              }
            }}
          >
            <label>
              Room code
              <input
                name="code"
                defaultValue={code}
                inputMode="text"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                maxLength={8}
                required
              />
            </label>
            <label>
              Student ID
              <input name="student" autoComplete="off" required />
            </label>
            <label>
              Student PIN
              <input
                name="pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{6,12}"
                maxLength={12}
                autoComplete="off"
                required
              />
            </label>
            {error && <div role="alert">{error}</div>}
            <button className="primary" disabled={busy}>
              {busy ? "Checking…" : "Open " + studentSections[section]}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                warn("");
                display(sample);
              }}
            >
              Try sample dashboard
            </button>
          </form>
        </section>
      )}
    </main>
  );
}

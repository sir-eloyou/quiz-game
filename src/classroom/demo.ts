import {bingoLayout,bingoView} from "./demoBingo";
import {active,bonusFor,challengePoints,challenges,type Challenge} from "@/lib/challenges";
import { readSession, writeSession } from "./recovery";
import { games, huntScore } from "@/lib/learningGames";
import { learningRound } from "./learningDemo";
import { buildScriptureQuestions, demoAnswer, demoRandom } from "@/lib/scriptureDemo";
import { generateBoard } from "@/lib/wordSearch";
import { checkPractice } from "@/lib/classReview";
import { CHARACTERS, CHARACTER_ITEMS, type CharacterLook } from "@/lib/characters";
import {
  option,
  question,
  type Power,
  type Question,
  type State,
  type Row,
} from "./model";

const names =
  "Ari Bea Ciro Dara Eli Finn Gio Hana Ivo Jas Kai Lila Max Nia Oli Pia Quin Rio Sam Tala Uno Val Wes Xia Yuki Zia Nico Joy Rae Cole Dani Luc Una Theo Tess Lina Cy Jade Luis Chai Isla Jean Gab Mimi Noah Ace Leo Ash Nicolette Alex".split(
    " ",
  );

// This fixed academic dataset belongs only to the Smart Creator's existing
// synthetic follow-up/progress example. Actual demo play uses scripture below.
function sample(
  text: string,
  choices: string[],
  right: number[],
  kind: Question["kind"] = "Multiple choice",
): Question {
  const options = choices.map(option);
  return {
    ...question(kind),
    text,
    options,
    seconds: 12,
    note: text.includes("Red Planet") ? "Iron oxide in Martian dust gives Mars its reddish color." :
      text.includes("Light") ? "Light reaches you before sound, so you see lightning before hearing thunder." :
      text.includes("prime") ? "11 and 13 each have just two factors. Both 9 and 15 are divisible by 3." :
      text.includes("15%") ? "10% is 20 and 5% is 10. Together they make 30." :
      "The Pacific covers about a third of Earth's surface.",
    key: right.map((i) => options[i].id),
  };
}

export function practiceSet() {
  return [
    sample(
      "Which planet is known as the Red Planet?",
      ["Venus", "Mars", "Saturn", "Mercury"],
      [1],
    ),
    sample(
      "Light travels faster than sound.",
      ["True", "False"],
      [0],
      "True / false",
    ),
    sample(
      "Which numbers are prime?",
      ["9", "11", "13", "15"],
      [1, 2],
      "Multiple select",
    ),
    sample("What is 15% of 200?", ["15", "20", "25", "30"], [3]),
    sample(
      "Which ocean is the largest?",
      ["Pacific", "Arctic", "Indian", "Atlantic"],
      [0],
    ),
  ];
}


// Only simulation settings and timed host actions are saved. Replaying the
// same random sequence regenerates every simulated answer without storing
// a classroom token, a student response or a copy of the entire board.
function demoMode() {
  const mode = new URLSearchParams(location.search).get("mode");
  return mode === "bingo" || mode === "boss" || mode === "tug" || mode === "racing"
    ? mode
    : "classic";
}
function demoPresentation(): State["presentation"] {
  const value = new URLSearchParams(location.search).get("presentation");
  return value === "quick" || value === "show" || value === "learn" ? value : undefined;
}
function learningDemo() {
  return typeof location !== "undefined" && new URLSearchParams(location.search).get("set") === "learning";
}
function demoKey() {
  if(demoMode()==="bingo")return "quiz.bingo.rehearsal.v1:"+location.pathname;
  const presentation=demoPresentation();
  // Do not replay old generic-demo events against a different question bank.
  return (learningDemo() ? "quiz.demo.learning.v1:" : "quiz.demo.scripture.v2:") + demoMode() + (presentation ? ":" + presentation : "");
}
// The local student follows the same input formats as the real student view.
export function validStudentAnswer(q: Question, value: string[]) {
  if (!value.length || value.length > 12 || value.some(v => typeof v !== "string" || !v.trim() || v.length > 120)) return false;
  if (q.kind === "Type answer") return value.length === 1;
  if (q.kind === "Mystery Word" || q.kind === "Word Scramble") {
    const word = value[0];
    return value.length === 1 && word.length === q.wordLength && /^[A-ZÑ]+$/.test(word)
      && (q.kind !== "Word Scramble" || [...word].sort().join("") === q.bank?.slice().sort().join(""));
  }
  if (new Set(value).size !== value.length) return false;
  if (q.kind === "Speed Hunt") return value.length <= q.key.length && value.every(v => /^[A-ZÑ]+$/.test(v));
  if (q.kind === "Memory Match") return value.length === q.key.length && value.every(v => q.bank?.includes(v));
  if (q.kind === "Word search") return value.length === q.grid?.count && value.every(v => /^[A-Z]+$/i.test(v));
  if (q.kind === "Matching") return value.length === q.options.length && value.every(v => q.bank?.includes(v));
  if (!value.every(v => q.options.some(o => o.id === v))) return false;
  if (q.kind === "Puzzle") return value.length === q.options.length;
  if (q.kind === "Multiple select") return true;
  return value.length === 1;
}

type Event = { op: string; at: number; idx?:number; answer?:string[] };
export class Rehearsal {
  private events: Event[] = [];
  private randomState: number;
  private random() {
    this.randomState =
      (Math.imul(this.randomState, 1664525) + 1013904223) >>> 0;
    return this.randomState / 4294967296;
  }
  private bingo=typeof location!=="undefined"&&demoMode()==="bingo";
  private layout?:ReturnType<typeof bingoLayout>;
  private reserved=false;
  get linked(){return this.reserved}
  get runId(){return this.seed}
  reserve(){
    if(!this.bingo||this.personal||this.state.phase!=="lobby")return false;
    this.reserved=true;
    if(this.save())return true;
    this.reserved=false;return false;
  }
  playerView(){
    const state=this.read();
    const hidden=state.phase==="open"||state.phase==="lobby";
    return {...state,host:false,mine:"0",autoNext:false,
      q:hidden?{...state.q,key:[],note:""}:state.q,
      bingo:bingoView(state,this.layout!,true)};
  }
  save() {
    if (this.personal&&!this.bingo) return true; // Only synthetic Bingo choices are replayed on reload.
    const { board, teamCount, racing } = this.state;
    return writeSession(demoKey(), {
      count: board.length,
      reserved:this.reserved,
      hero:this.personal?board[0]?.look.characterId:undefined,
      teamCount,
      racing,
      arena: this.state.arena,
      seed: this.seed,
      events: this.events,
    });
  }
  static student(count = 11, seed?: number, chosen?: CharacterLook, teams=0) {
    const mode = demoMode();
    const engine = new Rehearsal(count, mode==="bingo"?teams:0, mode === "racing", seed,
      mode === "boss" || mode === "tug" ? mode : null, true);
    engine.chooseStudentHero(chosen);
    const presentation = demoPresentation();
    if (presentation) engine.play(presentation);
    return engine;
  }
  chooseStudentHero(look?: CharacterLook) {
    if (!this.personal || this.state.phase !== "lobby") return false;
    const hero = CHARACTERS[Math.abs(this.seed >>> 0) % CHARACTERS.length];
    const selected = look ? { ...look } : { characterId: hero.id, color: hero.defaultColor, item: "none" as const };
    this.state = {...this.state, board: this.state.board.map(p => p.id === this.state.mine ? {...p, look:selected} : p)};
    return true;
  }
  static restore(personal=false) {
    const bingo=demoMode()==="bingo";
    const fresh=()=>personal?Rehearsal.student():Rehearsal.fresh();
    const saved = readSession(demoKey());
    if (
      saved &&
      (personal?[11,31]:[30,40,50]).includes(saved.count) &&
      [0, 2, 3, 4].includes(saved.teamCount) &&
      typeof saved.racing === "boolean" &&
      (saved.arena == null ||
        saved.arena === "boss" ||
        saved.arena === "tug") &&
      Number.isInteger(saved.seed) &&
      Array.isArray(saved.events) &&
      saved.events.length <= 1000
    ) {
      const engine = new Rehearsal(
        saved.count,
        saved.teamCount,
        saved.racing,
        saved.seed,
        saved.arena,personal,
      );
      if(personal){
        const hero=CHARACTERS.find(h=>h.id===saved.hero);
        engine.chooseStudentHero(hero?{characterId:hero.id,color:hero.defaultColor,item:"none"}:undefined);
      }
      engine.reserved=bingo&&!personal&&saved.reserved===true;
      let last = 0;
      for (const event of saved.events) {
        if (
          !event ||
          !Number.isSafeInteger(event.at) ||
          event.at < last ||
          event.at > Date.now() ||
          !(bingo && Array.isArray(event.answer)
            ? engine.submitStudent(event.idx,event.answer,event.at)
            : engine.play(event.op, event.at))
        )
          return fresh();
        last = event.at;
      }
      return engine;
    }
    return fresh();
  }
  private static fresh() {
    writeSession(demoKey(), null);
    const mode = demoMode();
    const engine = new Rehearsal(
      30,
      0,
      mode === "racing",
      undefined,
      mode === "boss" || mode === "tug" ? mode : null,
    );
    const presentation=demoPresentation();
    if(presentation) engine.play(presentation);
    return engine;
  }
  play(op: string, at = Date.now()) {
    const { phase } = this.state;
    if (phase === "finished") return false;
    if(this.bingo&&!["advance","pause","resume","skip"].includes(op))return false;
    if(challenges.includes(op as Challenge)&&phase==="lobby"&&!this.state.arena&&!this.state.racing){
      this.state={...this.state,challenge:op as Challenge,board:this.state.board.map(p=>({...p,lives:op==="survival"?3:undefined}))};
    }else if (["quick","show","learn"].includes(op) && phase==="lobby") {
      this.state={...this.state,presentation:op as State["presentation"]};
    } else if (op === "freeze" || op === "hint" || op === "double" || op === "shield") {
      this.usePower(op, at);
    } else {
      if (
        op !== "advance" &&
        op !== "pause" &&
        op !== "resume" &&
        op !== "skip"
      )
        return false;
      if (op !== "advance" && phase !== "open") return false;
      if ((op === "resume" && !this.frozen) || (op === "pause" && this.frozen))
        return false;
      this.control(op, at);
    }
    this.events.push({ op, at });
    return true;
  }
  private rounds: Question[];
  private studentReviewStarted: number | null = null;
  private studentRaceReady = -1;
  resetStudentHold() { this.studentReviewStarted = null; }
  settleStudentRace(idx: number) { if (this.personal && this.state.phase === "reveal" && this.state.idx === idx) this.studentRaceReady = idx; }
  studentCanContinue() { return this.state.phase === "reveal" && (!this.state.racing || this.studentRaceReady === this.state.idx); }
  studentAdvance(now = Date.now()) {
    if (!this.personal || !(this.state.phase === "lobby" || this.studentCanContinue())) return false;
    this.studentReviewStarted = null;
    return this.play("advance", now);
  }
  studentHold(now = Date.now()) {
    return this.studentCanContinue() && this.studentReviewStarted !== null && this.state.autoNext
      ? Math.max(0, (this.state.autoDelay || 8) * 1000 - (now - this.studentReviewStarted)) : null;
  }
  tickStudent(now = Date.now(), visible = true, resultSeen = false) {
    if (!this.personal) return false;
    if (!visible) { this.resetStudentHold(); return false; }
    const s = this.read(now);
    if (s.phase === "open" && !s.paused && !s.countdown && (s.left <= 0 || s.board.every(p => p.answered))) {
      this.resetStudentHold(); return this.play("advance", now);
    }
    if (!resultSeen || !this.studentCanContinue() || !s.autoNext) { this.resetStudentHold(); return false; }
    if (this.studentReviewStarted === null) this.studentReviewStarted = now;
    return this.studentHold(now) === 0 ? this.studentAdvance(now) : false;
  }
  submitStudent(idx: number, value: string[], now = Date.now()) {
    const s = this.read(now);
    if ((!this.personal&&!this.reserved) || s.phase !== "open" || idx !== s.idx || s.paused || s.countdown || !s.left || s.board[0].answered || !Array.isArray(value) || !validStudentAnswer(s.q, value)) return false;
    if(this.bingo)this.events.push({op:"choice",idx,answer:[...value],at:now});
    this.answers[0] = { ms: Math.max(0, now - this.started), value: [...value], correct: checkPractice(s.q, value) };
    return true;
  }
  questionsForReview() { return this.rounds.slice(); }
  private started = 0;
  private frozen = 0;
  private freezeMs=0;
  private answers: { ms: number; value: string[]; correct: boolean }[] = [];
  private state: State;
  constructor(
    count: number,
    teamCount = 0,
    racing = false,
    private seed = Math.floor(Math.random() * 4294967296),
    arena: State["arena"] = null,
    private personal = false,
  ) {
    if (arena) {
      teamCount = arena === "boss" ? 0 : 2;
      racing = false;
    }
    this.randomState = seed;
    const learning = !this.bingo && learningDemo();
    if(this.bingo)this.layout=bingoLayout(seed,count,teamCount);
    const random = demoRandom(seed);
    this.rounds = learning
      ? games.map((_, i) => learningRound(i, 30, random))
      : buildScriptureQuestions(seed, generateBoard,this.bingo).map(q => personal||this.bingo ? {...q, seconds:30} : q);
    const board: Row[] = names.slice(0, count).map((name, i) => {
      const hero = CHARACTERS[i % CHARACTERS.length];
      return {
        id: String(i),
        team: teamCount ? i % teamCount : null,
        name: this.bingo ? "Player "+(i+1) : personal && i===0 ? "You" : name,
        look: {
          characterId: hero.id,
          color: hero.defaultColor,
          item: CHARACTER_ITEMS[Math.floor(i / 4) % 4].id,
        },
        signal: i%3+1,
        rounds: {},
        score: 0,
        previous: 0,
        streak: 0,
        answered: false,
      };
    });
    this.state = {
      // Existing mode-only demos keep their approved presentation and storage.
      // Explicit style links start with a separate recorded presentation event.
      challenge:"standard",speedScoring:true,gradedRounds:[],
      host: !personal,
      // Rehearsal automation is opt-in for the current open tab, not restored
      // from a previous demo or shared with a real classroom.
      autoNext: personal,
      autoDelay: 8,
      arena,
      gradedTotal: this.rounds.length,
      racing,
      distance: this.rounds.length * 1000,
      powers: {},
      teamCount,
      mine: personal ? "0" : "",
      idx: -1,
      phase: "lobby",
      title:this.bingo?"Scripture Bingo": learning ? "Learning games" : "Scripture Quest",
      total: this.rounds.length,
      left: 0,
      q: this.rounds[0],
      board,
    };
  }
  configureAutoNext(seconds: number) {
    if (seconds !== 0 && seconds !== 5 && seconds !== 8 && seconds !== 12) return false;
    if (this.state.phase === "finished") return false;
    this.state = { ...this.state, autoNext: seconds !== 0, autoDelay: seconds || this.state.autoDelay || 8 };
    this.resetStudentHold();
    return true;
  }
  // The presentation and reading gates are owned by the host UI, which may
  // invoke exactly one local transition after checking both. Never auto-start.
  advanceIfReady(phase: State["phase"], idx: number, now = Date.now()) {
    const snapshot = this.read(now);
    if (!snapshot.autoNext || !snapshot.autoReady || snapshot.phase !== phase || snapshot.idx !== idx) return false;
    return this.play("advance", now);
  }
  read(now = Date.now()): State {
    const state=this.snapshot(now);
    return this.layout?{...state,bingo:bingoView(state,this.layout,this.personal)}:state;
  }
  private snapshot(now:number):State {
    const s = this.state;
    if (s.phase !== "open") return { ...s, autoReady: !!s.autoNext && s.phase === "reveal" };
    const elapsed = (this.frozen || now) - this.started;
    const answered = s.board.map((p, i) => ({ ...p, answered: elapsed >= this.answers[i].ms }));
    const left = Math.max(0, s.q.seconds * 1000 - Math.max(0, elapsed));
    return {
      ...s,
      autoReady: !!s.autoNext && !this.frozen && elapsed >= 0 && (left <= 0 || answered.every(p => p.answered)),
      paused: !!this.frozen,
      preview:elapsed<0&&-elapsed<=this.readTime()?s.q.text:undefined,
      countdown: Math.max(0, -elapsed),
      left,
      board: answered,
    };
  }
  // The demo host can try powers for the first simulated runner.
  private usePower(power: Power, now: number) {
    const s = this.read(now);
    if (
      (!s.racing&&!active(s.challenge)) ||
      (power==="freeze"&&!active(s.challenge)) ||
      (power==="double"&&(s.roundBonus==="double"||s.roundBonus==="final")) ||
      (power==="hint"&&(s.q.options.length<4||s.q.key.length!==1)) ||
      s.phase !== "open" ||
      s.paused ||
      s.countdown ||
      !s.left ||
      s.board[0].answered ||
      s.powers?.[power] !== undefined ||
      Object.values(s.powers || {}).includes(s.idx)
    )
      return;
    if(power==="freeze")this.freezeMs=now-this.started;
    this.state.powers = { ...s.powers, [power]: s.idx };
    if (power === "hint") {
      const wrong = s.q.options.filter((o) => !s.q.key.includes(o.id));
      this.state.eliminated = wrong.slice(0, 2).map((o) => o.id);
      if (!this.answers[0].correct && wrong[2])
        this.answers[0].value = [wrong[2].id];
    }
  }
  private readTime(){return this.state.presentation==="learn"?5000:this.state.presentation==="show"?3000:0}
  private control(op: string, now: number) {
    const s = this.read(now);
    if (op === "pause") {
      this.frozen = now;
      return;
    }
    if (op === "resume") {
      this.started += now - this.frozen;
      this.frozen = 0;
      return;
    }
    if (s.phase === "open") {
      this.frozen = 0;
      const skip = op === "skip";
      this.state = {
        ...s,
        paused: false,
        powers: skip
          ? Object.fromEntries(
              Object.entries(s.powers || {}).filter(([, idx]) => idx !== s.idx),
            )
          : s.powers,
        eliminated: undefined,
        phase: "reveal",
        gradedRounds:skip||s.bingoOvertime?s.gradedRounds:[...(s.gradedRounds||[]),s.idx],
        bingoDrawRounds:this.bingo&&!skip?[...(s.bingoDrawRounds??s.gradedRounds??[]),s.idx]:s.bingoDrawRounds,
        gradedTotal:(s.gradedTotal ?? this.rounds.length) - Number(skip&&!s.bingoOvertime),
        q: { ...s.q, skipped: skip },
        board: s.board.map((p, i) => {
          if (skip) return { ...p, answered: false };
          const lives=p.lives??3;
          if (!p.answered) return { ...p, streak: 0,lives:s.challenge==="survival"&&!(i===0&&s.powers?.shield===s.idx)?Math.max(0,lives-1):p.lives };
          const a = this.answers[i];
          const power = s.racing||active(s.challenge)
            ? i === 0
              ? (Object.keys(s.powers || {}) as Power[]).find(
                  (k) => s.powers?.[k] === s.idx,
                )
              : !s.racing ? undefined : s.idx === i % 5
                ? "double"
                : s.idx === (i + 1) % 5
                  ? "shield"
                  : undefined
            : undefined;
          const ms=power==="freeze"?this.freezeMs:a.ms;
          const partial = s.q.kind === "Speed Hunt" && !a.correct && lives > 0
            ? huntScore(s.q.key, a.value, s.q.points) : 0;
          const doubled = power === "double" || s.roundBonus === "double" || s.roundBonus === "final";
          const points=a.correct&&lives>0?challengePoints(Math.round(1000-500*ms/(s.q.seconds*1000)),s.roundBonus,s.board.some(r=>r.previous>p.previous),power==="double")
            : Math.round(partial * (1 - 0.5 * ms / (s.q.seconds * 1000))) * (doubled ? 2 : 1);
          const streak = a.correct
            ? p.streak + 1
            : power === "shield"
              ? p.streak
              : 0;
          return {
            ...p,
            lives:s.challenge==="survival"?(a.correct?Math.max(lives,1):power==="shield"?lives:Math.max(0,lives-1)):undefined,
            hits: (p.hits ?? 0) + Number(a.correct&&!s.bingoOvertime),
            rounds:{...p.rounds,[s.idx]:[a.correct,a.ms,s.bingoOvertime?0:points]},
            score: p.score + (s.bingoOvertime?0:points),
            streak,
            last: { ...a, points:s.bingoOvertime?0:points, streak, power },
          };
        }),
      };
      return;
    }
    const idx = s.idx + 1;
    // Once the demo's question bank is exhausted, repeat it in an ungraded
    // loop until a real simulated card completes a line. No forced winner.
    const overtime=this.bingo&&idx>=this.rounds.length;
    const q=this.rounds[idx]??(overtime?this.rounds[idx%this.rounds.length]:undefined);
    if (!q || (overtime&&!!s.bingo?.winners.length)) {
      this.state = { ...s, phase: "finished" };
      return;
    }
    this.studentReviewStarted = null;
    this.studentRaceReady = -1;
    this.started = now + this.readTime() + (idx === 0 && s.presentation!=="quick" ? 3000 : 0);
    this.answers = s.board.map((_, i) => {
      if ((this.personal||this.reserved) && i === 0) return {ms: Infinity, correct: false, value: []};
      const intendedCorrect = this.random() < 0.68;
      const value = !intendedCorrect && games.some(kind => kind === q.kind)
        ? q.kind === "Speed Hunt" ? q.key.slice(0, 1 + Math.floor(this.random() * (q.key.length - 1)))
          : q.kind === "Memory Match" ? q.key.slice(0, -1)
          : q.kind === "Word Scramble" ? [q.bank!.join("")] : ["URANUS"]
        : demoAnswer(q, intendedCorrect, () => this.random());
      const correct = checkPractice(q, value);
      return {
        ms:
          (s.racing||active(s.challenge)) && i === 0
            ? 6500
            : Math.round(600 + this.random() * q.seconds * 740),
        correct,
        value,
      };
    });
    this.state = {
      ...s,
      idx,
      total:overtime?idx+1:s.total,
      bingoOvertime:overtime||s.bingoOvertime,
      roundBonus:overtime?undefined:bonusFor(s.challenge,idx,s.total,()=>this.random()),
      q,
      phase: "open",
      board: s.board.map((p) => ({
        ...p,
        previous: p.score,
        last: undefined,
        answered: false,
      })),
    };
  }
}

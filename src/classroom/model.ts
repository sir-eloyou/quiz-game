import type {StudyDraft} from "@/lib/studyGuide";
import {games,gameIssue,shuffleLetters} from "../lib/learningGames";
import {generateBoard,wordIssue,words,type Board} from "../lib/wordSearch";
import { graded } from "./analytics";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import type { CharacterLook } from "@/lib/characters";
export const kinds = [
  "Multiple choice",
  "True / false",
  "Multiple select",
  "Type answer",
  "Puzzle",
  "Image quiz",
  "Poll",
  "Matching",
  "Pin image",
  "Word cloud",
  "Word search",
  ...games,
] as const;
export type Kind = (typeof kinds)[number];
export type Option = {
  id: string;
  text: string;
  match: string;
  path?: string;
  image?: string;
};
export type Question = {
  wordLength?:number;
  grid?:Board;
  distractors?:string[];
  wordHint?:string;
  difficulty?: string;
  skipped?: boolean;
  kind: Kind;
  text: string;
  path?: string;
  image?: string;
  options: Option[];
  key: string[];
  seconds: number;
  points: number;
  note: string;
  bank?: string[];
};
export type Quiz = {
  followUpSource?: { code: string; created: string };
  studyGuide?:StudyDraft;
  racing?: boolean;
  teamCount?: number;
  id: string;
  title: string;
  subject: string;
  grade: string;
  quarter: string;
  questions: Question[];
  speed: boolean;
  bonus: boolean;
  shuffle: boolean;
  mix: boolean;
  archived?: boolean;
};
export type Student = { id: string; name: string };
export type Group = {
  id: string;
  name: string;
  students: Student[];
  retiredIds?: string[];
  archived?: boolean;
};
export type Power = "freeze" | "double" | "shield" | "hint";
export type Answer = {
  power?: Power;
  value: string[];
  ms: number;
  points: number;
  correct: boolean | null;
  streak: number;
};
export type Player = {
  team?: number | null;
  id: string;
  student: string;
  name: string;
  score: number;
  look: CharacterLook;
  streak: number;
  answers: Record<number, Answer>;
};
export type Game = {
  code: string;
  created: string;
  phase: string;
  quiz: Quiz;
  roster: Group;
  players: Player[];
  archived: boolean;
  guest_room?: boolean;
};
export type Row = Omit<Player, "answers" | "student"> & {
  rounds?: import("@/lib/classAwards").RecordsByRound | null;
  signal?: number;
  lives?:number;
  hits?: number;
  previous: number;
  answered: boolean;
  last?: Answer;
};
export type State = {
  challenge?:import("@/lib/challenges").Challenge;
  roundBonus?:import("@/lib/challenges").Bonus;
  speedScoring?:boolean;
  /** Optional until the scoped classroom connection controls schema is deployed. */
  roundExtraMs?:number;
  extraTimeUsed?:boolean;
  enrolled?:number|null;
  connectionRecent?:Record<string,boolean>;
  presentation?: "quick"|"show"|"learn";
  gradedRounds?: number[];
  preview?: string;
  arena?: "boss" | "tug" | null;
  bingo?:{winnerHighlights?:import("@/lib/bingoWinnerHighlights").BingoWinnerCard[];sharedDraws?:boolean;signal?:{letters:string[];near:number;progress?:number};spotlight?:import("@/components/BingoSpotlight").BingoSpotlightData|null;draws?:number;leaders?:{id:string;name:string;points:number;correct:number}[];seat?:{cards:number[][];drawn:number[];won:boolean;lastDraw:number|null;team?:number;bonusAwarded?:boolean;extraStatus:"none"|"reserved"|"purchased"|"declined"}|null;
    winners:string[];overtime:boolean;cycle:number;canOvertime:boolean;casual:boolean;canReserve:boolean;extraCost:number;teamCount:number;winnerBonus:number};
  guest?: boolean;
  gradedTotal?: number;
  /** Synthetic Bingo draws include ungraded repeat questions. */
  bingoDrawRounds?:number[];
  bingoOvertime?:boolean;
  racing?: boolean;
  powers?: Partial<Record<Power, number>>;
  eliminated?: string[];
  distance?: number;
  teamCount?: number;
  profile?: import("./Studio").Profile | null;
  autoNext?: boolean | null;
  autoDelay?: number | null;
  autoReady?: boolean;
  autoWait?: number | null;
  paused?: boolean;
  countdown?: number;
  idx: number;
  phase: string;
  mine: string;
  host: boolean;
  title: string;
  total: number;
  left: number;
  q: Question;
  board: Row[];
};
export const db = createBrowserSupabaseClient;
export async function rpc<T>(op: string, args: object, signal?: AbortSignal): Promise<T> {
  const request = db().rpc("classroom", { op, args });
  const { data, error } = await (signal ? request.abortSignal(signal) : request);
  if (error || data?.error) throw Error(error?.message || data.error);
  return data;
}
export const option = (text = ""): Option => ({
  id: crypto.randomUUID(),
  text,
  match: "",
});
export const question = (kind: Kind = kinds[0]): Question => ({
  kind,
  text: "",
  key: [],
  seconds: 30,
  points: 1000,
  note: "",
  options:
    kind === "True / false"
      ? [option("True"), option("False")]
      : [...games,"Word search","Word cloud", "Pin image", "Type answer"].includes(kind)
        ? []
        : [option(), option()],
});
export const blank = (): Quiz => ({
  id: crypto.randomUUID(),
  title: "",
  subject: "",
  grade: "",
  quarter: "",
  speed: true,
  bonus: false,
  mix: false,
  shuffle: false,
  questions: [question()],
});
export { graded };
export function issue(q: Question) {
  if (!q.text.trim()) return "Write a prompt.";
  if (!Number.isInteger(q.seconds) || q.seconds < 5 || q.seconds > 120)
    return "Set the timer between 5 and 120 seconds.";
  if(q.kind==="Speed Hunt"&&words(q.key).length<2)return "Enter at least two target words.";
  const invalid=gameIssue(q.kind,q.key);
  if(invalid)return invalid;
  if(q.kind==="Word search"||q.kind==="Speed Hunt")return wordIssue(q.key,q.distractors??[],q.difficulty);
  if (["Image quiz", "Pin image"].includes(q.kind) && !q.image)
    return "Upload an image.";
  if (q.options.some((o) => !o.text.trim() && !o.image))
    return "Fill each option.";
  if (q.kind === "Matching")
    return q.options.some((o) => !o.match.trim()) ||
      new Set(q.options.map((o) => o.match.trim())).size !== q.options.length
      ? "Enter distinct matching pairs."
      : "";
  if (q.kind === "Puzzle" || !graded(q)) return "";
  if (q.kind === "Pin image")
    return q.key.length === 2 ? "" : "Mark the target on the image.";
  if (!q.key.some((k) => k.trim())) return "Choose a correct answer.";
  if (q.kind === "Multiple select" && q.key.length < 2)
    return "Select at least two correct answers.";
  return "";
}
function shuffled<T>(items: T[], random = Math.random) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
export function prepare(q: Question, mix = true, random = Math.random): Question {
  if(q.kind==="Memory Match"){
    const key=words(q.key).sort();
    return {...q,key,bank:shuffled([...key,...key], random),options:[]};
  }
  if(q.kind==="Mystery Word"||q.kind==="Word Scramble"){
    const key=words(q.key);
    return {...q,key,wordLength:key[0].length,bank:q.kind==="Word Scramble"?shuffleLetters(key[0], random):[],options:[]};
  }
  if(q.kind==="Word search"||q.kind==="Speed Hunt"){
    const {distractors, ...safe}=q;
    return {...safe,key:words(q.key).sort(),grid:generateBoard(q.key,distractors,q.difficulty,random),options:[]};
  }
  const options = q.options;
  const key =
    q.kind === "Matching"
      ? options.map((o) => o.match)
      : q.kind === "Puzzle"
        ? options.map((o) => o.id)
        : q.key.map((k) => k.trim()).filter(Boolean);
  return {
    ...q,
    key,
    bank: q.kind === "Matching" ? shuffled(key) : [],
    options:
      q.kind === "Puzzle" ||
      (mix && !["Matching", "True / false"].includes(q.kind))
        ? shuffled(options)
        : options,
  };
}
export async function signImages(quiz: Quiz) {
  const copy = structuredClone(quiz);
  const fields = copy.questions
    .flatMap((q) => [q, ...q.options])
    .filter((o) => o.path || (o.image && !o.image.startsWith("https://")));
  if (fields.length) {
    const { data, error } = await db()
      .storage.from("quiz-media")
      .createSignedUrls(
        fields.map((f) => f.path || f.image!),
        86400,
      );
    if (error) throw error;
    fields.forEach((o, i) => {
      if (!data[i]?.signedUrl) throw Error("Replace the unavailable image.");
      o.path = o.path || o.image;
      o.image = data[i].signedUrl;
    });
  }
  return copy;
}
export async function launch(quiz: Quiz, classId: string) {
  if (!classId) throw Error("Choose a class first.");
  if (!quiz.title.trim()) throw Error("Name the quiz first.");
  quiz.questions.forEach((q, i) => {
    if (issue(q)) throw Error("Question " + (i + 1) + " · " + issue(q));
  });
  const copy = await signImages(quiz);
  // The guide is a private author draft and never a classroom runtime snapshot.
  delete copy.studyGuide;
  copy.questions = (
    copy.shuffle ? shuffled(copy.questions) : copy.questions
  ).map((q) => prepare(q, copy.mix));
  const code = await rpc<string>("host", { classId, quiz: copy });
  location.assign("/room/" + code);
}
export const describe = (q: Question, values: string[] = []) =>
  values
    .map(
      (v) =>
        q.options.find((o) => o.id === v)?.text ||
        (q.options.some((o) => o.id === v)
          ? "Image " + (1 + q.options.findIndex((o) => o.id === v))
          : v),
    )
    .join(" · ");

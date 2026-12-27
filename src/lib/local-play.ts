import type { SaveQuizInput } from "./quiz";
export type LocalQuestion = SaveQuizInput["questions"][number];
export const styles = ["classic", "racing", "boss", "tug"] as const;
export type PlayStyle = (typeof styles)[number];
export type LocalPower = "double" | "shield" | "hint";
export type LocalPhase = "question" | "reveal" | "finished";
export type PlayerStats = { score: number; hits: number; attempts: number; streak: number };
export type Submission = { turn: number; selected: number | null; correct: boolean; points: number; team: number };
export type LocalGame = {
  mode: PlayStyle; turn: number; phase: LocalPhase; deadline: number;
  stats: [PlayerStats, PlayerStats]; submissions: Submission[];
  used: LocalPower[]; active: LocalPower | null; eliminated: number[];
};
const freshStats = (): PlayerStats => ({score:0,hits:0,attempts:0,streak:0});
export const turns = (mode: PlayStyle, questions: readonly LocalQuestion[]) => questions.length * (mode === "tug" ? 2 : 1);
export const questionIndex = (game: LocalGame) => game.mode === "tug" ? Math.floor(game.turn / 2) : game.turn;
export const currentTeam = (game: LocalGame) => game.mode === "tug" ? game.turn % 2 : 0;
const seconds = (question: LocalQuestion) => Math.max(5, Math.min(120, Number.isFinite(question.timeLimit) ? question.timeLimit : 20));
export const validQuestions = (questions: readonly LocalQuestion[]) => questions.length > 0 && questions.length <= 50 &&
  questions.every(q => q.text.trim() && q.options.length >= 2 && q.options.length <= 4 &&
    q.options.every(o => o.text.trim()) && q.options.filter(o => o.isCorrect).length === 1);
export function start(mode: PlayStyle, questions: readonly LocalQuestion[], now: number): LocalGame {
  if (!validQuestions(questions)) throw new Error("Complete all quiz questions and correct answers first.");
  return {mode,turn:0,phase:"question",deadline:now+seconds(questions[0])*1000,stats:[freshStats(),freshStats()],submissions:[],used:[],active:null,eliminated:[]};
}
export function usePower(game: LocalGame, questions: readonly LocalQuestion[], power: LocalPower, now: number): LocalGame {
  if(game.mode !== "racing" || game.phase !== "question" || now >= game.deadline || game.active || game.used.includes(power)) return game;
  const q=questions[questionIndex(game)];
  if(power === "hint" && q.options.length < 3) return game;
  return {...game,active:power,used:[...game.used,power],eliminated:power === "hint" ? q.options.flatMap((o,i)=>o.isCorrect?[]:[i]).slice(0,Math.min(2,q.options.length-2)) : []};
}
export function submit(game: LocalGame, questions: readonly LocalQuestion[], requested: number | null, now: number): LocalGame {
  if(game.phase !== "question") return game;
  const q=questions[questionIndex(game)];
  const selected = now >= game.deadline ? null : requested;
  if(selected !== null && (!Number.isInteger(selected) || selected < 0 || selected >= q.options.length || game.eliminated.includes(selected))) return game;
  const correct=selected !== null && q.options[selected].isCorrect;
  const team=currentTeam(game), old=game.stats[team];
  const points=correct ? 100*(game.mode==="racing"&&game.active==="double"?2:1):0;
  const next:PlayerStats={score:old.score+points,hits:old.hits+Number(correct),attempts:old.attempts+1,streak:correct?old.streak+1:game.active==="shield"?old.streak:0};
  const stats:[PlayerStats,PlayerStats]=[...game.stats];stats[team]=next;
  return {...game,phase:"reveal",stats,submissions:[...game.submissions,{turn:game.turn,selected,correct,points,team}]};
}
export function advance(game:LocalGame,questions:readonly LocalQuestion[],now:number):LocalGame{
 if(game.phase!=="reveal")return game;
 const turn=game.turn+1;if(turn>=turns(game.mode,questions))return {...game,phase:"finished"};
 const q=questions[game.mode==="tug"?Math.floor(turn/2):turn];
 return {...game,turn,phase:"question",deadline:now+seconds(q)*1000,active:null,eliminated:[]};
}
export const accuracy=(stats:PlayerStats)=>stats.attempts?stats.hits/stats.attempts:0;
export function bossStatus(game:LocalGame,questionCount:number){
 const hp=Math.ceil(questionCount*.6);const left=Math.max(0,hp-game.stats[0].hits);return {hp,left,won:left===0};
}
export function tugStatus(game:LocalGame){
 // Both sides answer the same number of questions. During an unfinished
 // pair, withhold the outcome until both sides have submitted independently.
 const paired=game.submissions.filter(s=>s.turn<Math.floor(game.submissions.length/2)*2);
 const a=paired.filter(s=>s.team===0),b=paired.filter(s=>s.team===1);
 const rates=[a.length?a.filter(s=>s.correct).length/a.length:0,b.length?b.filter(s=>s.correct).length/b.length:0];
 return {rates,winner:rates[0]===rates[1]?null:rates[0]>rates[1]?0:1};
}

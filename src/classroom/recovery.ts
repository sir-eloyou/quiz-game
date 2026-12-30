import type { Question, State } from "./model";

// Tab-local, best effort. Never block play if the browser has disabled storage.
export function readSession(key: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (saved && Number.isFinite(saved.expires) && saved.expires > Date.now())
      return saved.value;
  } catch {}
  return null;
}
export function writeSession(key: string, value: unknown) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else
      sessionStorage.setItem(
        key,
        JSON.stringify({ expires: Date.now() + 2 * 60 * 60 * 1000, value }),
      );
    return true;
  } catch {
    return false;
  }
}

export type Draft = { code: string; seat: string; idx: number };
const draftKey = (code: string) => "quiz.draft.v1:" + code;
export function writeDraft(draft: Draft, values: string[]) {
  return writeSession(
    draftKey(draft.code),
    values.some(Boolean)
      ? { ...draft, values: Array.from(values, (x) => x ?? "") }
      : null,
  );
}
export function clearStaleDraft(code: string, s: State) {
  const key = draftKey(code),
    saved = readSession(key);
  if (
    !saved ||
    saved.seat !== s.mine ||
    saved.idx !== s.idx ||
    s.phase !== "open" ||
    s.left <= 0 ||
    s.board.find((p) => p.id === s.mine)?.answered
  )
    writeSession(key, null);
}
export function readDraft(draft: Draft, q: Question): string[] {
  const saved = readSession(draftKey(draft.code));
  if (
    !saved ||
    saved.seat !== draft.seat ||
    saved.idx !== draft.idx ||
    !Array.isArray(saved.values) ||
    !saved.values.every((v: unknown) => typeof v === "string")
  )
    return [];
  const values: string[] = saved.values;
  switch (q.kind) {
    case "Word Scramble":
    case "Mystery Word":
      return values.slice(0, 1).map((v) => v.slice(0, q.wordLength));
    case "Memory Match":
      return [...new Set(values.filter((v) => q.bank?.includes(v)))];
    case "Speed Hunt":
    case "Word search":
      return [...new Set(values.filter((v) => /^[A-ZÑ]{2,12}$/.test(v)))].slice(
        0,
        q.grid?.count ?? 0,
      );
    case "Matching":
      return values
        .slice(0, q.options.length)
        .map((v) => (q.bank?.includes(v) ? v : ""));
    case "Type answer":
    case "Word cloud":
      return values.slice(0, 1).map((v) => v.slice(0, 120));
    case "Pin image":
      return values.length === 2 &&
        values.every((v) => /^\d+(\.\d+)?$/.test(v) && Number(v) <= 100)
        ? values
        : [];
    default: {
      const valid = [...new Set(values)].filter((v) =>
        q.options.some((o) => o.id === v),
      );
      return q.kind === "Multiple select" || q.kind === "Puzzle"
        ? valid
        : valid.slice(0, 1);
    }
  }
}

// One active classroom seat per tab. The existing token stays out of the URL.
const activeKey = "quiz.active-room.v1";
const scopeKey = (code: string) => "quiz.seat-owner:" + code;
const linkedKey = (code:string) => "quiz.linked-room.v1:"+code;
export function linkedSeat(code:string,account:string):{linkId:string}|null{
  if(typeof window==="undefined"||account==="guest")return null;
  try{if(sessionStorage.getItem(scopeKey(code))!==account)return null;const v=readSession(linkedKey(code));return v&&typeof v.linkId==="string"&&/^[0-9a-f-]{36}$/i.test(v.linkId)?{linkId:v.linkId}:null}catch{return null}
}
// Only an opaque linked class ID, never a bearer seat token or PIN.
export function saveLinkedSeat(code:string,linkId:string,account:string){
  const old=readSession(activeKey);if(typeof old==="string"&&old!==code)forgetSeat(old);
  forgetSeat(code);sessionStorage.setItem(scopeKey(code),account);if(!writeSession(linkedKey(code),{linkId}))throw Error("Enable tab storage to resume your linked class game.");
}
export function forgetSeat(code: string) {
  if (readSession(activeKey) === code) writeSession(activeKey, null);
  for (const key of [
    scopeKey(code),
    linkedKey(code),
    "seat:" + code,
    "pending:" + code,
    draftKey(code),
  ])
    writeSession(key, null);
}
export function saveSeat(code: string, token: string, account: string) {
  const old = readSession(activeKey);
  if (typeof old === "string" && old !== code) forgetSeat(old);
  if (sessionStorage.getItem("seat:" + code) !== token) forgetSeat(code);
  writeSession(linkedKey(code),null);
  sessionStorage.setItem(scopeKey(code), account);
  sessionStorage.setItem("seat:" + code, token);
}
export function seatToken(code: string, account: string) {
  try{const owner = sessionStorage.getItem(scopeKey(code));
  if (owner !== null && owner !== account) {
    forgetSeat(code);
    return null;
  }
  return sessionStorage.getItem("seat:" + code);}catch{return null;}
}
export function rememberRoom(code: string, account: string, state: State) {
  if (state.phase === "finished") {
    if (readSession(activeKey) === code) writeSession(activeKey, null);
    return;
  }
  if (
    state.mine &&
    state.board.some((p) => p.id === state.mine) &&
    (seatToken(code, account)||linkedSeat(code,account))
  ) {
    try{sessionStorage.setItem(scopeKey(code), account);}catch{return;}
    const link=linkedSeat(code,account);if(link)writeSession(linkedKey(code),link);
    writeSession(activeKey, code);
  }
}
export function activeRoom(account: string) {
  const code = readSession(activeKey);
  if (typeof code !== "string" || !/^\d{7}$/.test(code)) return null;
  return seatToken(code, account)||linkedSeat(code,account) ? code : null;
}
export function seatDenied(e: unknown) {
  return (
    e instanceof Error &&
    /^(Room not found|Rejoin using your PIN|Please rejoin with your PIN\.?|Linked classroom access unavailable\..*)$/i.test(
      e.message,
    )
  );
}
export function canRetryAnswer(
  state: State,
  data: { seat: string; idx: number; answer: string[] },
) {
  return (
    !state.paused &&
    !state.countdown &&
    state.phase === "open" &&
    state.left > 0 &&
    state.idx === data.idx &&
    state.mine === data.seat &&
    Array.isArray(data.answer) &&
    data.answer.every((v) => typeof v === "string") &&
    state.board.some((p) => p.id === state.mine && !p.answered)
  );
}

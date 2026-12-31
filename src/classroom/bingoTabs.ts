// One optional local seat. Only the host Rehearsal accepts and grades commands.
// Distinct from /watch's read-only channel. Never use a classroom ID or PIN.
import type { Rehearsal } from "./demo";
import type { State } from "./model";
import { readSession, writeSession } from "./recovery";
export const bingoMode = () =>
  new URLSearchParams(location.search).get("mode") === "bingo";
const key = "quiz.demo.bingo.player";
const valid = (id: unknown): id is string =>
  typeof id === "string" && /^[a-f0-9-]{36}$/i.test(id);
export function playerTicket() {
  const id = location.hash.slice(1);
  return valid(id) ? id : null;
}
export function openPlayer(engine: Rehearsal) {
  const saved = readSession(key);
  const id = engine.linked && valid(saved) ? saved : crypto.randomUUID();
  if (!engine.linked && !engine.reserve()) return false;
  if (!writeSession(key, id)) return false;
  window.open("/demo/student?mode=bingo#" + id, "_blank", "noopener");
  return true;
}
export function publishPlayer(
  current: () => Rehearsal | null,
  refresh: () => void,
) {
  let channel: BroadcastChannel | undefined,
    ticket = "";
  function send() {
    const engine = current(),
      id = readSession(key);
    if (!engine?.linked || !valid(id)) return;
    if (ticket !== id) {
      channel?.close();
      ticket = id;
      channel = new BroadcastChannel("cq.bingo." + id);
      channel.onmessage = ({ data }) => {
        const active = current();
        if (!active?.linked) return;
        if (
          data?.run === active.runId &&
          Array.isArray(data.answer) &&
          active.submitStudent(data.idx, data.answer)
        ) {
          active.save();
          refresh();
        }
        send();
      };
    }
    channel?.postMessage({ run: engine.runId, state: engine.playerView() });
  }
  send();
  const timer = setInterval(send, 350);
  return () => {
    clearInterval(timer);
    channel?.close();
  };
}
export function followHost(
  id: string,
  receive: (s: State) => void,
  stale: () => void,
) {
  const channel = new BroadcastChannel("cq.bingo." + id);
  let run: number | undefined;
  let last = Date.now();
  channel.onmessage = ({ data }) => {
    if (!data?.state?.bingo?.seat || data.state.host) return;
    last = Date.now();
    run = data.run;
    receive(data.state);
  };
  const sync = () => channel.postMessage("sync");
  sync();
  const timer = setInterval(() => {
    if (Date.now() - last > 4000) {
      stale();
      sync();
    }
  }, 1000);
  return {
    submit: (idx: number, answer: string[]) =>
      channel.postMessage({ run, idx, answer }),
    close() {
      clearInterval(timer);
      channel.close();
    },
  };
}

// Shared timing for Scripture portraits and their 3D rigs. The short closed
// hold makes a blink readable even at modest frame rates.
export const SCRIPTURE_BLINK_PERIOD_MS = 4400;
export function scriptureBlinkOffset(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return (hash >>> 0) % SCRIPTURE_BLINK_PERIOD_MS;
}
export function scriptureBlinkScale(elapsedMs: number, id: string): number {
  const phase = ((elapsedMs + scriptureBlinkOffset(id)) % SCRIPTURE_BLINK_PERIOD_MS + SCRIPTURE_BLINK_PERIOD_MS) % SCRIPTURE_BLINK_PERIOD_MS / SCRIPTURE_BLINK_PERIOD_MS;
  const stops = [[0, 1], [.85, 1], [.89, .25], [.91, .045], [.94, .045], [.97, .45], [1, 1]];
  for (let i = 1; i < stops.length; i++) {
    const [end, to] = stops[i], [start, from] = stops[i - 1];
    if (phase <= end) return from + (to - from) * (phase - start) / (end - start);
  }
  return 1;
}

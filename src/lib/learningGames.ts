export const games = [
  "Speed Hunt",
  "Mystery Word",
  "Word Scramble",
  "Memory Match",
] as const;
export function gameIssue(kind: string, key: string[]) {
  const labels = key.map((x) => x.trim().normalize("NFC").toUpperCase());
  if (kind === "Memory Match")
    return labels.length >= 2 &&
      labels.length <= 6 &&
      labels.every((x) => x.length > 0 && x.length <= 18) &&
      new Set(labels).size === labels.length
      ? ""
      : "Add 2–6 different labels, up to 18 characters each.";
  if (kind === "Word Scramble" || kind === "Mystery Word") {
    if (labels.length !== 1 || !/^[A-ZÑ]{3,16}$/.test(labels[0]))
      return "Use one word of 3–16 letters (A–Z or Ñ).";
    if (kind === "Word Scramble" && new Set(labels[0]).size === 1)
      return "Use at least two different letters.";
  }
  return "";
}
export function shuffleLetters(word: string, random = Math.random) {
  const letters = [...word];
  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  if (letters.join("") === word) letters.push(letters.shift()!);
  return letters;
}
export function huntScore(key: string[], answers: string[], points: number) {
  const hits = new Set(answers.filter((a) => key.includes(a))).size;
  return answers.length > key.length
    ? 0
    : Math.round((points * hits) / key.length);
}

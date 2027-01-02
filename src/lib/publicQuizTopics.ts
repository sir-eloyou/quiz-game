export type QuizTopicSource = { code: string; title: string; topic?: string | null; subject?: string | null };
export type QuizTopicGroup<T extends QuizTopicSource> = { key: string; label: string; quizzes: T[] };

const other = "Other quizzes";
// The public library currently returns titles, not private editor metadata.
// Prefer an explicit public topic when available; otherwise group only clear
// title prefixes (e.g. "Come, Follow Me 2027 | ..."), never guess a subject.
export function publicQuizTopic(quiz: QuizTopicSource): string {
  const explicit = (quiz.topic || quiz.subject || "").trim().replace(/\s+/g, " ");
  if (explicit && explicit.length <= 64) return explicit;
  const prefix = quiz.title.split(/\s+\|\s+|\s+•\s+|:\s+/u)[0]?.trim();
  if (prefix && prefix !== quiz.title.trim() && prefix.length >= 3 && prefix.length <= 60 &&
      !/^\d[\d\s–—-]*$/u.test(prefix)) return prefix;
  return other;
}

export function groupPublicQuizzes<T extends QuizTopicSource>(quizzes: T[], search: string): QuizTopicGroup<T>[] {
  const query = search.trim().toLocaleLowerCase();
  const groups = new Map<string, QuizTopicGroup<T>>();
  for (const quiz of quizzes) {
    const label = publicQuizTopic(quiz);
    if (query && !(quiz.title + " " + label).toLocaleLowerCase().includes(query)) continue;
    const key = label.toLocaleLowerCase();
    if (!groups.has(key)) groups.set(key, {key, label, quizzes: []});
    groups.get(key)!.quizzes.push(quiz);
  }
  const result = [...groups.values()];
  return [...result.filter(g => g.label !== other), ...result.filter(g => g.label === other)];
}

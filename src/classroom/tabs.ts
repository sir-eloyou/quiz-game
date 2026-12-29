export const sections = [
  "Quizzes",
  "Classes",
  "Gradebook",
  "Analytics",
  "History",
  "Archive",
] as const;
export function sectionFor(value: unknown) {
  return sections.find((t) => t.toLowerCase() === value) ?? "Quizzes";
}
export function sectionUrl(tab: string, code?: string) {
  const params = new URLSearchParams();
  if (tab !== "Quizzes") params.set("tab", tab.toLowerCase());
  if (code) params.set("report", code);
  return "/classroom" + (params.size ? "?" + params : "");
}

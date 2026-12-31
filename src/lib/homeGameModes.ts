// The home hub routes to the existing host and public-match engines. It does
// not imply that every classroom mode supports public matchmaking.
export const HOME_GAME_MODES = [
  { id: "classic", name: "Classic", description: "Answer questions and climb the podium.", publicMatch: true },
  { id: "racing", name: "Race", description: "Race ahead with correct answers.", publicMatch: true },
  { id: "tug", name: "Tug of War", description: "Pull the rope toward your team.", publicMatch: true },
  { id: "boss", name: "Monster", description: "Work together to defeat the monster.", publicMatch: false },
  { id: "bingo", name: "Bingo", description: "Mark your card and complete a line.", publicMatch: false },
] as const;

export type HomeGameMode = (typeof HOME_GAME_MODES)[number]["id"];
export function homeGameMode(value: unknown): HomeGameMode | undefined {
  return HOME_GAME_MODES.find(mode => mode.id === value)?.id;
}
export function homeHostHref(id: string, mode: HomeGameMode) {
  return "/quizzes/" + encodeURIComponent(id) + "/host?mode=" + mode;
}
export function homeMatchHref(code: string, mode: HomeGameMode, group?: boolean) {
  if (!HOME_GAME_MODES.find(m => m.id === mode)?.publicMatch) return undefined;
  const params = new URLSearchParams({ quiz: code, mode });
  if (group !== undefined) params.set("group", group ? "1" : "0");
  return "/match?" + params.toString();
}

// The match setup page owns public quiz selection; the hub selects only the mode.
export function homeMatchSetupHref(mode: HomeGameMode) {
  if (!HOME_GAME_MODES.find(m => m.id === mode)?.publicMatch) return undefined;
  return "/match?mode=" + encodeURIComponent(mode);
}

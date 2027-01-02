// The home wizard keeps the nickname in this tab, never in the URL.
// The server still validates the name when a player joins.
export const DEFAULT_MATCH_NICKNAME = "Blue Comet";
const HOME_NICKNAME_KEY = "cq.home-match.nickname.v1";

export function nicknameOkay(value: string): boolean {
  const nick = value.trim();
  return /^[A-Za-z][A-Za-z0-9 _-]{1,19}$/.test(nick) &&
    !/\d{5,}/.test(nick) &&
    !/(fuck|shit|bitch|cunt|nigger|nigga|faggot|kike)/i.test(nick.replace(/[^a-z]/gi, ""));
}

export function readHomeNickname(): string | null {
  try {
    const value = sessionStorage.getItem(HOME_NICKNAME_KEY);
    return value && nicknameOkay(value) ? value : null;
  } catch { return null; }
}

export function saveHomeNickname(value: string): boolean {
  if (!nicknameOkay(value)) return false;
  try {
    sessionStorage.setItem(HOME_NICKNAME_KEY, value.trim());
    return true;
  } catch { return false; }
}

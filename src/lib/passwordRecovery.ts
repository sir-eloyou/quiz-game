import { createHmac, timingSafeEqual } from "node:crypto";
import type { Session } from "@supabase/supabase-js";

export const RECOVERY_COOKIE = "cq-password-recovery";
const LIFETIME = 600;
export const recoveryConfigured = () => (process.env.AUTH_RECOVERY_SECRET?.length ?? 0) >= 32;
function sessionId(session: Session): string | null {
  try {
    const payload = JSON.parse(Buffer.from(session.access_token.split(".")[1], "base64url").toString("utf8"));
    return typeof payload.session_id === "string" ? payload.session_id : null;
  } catch { return null; }
}
function mac(payload: string) {
  return createHmac("sha256", process.env.AUTH_RECOVERY_SECRET!).update(payload).digest("base64url");
}
export function recoveryMarker(session: Session): string | null {
  const sid = sessionId(session);
  if (!recoveryConfigured() || !sid) return null;
  const payload = Buffer.from(JSON.stringify({ sub: session.user.id, sid, exp: Math.floor(Date.now()/1000) + LIFETIME })).toString("base64url");
  return payload + "." + mac(payload);
}
export function isRecoveryMarker(marker: string | undefined, session: Session): boolean {
  if (!marker || !recoveryConfigured() || marker.length > 2048) return false;
  const [payload, signature, extra] = marker.split(".");
  if (!payload || !signature || extra !== undefined) return false;
  try {
    const expected = Buffer.from(mac(payload)); const actual = Buffer.from(signature);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return false;
    const data = JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));
    return data.sub === session.user.id && data.sid === sessionId(session) &&
      Number.isInteger(data.exp) && data.exp > Math.floor(Date.now()/1000);
  } catch { return false; }
}
export const recoveryCookieOptions = { httpOnly:true, secure:process.env.NODE_ENV === "production", sameSite:"lax" as const, path:"/", maxAge:LIFETIME };

import { headers } from "next/headers";

const production = ["https://covenantquest.vercel.app", "https://quiz-game-gold.vercel.app"];
export function allowedAuthOrigin(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.origin !== value) return null;
    const preview = process.env.VERCEL_URL ? "https://" + process.env.VERCEL_URL : null;
    const explicit = process.env.AUTH_SITE_URL;
    if (production.includes(url.origin) || url.origin === explicit || url.origin === preview) return url.origin;
    if (process.env.NODE_ENV !== "production" && url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return url.origin;
  } catch { /* invalid origin */ }
  return null;
}
export async function authCallback() {
  const h = await headers();
  const origin = allowedAuthOrigin(h.get("origin")) ??
    allowedAuthOrigin(process.env.AUTH_SITE_URL ?? null) ??
    allowedAuthOrigin(process.env.VERCEL_URL ? "https://" + process.env.VERCEL_URL : null) ??
    production[0];
  return new URL("/auth/callback", origin);
}

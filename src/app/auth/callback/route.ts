import { signInPath } from "@/lib/signInPath";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Session, EmailOtpType } from "@supabase/supabase-js";
import { recoveryMarker, RECOVERY_COOKIE, recoveryCookieOptions } from "@/lib/passwordRecovery";
import { allowedAuthOrigin } from "@/lib/authOrigin";

const acceptedTypes = new Set<EmailOtpType>(["signup","email","magiclink","recovery","invite","email_change"]);
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const forwardedHost=request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const origin = allowedAuthOrigin(request.nextUrl.origin) ??
    allowedAuthOrigin(forwardedHost ? "https://"+forwardedHost : null) ??
    allowedAuthOrigin(process.env.AUTH_SITE_URL ?? null) ??
    allowedAuthOrigin(process.env.VERCEL_URL ? "https://" + process.env.VERCEL_URL : null) ??
    "https://covenantquest.vercel.app";
  function move(path:string) {
    const response=NextResponse.redirect(new URL(path,origin));
    response.headers.set("Cache-Control","private, no-store");
    response.headers.set("Referrer-Policy","no-referrer");
    return response;
  }
  const code=searchParams.get("code"), tokenHash=searchParams.get("token_hash");
  const type=searchParams.get("type") as EmailOtpType|null;
  const next=signInPath(searchParams.get("next"));
  const attempt=searchParams.get("attempt");
  let session:Session|null=null;
  let verifiedRecovery=false;
  try {
    const supabase=await createClient();
    if (code) {
      const {data,error}=await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        session=data.session;
        // Auth JS returns redirectType at runtime (documented response), but the public AuthTokenResponse type omits it.
        verifiedRecovery=(data as typeof data & {redirectType?:unknown}).redirectType==="recovery";
      }
    } else if (tokenHash && type && acceptedTypes.has(type)) {
      const {data,error}=await supabase.auth.verifyOtp({token_hash:tokenHash,type});
      if (!error) { session=data.session; verifiedRecovery=type==="recovery"; }
    }
  } catch { return move("/login?error=link"); }
  if (!session) return move("/login?error=link");
  // A query flag alone never authorizes password recovery: only verified recovery tokens/codes.
  if (verifiedRecovery) {
    const marker=recoveryMarker(session);
    if (!marker) return move("/login?error=recovery");
    const response=move("/auth/update-password");
    response.cookies.set(RECOVERY_COOKIE,marker,recoveryCookieOptions);
    return response;
  }
  if (searchParams.get("flow")==="recovery") return move("/login?error=recovery");
  let target=next;
  if (attempt && /^[a-f0-9-]{36}$/.test(attempt)) {
    const p=new URL("/auth/confirmed",origin);
    p.searchParams.set("attempt",attempt); p.searchParams.set("next",next);
    target=p.pathname+p.search;
  }
  const response=move(target);
  response.cookies.set(RECOVERY_COOKIE,"",{...recoveryCookieOptions,maxAge:0});
  return response;
}

"use server";

import { signInPath } from "@/lib/signInPath";
import { authCallback } from "@/lib/authOrigin";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { recoveryConfigured, RECOVERY_COOKIE, isRecoveryMarker, recoveryCookieOptions } from "@/lib/passwordRecovery";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export type MagicLinkState = {
  status: "idle" | "sent" | "error" | "done";
  message: string;
  email?: string;
  attempt?: string;
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const unavailable = "Sign-in is temporarily unavailable. Please try again later.";
const slow = "Too many attempts. Wait a minute and try again.";
const invalid = "Enter a valid email address.";
const credentials = "Could not sign in. Check your email and password, or use a sign-in link.";
const signupNotice = "If verification is needed, check your inbox and spam folder for a link. If you already have an account, sign in or reset your password.";
const resetNotice = "If an account exists, we’ll send instructions to reset your password.";
const fail = (message: string, email?: string): MagicLinkState => ({ status:"error", message, email });
const sent = (message: string,email?:string,attempt?:string): MagicLinkState => ({ status:"sent",message,email,attempt });
const input = (f:FormData) => String(f.get("email") ?? "").trim().toLowerCase();
const validEmail = (email:string) => email.length <= 254 && EMAIL_RE.test(email);
function validPassword(f:FormData) {
  const password = f.get("password");
  return typeof password === "string" && password.length >= 8 && password.length <= 128 && password === f.get("confirmation");
}
export async function passwordSignInAction(_prev: MagicLinkState, f:FormData):Promise<MagicLinkState> {
  const email=input(f); const password=f.get("password");
  if (!validEmail(email)) return fail(invalid,email);
  if (typeof password !== "string" || !password || password.length > 128) return fail(credentials,email);
  if (!isSupabaseConfigured()) return fail(unavailable,email);
  try {
    const supabase=await createClient();
    const {data,error}=await supabase.auth.signInWithPassword({email,password});
    if (error || !data.session || !data.user?.email_confirmed_at) {
      if(data.session) await supabase.auth.signOut({scope:"local"});
      return fail(error?.status===429 ? slow : credentials,email);
    }
    const jar=await cookies(); jar.set(RECOVERY_COOKIE,"",{...recoveryCookieOptions,maxAge:0});
  } catch { return fail(credentials,email); }
  redirect(signInPath(f.get("next")));
}
export async function signUpAction(_prev: MagicLinkState, f:FormData):Promise<MagicLinkState> {
  const email=input(f);
  if (!validEmail(email)) return fail(invalid,email);
  if (!validPassword(f)) return fail("Use matching passwords with 8–128 characters.",email);
  if (!isSupabaseConfigured()) return fail(unavailable,email);
  const attempt=crypto.randomUUID();
  try {
    const callback=await authCallback(); callback.searchParams.set("attempt",attempt); callback.searchParams.set("next",signInPath(f.get("next")));
    const supabase=await createClient();
    const {data}=await supabase.auth.signUp({email,password:String(f.get("password")),options:{emailRedirectTo:callback.toString()}});
    // Provider errors are deliberately not exposed for email-enumeration resistance.
    // Never reveal whether this address exists; require verified-email configuration for release.
    if (data.session) {
      await supabase.auth.signOut({scope:"local"});
      return fail(unavailable,email);
    }
    return sent(signupNotice,email,attempt);
  } catch { return sent(signupNotice,email,attempt); }
}
export async function resendVerificationAction(_prev:MagicLinkState,f:FormData):Promise<MagicLinkState> {
  const email=input(f);
  if (!validEmail(email)) return fail(invalid,email);
  if (!isSupabaseConfigured()) return fail(unavailable,email);
  const attempt=crypto.randomUUID();
  try {
    const callback=await authCallback(); callback.searchParams.set("attempt",attempt); callback.searchParams.set("next",signInPath(f.get("next")));
    const supabase=await createClient();
    await supabase.auth.resend({type:"signup",email,options:{emailRedirectTo:callback.toString()}});
    // Always return the same verification notice.
  } catch { /* identical response for existing and unknown */ }
  return sent(signupNotice,email,attempt);
}
export async function sendMagicLinkAction(_prev: MagicLinkState,f: FormData):Promise<MagicLinkState> {
  const email=input(f);
  if (!validEmail(email)) return fail(invalid,email);
  if (!isSupabaseConfigured()) return fail(unavailable,email);
  const attempt=crypto.randomUUID();
  try {
    const callback=await authCallback(); callback.searchParams.set("next",signInPath(f.get("next"))); callback.searchParams.set("attempt",attempt);
    const supabase=await createClient();
    const {error}=await supabase.auth.signInWithOtp({email,options:{emailRedirectTo:callback.toString(),shouldCreateUser:true}});
    if (error?.status===429) return fail(slow,email);
    if (error) return sent("If a sign-in link is available, check your inbox and spam folder.",email,attempt);
    return sent("If a sign-in link is available, check your inbox and spam folder.",email,attempt);
  } catch { return sent("If a sign-in link is available, check your inbox and spam folder.",email,attempt); }
}
export async function resetPasswordAction(_prev:MagicLinkState,f:FormData):Promise<MagicLinkState> {
  const email=input(f);
  if (!validEmail(email)) return fail(invalid,email);
  if (!isSupabaseConfigured() || !recoveryConfigured()) return fail("Password recovery is temporarily unavailable.",email);
  try {
    const callback=await authCallback(); callback.searchParams.set("flow","recovery");
    const supabase=await createClient();
    const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:callback.toString()});
    // Always return the same recovery notice, including per-address throttling.
  } catch { /* identical response */ }
  return sent(resetNotice,email);
}
export async function updatePasswordAction(_prev:MagicLinkState,f:FormData):Promise<MagicLinkState> {
  if (!validPassword(f)) return fail("Use matching passwords with 8–128 characters.");
  if (!isSupabaseConfigured() || !recoveryConfigured()) return fail("Password recovery is temporarily unavailable.");
  try {
    const jar=await cookies(); const supabase=await createClient();
    const {data:{user},error:userError}=await supabase.auth.getUser();
    const {data:{session}}=await supabase.auth.getSession();
    if (userError || !user || !session || user.id!==session.user.id || !isRecoveryMarker(jar.get(RECOVERY_COOKIE)?.value,session)) {
      return fail("This recovery link has expired. Request a new one.");
    }
    const {error}=await supabase.auth.updateUser({password:String(f.get("password"))});
    if (error) return fail(error.status===429 ? slow : "Could not update the password. Try a stronger password or request a new link.");
    jar.set(RECOVERY_COOKIE,"",{...recoveryCookieOptions,maxAge:0});
    // Revoke refresh sessions and require a fresh sign-in with the new password.
    const {error:signOutError}=await supabase.auth.signOut({scope:"global"});
    if(signOutError) await supabase.auth.signOut({scope:"local"});
  } catch { return fail("Could not update the password. Request a new recovery link."); }
  redirect("/login?notice=password-updated");
}

import { signInPath } from "@/lib/signInPath";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { LoginForm } from "@/components/LoginForm";
import { getCurrentUser, isSupabaseConfigured } from "@/lib/supabase/server";

export default async function LoginPage({searchParams}:{searchParams:Promise<{next?:string;error?:string;mode?:string;notice?:string}>}) {
  const params=await searchParams;
  const next=signInPath(params.next);
  const mode=params.mode==="signup"?"signup":params.mode==="reset"?"reset":"signin";
  const user=await getCurrentUser();
  if(user && mode!=="reset" && !["link","recovery"].includes(params.error??"")) redirect(next);
  const error=params.error==="link"?"That sign-in link is expired or already used. Request a new one.":params.error==="recovery"?"That recovery link could not be verified. Request a new one.":null;
  return <AuthShell>{isSupabaseConfigured()?<>{params.notice==="password-updated"&&<p role="status" className="cq-auth-message" style={{marginBottom:16}}>Password updated. Sign in with your new password.</p>}<LoginForm key={mode} next={next} initialError={error} mode={mode}/></>:<><h1>Sign in</h1><p className="cq-auth-message cq-auth-error" role="alert">Sign-in is temporarily unavailable.</p></>}</AuthShell>;
}

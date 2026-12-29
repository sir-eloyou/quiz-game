import { AuthShell } from "@/components/AuthShell";
import { LoginForm } from "@/components/LoginForm";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { isRecoveryMarker, RECOVERY_COOKIE } from "@/lib/passwordRecovery";
import Link from "next/link";
import { cookies } from "next/headers";

export const dynamic="force-dynamic";
export default async function UpdatePasswordPage(){
  let valid=false;
  if(isSupabaseConfigured()){
    try {
      const supabase=await createClient();
      const {data:{user}}=await supabase.auth.getUser();
      const {data:{session}}=await supabase.auth.getSession();
      const jar=await cookies();
      valid=Boolean(user&&session&&user.id===session.user.id&&isRecoveryMarker(jar.get(RECOVERY_COOKIE)?.value,session));
    } catch { /* expired or unverified recovery */ }
  }
  return <AuthShell>{valid?<LoginForm mode="update" next="/classroom" initialError={null}/>:<><h1>Recovery link expired</h1><p className="cq-auth-subtitle">Request a new link to securely change your password.</p><Link className="cq-auth-link" href="/login?mode=reset">Request a reset link</Link></>}</AuthShell>;
}

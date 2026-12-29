"use client";
import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { passwordSignInAction, signUpAction, resendVerificationAction, sendMagicLinkAction, resetPasswordAction, updatePasswordAction, type MagicLinkState } from "@/app/login/actions";

const idle: MagicLinkState={status:"idle",message:""};
type Mode="signin"|"signup"|"reset"|"update";
function path(mode:Mode,next:string) {
  const qs=new URLSearchParams({next});
  if(mode==="signup" || mode==="reset") qs.set("mode",mode);
  return "/login?"+qs;
}
function PasswordField({id,name,label,autoComplete,hint}:{id:string;name:string;label:string;autoComplete:string;hint?:string}) {
  const [show,setShow]=useState(false);
  return <div className="cq-auth-field"><label className="cq-auth-label" htmlFor={id}>{label}</label><input className="cq-auth-password" id={id} name={name} type={show?"text":"password"} required autoComplete={autoComplete} maxLength={128} aria-describedby={hint} placeholder="Enter password"/>
    <button type="button" className="cq-auth-eye" aria-label={(show?"Hide ":"Show ")+label.toLowerCase()} aria-pressed={show} onClick={()=>setShow(v=>!v)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>{show&&<path d="M3 3l18 18"/>}</svg>
    </button></div>;
}
function Feedback({state}:{state:MagicLinkState}) {return state.message?<p role={state.status==="error"?"alert":"status"} className={"cq-auth-message"+(state.status==="error"?" cq-auth-error":"")}>{state.message}</p>:null;}
function MailIcon(){return <div className="cq-auth-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg></div>}
function useReturnToTab(attempt:string|undefined,next:string){
  useEffect(()=>{
    if(!attempt||!window.BroadcastChannel)return;
    const channel=new BroadcastChannel("quiz-login-"+attempt);
    channel.onmessage=({data})=>{if(data!=="confirmed")return;channel.postMessage("continuing");channel.close();window.focus();window.location.replace(next);};
    return ()=>channel.close();
  },[attempt,next]);
}
function Verification({state,next}:{state:MagicLinkState;next:string}) {
  const [resend,action,pending]=useActionState(resendVerificationAction,idle);
  useReturnToTab(resend.attempt??state.attempt,next);
  return <div className="cq-auth-sent"><MailIcon/><h1>Check your email</h1><p>{state.message}</p><p><strong>{state.email}</strong></p>
  <form action={action}><input type="hidden" name="email" value={state.email}/><input type="hidden" name="next" value={next}/><button className="cq-auth-button cq-auth-secondary" disabled={pending}>{pending?"Sending…":"Resend email"}</button></form>
  <Feedback state={resend}/><Link className="cq-auth-link" href={path("signin",next)}>Back to sign in</Link></div>;
}
export function LoginForm({next,initialError,mode="signin"}:{next:string;initialError:string|null;mode?:Mode}) {
  const initial:MagicLinkState=initialError?{status:"error",message:initialError}:idle;
  const handler=mode==="signup"?signUpAction:mode==="reset"?resetPasswordAction:mode==="update"?updatePasswordAction:passwordSignInAction;
  const [state,action,pending]=useActionState(handler,initial);
  const [magic,magicAction,magicPending]=useActionState(sendMagicLinkAction,idle);
  const [email,setEmail]=useState("");
  useReturnToTab(magic.attempt,next);
  if(mode==="signup"&&state.status==="sent")return <Verification state={state} next={next}/>;
  if(magic.status==="sent") return <div className="cq-auth-sent"><MailIcon/><h1>Check your email</h1><p>{magic.message}</p><p><strong>{magic.email}</strong></p><p>Open the link in this browser to continue. The link works once and expires soon.</p><Link className="cq-auth-link" href={path("signin",next)} onClick={()=>window.location.reload()}>Back to sign in</Link></div>;
  if(state.status==="done")return <div className="cq-auth-sent"><h1>Password updated</h1><Feedback state={state}/><Link href="/login" className="cq-auth-link">Back to sign in</Link></div>;
  const title=mode==="signup"?"Start your quest":mode==="reset"?"Reset password":mode==="update"?"Choose a new password":"Welcome back";
  const desc=mode==="signup"?"Create an account to save your progress.":mode==="reset"?"Enter the email for your account.":mode==="update"?"Use a strong, unique password.":"Sign in to continue your quest.";
  const button=mode==="signup"?"Create account":mode==="reset"?"Send reset link":mode==="update"?"Update password":"Sign in";
  return <><h1>{title}</h1><p className="cq-auth-subtitle">{desc}</p>
    <form action={action} className="cq-auth-form">
      <input type="hidden" name="next" value={next}/>
      {mode!=="update"&&<div className="cq-auth-field"><label htmlFor="cq-email" className="cq-auth-label">Email</label><input id="cq-email" name="email" type="email" autoComplete="email" inputMode="email" required maxLength={254} placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)}/></div>}
      {mode!=="reset"&&<PasswordField id="cq-password" name="password" label={mode==="update"?"New password":"Password"} autoComplete={mode==="signin"?"current-password":"new-password"} hint={mode==="signin"?undefined:"cq-password-hint"}/>}
      {mode==="signin"&&<div className="cq-auth-forgot"><Link className="cq-auth-link" href={path("reset",next)}>Forgot password?</Link></div>}
      {(mode==="signup"||mode==="update")&&<><p id="cq-password-hint" className="cq-auth-hint">Use 8+ characters and a unique password.</p><PasswordField id="cq-confirm" name="confirmation" label="Confirm password" autoComplete="new-password"/></>}
      <Feedback state={state}/><button className="cq-auth-button" disabled={pending}>{pending?"Please wait…":button}</button>
    </form>
    {mode==="signin"&&<><div className="cq-auth-divider">or</div><form action={magicAction} className="cq-auth-form"><input type="hidden" name="email" value={email}/><input type="hidden" name="next" value={next}/><Feedback state={magic}/><button className="cq-auth-button cq-auth-secondary" disabled={magicPending||pending}>{magicPending?"Sending link…":"Email me a sign-in link"}</button></form></>}
    {mode==="signup"&&<p className="cq-auth-hint" style={{marginTop:15}}>Verify your email to finish setting up.</p>}
    {mode!=="update"&&<p className="cq-auth-switch">{mode==="signin"?<>New here? <Link className="cq-auth-link" href={path("signup",next)}>Create account</Link></>:mode==="signup"?<>Already registered? <Link className="cq-auth-link" href={path("signin",next)}>Sign in</Link></>:<Link className="cq-auth-link" href={path("signin",next)}>Back to sign in</Link>}</p>}
  </>;
}

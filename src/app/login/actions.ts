"use server";

import { signInPath } from "@/lib/signInPath";
import { headers } from "next/headers";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export type MagicLinkState = {
  status: "idle" | "sent" | "error";
  message: string;
  email?: string;
  attempt?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function sendMagicLinkAction(
  _prev: MagicLinkState,
  formData: FormData,
): Promise<MagicLinkState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const next = signInPath(formData.get("next"));

  if (!EMAIL_RE.test(email)) {
    return { status: "error", message: "Enter a valid email address.", email };
  }
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Sign-in is not set up yet. Add the Supabase keys to the environment.", email };
  }

  const headerList = await headers();
  const origin = headerList.get("origin") ?? `https://${headerList.get("host") ?? "localhost:3000"}`;
  const callback = new URL("/auth/callback", origin);
  const attempt = crypto.randomUUID();
  callback.searchParams.set("next", next);
  callback.searchParams.set("attempt", attempt);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: callback.toString(),
      shouldCreateUser: true,
    },
  });

  if (error) {
    if (error.status === 429) {
      return { status: "error", message: "Too many attempts. Wait a minute and try again.", email };
    }
    return { status: "error", message: error.message || "Could not send the sign-in link. Try again.", email };
  }

  return { status: "sent", attempt, message: "Check your inbox for the sign-in link.", email };
}

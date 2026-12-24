"use server";

import { headers } from "next/headers";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export type MagicLinkState = {
  status: "idle" | "sent" | "error";
  message: string;
  email?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  // Only allow same-site paths.
  if (!next.startsWith("/") || next.startsWith("//")) return "/classroom";
  return next;
}

export async function sendMagicLinkAction(
  _prev: MagicLinkState,
  formData: FormData,
): Promise<MagicLinkState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const next = safeNext(formData.get("next"));

  if (!EMAIL_RE.test(email)) {
    return { status: "error", message: "Enter a valid email address.", email };
  }
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Sign-in is not set up yet. Add the Supabase keys to the environment.", email };
  }

  const headerList = await headers();
  const origin = headerList.get("origin") ?? `https://${headerList.get("host") ?? "localhost:3000"}`;
  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("next", next);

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

  return { status: "sent", message: "Check your inbox for the sign-in link.", email };
}

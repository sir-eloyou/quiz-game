import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { signInPath } from "@/lib/signInPath";
import { Confirmed } from "./Confirmed";

export default async function ConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<{ attempt?: string; next?: string }>;
}) {
  const { attempt, next } = await searchParams;
  if (!(await getCurrentUser())) redirect("/login?error=link");
  if (typeof attempt !== "string" || !/^[a-f0-9-]{36}$/.test(attempt)) {
    redirect(signInPath(next));
  }
  return <Confirmed attempt={attempt} next={signInPath(next)} />;
}

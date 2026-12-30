import Link from "next/link";
import { getCurrentUser } from "@/lib/supabase/server";
import { HeaderMenu } from "./HeaderMenu";
import { getModerationRole } from "@/lib/supabase/moderation";

export async function Header({ home = false }: { home?: boolean }) {
  const user = await getCurrentUser();
  const role = user && !user.is_anonymous ? await getModerationRole() : null;
  return (
    <header className="quest-header cq-responsive-header mx-auto w-full max-w-6xl">
      <Link href="/" className="quest-brand" aria-label="Covenant Quest home">
        <img src="/covenant-path.svg" alt="" width="40" height="40" />
        <span className="cq-brand-title">Covenant Quest<small>Explore. Learn. Become.</small></span>
      </Link>
      <HeaderMenu signedIn={!!user} home={home} role={role} />
    </header>
  );
}

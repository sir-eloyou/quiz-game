import { FiveModeHome } from "@/components/FiveModeHome";
import "./home.css";
import { ContinuePlaying } from "@/components/ContinuePlaying";
import { Arena } from "@/components/Arena";
import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/supabase/server";

export default async function HomePage() {
  const user = await getCurrentUser();
  return <>
    <Header home />
    <main className="mx-auto w-full max-w-6xl px-4 pb-14 sm:px-6">
      <ContinuePlaying account={user?.id ?? "guest"} />
      <Arena signedIn={!!user} account={user?.id} />
      <FiveModeHome account={user&&!user.is_anonymous?user.id:undefined} />
    </main>
  </>;
}

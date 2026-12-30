import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Account } from "./Account";
import { ProfileMainHero } from "./HeroJourneyPanel";
import "./profile.css";
import "./hero-vault.css";

export default async function Profile() {
  const user = await getCurrentUser();
  if (!user || user.is_anonymous) redirect("/login?next=/profile");
  return (
    <>
      <Header />
      <main className="cq-profile hv-page">
        <div className="pf-title">
          <h1>My profile</h1>
          <Account email={user.email} />
        </div>
        <ProfileMainHero account={user.id}/>
      </main>
    </>
  );
}

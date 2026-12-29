import { Header } from "@/components/Header";
import { PublicRewardsLink } from "@/components/PublicRewardsLink";
import { getCurrentUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Account } from "./Account";
import { MyHero } from "./MyHero";
import { LinkedClassRewards } from "./LinkedClassRewards";
import "./profile.css";

export default async function Profile() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/profile");
  return (
    <>
      <Header />
      <main className="cq-profile">
        <div className="pf-title">
          <h1>My profile</h1>
          <Account email={user.email} />
        </div>
        <div className="pf-grid">
          <MyHero />
          <LinkedClassRewards />
        </div>
        <div style={{marginTop:16}}><PublicRewardsLink signedIn/></div>
      </main>
    </>
  );
}

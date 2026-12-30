import Link from "next/link";
import { Header } from "@/components/Header";
import { PublicRewardsLink } from "@/components/PublicRewardsLink";
import { getCurrentUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Account } from "./Account";
import { ProfileHeroAndRewards } from "./ProfileHeroAndRewards";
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
        <div style={{marginBottom:16}}><Link className="pf-action" href="/profile/collection">My Hero Collection →</Link></div>
        <ProfileHeroAndRewards account={user.id}/>
        <div style={{marginTop:16}}><PublicRewardsLink signedIn/></div>
      </main>
    </>
  );
}

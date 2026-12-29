import { MyHero } from "./MyHero";
import { sectionKeys, studentSections } from "@/classroom/studentSections";
const cards = {
  shop: [
    "M3 10l3-6h12l3 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M5 13v7h14v-7M10 20v-5h4v5",
    "Pets, gear and outfits for earned coins.",
  ],
  collection: [
    "M3 5h13v16H3zM7 2h13v15M9.5 9l1.3 2.6 2.7.4-2 2 .5 3-2.5-1.4L7 17l.5-3-2-2 2.7-.4z",
    "See owned, equipped and locked heroes.",
  ],
  progress: [
    "M3 20h18M6 16v-4m6 4V8m6 8V4",
    "Results, missions and class rankings.",
  ],
};
import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import "@/classroom/style.css";
import "./profile.css";

export default async function Profile() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/profile");
  return (
    <>
      <Header />
      <main className="desk stack cq-profile">
        <div className="profile-id">
          <span aria-hidden>{user.email?.[0]?.toUpperCase() || "★"}</span>
          <div>
            <h1>My profile</h1>
            <p>{user.email}</p>
          </div>
        </div>
        <MyHero />
        <div className="line">
          <h2>Class rewards</h2>
          <small>Student verification required</small>
        </div>
        <div className="profile-links">
          {sectionKeys.map((key) => (
            <a key={key} href={"/student?section=" + key}>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
                strokeLinecap="round"
                aria-hidden
              >
                <path d={cards[key][0]} />
              </svg>
              <div>
                <h2>{studentSections[key]}</h2>
                <p>{cards[key][1]}</p>
              </div>
              <span aria-hidden>→</span>
            </a>
          ))}
        </div>
        <p>
          Use a current or past class game code, student ID and PIN. Coins
          belong to one student in one class.
        </p>
      </main>
    </>
  );
}

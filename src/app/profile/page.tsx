import { Header } from "@/components/Header";
import Link from "next/link";
import { getCurrentUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Account } from "./Account";
import { MyHero } from "./MyHero";
import {
  studentSections,
  type StudentSection,
} from "@/classroom/studentSections";
import "./profile.css";

const destinations: [StudentSection, string, string][] = [
  ["progress", "Results, missions and rankings", "M4 20v-6m7 6V9m7 11V4"],
  [
    "collection",
    "Owned and locked heroes",
    "M3 5h13v16H3zM7 2h13v15M9.5 9l1.3 2.6 2.7.4-2 2 .5 3-2.5-1.4L7 17l.5-3-2-2 2.7-.4z",
  ],
  [
    "shop",
    "Spend earned coins on gear and pets",
    "M3 10l3-6h12l3 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M5 13v7h14v-7M10 20v-5h4v5",
  ],
];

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
          <section className="pf-rewards">
            <span className="pf-tag">For students</span>
            <h2>Class rewards</h2>
            <Link href="/my-classes" className="pf-action">My Classes · Link student account →</Link>
            <p>Use linked class access for your existing results. The legacy PIN route remains available for rewards and guests.</p>
            <form action="/student" method="get">
              <fieldset>
                <legend>Choose what to open after verification</legend>
                {destinations.map(([key, detail, path]) => (
                  <label key={key}>
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      aria-hidden
                    >
                      <path d={path} />
                    </svg>
                    <span>
                      {studentSections[key]}
                      <small>{detail}</small>
                    </span>
                    <input
                      type="radio"
                      name="section"
                      value={key}
                      defaultChecked={key === "progress"}
                    />
                  </label>
                ))}
              </fieldset>
              <button className="pf-action">Verify student access →</button>
              <p>
                Use a current or past room code, student ID and PIN. Rewards
                stay with that student in that class.
              </p>
            </form>
          </section>
        </div>
      </main>
    </>
  );
}

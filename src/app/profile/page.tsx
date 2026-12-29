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
        <div className="profile-links">
          <a href="/heroes">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <path
                fill="#b5a2ff"
                d="M17 13 40 27h20l23-14 2 46-35 31-35-31z"
              />
              <path
                fill="#f8edff"
                d="m15 48 23 7 12 10 12-10 23-7-7 23-28 19-28-19z"
              />
              <path fill="#ffd56b" d="m30 13 12 7 8-15 8 15 12-7-4 18H34z" />
              <path
                stroke="#151734"
                strokeWidth="7"
                strokeLinecap="round"
                d="M33 45v6m34-6v6M46 68h8"
              />
            </svg>
            <h2>Hero Studio</h2>
            <p>Customize your hero and preview the look on this device.</p>
            <strong>Open studio →</strong>
          </a>
          <a href="/student">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <path
                d="M20 78h60M28 60V51m21 9V40m21 20V25"
                stroke="#77efda"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                fill="#ffda7a"
                d="m30 11 4 10 11 4-11 4-4 10-4-10-11-4 11-4z"
              />
            </svg>
            <h2>My progress</h2>
            <p>Verify your student ID and PIN to see your results.</p>
            <strong>Verify student access →</strong>
          </a>
        </div>
      </main>
    </>
  );
}

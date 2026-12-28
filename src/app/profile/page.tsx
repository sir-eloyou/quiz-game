import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import "@/classroom/style.css";
export default async function Profile() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/profile");
  return (
    <>
      <Header />
      <main className="desk stack">
        <h1>Profile</h1>
        <p>{user.email}</p>
        <a className="sheet" href="/heroes">
          Hero Studio →
        </a>
        <a className="sheet" href="/student">
          My progress · Verify your student ID and PIN →
        </a>
      </main>
    </>
  );
}

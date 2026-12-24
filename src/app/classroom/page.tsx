import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import Desk from "@/classroom/Desk";
import "@/classroom/style.css";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ report?: string; create?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/classroom");
  const params = await searchParams;
  return (
    <>
      <Header />
      <Desk
        key={JSON.stringify(params)}
        email={user.email || ""}
        report={params.report}
        create={!!params.create}
      />
    </>
  );
}

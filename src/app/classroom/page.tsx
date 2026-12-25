import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import Desk from "@/classroom/Desk";
import "@/classroom/style.css";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ report?: string; create?: string; tab?: string }>;
}) {
  const user = await getCurrentUser();
  const params = await searchParams;
  const archive = params.tab === "archive" && !params.report && !params.create;
  if (!user)
    redirect(
      archive
        ? "/login?next=" + encodeURIComponent("/classroom?tab=archive")
        : "/login?next=/classroom",
    );
  return (
    <>
      <Header />
      <Desk
        key={JSON.stringify(params)}
        email={user.email || ""}
        archive={archive}
        report={params.report}
        create={!!params.create}
      />
    </>
  );
}

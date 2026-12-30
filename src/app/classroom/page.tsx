import { sectionFor, sectionUrl } from "@/classroom/tabs";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import Desk from "@/classroom/Desk";
import "@/classroom/style.css";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ report?: string; create?: string; tab?: string; classId?: string }>;
}) {
  const user = await getCurrentUser();
  const params = await searchParams;
  const tab = sectionFor(params.tab);
  const report =
    typeof params.report === "string" && /^\d{7}$/.test(params.report)
      ? params.report
      : undefined;
  if (!user)
    redirect(
      "/login?next=" +
        encodeURIComponent(
          params.create ? "/classroom?create=1" : sectionUrl(tab, report),
        ),
    );
  return (
    <>
      <Header />
      <Desk
        key={JSON.stringify(params)}
        email={user.email || ""}
        ownerId={user.id}
        initialTab={tab}
        initialClassId={params.classId}
        report={report}
        create={!!params.create}
      />
    </>
  );
}

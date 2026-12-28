import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/supabase/server";
import { Library } from "@/classroom/Sharing";
import "@/classroom/style.css";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ class?: string }>;
}) {
  const params = await searchParams;
  return (
    <>
      <Header />
      <Library signedIn={!!(await getCurrentUser())} classId={params.class} />
    </>
  );
}

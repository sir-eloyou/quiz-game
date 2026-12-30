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
  const user=await getCurrentUser();
  return (
    <>
      <Header />
      <Library signedIn={!!user&&!user.is_anonymous} account={user&&!user.is_anonymous?user.id:undefined} classId={params.class} />
    </>
  );
}

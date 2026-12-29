import { getCurrentUser } from "@/lib/supabase/server";
import Room from "@/classroom/Room";
import "@/classroom/style.css";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ student?: string }>;
}) {
  return (
    <Room account={(await getCurrentUser())?.id ?? "guest"}
      code={(await params).code}
      student={(await searchParams).student === "1"}
    />
  );
}

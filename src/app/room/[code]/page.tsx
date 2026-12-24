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
    <Room
      code={(await params).code}
      student={(await searchParams).student === "1"}
    />
  );
}

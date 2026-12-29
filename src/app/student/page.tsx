import Student from "@/classroom/Student";
import { getCurrentUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import "@/classroom/style.css";
import "./student.css";

export default async function StudentPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; demo?: string; section?: string; link?:string }>;
}) {
  const { code, demo, section,link } = await searchParams;
  const linkId=typeof link==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(link)?link:undefined;
  if(linkId&&!await getCurrentUser())redirect("/login?next="+encodeURIComponent("/student?link="+linkId+"&section="+(section==="shop"||section==="collection"?section:"progress")));
  return (
    <Student
      initialSection={
        section === "shop" || section === "collection" ? section : "progress"
      }
      demo={!linkId&&demo === "1"}
      linkId={linkId}
      code={typeof code === "string" && /^\d{7}$/.test(code) ? code : ""}
    />
  );
}

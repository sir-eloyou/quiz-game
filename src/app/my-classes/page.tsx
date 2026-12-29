import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import StudentIdentity from "@/classroom/StudentIdentity";
import "./identity.css";

export default async function MyClassesPage({searchParams}:{searchParams:Promise<{tab?:string;section?:string}>}) {
  const user=await getCurrentUser();
  if(!user) redirect("/login?next=/my-classes");
  const {tab,section}=await searchParams;
  return <><Header/><StudentIdentity initialTab={tab==="teacher"?"teacher":"joined"} initialSection={section==="progress"||section==="collection"||section==="shop"?section:undefined}/></>;
}

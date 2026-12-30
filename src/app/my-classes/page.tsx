import {Header} from "@/components/Header";
import {getCurrentUser} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
const UUID_CODE=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
import StudentIdentity from "@/classroom/StudentIdentity";
import "./identity.css";
export default async function MyClassesPage({searchParams}:{searchParams:Promise<{tab?:string;section?:string;classId?:string}>}){
 const user=await getCurrentUser(),{tab,section,classId}=await searchParams;
 if(!user||user.is_anonymous)redirect("/login?next=/my-classes");
 if(tab==="teacher")redirect(classId&&UUID_CODE.test(classId)?"/classroom/classes/"+classId+"?tab=links":"/classroom?tab=classes");
 return <><Header/><StudentIdentity account={user.id} initialSection={section==="progress"||section==="collection"||section==="shop"?section:undefined}/></>;
}

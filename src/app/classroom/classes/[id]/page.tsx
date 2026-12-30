import Link from "next/link";
import {redirect} from "next/navigation";
import {Header} from "@/components/Header";
import {createClient,getCurrentUser} from "@/lib/supabase/server";
const UUID_CODE=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
import {TeacherStudentLinks} from "@/classroom/TeacherStudentLinks";
import "../../../my-classes/identity.css";
import "@/classroom/style.css";
export default async function Page({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const user=await getCurrentUser();
 if(!user||user.is_anonymous)redirect("/login?next="+encodeURIComponent("/classroom/classes/"+id+"?tab=links"));
 if(!UUID_CODE.test(id))redirect("/classroom?tab=classes");
 const db=await createClient(),{data,error}=await db.rpc("quest_student_identity",{op:"teacher_classes",args:{}});
 const current=!error&&!data?.error&&Array.isArray(data?.classes)?data.classes.find((c:{id:string})=>c.id===id):null;
 if(!current)redirect("/classroom?tab=classes");
 return <><Header/><TeacherStudentLinks account={user.id} current={current}/></>;
}

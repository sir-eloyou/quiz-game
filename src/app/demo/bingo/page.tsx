export const dynamic="force-dynamic";
import {redirect} from "next/navigation";
import {Header} from "@/components/Header";
import {getCurrentUser} from "@/lib/supabase/server";
import {BingoDemoHost} from "@/classroom/BingoDemoHost";
import "@/classroom/style.css";
export default async function Page(){
 const user=await getCurrentUser();
 if(!user||user.is_anonymous)redirect("/login?next="+encodeURIComponent("/demo/bingo"));
 return <><Header/><BingoDemoHost/></>;
}

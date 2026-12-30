import {Header} from "@/components/Header";
import {getCurrentUser} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import {PublicOwnership} from "@/classroom/PublicOwnership";
import "@/classroom/style.css";
export default async function Page(){const user=await getCurrentUser();if(!user||user.is_anonymous)redirect("/login?next=/classroom/public");return <><Header/><PublicOwnership account={user.id}/></>;}

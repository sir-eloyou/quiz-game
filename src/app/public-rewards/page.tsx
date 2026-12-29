import {Header} from "@/components/Header";
import {getCurrentUser} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import PublicRewards from "./PublicRewards";
import "@/classroom/style.css";
import "./public-rewards.css";
export default async function Page(){const user=await getCurrentUser();if(!user)redirect("/login?next=/public-rewards");return <><Header/><PublicRewards/></>}

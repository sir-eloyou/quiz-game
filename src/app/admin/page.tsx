import { Header } from "@/components/Header";
import { moderationAccess } from "@/lib/supabase/moderation";
import { ReviewWorkspace } from "@/classroom/ReviewWorkspace";
import { redirect } from "next/navigation";
import "@/classroom/style.css";
export default async function AdminPage() {
 const {user,role}=await moderationAccess();
 if(!user)redirect("/login?next=/admin");
 if(role!=="master")redirect(role==="reviewer"?"/review":"/library");
 return <><Header/><ReviewWorkspace role="master" account={user.id}/></>;
}

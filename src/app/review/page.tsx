import { Header } from "@/components/Header";
import { moderationAccess } from "@/lib/supabase/moderation";
import { ReviewWorkspace } from "@/classroom/ReviewWorkspace";
import { redirect } from "next/navigation";
import "@/classroom/style.css";
export default async function ReviewPage() {
 const {user,role}=await moderationAccess();
 if(!user)redirect("/login?next=/review");
 if(role!=="reviewer")redirect(role==="master"?"/admin":"/library");
 return <><Header/><ReviewWorkspace role="reviewer" account={user.id}/></>;
}

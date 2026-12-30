import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { PersonalCollection } from "./PersonalCollection";
import "../profile.css";
import "../hero-vault.css";
import "./collection.css";
export default async function CollectionPage({searchParams}:{searchParams:Promise<{tab?:string}>}){
 const requestedTab=(await searchParams).tab;
 const initialTab=requestedTab==="progress"?"progress":"hero";
 const user=await getCurrentUser();
 if(!user || user.is_anonymous)redirect(initialTab==="progress"?"/login?next="+encodeURIComponent("/profile/collection?tab=progress"):"/login?next=/profile/collection");
 return <><Header/><main className="cq-profile collection-main"><PersonalCollection key={user.id+":"+initialTab} account={user.id} initialTab={initialTab}/></main></>;
}

import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { PersonalCollection } from "./PersonalCollection";
import "../profile.css";
import "../hero-vault.css";
import "./collection.css";
export default async function CollectionPage({searchParams}:{searchParams:Promise<{tab?:string;section?:string}>}){
 const params=await searchParams;const requestedTab=params.tab??params.section;
 const initialTab=requestedTab==="progress"?"progress":requestedTab==="mastery"?"mastery":"hero";
 const user=await getCurrentUser();
 if(!user || user.is_anonymous)redirect(initialTab!=="hero"?"/login?next="+encodeURIComponent("/profile/collection?tab="+initialTab):"/login?next=/profile/collection");
 return <><Header/><main className="cq-profile collection-main"><PersonalCollection key={user.id+":"+initialTab} account={user.id} initialTab={initialTab}/></main></>;
}

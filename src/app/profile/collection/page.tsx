import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { PersonalCollection } from "./PersonalCollection";
import "../profile.css";
import "../hero-vault.css";
import "./collection.css";
export default async function CollectionPage(){
 const user=await getCurrentUser();
 if(!user || user.is_anonymous)redirect("/login?next=/profile/collection");
 return <><Header/><main className="cq-profile collection-main"><PersonalCollection key={user.id} account={user.id}/></main></>;
}

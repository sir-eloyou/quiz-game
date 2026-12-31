import {notFound,redirect} from "next/navigation";
import {Header} from "@/components/Header";
import {BingoPublicHost} from "@/classroom/BingoPublicHost";
import {getCurrentUser} from "@/lib/supabase/server";
export default async function Page({params}:{params:Promise<{code:string}>}){
 const {code}=await params;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(code))notFound();
 const user=await getCurrentUser();
 if(!user||user.is_anonymous)redirect("/login?next="+encodeURIComponent("/bingo/host/"+code));
 return <><Header/><BingoPublicHost code={code}/></>;
}

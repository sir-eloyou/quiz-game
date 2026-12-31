import {notFound,redirect} from "next/navigation";
import {Header} from "@/components/Header";
import {homeGameMode} from "@/lib/homeGameModes";
import {UnifiedHostSetup} from "@/components/UnifiedHostSetup";
import {createClient,isSupabaseConfigured} from "@/lib/supabase/server";
const UUID=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
export default async function Page({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{mode?:string}>}){
 const {id}=await params;
 const initialMode=homeGameMode((await searchParams).mode);
 if(!UUID.test(id))notFound();
 if(!isSupabaseConfigured())redirect("/login");
 const client=await createClient();
 const {data:{user}}=await client.auth.getUser();
 if(!user)redirect("/login?next="+encodeURIComponent("/quizzes/"+id+"/host"));
 const {data:quiz}=await client.from("quizzes").select("id,title,questions(count)").eq("id",id).eq("owner",user.id).maybeSingle();
 if(!quiz)notFound();
 const {data,error}=await client.from("desk_docs").select("data").eq("kind","class").eq("owner",user.id);
 const classes=error?[]:(data??[]).map(x=>x.data as {id:string;name:string;students?:unknown[];archived?:boolean}).filter(x=>!x.archived).map(x=>({id:x.id,name:x.name,count:x.students?.length??0}));
 return <><Header/>{error&&<p role="alert">Could not load classes. Refresh before choosing a class.</p>}<UnifiedHostSetup initialMode={initialMode} quiz={{id:quiz.id,title:quiz.title,count:quiz.questions?.[0]?.count??0}} classes={classes}/></>
}

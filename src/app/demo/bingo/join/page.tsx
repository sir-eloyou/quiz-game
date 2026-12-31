export const dynamic="force-dynamic";
import {Header} from "@/components/Header";
import {JoinForm} from "@/components/JoinForm";
import {getCurrentUser} from "@/lib/supabase/server";
import "@/classroom/style.css";
export default async function Page(){
 const user=await getCurrentUser();
 return <><Header/><main className="mx-auto w-full max-w-4xl px-4 pt-8 pb-20 sm:px-6">
  <div className="sheet stack"><a href="/demos">← Demo library</a><h1>Join Scripture Bingo demo</h1>
  <p>Enter the game code shown by the host. A guest nickname is enough; no class PIN is required.</p></div>
  <JoinForm account={user?.id??"guest"}/>
 </main></>;
}

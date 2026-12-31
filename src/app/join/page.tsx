import { getCurrentUser } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { JoinForm } from "@/components/JoinForm";
import { JoinCodeEntry } from "@/components/JoinCodeEntry";
import { parseJoinEntry } from "@/lib/joinEntry";
import "@/classroom/style.css";

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; hero?: string; code?: string; link?:string; play?:string; entry?:string }>;
}) {
  const { hero, code, type, link, play } = await searchParams;
  const user=await getCurrentUser();
  const parsed=code?parseJoinEntry(code):null;
  // A confirmed game route keeps the existing nickname, hero and class PIN flow.
  const validLink=typeof link==="string"&&/^[0-9a-f-]{36}$/i.test(link)?link:undefined;
  const direct=!!validLink&&!type || parsed?.kind==="room"&&!type || play==="1"&&parsed?.kind==="room";
  const initialValue=code&&type==="class"?"#invite="+code:code&&type==="quiz"?"#quiz="+code:code||"";
  return <>
    <Header />
    <main className="mx-auto w-full max-w-4xl px-4 pt-8 pb-20 sm:px-6">
      {direct?<JoinForm account={user?.id??"guest"} hero={hero} initialCode={parsed?.value}
        initialLink={validLink}/>
       :<JoinCodeEntry initialValue={initialValue} hero={hero} signedIn={!!user&&!user.is_anonymous}/>}
    </main>
  </>;
}

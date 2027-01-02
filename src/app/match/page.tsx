import { Header } from "@/components/Header";
import "@/classroom/style.css";
import Match from "./Match";
import {getCurrentUser} from "@/lib/supabase/server";
export default async function Page({searchParams}:{searchParams:Promise<{flow?:string}>}) {
  const [user,params]=await Promise.all([getCurrentUser(),searchParams]);
  return (
    <>
      <Header />
      <Match initialHomeFlow={params.flow==="home"} signedIn={!!user&&!user.is_anonymous} account={user&&!user.is_anonymous?user.id:undefined}/>
    </>
  );
}

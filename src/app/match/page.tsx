import { Header } from "@/components/Header";
import "@/classroom/style.css";
import Match from "./Match";
import {getCurrentUser} from "@/lib/supabase/server";
export default async function Page() {
  const user=await getCurrentUser();
  return (
    <>
      <Header />
      <Match signedIn={!!user&&!user.is_anonymous} account={user&&!user.is_anonymous?user.id:undefined}/>
    </>
  );
}

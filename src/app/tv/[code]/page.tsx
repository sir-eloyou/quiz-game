import {notFound} from "next/navigation";
import TvWatch from "@/app/watch/TvWatch";
export default async function TvCodePage({params}:{params:Promise<{code:string}>}){
  const {code}=await params;
  if(!/^\d{6}$/.test(code))notFound();
  return <TvWatch pairCode={code}/>;
}

import TvCodeEntry from "./TvCodeEntry";
import Link from "next/link";
export default function TvEntry(){
 return <main className="desk stack"><h1>Open spectator TV</h1><p>Enter the six-digit code shown by the host.</p>
  <TvCodeEntry/><Link href="/">← Home</Link>
 </main>;
}


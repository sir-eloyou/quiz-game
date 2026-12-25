import Link from "next/link";
import { Studio } from "@/classroom/Studio";
import "@/classroom/style.css";

export default function Heroes() {
  return (
    <main className="desk stack">
      <div className="line">
        <Link href="/">← Home</Link>
        <Link className="ml-auto" href="/join">
          Join a game →
        </Link>
      </div>
      <h1>Hero studio</h1>
      <p>
        Try every look and save it on this device. Equip a look in a classroom lobby to save it to your student profile and
        unlock heroes with quiz coins.
      </p>
      <Studio />
    </main>
  );
}

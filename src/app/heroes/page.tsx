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
      <h1>Heroes</h1>
      <p>
        Explore Old Testament, New Testament, Book of Mormon, and Classic heroes. Choose an illustrated character and save it on this device or equip it in the classroom lobby.
      </p>
      <Studio />
    </main>
  );
}

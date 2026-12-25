"use client";
import Link from "next/link";
import { useState } from "react";
import { Roster } from "@/classroom/Roster";
import type { Group } from "@/classroom/model";
import "@/classroom/style.css";
export default function Demo() {
  const [group, save] = useState<Group>({ id: "demo", name: "", students: [] });
  return (
    <main className="desk stack">
      <nav className="line">
        <Link href="/demo">← Classroom demo</Link>
        <Link href="/classroom" className="ml-auto">
          Teacher desk →
        </Link>
      </nav>
      <strong className="gold">
        Demo · Use fictional names. These logins only demonstrate the cards and
        won’t work in a real game.
      </strong>
      <Roster group={group} demo save={save} close={() => {}} />
    </main>
  );
}

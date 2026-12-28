"use client";
import {useState} from "react";
import Link from "next/link";
import { LocalQuizPlayer } from "@/components/LocalQuizPlayer";
import { buildSoloScriptureQuestions } from "@/lib/scriptureDemo";
import type { LocalQuestion } from "@/lib/local-play";
export default function LocalPlayDemo(){
 const [sample]=useState<LocalQuestion[]>(()=>buildSoloScriptureQuestions(Math.floor(Math.random()*4294967296)));
 return <main className="mx-auto max-w-5xl px-4 py-6"><Link href="/demo" className="text-white/80">← Classroom demo</Link><p className="mt-2 text-sm text-white/70">Scripture practice · multiple choice and true/false. Try the classroom demos for more question formats.</p><LocalQuizPlayer title="Scripture practice · Demo" questions={sample} onBack={()=>location.assign("/demo")}/></main>;
}

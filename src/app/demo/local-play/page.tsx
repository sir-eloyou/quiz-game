"use client";
import Link from "next/link";
import { LocalQuizPlayer } from "@/components/LocalQuizPlayer";
import type { LocalQuestion } from "@/lib/local-play";
const sample:LocalQuestion[]=[
 {text:"Which planet is closest to the Sun?",timeLimit:20,options:[{text:"Mercury",isCorrect:true},{text:"Venus",isCorrect:false},{text:"Mars",isCorrect:false},{text:"Earth",isCorrect:false}]},
 {text:"What is 2 + 3?",timeLimit:20,options:[{text:"4",isCorrect:false},{text:"5",isCorrect:true},{text:"6",isCorrect:false},{text:"7",isCorrect:false}]},
];
export default function LocalPlayDemo(){
 return <main className="mx-auto max-w-5xl px-4 py-6"><Link href="/demo" className="text-white/80">← Classroom demo</Link><LocalQuizPlayer title="Quick local quiz · Demo" questions={sample} onBack={()=>location.assign("/demo")}/></main>;
}

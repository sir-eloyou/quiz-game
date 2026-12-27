import Link from "next/link";
export function HostQuizButton({quizId}:{quizId:string}){
 return <Link href={"/quizzes/"+quizId+"/host"} className="rounded-2xl bg-sun-400 px-4 py-2.5 font-display text-sm font-bold text-stage-900 shadow-[0_3px_0_#b57f00] transition hover:bg-sun-500 active:translate-y-0.5 active:shadow-none">Host game</Link>
}

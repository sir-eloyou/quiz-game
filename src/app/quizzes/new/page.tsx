import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { QuizEditor } from "@/components/QuizEditor";
import { newQuestion } from "@/lib/quiz";
import { getCurrentUser } from "@/lib/supabase/server";

export default async function NewQuizPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/quizzes/new");

  return (
    <>
      <Header />
      <QuizEditor
        initial={{
          id: null,
          title: "",
          questions: [newQuestion(), newQuestion()],
        }}
      />
    </>
  );
}

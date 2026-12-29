"use client";
import { useRouter } from "next/navigation";
import { deleteQuizAction, deleteClassicGame } from "@/app/quizzes/actions";
import { DeleteAction } from "./DeleteAction";

export function DeleteQuizButton({
  quizId,
  title,
  disabled,
  after,
  compact = false,
}: {
  quizId: string;
  title: string;
  disabled?: boolean;
  after?: () => void;
  compact?: boolean;
}) {
  const router = useRouter();
  return (
    <DeleteAction
      kind="quiz"
      name={title || "Untitled quiz"}
      disabled={disabled}
      children={compact ? <><span className="cq-action-full">Delete quiz</span><span className="cq-action-short" aria-hidden="true">Delete</span></> : undefined}
      impact="Deletes the classic questions, options and all linked classic games, players and answers. Classroom copies stay available."
      onDelete={async () => {
        const res = await deleteQuizAction(quizId);
        if (!res.ok) throw Error(res.error || "Could not delete quiz.");
        after?.();
        router.refresh();
      }}
    />
  );
}
export function DeleteClassicGame({
  id,
  name,
  leave = false,
  after,
}: {
  id: string;
  name: string;
  leave?: boolean;
  after?: () => void;
}) {
  const router = useRouter();
  return (
    <DeleteAction
      kind="game"
      name={name}
      impact="Closes the classic room and deletes its players, scores and answers. The quiz stays available."
      onDelete={async () => {
        const res = await deleteClassicGame(id);
        if (!res.ok) throw Error(res.error);
        after?.();
        if (leave) router.replace("/classroom?tab=history");
        router.refresh();
      }}
    />
  );
}

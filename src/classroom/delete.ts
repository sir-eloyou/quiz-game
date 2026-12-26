import { db, type Group, type Quiz, type Game } from "./model";

type Removal =
  | { kind: "quiz"; id: string; expected: Quiz }
  | { kind: "class"; id: string; expected: Group }
  | { kind: "student"; id: string; expected: Group; student: string }
  | { kind: "game"; code: string; created: Game["created"] };

export async function removeItem(args: Removal): Promise<Group | undefined> {
  const { data, error } = await db().rpc("quiz_teacher_delete", { args });
  if (error) throw Error(error.message);
  if (
    args.kind === "student" &&
    data?.id === args.id &&
    Array.isArray(data.students)
  )
    return data;
  if (data !== true || args.kind === "student")
    throw Error("Deletion was not confirmed. Refresh and try again.");
}

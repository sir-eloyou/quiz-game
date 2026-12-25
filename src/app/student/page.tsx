import Student from "@/classroom/Student";
import "@/classroom/style.css";
import "./student.css";

export default async function StudentPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code } = await searchParams;
  return (
    <Student
      code={typeof code === "string" && /^\d{7}$/.test(code) ? code : ""}
    />
  );
}

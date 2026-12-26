import Student from "@/classroom/Student";
import "@/classroom/style.css";
import "./student.css";

export default async function StudentPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; demo?: string }>;
}) {
  const { code, demo } = await searchParams;
  return (
    <Student
      demo={demo === "1"}
      code={typeof code === "string" && /^\d{7}$/.test(code) ? code : ""}
    />
  );
}

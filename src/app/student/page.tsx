import Student from "@/classroom/Student";
import "@/classroom/style.css";
import "./student.css";

export default async function StudentPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; demo?: string; section?: string }>;
}) {
  const { code, demo, section } = await searchParams;
  return (
    <Student
      initialSection={
        section === "shop" || section === "collection" ? section : "progress"
      }
      demo={demo === "1"}
      code={typeof code === "string" && /^\d{7}$/.test(code) ? code : ""}
    />
  );
}

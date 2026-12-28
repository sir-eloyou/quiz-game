import { AccessCode } from "@/classroom/Sharing";
import "@/classroom/style.css";
import { Header } from "@/components/Header";
import { JoinForm } from "@/components/JoinForm";

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; hero?: string; code?: string }>;
}) {
  const { hero, code, type } = await searchParams;
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-4xl px-4 pt-8 pb-20 sm:px-6">
        <div className="desk stack quest-entry">
          <nav className="line sheet quest-join-options" aria-label="Join options">
            <a href="/join" aria-current={!type ? "page" : undefined}>
              Live game PIN
            </a>
            <a
              href="/join?type=class"
              aria-current={type === "class" ? "page" : undefined}
            >
              Class invite
            </a>
            <a
              href="/join?type=quiz"
              aria-current={type === "quiz" ? "page" : undefined}
            >
              Quiz link or code
            </a>
          </nav>
          {(type === "class" || type === "quiz") && (
            <div className="sheet">
              <AccessCode invite={type === "class"} />
            </div>
          )}
        </div>
        {type !== "class" && type !== "quiz" && (
          <JoinForm hero={hero} initialCode={code} />
        )}
      </main>
    </>
  );
}

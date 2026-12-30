import { getCurrentUser } from "@/lib/supabase/server";
import { AccessCode } from "@/classroom/Sharing";
import "@/classroom/style.css";
import { Header } from "@/components/Header";
import { JoinForm } from "@/components/JoinForm";

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; hero?: string; code?: string; link?:string }>;
}) {
  const { hero, code, type,link } = await searchParams;
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-4xl px-4 pt-8 pb-20 sm:px-6">
        <div className="desk stack quest-entry">
          <nav className="join-segments" aria-label="Join options">
            <a href="/join" aria-current={type !== "quiz" && type !== "class" ? "page" : undefined}>
              Game code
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
          <JoinForm account={(await getCurrentUser())?.id ?? "guest"} hero={hero} initialCode={code} initialLink={typeof link==="string"&&/^[0-9a-f-]{36}$/i.test(link)?link:undefined} />
        )}
      </main>
    </>
  );
}

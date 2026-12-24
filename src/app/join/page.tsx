import { Header } from "@/components/Header";
import { JoinForm } from "@/components/JoinForm";

export default async function JoinPage({searchParams}: {searchParams: Promise<{hero?: string}>}) {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-4xl px-4 pt-8 pb-20 sm:px-6">
        <JoinForm hero={(await searchParams).hero} />
      </main>
    </>
  );
}
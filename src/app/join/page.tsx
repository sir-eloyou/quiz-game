import { Header } from "@/components/Header";
import { JoinForm } from "@/components/JoinForm";

export default function JoinPage() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-md px-4 pt-8 pb-20 sm:px-6">
        <JoinForm />
      </main>
    </>
  );
}
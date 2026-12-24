import { Header } from "@/components/Header";
import { PlayLobby } from "@/components/PlayLobby";

export default async function PlayPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <>
      <Header />
      <PlayLobby code={code} />
    </>
  );
}
import type { HomeGameMode } from "@/lib/homeGameModes";

const art: Record<HomeGameMode, string> = {
  classic: "classic", racing: "race", tug: "tug", boss: "boss", bingo: "bingo",
};

/** Shared artwork for discovery and host setup. Still art also respects OS motion settings. */
export function GameArtwork({mode, still=false, className=""}:{
  mode:HomeGameMode; still?:boolean; className?:string;
}) {
  const base="/game-scenes/"+art[mode];
  return <picture className={"cq-mode-art "+className}>
    <source media="(prefers-reduced-motion: reduce)" srcSet={base+"-still.svg"}/>
    <img src={base+(still?"-still":"")+".svg"} alt="" width={300} height={180}/>
  </picture>;
}

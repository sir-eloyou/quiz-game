"use client";

import { useHeroMove } from "./useHeroMove";
import {useDataSaver,isDataSaverEnabled} from "@/lib/dataSaver";
import {
  Component,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import { CharacterPicture } from "@/components/CharacterPicture";
import {
  characterName,
  isCharacterId,
  isCharacterColor,
  isCharacterItem,
  type CharacterColorId,
  type CharacterId,
  type CharacterItemId,
} from "@/lib/characters";

const Character3D = dynamic(() => import("@/components/Character3D"), {
  ssr: false,
  loading: () => null,
});

class AvatarErrorBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function CharacterAvatar({
  characterId,
  color,
  face,
  rewards,
  hair,
  outfit,
  item,
  size = 40,
  clip = "Idle",
  loop = true,
  turn = false,
  forcePicture = false,
  podiumFrame = false,
  className,
}: {
  characterId?: string | null;
  color?: string | null;
  face?: string;
  rewards?: string;
  hair?: string;
  outfit?: string;
  item?: string | null;
  size?: number;
  clip?: string;
  loop?: boolean;
  turn?: boolean;
  forcePicture?: boolean;
  podiumFrame?: boolean|number;
  className?: string;
}) {
  const cid = (isCharacterId(characterId) ? characterId : "fox") as CharacterId;
  const ccol = (isCharacterColor(color) ? color : undefined) as
    CharacterColorId | undefined;
  const citem = (isCharacterItem(item) ? item : "none") as CharacterItemId;

  const saver=useDataSaver();
  const [canRender3D, setCanRender3D] = useState<boolean|null>(null);
  const [failed, setFailed] = useState(false);
  const [readyId,setReadyId]=useState<CharacterId|null>(null);
  const onReady=useCallback((id: CharacterId)=>setReadyId(id),[]);

  useEffect(() => {
    if (saver || isDataSaverEnabled() || forcePicture || size <= 64) {setCanRender3D(false);return;}
    let ok = false;
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2");
      ok = Boolean(gl);
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      ok = false;
    }
    setCanRender3D(ok);
  }, [forcePicture, size,saver]);

  const handleError = useCallback(() => setFailed(true), []);

  const show3d = !saver && !forcePicture && size > 64 && canRender3D && !failed;

  const { move, perform } = useHeroMove(cid);
  const action = move === "Idle" ? clip : move;
  const controls = {
    role: "button",
    tabIndex: 0,
    "aria-label": "Random move with " + characterName(cid),
    onClick: perform,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        perform();
      }
    },
  };
  // Avoid flashing the illustration during the cinematic GLB load.
  if (podiumFrame && !saver && !forcePicture && size>64 && canRender3D===null) return null;
  if (!show3d) {
    return (
      <div
        {...controls}
        data-renderer="illustration" data-hero={cid}
        className={className}
        data-reaction={action}
        style={{ width: size, height: size }}
      >
        <CharacterPicture
          characterId={cid}
          color={ccol}
          face={face}
          rewards={rewards}
          hair={hair}
          outfit={outfit}
          item={citem}
          clip={action}
          className="h-full w-full"
        />
      </div>
    );
  }

  return (
    <div {...controls} data-renderer={readyId===cid?"3d":"loading"} data-hero={cid} className={className} data-reaction={action} style={{width:size,height:size,position:"relative"}}>
      {!podiumFrame&&readyId!==cid&&<CharacterPicture characterId={cid} color={ccol} face={face} rewards={rewards} hair={hair} outfit={outfit} item={citem} clip={action} className="absolute inset-0 h-full w-full" />}
      <div style={{position:"absolute",inset:0,opacity:readyId===cid?1:0}}>
      <AvatarErrorBoundary onError={handleError}>
        <Character3D
          characterId={cid}
          color={ccol}
          face={face}
          rewards={rewards}
          hair={hair}
          outfit={outfit}
          item={citem}
          clip={action}
          loop={move === "Idle" && loop}
          turn={turn}
          size={size}
          podiumFrame={podiumFrame}
          onReady={onReady}
        />
      </AvatarErrorBoundary>
      </div>
    </div>
  );
}

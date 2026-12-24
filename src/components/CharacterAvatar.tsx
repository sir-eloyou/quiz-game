"use client";

import { Component, useCallback, useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { CharacterPicture } from "@/components/CharacterPicture";
import {
  isCharacterId,
  isCharacterColor,
  isCharacterItem,
  type CharacterColorId,
  type CharacterId,
  type CharacterItemId,
} from "@/lib/characters";

const Character3D = dynamic(() => import("@/components/Character3D"), { ssr: false, loading: () => null });

class AvatarErrorBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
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
  item,
  size = 40,
  clip = "Idle",
  loop = true,
  turn = false,
  forcePicture = false,
  className,
}: {
  characterId?: string | null;
  color?: string | null;
  item?: string | null;
  size?: number;
  clip?: string;
  loop?: boolean;
  turn?: boolean;
  forcePicture?: boolean;
  className?: string;
}) {
  const cid = (isCharacterId(characterId) ? characterId : "fox") as CharacterId;
  const ccol = (isCharacterColor(color) ? color : undefined) as CharacterColorId | undefined;
  const citem = (isCharacterItem(item) ? item : "none") as CharacterItemId;

  const [canRender3D, setCanRender3D] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (forcePicture || size <= 64) return;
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
  }, [forcePicture, size]);

  const handleError = useCallback(() => setFailed(true), []);

  const show3d = !forcePicture && size > 64 && canRender3D && !failed;

  if (!show3d) {
    return (
      <div className={className} data-reaction={clip} style={{ width: size, height: size }}>
        <CharacterPicture characterId={cid} color={ccol} item={citem} className="h-full w-full" />
      </div>
    );
  }

  return (
    <div className={className}>
      <AvatarErrorBoundary onError={handleError}>
        <Character3D
          characterId={cid}
          color={ccol}
          item={citem}
          clip={clip}
          loop={loop}
          turn={turn}
          size={size}
        />
      </AvatarErrorBoundary>
    </div>
  );
}
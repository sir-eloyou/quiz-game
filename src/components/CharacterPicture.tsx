import {
  characterDefaultColor,
  characterName,
  colorHex,
  type CharacterColorId,
  type CharacterId,
  type CharacterItemId,
} from "@/lib/characters";

const ACCENT = "#29263f";
const BELLY = "#fff1dc";
const GOLD = "#ffd24a";
const HAT = "#ff4d6d";

// Simple 2D picture of a character. Used as the WebGL fallback and as the small grid icons.
export function CharacterPicture({
  characterId,
  color,
  item = "none",
  className,
  title,
}: {
  characterId: CharacterId;
  color?: CharacterColorId;
  item?: CharacterItemId;
  className?: string;
  title?: string;
}) {
  const body = colorHex(color ?? characterDefaultColor(characterId));
  const label = title ?? characterName(characterId);
  return (
    <svg viewBox="0 0 120 120" role="img" aria-label={label} className={className}>
      <title>{label}</title>
      {/* body */}
      <ellipse cx="60" cy="112" rx="32" ry="24" fill={body} />
      <ellipse cx="60" cy="111" rx="17" ry="16" fill={BELLY} />
      {characterId === "panda" ? (
        <>
          <ellipse cx="34" cy="112" rx="9" ry="20" fill={ACCENT} />
          <ellipse cx="86" cy="112" rx="9" ry="20" fill={ACCENT} />
        </>
      ) : null}
      {characterId === "astronaut" ? (
        <rect x="41" y="88" width="38" height="24" rx="7" fill={ACCENT} />
      ) : null}
      {characterId === "robot" ? <rect x="42" y="90" width="36" height="20" rx="4" fill={BELLY} /> : null}

      {/* head */}
      {characterId === "robot" ? (
        <rect x="28" y="20" width="64" height="64" rx="18" fill={body} />
      ) : (
        <circle cx="60" cy="54" r="32" fill={body} />
      )}

      {/* per-character details */}
      {characterId === "fox" ? (
        <>
          <polygon points="28,38 32,8 54,24" fill={body} />
          <polygon points="92,38 88,8 66,24" fill={body} />
          <polygon points="34,32 35,16 47,25" fill={BELLY} />
          <polygon points="86,32 85,16 73,25" fill={BELLY} />
          <ellipse cx="60" cy="70" rx="17" ry="12" fill={BELLY} />
          <ellipse cx="60" cy="66" rx="5" ry="4" fill={ACCENT} />
          <circle cx="46" cy="52" r="5" fill={ACCENT} />
          <circle cx="74" cy="52" r="5" fill={ACCENT} />
          <circle cx="44.5" cy="50.5" r="1.6" fill={BELLY} />
          <circle cx="72.5" cy="50.5" r="1.6" fill={BELLY} />
        </>
      ) : null}

      {characterId === "panda" ? (
        <>
          <circle cx="30" cy="28" r="11" fill={ACCENT} />
          <circle cx="90" cy="28" r="11" fill={ACCENT} />
          <ellipse cx="46" cy="52" rx="10" ry="12" fill={ACCENT} transform="rotate(-18 46 52)" />
          <ellipse cx="74" cy="52" rx="10" ry="12" fill={ACCENT} transform="rotate(18 74 52)" />
          <circle cx="47" cy="52" r="3.4" fill={BELLY} />
          <circle cx="73" cy="52" r="3.4" fill={BELLY} />
          <ellipse cx="60" cy="72" rx="14" ry="10" fill={BELLY} />
          <ellipse cx="60" cy="68" rx="4" ry="3" fill={ACCENT} />
        </>
      ) : null}

      {characterId === "dino" ? (
        <>
          <polygon points="46,24 60,4 74,24" fill="#ffd84d" />
          <polygon points="30,36 20,16 44,24" fill="#ffd84d" />
          <polygon points="90,36 100,16 76,24" fill="#ffd84d" />
          <ellipse cx="60" cy="70" rx="18" ry="12" fill={body} />
          <circle cx="53" cy="66" r="2.2" fill={ACCENT} />
          <circle cx="67" cy="66" r="2.2" fill={ACCENT} />
          <circle cx="46" cy="50" r="5" fill={ACCENT} />
          <circle cx="74" cy="50" r="5" fill={ACCENT} />
          <circle cx="44.5" cy="48.5" r="1.6" fill={BELLY} />
          <circle cx="72.5" cy="48.5" r="1.6" fill={BELLY} />
        </>
      ) : null}

      {characterId === "robot" ? (
        <>
          <rect x="57" y="6" width="6" height="16" fill={ACCENT} />
          <circle cx="60" cy="7" r="6" fill="#ffe066" />
          <rect x="22" y="46" width="8" height="14" rx="3" fill={ACCENT} />
          <rect x="90" y="46" width="8" height="14" rx="3" fill={ACCENT} />
          <rect x="37" y="42" width="46" height="16" rx="7" fill={ACCENT} />
          <circle cx="50" cy="50" r="4.5" fill="#ffe066" />
          <circle cx="70" cy="50" r="4.5" fill="#ffe066" />
          <rect x="52" y="68" width="16" height="4" rx="2" fill={ACCENT} />
          <circle cx="52" cy="99" r="3" fill={body} />
          <circle cx="60" cy="99" r="3" fill={ACCENT} />
          <circle cx="68" cy="99" r="3" fill={HAT} />
        </>
      ) : null}

      {characterId === "cat" ? (
        <>
          <polygon points="28,38 32,8 54,24" fill={body} />
          <polygon points="92,38 88,8 66,24" fill={body} />
          <polygon points="34,32 35,16 47,25" fill={BELLY} />
          <polygon points="86,32 85,16 73,25" fill={BELLY} />
          <ellipse cx="60" cy="70" rx="15" ry="11" fill={BELLY} />
          <ellipse cx="60" cy="65" rx="4.5" ry="3.5" fill="#ff9fc4" />
          <circle cx="46" cy="50" r="5" fill={ACCENT} />
          <circle cx="74" cy="50" r="5" fill={ACCENT} />
          <circle cx="44.5" cy="48.5" r="1.6" fill={BELLY} />
          <circle cx="72.5" cy="48.5" r="1.6" fill={BELLY} />
          <path d="M36 64 L18 60 M36 70 L18 72 M84 64 L102 60 M84 70 L102 72" stroke={ACCENT} strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : null}

      {characterId === "penguin" ? (
        <>
          <ellipse cx="60" cy="62" rx="26" ry="26" fill={BELLY} />
          <circle cx="48" cy="50" r="4.5" fill={ACCENT} />
          <circle cx="72" cy="50" r="4.5" fill={ACCENT} />
          <circle cx="46.5" cy="48.5" r="1.5" fill={BELLY} />
          <circle cx="70.5" cy="48.5" r="1.5" fill={BELLY} />
          <polygon points="53,64 67,64 60,79" fill="#ff9f43" />
        </>
      ) : null}

      {characterId === "frog" ? (
        <>
          <circle cx="40" cy="28" r="14" fill={body} />
          <circle cx="80" cy="28" r="14" fill={body} />
          <circle cx="40" cy="28" r="8" fill={BELLY} />
          <circle cx="80" cy="28" r="8" fill={BELLY} />
          <circle cx="41" cy="29" r="4.2" fill={ACCENT} />
          <circle cx="79" cy="29" r="4.2" fill={ACCENT} />
          <path d="M38 62 Q60 74 82 62" stroke={ACCENT} strokeWidth="3.5" fill="none" strokeLinecap="round" />
        </>
      ) : null}

      {characterId === "astronaut" ? (
        <>
          <ellipse cx="60" cy="54" rx="25" ry="19" fill={ACCENT} />
          <circle cx="50" cy="54" r="4" fill="#9fe8ff" />
          <circle cx="70" cy="54" r="4" fill="#9fe8ff" />
          <ellipse cx="47" cy="45" rx="6" ry="3" fill={BELLY} opacity="0.85" transform="rotate(-25 47 45)" />
        </>
      ) : null}

      {/* item overlay */}
      {item === "hat" ? (
        <>
          <rect x="28" y="16" width="64" height="9" rx="4.5" fill={HAT} />
          <path d="M40 20 L44 2 L76 2 L80 20 Z" fill={HAT} />
          <rect x="42" y="12" width="36" height="7" fill={ACCENT} />
        </>
      ) : null}
      {item === "glasses" ? (
        <>
          <circle cx="46" cy="52" r="11" fill="none" stroke={ACCENT} strokeWidth="4" />
          <circle cx="74" cy="52" r="11" fill="none" stroke={ACCENT} strokeWidth="4" />
          <line x1="57" y1="52" x2="63" y2="52" stroke={ACCENT} strokeWidth="4" />
        </>
      ) : null}
      {item === "crown" ? (
        <>
          <path d="M38 20 L38 4 L49 13 L60 1 L71 13 L82 4 L82 20 Z" fill={GOLD} />
          <rect x="38" y="17" width="44" height="6" fill={GOLD} />
          <circle cx="60" cy="18" r="3.5" fill={HAT} />
        </>
      ) : null}
    </svg>
  );
}

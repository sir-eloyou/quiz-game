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
  const [hair, skin, iris] = {
    fox: ["#9d3529", "#ffcca4", "#24ced2"],
    panda: ["#352643", "#efaa87", "#f576b5"],
    dino: ["#392555", "#bc704d", "#efae37"],
    robot: ["#97d7ff", "#ffcca4", "#4165ec"],
    cat: ["#582782", "#f9ae92", "#ea65cc"],
    penguin: ["#152754", "#d08c62", "#32cafe"],
    frog: ["#146155", "#ffd2ae", "#99ca36"],
    astronaut: ["#ec6382", "#995138", "#55ddcd"],
  }[characterId];
  return (
    <svg viewBox="0 0 120 120" role="img" aria-label={label} className={className}>
      <title>{label}</title>
      <path fill={body} d="M26 120q0-36 34-36t34 36Z" />
      <ellipse cx="60" cy="94" rx="28" ry="10" fill={ACCENT} />
      <path fill={GOLD} d="M60 89l7 7-7 7-7-7Z"/>
      {characterId==="dino" && <path fill={GOLD} d="M25 33L36 6l9 14L60 0l15 20 9-14 11 27Z"/>}
      <ellipse cx="60" cy="53" rx="50" ry="43" fill={body} />
      {[false,true].map(mirror => (
        <g key={String(mirror)} transform={mirror ? "translate(120 0) scale(-1 1)" : ""}>
          {(characterId==="fox" || characterId==="cat") && <g transform={characterId==="cat" ? "translate(0 6)" : ""}>
            <path fill={body} d="M12 40L10 1l36 21Z"/>
            <path fill={BELLY} d="M18 29L16 11l19 11Z"/>
          </g>}
          {characterId==="panda" && <circle cx="26" cy="21" r="16" fill={ACCENT}/>}
          {characterId==="frog" && <>
            <circle cx="30" cy="20" r="17" fill={body}/>
            <circle cx="30" cy="20" r="11" fill="white"/>
            <circle cx="30" cy="20" r="6" fill={ACCENT}/>
          </>}
          {characterId==="robot" && <path stroke={GOLD} strokeWidth="5" d="M19 43L12 6"/>}
          {["robot","penguin","astronaut"].includes(characterId) && <rect x="5" y="39" width="14" height="31" rx="6" fill={GOLD}/>}
        </g>
      ))}
      <ellipse cx="60" cy="54" rx="43" ry="38" fill={hair} stroke={characterId==="astronaut"?BELLY:"none"} strokeWidth="5"/>
      <ellipse cx="60" cy="61" rx="36" ry="30" fill={skin}/>
      <path fill={hair} d="M19 70Q18 20 60 20T101 72L84 39 80 46 65 33 50 47 49 37 32 47 31 39Z"/>
      {characterId==="penguin" && <ellipse cx="60" cy="17" rx="12" ry="5" fill={GOLD}/>}
      {[46,74].map(x => <g key={x}>
        <ellipse cx={x} cy="55" rx="9" ry="12" fill={ACCENT}/>
        <ellipse cx={x} cy="60" rx="7" ry="6" fill={iris}/>
        <circle cx={x-3} cy="50" r="3.4" fill="white"/>
        <circle cx={x+3} cy="60" r="1.8" fill="white"/>
        <ellipse cx={x<60?35:85} cy="68" rx="6" ry="2.6" fill="#ff8088"/>
      </g>)}
      <path d="M54 72h12q-6 12-12 0Z" fill={ACCENT}/>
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

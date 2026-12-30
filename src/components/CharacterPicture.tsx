import { scriptureHero } from "@/lib/scriptureHeroes";
import { ShopRewardArt } from "./ShopRewardArt";
import { ScripturePicture } from "./ScripturePicture";
import { faceCode } from "@/lib/faces";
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
  face,
  rewards,
  hair: style,
  outfit,
  clip,
  item = "none",
  className,
  title,
}: {
  characterId: CharacterId;
  color?: CharacterColorId;
  face?: string;
  rewards?: string;
  hair?: string;
  outfit?: string;
  clip?: string;
  item?: CharacterItemId;
  className?: string;
  title?: string;
}) {
  const scripture = scriptureHero(characterId);
  if (scripture) return <ScripturePicture hero={scripture} className={className} title={title} color={color} face={face} hairStyle={style} outfit={outfit} item={item} rewards={rewards} />;
  const has = (sku: string) => rewards?.split(",").includes(sku);
  const [shape, eye, pupil, brow, nose, mouth] = faceCode(characterId, face)
    .split("")
    .map(Number);
  const joy = ["Cheer", "Win", "Top move", "Dance"].includes(clip ?? "");
  const body = colorHex(color ?? characterDefaultColor(characterId));
  const label = title ?? characterName(characterId);
  const [hair, skin, iris] = {
    fox: ["#282039", "#ffcfaa", "#3089a8"],
    panda: ["#352643", "#efaa87", "#f576b5"],
    dino: ["#392555", "#bc704d", "#efae37"],
    robot: ["#97d7ff", "#ffcca4", "#4165ec"],
    cat: ["#582782", "#f9ae92", "#ea65cc"],
    penguin: ["#152754", "#d08c62", "#32cafe"],
    frog: ["#146155", "#ffd2ae", "#99ca36"],
    astronaut: ["#ec6382", "#995138", "#55ddcd"],
    bunny: ["#e897cc", "#fdc6a9", "#814dce"],
    bear: ["#542619", "#985239", "#f8b740"],
    bee: ["#362139", "#c27d4e", "#56d0df"],
    mouse: ["#868bb9", "#f3ac86", "#983cbb"],
    dragon: ["#241646", "#804631", "#ff8f42"],
    deer: ["#854530", "#d58d67", "#3fa985"],
    shark: ["#154582", "#ffc398", "#31eada"],
    owl: ["#593588", "#b86b48", "#ffe043"],
    lotus: ["#85234f", "#904435", "#4addd0"],
    comet: ["#a22639", "#ffcaa7", "#6366ff"],
    frost: ["#c4efff", "#a36344", "#289eca"],
    sun: ["#e35829", "#ffbe92", "#38aba4"],
  }[characterId as Exclude<CharacterId, import("@/lib/scriptureHeroes").ScriptureHeroId>];
  const crest: Partial<Record<CharacterId, string>> = {
    dragon: "M10 34L14 1 34 20Z",
    deer: "M27 33L18 1 15 14 6 6 12 23Z",
    shark: "M45 18L67 0 71 18Z",
    owl: "M12 9L60 22 26 32Z",
    comet: "M2 3L30 25 20 36 1 19 13 21Z",
    lotus: "M60 23Q32 20 32 3Q56 6 60 23Z",
    frost: "M25 26L18 9 34 15 42 0 55 21Z",
    sun: "M9 31L6 14 23 16 22 2 42 11 53 0 60 20Z",
  };
  return (
    <svg
      viewBox="0 0 120 120"
      role="img"
      aria-label={label}
      className={className}
    >
      <title>{label}</title>
      {has("wings") && (
        <path
          fill="#65f5e0"
          d="M39 86L2 58Q3 84 37 99M81 86L118 58Q117 84 83 99"
        />
      )}
      <path fill={body} d="M26 120q0-36 34-36t34 36Z" />
      {outfit === "armor" && (
        <path
          fill={BELLY}
          stroke={GOLD}
          strokeWidth="5"
          d="M28 96H92L60 120Z"
        />
      )}
      {outfit === "suit" && <path fill={ACCENT} d="M28 95H92V120H28Z" />}
      <ellipse cx="60" cy="94" rx="28" ry="10" fill={ACCENT} />
      <path fill={GOLD} d="M60 89l7 7-7 7-7-7Z" />
      {outfit === "scarf" && (
        <path fill={HAT} d="M30 87H90V101H48V120H34V101H30Z" />
      )}
      {outfit === "suit" && (
        <path fill={HAT} d="M55 100H65L67 113 60 120 53 113Z" />
      )}
      {characterId === "dino" && (
        <path fill={GOLD} d="M25 33L36 6l9 14L60 0l15 20 9-14 11 27Z" />
      )}
      <ellipse cx="60" cy="53" rx="48" ry="43" fill={hair} />
      {[false, true].map((mirror) => (
        <g
          key={String(mirror)}
          transform={mirror ? "translate(120 0) scale(-1 1)" : ""}
        >
          {(characterId === "fox" || characterId === "cat") && (
            <g transform={characterId === "cat" ? "translate(0 6)" : ""}>
              <path fill={body} d="M12 40L10 1l36 21Z" />
              <path fill={BELLY} d="M18 29L16 11l19 11Z" />
            </g>
          )}
          {crest[characterId] && (characterId !== "shark" || !mirror) && (
            <path
              d={crest[characterId]}
              fill={
                ["owl", "deer"].includes(characterId)
                  ? hair
                  : characterId === "shark"
                    ? body
                    : characterId === "lotus"
                      ? BELLY
                      : characterId === "frost"
                        ? iris
                        : GOLD
              }
            />
          )}
          {["bunny", "mouse", "bear"].includes(characterId) && (
            <ellipse
              cx="23"
              cy="21"
              rx={characterId === "mouse" ? 17 : 12}
              ry={characterId === "bunny" ? 19 : 13}
              fill="#ffa5ac"
              stroke={characterId === "bear" ? hair : body}
              strokeWidth="6"
            />
          )}
          {characterId === "bee" && (
            <>
              <path stroke={ACCENT} strokeWidth="4" d="M37 20L27 6" />
              <circle cx="27" cy="7" r="7" fill={GOLD} />
            </>
          )}
          {style === "buns" && <circle cx="18" cy="35" r="15" fill={hair} />}
          {style === "tails" && (
            <path fill={hair} d="M24 24Q-4 19 4 56T1 98Q25 91 15 60T27 35Z" />
          )}
          {item === "phones" && (
            <rect
              x="3"
              y="43"
              width="15"
              height="30"
              rx="7"
              stroke={ACCENT}
              strokeWidth="4"
              fill={iris}
            />
          )}
          {characterId === "panda" && (
            <circle cx="26" cy="21" r="16" fill={ACCENT} />
          )}
          {characterId === "frog" && (
            <>
              <circle cx="30" cy="20" r="17" fill={body} />
              <circle cx="30" cy="20" r="11" fill="white" />
              <circle cx="30" cy="20" r="6" fill={ACCENT} />
            </>
          )}
          {characterId === "robot" && (
            <path stroke={GOLD} strokeWidth="5" d="M19 43L12 6" />
          )}
          {["robot", "penguin", "astronaut"].includes(characterId) && (
            <rect x="5" y="39" width="14" height="31" rx="6" fill={GOLD} />
          )}
        </g>
      ))}
      <ellipse
        cx="60"
        cy="54"
        rx="43"
        ry="38"
        fill={hair}
        stroke={characterId === "astronaut" ? BELLY : "none"}
        strokeWidth="5"
      />
      <path
        fill={skin}
        d={
          [
            "M23 54Q60 -5 97 54Q97 83 60 94Q23 83 23 54",
            "M21 55Q60 -4 99 55C99 104 21 104 21 55",
            "M26 52Q60 -8 94 52L89 77L60 97L31 77Z",
            "M27 53Q60 -4 93 53C93 110 27 110 27 53",
            "M22 51Q60 -4 98 51L95 81Q60 105 25 81Z",
          ][shape]
        }
      />
      <path
        fill={hair}
        d="M19 70Q18 20 60 20T101 72L84 39 80 46 65 33 50 47 49 37 32 47 31 39Z"
      />
      {characterId === "penguin" && (
        <ellipse cx="60" cy="17" rx="12" ry="5" fill={GOLD} />
      )}
      {[1, -1].map((side) => (
        <g
          key={side}
          transform={side === 1 ? "" : "translate(120 0) scale(-1 1)"}
        >
          <path
            d={
              [
                "M35 44Q46 40 54 44",
                "M35 44Q43 35 54 44",
                "M34 40L54 46",
                "M35 46L54 40",
                "M35 43H53",
              ][brow]
            }
            stroke={ACCENT}
            fill="none"
            strokeWidth={brow === 2 ? 3.6 : 2}
            strokeLinecap="round"
          />
          <g
            transform={`translate(45 56) rotate(${[6, 0, 17, -10, 19][eye]}) scale(${[1.1, 1, 1.16, 1.05, 0.94][eye]} ${[0.88, 1.14, 0.66, 0.64, 1][eye]})`}
          >
            <ellipse
              rx="10"
              ry="10"
              fill="white"
              stroke={ACCENT}
              strokeWidth="2.5"
            />
            <ellipse
              rx={[6, 8, 5, 7, 4][pupil]}
              ry="9"
              fill={iris}
              stroke={ACCENT}
              strokeWidth="1.3"
            />
            <ellipse
              cy="-2"
              rx={pupil === 2 ? 1.3 : 3.4}
              ry="6"
              fill={ACCENT}
            />
            {pupil === 3 ? (
              <path d="M0 -7L2 -2 6 0 2 2 0 7 -2 2 -6 0 -2 -2Z" fill="white" />
            ) : (
              <circle cx="-2" cy="-4" r="2.6" fill="white" />
            )}
            <circle cx="2" cy="5" r="1.4" fill="white" />
          </g>
          <ellipse cx="36" cy="69" rx="5" ry="2" fill="#ff8088" />
          {nose === 2 &&
            [37, 41, 45].map((x) => (
              <circle
                key={x}
                cx={x}
                cy={x === 41 ? 66 : 68}
                r="1.2"
                fill="#8b4834"
              />
            ))}
        </g>
      ))}
      <path
        d={
          [
            "M58 66Q60 68 62 66",
            "M60 62L58 66 61 67",
            "M59 66L61 67",
            "M60 60L57 66 62 67",
          ][nose]
        }
        stroke="#853833"
        opacity=".68"
        fill="none"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {style === "spikes" && (
        <path
          fill={hair}
          d="M22 34L24 11 41 25 52 4 62 24 76 6 81 26 96 16 99 37Z"
        />
      )}
      {item === "halo" && (
        <ellipse
          cx="60"
          cy="9"
          rx="28"
          ry="6"
          fill="none"
          stroke={GOLD}
          strokeWidth="5"
        />
      )}
      <path
        d={
          clip === "Sad"
            ? "M54 78Q60 70 66 78"
            : joy
              ? "M51 73H69Q60 90 51 73Z"
              : [
                  "M54 74Q60 80 66 74",
                  "M52 73H68Q60 86 52 73Z",
                  "M54 76Q62 79 68 72",
                  "M57 76a3 4 0 1 0 6 0a3 4 0 1 0 -6 0",
                  "M54 75H66",
                ][mouth]
        }
        fill={
          clip !== "Sad" && (joy || mouth === 1 || mouth === 3)
            ? ACCENT
            : "none"
        }
        stroke={ACCENT}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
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
          <circle
            cx="46"
            cy="52"
            r="11"
            fill="none"
            stroke={ACCENT}
            strokeWidth="4"
          />
          <circle
            cx="74"
            cy="52"
            r="11"
            fill="none"
            stroke={ACCENT}
            strokeWidth="4"
          />
          <line
            x1="57"
            y1="52"
            x2="63"
            y2="52"
            stroke={ACCENT}
            strokeWidth="4"
          />
        </>
      ) : null}
      {item === "crown" ? (
        <>
          <path
            d="M38 20 L38 4 L49 13 L60 1 L71 13 L82 4 L82 20 Z"
            fill={GOLD}
          />
          <rect x="38" y="17" width="44" height="6" fill={GOLD} />
          <circle cx="60" cy="18" r="3.5" fill={HAT} />
        </>
      ) : null}
      {has("comet") && (
        <path
          stroke="#4cffdf"
          strokeWidth="7"
          fill="none"
          d="M31 27Q17 49 20 70M89 27Q103 49 100 70"
        />
      )}
      {has("mantle") && (
        <path
          fill="#873ee5"
          stroke="#ffd447"
          strokeWidth="2"
          d="M32 85L60 98L88 85L96 114L60 99L24 114Z"
        />
      )}
      {has("orbit") && (
        <ellipse
          cx="60"
          cy="13"
          rx="31"
          ry="7"
          stroke="#65f5e0"
          strokeDasharray="4 6"
          strokeWidth="5"
          fill="none"
        />
      )}
      {has("spark") && (
        <path fill="#ffd64f" d="M12 47l5 9-5 9-5-9zM108 47l5 9-5 9-5-9z" />
      )}
      {has("nova") && (
        <path
          fill="#ffd64f"
          d="M7 22l5 10 9 4-9 4-5 10-3-14zM113 22l-5 10-9 4 9 4 5 10 3-14z"
        />
      )}
      {(has("puff") || has("ember")) && (
        <g fill={has("puff") ? "#65f5e0" : "#ff7335"}>
          <path d="M88 95V77L99 87L111 77V95Z" />
          <circle cx="99" cy="97" r="14" />
          <circle cx="94" cy="96" r="2" fill="#160b29" />
          <circle cx="104" cy="96" r="2" fill="#160b29" />
        </g>
      )}
      <ShopRewardArt rewards={rewards}/>
    </svg>
  );
}


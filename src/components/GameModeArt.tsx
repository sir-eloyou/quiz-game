import { useId } from "react";
import type { HomeGameMode } from "@/lib/homeGameModes";

/** Lightweight original vector artwork; no image downloads or 3D engine. */
export function GameModeArt({ mode }: { mode: HomeGameMode }) {
  const id = "hub-art-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gold = "url(#" + id + "-gold)";
  const purple = "url(#" + id + "-purple)";
  const mint = "url(#" + id + "-mint)";
  const coral = "url(#" + id + "-coral)";
  return <svg viewBox="0 0 200 140" className="hub-art-svg" aria-hidden="true">
    <defs>
      <linearGradient id={id+"-gold"} x2=".8" y2="1"><stop stopColor="#fff3ae"/><stop offset=".48" stopColor="#ffc85f"/><stop offset="1" stopColor="#bb6930"/></linearGradient>
      <linearGradient id={id+"-purple"} x2=".8" y2="1"><stop stopColor="#e3c7ff"/><stop offset=".5" stopColor="#9d77ee"/><stop offset="1" stopColor="#55359f"/></linearGradient>
      <linearGradient id={id+"-mint"} x2=".8" y2="1"><stop stopColor="#b2fff0"/><stop offset=".5" stopColor="#47cfc0"/><stop offset="1" stopColor="#1e7c91"/></linearGradient>
      <linearGradient id={id+"-coral"} x2=".8" y2="1"><stop stopColor="#ffcb9c"/><stop offset=".5" stopColor="#f77669"/><stop offset="1" stopColor="#a33466"/></linearGradient>
    </defs>
    <ellipse cx="100" cy="121" rx="66" ry="9" fill="#10142a" opacity=".48"/>
    {mode === "classic" && <g>
      <path d="M64 104l36-12 36 12-36 12z" fill="#b888ef"/><path d="M64 104v12l36 13v-13z" fill="#6643ad"/><path d="M100 116l36-12v12l-36 13z" fill="#442980"/>
      <path d="M93 77h14v24l14 5-21 6-21-6 14-5z M70 40H53q0 28 23 29l4-8q-15-1-17-14h10m57-7h17q0 28-23 29l-4-8q15-1 17-14h-10" fill={gold}/>
      <path d="M68 34q0 47 32 52 32-5 32-52z" fill={gold}/><ellipse cx="100" cy="34" rx="32" ry="8" fill="#fff0ae"/><ellipse cx="100" cy="35" rx="25" ry="4.5" fill="#c88743"/>
      <path d="M100 48l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#fff3ad" stroke="#b67532"/>
    </g>}
    {mode === "racing" && <g>
      <path d="M25 98l78-34 74 22-81 36z" fill="#69a9d4"/><path d="M34 98l69-29 63 18-70 31z" fill="#335e8f"/>
      <path d="M49 101l68-30m-49 37l68-31m-48 37l68-31" stroke="#d1f4ff" strokeWidth="2" strokeDasharray="8 5"/>
      <path d="M104 81l12-43 5-2-12 48z" fill={gold}/><path d="M120 37q12-10 28 1l-7 24q-13-10-27 0z" fill="#eee6fa" stroke="#30385e" strokeWidth="2"/>
      <path d="M119 39l7-4-2 9-7 4zm15-4l8 3-2 9-8-4zm-10 9l8-3-3 10-8 3zm15 2l7 4-3 10-7-5z" fill="#343559"/>
      <path d="M33 69l29-12m-23 22l25-10m-15 17l15-6" stroke="#a9ebff" strokeWidth="4" strokeLinecap="round"/>
    </g>}
    {mode === "tug" && <g>
      <path d="M30 105l33-21 33 15-34 21z" fill={mint}/><path d="M111 99l29-20 34 13-31 23z" fill={coral}/>
      <path d="M31 106l31 14 34-21v8l-34 20-31-13z" fill="#236e79"/><path d="M111 100l32 15 31-23v8l-31 23-32-16z" fill="#9d3e57"/>
      <path d="M35 71q28 10 54 1t43-4q18 7 34 0" stroke="#673c29" strokeWidth="16" fill="none" strokeLinecap="round"/>
      <path d="M35 68q28 10 54 1t43-4q18 7 34 0" stroke="#efb965" strokeWidth="12" fill="none" strokeLinecap="round"/>
      <path d="M41 63l5 12m6-10l5 12m7-10l5 11m7-11l5 10m8-12l5 10m8-12l5 10m8-13l4 11m8-13l4 11m8-10l4 10m8-9l4 10" stroke="#b8783e" strokeWidth="3"/>
      <path d="M98 57l7 1-5 27-7-2z" fill={gold}/>
    </g>}
    {mode === "boss" && <g>
      <path d="M59 49L48 23q19 6 30 20m45-2q10-14 29-20l-10 32" fill={gold}/>
      <path d="M53 80q-16 3-17 19l14 8 15-18m75-11q17 2 20 18l-14 9-15-18" fill={coral}/>
      <path d="M66 108l-8 13q14 8 30-1l5-15m25 0l5 16q17 7 29-2l-11-16 M49 71q0-33 28-40l12 6 12-11 13 10 15-4q26 9 28 42 2 37-54 43-50-3-54-46z" fill={purple}/>
      <path d="M64 61q14-11 29 0m16 0q15-12 31-1" stroke="#402366" strokeWidth="6" fill="none" strokeLinecap="round"/>
      <ellipse cx="82" cy="68" rx="10" ry="8" fill="#f5eeff"/><ellipse cx="122" cy="68" rx="10" ry="8" fill="#f5eeff"/>
      <circle cx="85" cy="69" r="4" fill="#332253"/><circle cx="119" cy="69" r="4" fill="#332253"/>
      <path d="M78 88q24-12 48 0-22 22-48 0z" fill="#351d54"/><path d="M85 86l6 10 5-11m12 0l5 10 6-9" fill="#fff2d7"/>
    </g>}
    {mode === "bingo" && <g>
      <g transform="rotate(-12 82 74)"><rect x="35" y="28" width="93" height="92" rx="12" fill="#92544b"/><rect x="35" y="24" width="93" height="91" rx="12" fill={gold}/>
      <rect x="43" y="32" width="77" height="74" rx="7" fill="#fff0c1"/><path d="M43 48h77M43 67h77M43 86h77M62 48v58m19-58v58m20-58v58" stroke="#d9a764" strokeWidth="2"/>
      <text x="81" y="44" fontSize="12" fontWeight="900" textAnchor="middle" fill="#7b493b">BINGO</text>
      <circle cx="52" cy="57" r="6" fill="#e48b66"/><circle cx="91" cy="76" r="6" fill="#e48b66"/><circle cx="72" cy="96" r="6" fill="#e48b66"/></g>
      <circle cx="144" cy="83" r="27" fill={coral} stroke="#f7a788" strokeWidth="2"/><ellipse cx="135" cy="68" rx="9" ry="4" fill="#ffe6d4" opacity=".65" transform="rotate(-25 135 68)"/>
      <circle cx="145" cy="84" r="13" fill="#ffedcd"/><text x="145" y="89" fontSize="13" fontWeight="900" textAnchor="middle" fill="#743750">B</text>
    </g>}
  </svg>;
}

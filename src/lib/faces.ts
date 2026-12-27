import type { CharacterId } from "./characters";

// One index per feature, in a fixed order for saved classroom looks.
export const features = [
  ["Face shape", "Heart", "Round", "Angular", "Oval", "Square"],
  ["Eyes", "Almond", "Wide", "Fierce", "Dreamy", "Upturned"],
  ["Irises", "Ocean", "Doll", "Slit", "Star", "Small"],
  ["Brows", "Soft", "Curved", "Bold", "Worried", "Straight"],
  ["Nose", "Button", "Pointed", "Freckled", "Bridge"],
  ["Mouth", "Smile", "Grin", "Smirk", "Surprised", "Calm"],
] as const;
export const signature: Record<CharacterId, string> = {
  fox: "003100",
  panda: "111021",
  dino: "424232",
  robot: "334314",
  cat: "242112",
  penguin: "030404",
  frog: "114103",
  astronaut: "303331",
  bunny: "011300",
  bear: "401221",
  bee: "143122",
  mouse: "314023",
  dragon: "222232",
  deer: "031320",
  shark: "420414",
  owl: "313434",
  lotus: "040110",
  comet: "243201",
  frost: "230434",
  sun: "103121",
  "scripture-nephi": "013014",
  "scripture-lehi": "304104",
  "scripture-sariah": "111104",
  "scripture-king-benjamin": "401104",
  "scripture-ammon": "223210",
  "scripture-helaman": "312104",
  "scripture-captain-moroni": "423304",
  "scripture-moroni": "302114",
};
export const presets = {
  Sunny: signature.sun,
  Blaze: signature.dragon,
  Luna: signature.deer,
  Scout: signature.mouse,
  Storm: signature.shark,
  Muse: signature.lotus,
};
export function faceCode(id: CharacterId, face?: string) {
  return typeof face === "string" && /^[0-4]{4}[0-3][0-4]$/.test(face)
    ? face
    : (signature[id] ?? signature.fox);
}
export function faceNodes(id: CharacterId, face?: string) {
  const [shape, eye, iris, brow, nose, mouth] = faceCode(id, face);
  return [
    "Face_" + shape,
    "Eye_" + eye,
    "Iris_" + iris,
    "Brow_" + brow,
    "Nose_" + nose,
    "Mouth_" + mouth,
  ];
}


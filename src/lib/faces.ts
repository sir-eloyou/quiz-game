import type { CharacterId } from "./characters";
import type {MasteryHeroId} from "./scriptureHeroes";

// One index per feature, in a fixed order for saved classroom looks.
export const features = [
  ["Face shape", "Heart", "Round", "Angular", "Oval", "Square"],
  ["Eyes", "Almond", "Wide", "Fierce", "Dreamy", "Upturned"],
  ["Irises", "Ocean", "Doll", "Slit", "Star", "Small"],
  ["Brows", "Soft", "Curved", "Bold", "Worried", "Straight"],
  ["Nose", "Button", "Pointed", "Freckled", "Bridge"],
  ["Mouth", "Smile", "Grin", "Smirk", "Surprised", "Calm"],
] as const;
export const signature: Record<Exclude<CharacterId,MasteryHeroId>, string> = {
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
  "ot-deborah": "113214",
  "ot-ruth": "032124",
  "ot-esther": "140123",
  "ot-hannah": "321213",
  "ot-abigail": "014312",
  "ot-miriam": "101302",
  "ot-moses": "212123",
  "ot-joshua": "341204",
  "ot-samuel": "123213",
  "ot-david": "304201",
  "ot-joseph": "210314",
  "ot-daniel": "413123",
  "nt-mary-magdalene": "201204",
  "nt-martha": "100201",
  "nt-lydia": "321301",
  "nt-priscilla": "124201",
  "nt-phoebe": "031114",
  "nt-tabitha": "112304",
  "nt-peter": "204121",
  "nt-paul": "413201",
  "nt-john": "210101",
  "nt-matthew": "320304",
  "nt-timothy": "014201",
  "nt-barnabas": "103104",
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
    : (signature[id==="mastery-esther-courage"?"ot-esther":id==="mastery-moses-covenant"?"ot-moses":id==="mastery-paul-witness"?"nt-paul":id] ?? signature.fox);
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


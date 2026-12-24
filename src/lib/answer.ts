export type AnswerIndex = 0 | 1 | 2 | 3;

export type AnswerStyle = {
  name: string;
  shape: "triangle" | "diamond" | "circle" | "square";
  /** Tile background gradient for the editor. */
  tile: string;
  /** Solid color for the big-screen preview. */
  solid: string;
  /** Text color on the tile. */
  text: string;
};

export const ANSWER_STYLES: AnswerStyle[] = [
  {
    name: "Red",
    shape: "triangle",
    tile: "from-[#ff5a6e] to-[#c8153a]",
    solid: "bg-[#e21b3c]",
    text: "text-white",
  },
  {
    name: "Blue",
    shape: "diamond",
    tile: "from-[#5aa2ff] to-[#1657c4]",
    solid: "bg-[#1368ce]",
    text: "text-white",
  },
  {
    name: "Yellow",
    shape: "circle",
    tile: "from-[#ffd45c] to-[#d08a00]",
    solid: "bg-[#d89e00]",
    text: "text-[#2a1500]",
  },
  {
    name: "Green",
    shape: "square",
    tile: "from-[#4fdc8c] to-[#12834a]",
    solid: "bg-[#26890c]",
    text: "text-white",
  },
];

export function answerStyle(index: number): AnswerStyle {
  return ANSWER_STYLES[index % ANSWER_STYLES.length];
}

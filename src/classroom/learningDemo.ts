import { games } from "@/lib/learningGames";
import { prepare, question } from "./model";

const examples = [
  {
    text: "Find three states of matter.",
    key: ["SOLID", "LIQUID", "GAS"],
    wordHint: "Think of ice, water and steam.",
  },
  {
    text: "I have rings and orbit the Sun. Which planet am I?",
    key: ["SATURN"],
    wordHint: "My name starts with S.",
  },
  { text: "Unscramble the name of our home planet.", key: ["EARTH"] },
  {
    text: "Find four matching planet pairs.",
    key: ["Mars", "Venus", "Earth", "Jupiter"],
  },
];

export function learningRound(i: number, seconds = 30, random = Math.random) {
  return prepare({
    ...question(games[i]),
    ...examples[i],
    difficulty: "Easy",
    seconds,
  }, true, random);
}

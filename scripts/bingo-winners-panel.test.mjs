import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {BingoWinnersPanel} from "../src/components/BingoWinnersPanel.tsx";
test("verified Bingo winners are a separate result, including ties",()=>{
 const html=renderToStaticMarkup(React.createElement(BingoWinnersPanel,{names:["Ana","Ben"]}));
 assert.match(html,/Bingo winners/);assert.match(html,/Ana/);assert.match(html,/Ben/);
 assert.match(html,/2 winners/);assert.doesNotMatch(html,/points podium/i);
});
test("no winning line does not promote the points leader",()=>{
 const html=renderToStaticMarkup(React.createElement(BingoWinnersPanel,{names:[]}));
 assert.match(html,/No verified Bingo winner/);assert.doesNotMatch(html,/<li>/);
});

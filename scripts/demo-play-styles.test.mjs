import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {DemoPlayStyles} from "../src/classroom/DemoPlayStyles.tsx";

test("Host and Student demo play styles include a working Bingo route",()=>{
 const old=globalThis.window;
 try{
  for(const student of [false,true]){
   globalThis.window={location:{search:"?mode=classic"}};
   const html=renderToStaticMarkup(React.createElement(DemoPlayStyles,{student}));
   const route=student?"/demo/student":"/demo";
   assert.match(html,new RegExp('href="'+route+'\\?mode=bingo"'));
   for(const mode of ["classic","racing","boss","tug","bingo"])assert.ok(html.includes("mode="+mode));
   globalThis.window={location:{search:"?mode=bingo"}};
   const selected=renderToStaticMarkup(React.createElement(DemoPlayStyles,{student}));
   assert.match(selected,/aria-current="true"[^>]*href="[^"]*mode=bingo"/);
  }
 }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}
});

import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {DemoPlayStyles,demoStyleHref} from "../src/classroom/DemoPlayStyles.tsx";

test("Host and Student demo play styles use consistent selectable buttons",()=>{
 const old=globalThis.window;
 try{
  for(const student of [false,true]){
   globalThis.window={location:{search:"?mode=classic"}};
   const html=renderToStaticMarkup(React.createElement(DemoPlayStyles,{student}));
   for(const label of ["Classic","Racing","Boss Battle","Tug of War","Bingo"])
    assert.ok(html.includes("<span>"+label+"</span>"));
   assert.equal((html.match(/aria-pressed="true"/g)||[]).length,1);
   globalThis.window={location:{search:"?mode=bingo"}};
   assert.match(renderToStaticMarkup(React.createElement(DemoPlayStyles,{student})),/aria-pressed="true"[^>]*>.*?<span>Bingo<\/span><\/button>/);
   const url=new URL(demoStyleHref(student,"bingo","?mode=classic&presentation=show"),"https://example.test");
   assert.equal(url.pathname,student?"/demo/student":"/demo");
   assert.equal(url.searchParams.get("mode"),"bingo");
   assert.equal(url.searchParams.get("presentation"),"show");
  }
 }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}
});

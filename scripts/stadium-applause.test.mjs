import test from "node:test";import assert from "node:assert/strict";import {crowdApplause,APPLAUSE_SECONDS} from "../src/lib/crowdApplause.ts";
test("original stereo crowd applause has useful loudness, headroom and silence at boundaries",()=>{
 for(const rate of [44100,48000]){
 const [l,r]=crowdApplause(rate);assert.equal(l.length,Math.round(rate*APPLAUSE_SECONDS));assert.equal(r.length,l.length);
 let peak=0,sum=0,stereo=0;for(let i=0;i<l.length;i++){peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));sum+=l[i]*l[i]+r[i]*r[i];stereo+=Math.abs(l[i]-r[i]);}
 const rms=Math.sqrt(sum/(l.length*2));assert.ok(peak<.85);assert.ok(rms>.05&&rms<.2);assert.ok(stereo/l.length>.025);assert.ok(Math.abs(l[0])<1e-9);assert.ok(Math.abs(l.at(-1))<.01);console.log({rate,peak,rms,stereo:stereo/l.length});
 }
});

import {chromium} from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
const origin="http://127.0.0.1:3000";
const assets=path.resolve("node_modules/three"),old=path.resolve("/tmp/hand-before");
const browser=await chromium.launch({args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const html='<!doctype html><html><head><meta charset=utf-8><style>html,body{margin:0;background:#172338}canvas{display:block}</style><script type=importmap>{"imports":{"three":"/__hand/three/build/three.module.js"}}</script></head><body><script type=module>import * as THREE from "three";import {GLTFLoader} from "/__hand/three/examples/jsm/loaders/GLTFLoader.js";window.show=async (phase,id,side)=>{const model=await new GLTFLoader().loadAsync(phase==="before"?"/__hand/before/"+id+".glb":"/characters/"+id+".glb");const scene=new THREE.Scene();scene.background=new THREE.Color(0x172338);scene.add(model.scene,new THREE.HemisphereLight(0xffffff,0x667194,2.0));const key=new THREE.DirectionalLight(0xffffff,3);key.position.set(2,4,5);scene.add(key);model.scene.updateMatrixWorld(true);const hand=model.scene.getObjectByName("HandR");const socket=model.scene.getObjectByName("GripSocketR");const contact=model.scene.getObjectByName("PropGripPoint");const center=hand.getWorldPosition(new THREE.Vector3()).lerp(socket.getWorldPosition(new THREE.Vector3()),.5);const camera=new THREE.PerspectiveCamera(36,480/360,.01,20);camera.position.copy(center).add(new THREE.Vector3(side*.31,.135,.48));camera.lookAt(center);const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(480,360);document.body.replaceChildren(renderer.domElement);renderer.render(scene,camera);return socket.getWorldPosition(new THREE.Vector3()).distanceTo(contact.getWorldPosition(new THREE.Vector3()))};</script></body></html>';
try{
 const page=await browser.newPage({viewport:{width:480,height:360},deviceScaleFactor:2});
 await page.route("**/*",async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname==="/__hand/index.html")return route.fulfill({status:200,contentType:"text/html",body:html});
  if(url.pathname.startsWith("/__hand/three/")){
   const file=path.resolve(assets,url.pathname.slice("/__hand/three/".length));
   if(!file.startsWith(assets+path.sep))return route.abort();
   return route.fulfill({status:200,contentType:"text/javascript",body:await fs.readFile(file)});
  }
  if(url.pathname.startsWith("/__hand/before/")){
   const file=path.resolve(old,url.pathname.slice("/__hand/before/".length));
   if(!file.startsWith(old+path.sep))return route.abort();
   return route.fulfill({status:200,contentType:"model/gltf-binary",body:await fs.readFile(file)});
  }
  return route.continue();
 });
 for(const id of ["ot-david","ot-ruth","scripture-nephi","nt-peter","ot-miriam","scripture-lehi","scripture-sariah","ot-abigail","ot-hannah","nt-mary-magdalene","nt-martha","nt-phoebe"]){
  for(const phase of ["before","after"]){
   await page.goto(origin+"/__hand/index.html");await page.waitForFunction(()=>typeof window.show==="function");
   for(const angle of [1,-1]){
    const contact=await page.evaluate(([p,id,a])=>window.show(p,id,a),[phase,id,angle]);assert.ok(contact<.0001,id+" disconnected prop");
    await page.screenshot({path:`hand-${phase}-${id}-${angle===1?"front":"side"}.png`});
   }
  }
 }
 console.log("Actual WebGL hand detail comparison: twelve models, both phases, two angles; grip contacts preserved.");
}finally{await browser.close()}

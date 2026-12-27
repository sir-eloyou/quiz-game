import assert from "node:assert/strict";
import test from "node:test";
import {inspectImage,preparePicture,pictureError,MAX_UPLOAD_BYTES,MAX_SOURCE_BYTES} from "../src/classroom/pictureUpload.ts";
const png=(w,h)=>{const b=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.write("IHDR",12);b.writeUInt32BE(w,16);b.writeUInt32BE(h,20);return b;};
const jpeg=Buffer.from([255,216,255,192,0,7,8,0,100,0,200]);
const webp=Buffer.alloc(30);webp.write("RIFF",0);webp.write("WEBPVP8X",8);webp.writeUIntLE(299,24,3);webp.writeUIntLE(199,27,3);
test("parse bounded PNG JPEG and WebP dimensions",()=>{
 assert.deepEqual(inspectImage(png(1200,800)),{mime:"image/png",width:1200,height:800});
 assert.deepEqual(inspectImage(jpeg),{mime:"image/jpeg",width:200,height:100});
 assert.deepEqual(inspectImage(webp),{mime:"image/webp",width:300,height:200});
 for(const b of [Buffer.from("fake"),png(0,200),png(9000,1),png(6000,5000)]) assert.throws(()=>inspectImage(b));
 assert(MAX_UPLOAD_BYTES<1500000);assert(MAX_SOURCE_BYTES===20000000);
});
test("reject type, extension, HEIC and oversized header before any decoder",async()=>{
 const s=new AbortController().signal;
 await assert.rejects(preparePicture(new File([png(20,20)],"photo.jpg",{type:"image/jpeg"}),false,s),/file type/);
 await assert.rejects(preparePicture(new File([png(20,20)],"photo.jpg",{type:"image/png"}),false,s),/filename/);
 await assert.rejects(preparePicture(new File(["heic"],"photo.HEIC",{type:"image/heic"}),false,s),/HEIC/);
 await assert.rejects(preparePicture(new File([png(10000,10000)],"bad.png",{type:"image/png"}),false,s),/process safely/);
 const c=new AbortController();c.abort();
 await assert.rejects(preparePicture(new File([png(20,20)],"photo.png",{type:"image/png"}),false,c.signal),/cancelled/);
 assert.match(pictureError({message:"The object exceeded the maximum allowed size"}),/storage limits/);
 assert.match(pictureError({message:"Network timeout"}),/Retry/);
});

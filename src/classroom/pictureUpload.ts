// quiz-media is a private bucket, capped at 1,500,000 bytes.
// Leave headroom; never depend on the requested canvas encoding being honored.
export const MAX_UPLOAD_BYTES = 1_400_000;
export const MAX_SOURCE_BYTES = 20_000_000;
const MAX_PIXELS = 24_000_000;
const MAX_SIDE = 8192;
type Mime = "image/jpeg" | "image/png" | "image/webp";
type Header = { mime: Mime; width: number; height: number };

export function inspectImage(bytes: Uint8Array): Header {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (i: number, n: number) => String.fromCharCode(...bytes.subarray(i, i+n));
  const u24 = (i: number) => bytes[i] + 256*bytes[i+1] + 65536*bytes[i+2];
  let h: Header | undefined;
  if (bytes.length >= 24 && ascii(0,8) === "\x89PNG\r\n\x1a\n" && ascii(12,4)==="IHDR")
    h={mime:"image/png",width:d.getUint32(16),height:d.getUint32(20)};
  else if (bytes.length >= 30 && ascii(0,4)==="RIFF" && ascii(8,4)==="WEBP") {
    const chunk = ascii(12,4);
    if(chunk==="VP8X") h={mime:"image/webp",width:1+u24(24),height:1+u24(27)};
    if(chunk==="VP8L" && bytes[20]===47) h={mime:"image/webp",width:1+(d.getUint32(21,true)&0x3fff),height:1+((d.getUint32(21,true)>>>14)&0x3fff)};
    if(chunk==="VP8 " && bytes[23]===157 && bytes[24]===1 && bytes[25]===42) h={mime:"image/webp",width:d.getUint16(26,true)&0x3fff,height:d.getUint16(28,true)&0x3fff};
  } else if(bytes.length>=4 && bytes[0]===255 && bytes[1]===216) {
    for(let i=2;i+4<=bytes.length;) {
      if(bytes[i++]!==255) break;
      while(bytes[i]===255) i++;
      const marker=bytes[i++];
      if(marker===0xda||marker===0xd9||i+2>bytes.length) break;
      const n=d.getUint16(i);
      if(n<2 || i+n>bytes.length) break;
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker) && n>=7) {
        h={mime:"image/jpeg",height:d.getUint16(i+3),width:d.getUint16(i+5)}; break;
      }
      i+=n;
    }
  }
  if(!h) throw Error("This picture is unsupported or damaged. Use JPEG, PNG or WebP. For iPhone/iPad HEIC photos, export as JPEG or use a screenshot.");
  if (!h.width||!h.height||h.width>MAX_SIDE||h.height>MAX_SIDE||h.width*h.height>MAX_PIXELS)
    throw Error("This picture is too large to process safely. Resize it to 24 megapixels or less and try again.");
  return h;
}

function check(signal: AbortSignal) {
  if(signal.aborted) throw Error("Upload cancelled. Your draft is unchanged.");
}

async function decode(file: File, mime: Mime): Promise<{source:CanvasImageSource;width:number;height:number;close:()=>void}> {
  // MIME is verified against its bytes before either decoder is used.
  const typed = file.type === mime ? file : new Blob([file], {type:mime});
  if(typeof createImageBitmap==="function") {
    try {
      const b=await createImageBitmap(typed);
      return {source:b,width:b.width,height:b.height,close:()=>b.close()};
    } catch { /* Safari may require an HTMLImageElement decoder. */ }
  }
  const url=URL.createObjectURL(typed);
  const img=new Image();
  try {
    await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error("Unable to open this picture. Export as JPEG or PNG and retry."));img.src=url;});
    return {source:img,width:img.naturalWidth,height:img.naturalHeight,close:()=>{img.src="";URL.revokeObjectURL(url);}};
  } catch(e) {URL.revokeObjectURL(url);throw e;}
}

export async function preparePicture(file:File,crop:boolean,signal:AbortSignal) {
  check(signal);
  if(file.size===0||file.size>MAX_SOURCE_BYTES) throw Error("Choose a non-empty picture under 20 MB.");
  if(/\.(heic|heif)$/i.test(file.name)||/image\/hei[cf]/i.test(file.type))
    throw Error("HEIC/HEIF is not supported here. In Photos, export or share a JPEG copy, or use a screenshot.");
  const header=inspectImage(new Uint8Array(await file.slice(0,1_048_576).arrayBuffer()));
  if(file.type&&file.type!=="application/octet-stream"&&file.type!==header.mime)
    throw Error("The picture's file type does not match its contents. Export it as JPEG, PNG or WebP.");
  const suffix=file.name.match(/\.([^./]+)$/)?.[1]?.toLowerCase();
  const expected=header.mime==="image/jpeg"?["jpg","jpeg","jfif"]:header.mime==="image/png"?["png"]:["webp"];
  if(suffix&&!expected.includes(suffix)) throw Error("The filename does not match the picture format. Export it as JPEG, PNG or WebP.");
  check(signal);
  const decoded=await decode(file,header.mime);
  const canvas=document.createElement("canvas");
  try {
    check(signal);
    if(!decoded.width||!decoded.height||decoded.width>MAX_SIDE||decoded.height>MAX_SIDE||decoded.width*decoded.height>MAX_PIXELS)
      throw Error("This picture is too large to process safely.");
    const w=crop?Math.min(decoded.width,decoded.height):decoded.width;
    const h=crop?w:decoded.height;
    for(let side=1280;side>=320;side=Math.floor(side*0.75)) {
      check(signal);
      const scale=Math.min(1,side/Math.max(w,h));
      canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
      const ctx=canvas.getContext("2d");
      if(!ctx) throw Error("Picture conversion is unavailable in this browser.");
      ctx.drawImage(decoded.source,(decoded.width-w)/2,(decoded.height-h)/2,w,h,0,0,canvas.width,canvas.height);
      const pixels=header.mime==="image/jpeg"?undefined:ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let alpha=false;
      if(pixels) for(let i=3;i<pixels.length;i+=4) if(pixels[i]!==255){alpha=true;break;}
      // Browser may ignore WebP or return PNG. Inspect the actual blob MIME/bytes.
      for(const [mime,quality] of [["image/webp",0.82],["image/webp",0.64],[alpha?"image/png":"image/jpeg",0.78]] as const) {
        check(signal);
        const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,mime,quality));
        if(!blob||!blob.size||blob.size>MAX_UPLOAD_BYTES || !["image/png","image/jpeg","image/webp"].includes(blob.type)) continue;
        if(alpha&&blob.type==="image/jpeg") continue;
        const out=inspectImage(new Uint8Array(await blob.slice(0,1_048_576).arrayBuffer()));
        if(out.mime!==blob.type) continue;
        check(signal);
        return {blob,extension:out.mime==="image/jpeg"?"jpg":out.mime==="image/png"?"png":"webp",width:out.width,height:out.height};
      }
    }
    throw Error("Could not compress this image safely. Choose a smaller picture and retry.");
  } finally {decoded.close();canvas.width=canvas.height=0;}
}

export function pictureError(e: unknown):string {
  const message=e instanceof Error?e.message:typeof e==="object"&&e&&"message" in e?String(e.message):"Picture upload failed.";
  if(/maximum allowed size|413|payload too large/i.test(message)) return "This picture exceeds storage limits. Choose a smaller picture and retry. Your draft is unchanged.";
  if(/network|fetch|timeout/i.test(message)) return "Connection interrupted. Retry the picture upload. Your draft is unchanged.";
  return message;
}

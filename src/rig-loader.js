// Lossless packed GLB. Static same-origin files work on GitHub Pages and Vite.
import manifest from "./rig-package.js";
export async function loadPackedRig(base,progress=()=>{},fetcher=fetch){
  if(typeof DecompressionStream!=="function")throw new Error("This browser does not support compressed model loading");
  let received=0;
  const parts=await Promise.all(manifest.parts.map(async part=>{
    const url=new URL(part.name,base);
    const response=await fetcher(url.href);
    if(!response.ok)throw new Error("Character model part unavailable");
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength!==part.bytes)throw new Error("Incomplete character model part");
    received+=bytes.byteLength;progress(received,manifest.compressedBytes);
    return bytes;
  }));
  const raw=await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  if(raw.byteLength!==manifest.bytes)throw new Error("Incomplete character model");
  if(globalThis.crypto?.subtle){
    const digest=await crypto.subtle.digest("SHA-256",raw);
    const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
    if(hex!==manifest.sha256)throw new Error("Character model checksum mismatch");
  }
  return raw;
}

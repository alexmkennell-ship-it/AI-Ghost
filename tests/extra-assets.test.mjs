import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import manifest from "../src/extra-pack.js";
test("licensed GLB packs have verified bytes, embedded textures and animation clips",()=>{
  for(const [name,pack] of Object.entries(manifest)){
    const files=pack.parts.map(part=>{const b=readFileSync(new URL("../models/"+part.name,import.meta.url));assert.equal(b.length,part.bytes);return b;});
    const b=gunzipSync(Buffer.concat(files));assert.equal(b.length,pack.bytes);
    assert.equal(createHash("sha256").update(b).digest("hex"),pack.sha256);
    assert.equal(b.toString("ascii",0,4),"glTF");assert.equal(b.readUInt32LE(8),b.length);
    const j=JSON.parse(b.toString("utf8",20,20+b.readUInt32LE(12)));
    assert.ok(j.meshes.length);assert.ok(j.images.every(img=>typeof img.bufferView==="number"));
    if(name==="chicken")for(const clip of ["Chicken_Walk","Chicken_IdlePecking","Chicken_EggLaying"])assert.ok(j.animations.some(a=>a.name===clip));
    if(name==="horse")assert.ok(j.animations.length);
  }
});
test("western pack includes all original interaction roots and the new scenery",async()=>{
  const {WESTERN_ASSETS}=await import("../src/campsite.js");
  const m=manifest.western;
  const b=gunzipSync(Buffer.concat(m.parts.map(p=>readFileSync(new URL("../models/"+p.name,import.meta.url)))));
  const j=JSON.parse(b.toString("utf8",20,20+b.readUInt32LE(12)));
  assert.deepEqual(j.scenes[0].nodes.map(i=>j.nodes[i].name).sort(),[...WESTERN_ASSETS].sort());
  assert.ok(m.parts.reduce((s,p)=>s+p.bytes,0)<4*1024*1024);
  const triangles=j.meshes.flatMap(m=>m.primitives).reduce((s,p)=>s+j.accessors[p.indices].count/3,0);
  assert.ok(triangles<120000);
});
test("frontier collection includes all declared roots and stays inside its streaming budget",async()=>{
 const {FRONTIER_MODELS}=await import("../src/frontier.js");const m=manifest.frontier;
 const b=gunzipSync(Buffer.concat(m.parts.map(p=>readFileSync(new URL("../models/"+p.name,import.meta.url)))));
 const j=JSON.parse(b.toString("utf8",20,20+b.readUInt32LE(12)));
 assert.deepEqual(j.scenes[0].nodes.map(i=>j.nodes[i].name).sort(),[...FRONTIER_MODELS].sort());
 assert.ok(m.parts.reduce((s,p)=>s+p.bytes,0)<5*1024*1024);
 const triangles=j.meshes.flatMap(m=>m.primitives).reduce((s,p)=>s+j.accessors[p.indices].count/3,0);
 assert.ok(triangles<150000,"triangle budget "+triangles);
});

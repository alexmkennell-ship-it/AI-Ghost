import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {CAMP_ASSETS} from "../src/campsite.js";
const bytes=fs.readFileSync(new URL("../models/campsite.glb",import.meta.url));
const n=bytes.readUInt32LE(12);const gltf=JSON.parse(bytes.subarray(20,20+n).toString());
test("all 11 named Blender props are separate meter-scale roots with embedded textures",()=>{
 assert.equal(bytes.toString("ascii",0,4),"glTF");
 const roots=gltf.scenes[gltf.scene||0].nodes.map(i=>gltf.nodes[i]);
 assert.deepEqual(roots.map(n=>n.name).sort(),[...CAMP_ASSETS].sort());
 for(const root of roots){assert.ok(root.children?.length);assert.ok(!root.translation||root.translation.every(v=>Math.abs(v)<1e-7));}
 assert.ok(gltf.images.length>=12);
 assert.ok(gltf.images.every(img=>Number.isInteger(img.bufferView)&&!img.uri));
 assert.ok(!gltf.buffers.some(b=>b.uri));
});
test("camp pack remains lightweight and editable Blender source exists",()=>{
 const triangles=gltf.meshes.flatMap(m=>m.primitives).reduce((sum,p)=>sum+gltf.accessors[p.indices].count/3,0);
 assert.ok(triangles<120000);assert.ok(bytes.length<6*1024*1024);
 assert.ok(fs.statSync(new URL("../art/Bob_Campsite_Props.blend",import.meta.url)).size>100000);
 console.log("camp pack",Math.round(bytes.length/1024),"KiB",triangles,"triangles",gltf.materials.length,"materials");
});

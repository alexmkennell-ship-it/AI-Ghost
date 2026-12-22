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

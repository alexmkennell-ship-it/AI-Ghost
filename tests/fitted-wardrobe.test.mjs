import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import manifest from "../src/extra-pack.js";
import {bindFittedGarments} from "../src/wardrobe.js";
import * as THREE from "three";

test("four fitted textured garments have a compact normalized joint map and mobile budget",()=>{
 const p=manifest.wardrobe;
 const raw=gunzipSync(Buffer.concat(p.parts.map(x=>readFileSync(new URL("../models/"+x.name,import.meta.url)))));
 const j=JSON.parse(raw.toString("utf8",20,20+raw.readUInt32LE(12)));
 assert.equal(j.skins.length,1);
 const names=j.skins[0].joints.map(i=>j.nodes[i].name);
 assert.equal(names.length,12);assert.ok(names.every(x=>x.startsWith("mixamorig")));
 for(const id of ["mercer","ashcroft","addie","silas"]){
  const ns=j.nodes.filter(n=>n.mesh!==undefined&&n.name.startsWith(id+"__"));
  assert.ok(ns.length>0,id);
  for(const n of ns){
   const m=j.meshes[n.mesh];assert.equal(n.skin,0);
   for(const prim of m.primitives){
    assert.ok("JOINTS_0" in prim.attributes&&"WEIGHTS_0" in prim.attributes);
    const pos=j.accessors[prim.attributes.POSITION];
    assert.ok(pos.min[0]>-.9&&pos.max[0]<.9&&pos.min[1]>0&&pos.max[1]<1.6,JSON.stringify(pos));
   }
  }
 }
 assert.ok(p.parts.reduce((s,p)=>s+p.bytes,0)<3*1024*1024);
});
test("fitted clothing uses live animated bones rather than duplicate skeletons",()=>{
 const model=new THREE.Group(),bone=new THREE.Bone();bone.name="mixamorigSpine2";bone.position.y=1;model.add(bone);model.updateMatrixWorld(true);
 const srcScene=new THREE.Group(),fake=new THREE.Bone();fake.name=bone.name;fake.position.y=1;srcScene.add(fake);srcScene.updateMatrixWorld(true);
 for(const id of ["mercer","ashcroft","addie","silas"]){
  const geo=new THREE.BoxGeometry(.2,.4,.2);const n=geo.attributes.position.count;
  geo.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(new Uint16Array(n*4),4));const w=new Float32Array(n*4);for(let i=0;i<n;i++)w[4*i]=1;geo.setAttribute("skinWeight",new THREE.BufferAttribute(w,4));
  const m=new THREE.SkinnedMesh(geo,new THREE.MeshStandardMaterial());m.name=id+"__coat";srcScene.add(m);m.bind(new THREE.Skeleton([fake]));
 }
 const v=bindFittedGarments(model,{scene:srcScene});
 for(const g of Object.values(v)){assert.equal(g.visible,false);assert.equal(g.children[0].skeleton.bones[0],bone);}
 const m=v.mercer.children[0];model.updateMatrixWorld(true);let a=m.getVertexPosition(0,new THREE.Vector3());
 bone.position.x=.3;model.updateMatrixWorld(true);let b=m.getVertexPosition(0,new THREE.Vector3());assert.ok(Math.abs(b.x-a.x-.3)<1e-6);
});

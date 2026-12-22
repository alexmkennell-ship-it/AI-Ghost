import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import manifest from "../src/extra-pack.js";
import {bindFittedGarments,fittedHeadwear,clearHangingSleeves} from "../src/wardrobe.js";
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

test("four original headwear meshes are rigid, compact and fitted near the skull",()=>{
 const p=manifest.wardrobe,raw=gunzipSync(Buffer.concat(p.parts.map(x=>readFileSync(new URL("../models/"+x.name,import.meta.url)))));
 const j=JSON.parse(raw.toString("utf8",20,20+raw.readUInt32LE(12)));
 for(const id of ["mercer","ashcroft","addie","silas"]){
  const nodes=j.nodes.filter(n=>n.mesh!==undefined&&n.name.startsWith("Hat_"+id+"__"));
  assert.ok(nodes.length>=4,id);
  for(const n of nodes){
   assert.equal(n.skin,undefined);
   for(const prim of j.meshes[n.mesh].primitives){
    const a=j.accessors[prim.attributes.POSITION];
    assert.ok(a.min.every(x=>x>-.20)&&a.max.every(x=>x<.20),JSON.stringify(a));
   }
  }
 }
 const scene=new THREE.Group();
 const m=new THREE.Mesh(new THREE.BoxGeometry(.1,.1,.1),new THREE.MeshStandardMaterial());
 m.name="Hat_mercer__test";m.position.x=.02;scene.add(m);
 const hats=fittedHeadwear({scene});assert.ok(hats.mercer);
 assert.notEqual(hats.mercer.children[0].geometry,m.geometry);
 assert.equal(hats.mercer.children[0].isSkinnedMesh,undefined);
});
test("free-arm clearance moves only hanging possession arms outward",()=>{
 const model=new THREE.Group(),upper=new THREE.Bone(),hand=new THREE.Bone();
 upper.name="mixamorigLeftArm";upper.position.set(.18,1.33,0);model.add(upper);
 hand.name="mixamorigLeftHand";hand.position.set(0,-.48,0);upper.add(hand);
 model.updateMatrixWorld(true);const before=hand.getWorldPosition(new THREE.Vector3());
 clearHangingSleeves(model,"bob");assert.ok(hand.getWorldPosition(new THREE.Vector3()).distanceTo(before)<1e-6);
 let saved=null;clearHangingSleeves(model,"addie",bone=>{saved=bone.quaternion.clone();});
 assert.ok(hand.getWorldPosition(new THREE.Vector3()).x>before.x+.04);
 assert.ok(saved);upper.quaternion.copy(saved);hand.position.set(0,-.08,.38);model.updateMatrixWorld(true);
 const q=upper.quaternion.clone();clearHangingSleeves(model,"addie");assert.ok(upper.quaternion.angleTo(q)<1e-6);
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {gunzipSync} from "node:zlib";
import * as THREE from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {rigidifyFingers,createFingerArticulation,fingerTargets} from "../src/fingers.js";
import {createWardrobe} from "../src/wardrobe.js";
import {loadPackedRig} from "../src/rig-loader.js";
import manifest from "../src/extra-pack.js";
import {voiceRequest} from "../src/voice-profile.js";

function noTextures(raw){
 const n=raw.readUInt32LE(12),doc=JSON.parse(raw.toString("utf8",20,20+n));
 for(const m of doc.materials??[]){delete m.normalTexture;delete m.occlusionTexture;delete m.emissiveTexture;if(m.pbrMetallicRoughness){delete m.pbrMetallicRoughness.baseColorTexture;delete m.pbrMetallicRoughness.metallicRoughnessTexture;}}
 delete doc.textures;delete doc.images;delete doc.samplers;
 const j=Buffer.from(JSON.stringify(doc)),pad=(4-j.length%4)%4;
 const b=Buffer.concat([Buffer.alloc(20),j,Buffer.alloc(pad,32),raw.subarray(20+n)]);
 raw.copy(b,0,0,20);b.writeUInt32LE(b.length,8);b.writeUInt32LE(j.length+pad,12);
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
}
async function realRig(){
 const base=new URL("../models/",import.meta.url),bytes=await loadPackedRig(base,()=>{},async url=>new Response(fs.readFileSync(new URL(url))));
 const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes,"");
 const model=new THREE.Group();model.add(root);model.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(root),k=1.8/(box.max.y-box.min.y);
 root.scale.multiplyScalar(k);root.position.set(-(box.max.x+box.min.x)*.5*k,-box.min.y*k,-(box.max.z+box.min.z)*.5*k);model.updateMatrixWorld(true);
 return {model,animations};
}
test("real Bob hand phalanges have rigid weights and 18 articulated joints; gesture overlays restore",async()=>{
 const {model}=await realRig(),count=rigidifyFingers(model);assert.ok(count>=20, String(count));
 const fingers=createFingerArticulation(model);assert.equal(fingers.jointCount,18);
 const hand=model.getObjectByName("mixamorigRightHand"),index=model.getObjectByName("mixamorigRightHandIndex2"),thumb=model.getObjectByName("mixamorigRightHandThumb2"),arm=model.getObjectByName("mixamorigRightArm");
 const rest=index.quaternion.clone(),wrist=hand.quaternion.clone(),upper=arm.quaternion.clone(),th=thumb.quaternion.clone();
 let boneMesh;model.traverse(m=>{if(m.isSkinnedMesh&&/^Aged ivory/.test(m.material.name))boneMesh=m;});
 const {skinIndex,skinWeight}=boneMesh.geometry.attributes,boneId=boneMesh.skeleton.bones.indexOf(index);
 let verts=[];for(let i=0;i<skinIndex.count;i++)if(skinIndex.getX(i)===boneId&&skinWeight.getX(i)===1)verts.push(i);
 assert.ok(verts.length>10,String(verts.length));
 model.updateMatrixWorld(true); const a=boneMesh.getVertexPosition(verts[0],new THREE.Vector3()),b=boneMesh.getVertexPosition(verts[10],new THREE.Vector3());
 const saved=new Map();
 fingers.update(fingerTargets({holdingCup:true}),.1,x=>saved.set(x,x.quaternion.clone()),true);
 model.updateMatrixWorld(true);
 const aa=boneMesh.getVertexPosition(verts[0],new THREE.Vector3()),bb=boneMesh.getVertexPosition(verts[10],new THREE.Vector3());
 assert.ok(aa.distanceTo(a)>.001);assert.ok(Math.abs(aa.distanceTo(bb)-a.distanceTo(b))<.00001);
 assert.ok(rest.angleTo(index.quaternion)>.1);assert.ok(th.angleTo(thumb.quaternion)>.05);
 assert.equal(wrist.angleTo(hand.quaternion),0);assert.equal(upper.angleTo(arm.quaternion),0);
 for(const [bone,q] of saved)bone.quaternion.copy(q);
 fingers.update([null,null],.1,()=>{},true);assert.ok(rest.angleTo(index.quaternion)<1e-6);
});
test("real fitted costumes cover wrists and retain opaque clothes beneath Addie's dress",async()=>{
 const {model}=await realRig();
 const raw=gunzipSync(Buffer.concat(manifest.wardrobe.parts.map(p=>fs.readFileSync(new URL("../models/"+p.name,import.meta.url)))));
 const cloth=await new GLTFLoader().parseAsync(noTextures(raw),"");
 const originals=[];model.traverse(o=>{if(o.isSkinnedMesh)originals.push({o,index:o.geometry.index,position:o.geometry.attributes.position,color:o.material.color.getHexString()});});
 const ward=createWardrobe(model,model.getObjectByName("mixamorigHead"),cloth);assert.ok(ward.fitted);
 const trousers=originals.filter(p=>/^Indigo/.test(p.o.material.name));
 assert.ok(trousers.length);
 const bone=originals.find(p=>/^Aged ivory/.test(p.o.material.name)).o;
 for(const id of ["mercer","ashcroft","silas","addie"]){
  ward.set(id);
  assert.ok(trousers.some(p=>p.o.visible&&p.o.geometry.index.count>0),id);
  const group=model.getObjectByName("Fitted_"+id);
  for(const mesh of group.children){assert.equal(mesh.material.transparent,false);assert.equal(mesh.material.opacity,1);assert.ok(mesh.material.depthWrite);}
  if(id!=="addie"){
   const cuff=group.children.find(m=>m.name.includes("solid_wrist_cuffs"));assert.ok(cuff,id);
   const box=new THREE.Box3().setFromBufferAttribute(cuff.geometry.attributes.position);
   assert.ok(box.max.x>=.72&&box.min.x<=-.72,id);
  }
  const {skinIndex,skinWeight}=bone.geometry.attributes;
  assert.ok(bone.geometry.index.array.some(i=>Array.from({length:4},(_,k)=>k).some(k=>/ForeArm$/.test(bone.skeleton.bones[skinIndex.getComponent(i,k)]?.name??"")&&skinWeight.getComponent(i,k)>.5)),id+" forearm");
 }
 ward.set("bob");
 for(const {o,index,position,color} of originals){assert.equal(o.geometry.index,index);assert.equal(o.geometry.attributes.position,position);assert.equal(o.material.color.getHexString(),color);}
});
test("five live voice directions explicitly specify regional accents",()=>{
 for(const [id,re] of Object.entries({bob:/Missouri/,mercer:/Massachusetts/,ashcroft:/Received Pronunciation/,addie:/Irish English/,silas:/New York City/})){
  assert.match(voiceRequest("Good morning",false,id).instructions,re);
 }
});
test("seated sleeve correction on real rig improves clearance and preserves a gripping arm",async()=>{
 const {clearSeatedSleeves,seatedArmClearance}=await import("../src/wardrobe.js");
 const {model,animations}=await realRig(),mixer=new THREE.AnimationMixer(model);
 mixer.clipAction(animations.find(a=>a.name==="Sitting")).play();mixer.setTime(.8);
 const left=seatedArmClearance(model,"Left"),right=seatedArmClearance(model,"Right");
 const saved=new Map(),rightArm=model.getObjectByName("mixamorigRightArm"),rightFore=model.getObjectByName("mixamorigRightForeArm");
 const a=rightArm.quaternion.clone(),b=rightFore.quaternion.clone();
 clearSeatedSleeves(model,"addie",["Right"],bone=>{if(!saved.has(bone))saved.set(bone,bone.quaternion.clone());});
 assert.ok(seatedArmClearance(model,"Left")>left+.02,"left clearance improved");
 assert.ok(Math.abs(seatedArmClearance(model,"Right")-right)<1e-6);
 assert.ok(a.equals(rightArm.quaternion)&&b.equals(rightFore.quaternion));
 for(const [bone,q] of saved)bone.quaternion.copy(q);
 assert.ok(Math.abs(seatedArmClearance(model,"Left")-left)<1e-6);
});

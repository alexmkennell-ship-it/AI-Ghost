import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {loadPackedRig} from "../src/rig-loader.js";
const base=new URL("../models/",import.meta.url);
const bytes=await loadPackedRig(base,()=>{},async url=>new Response(fs.readFileSync(new URL(url))));
const gltf=await new GLTFLoader().parseAsync(bytes,"");
const root=gltf.scene;root.updateMatrixWorld(true);
const joints={};root.traverse(o=>{if(o.isBone)joints[o.name.replace(/^mixamorig:?/,"")]=o;});
const mix=new THREE.AnimationMixer(root);
const clip=name=>gltf.animations.find(a=>a.name===name);
const position=n=>joints[n].getWorldPosition(new THREE.Vector3());
function pose(name,t=0){mix.stopAllAction();const action=mix.clipAction(clip(name));action.reset().play();mix.setTime(t);root.updateMatrixWorld(true);}
test("Blender rig contains independent jaw and all motions",()=>{
 assert.equal(Object.keys(joints).length,50);
 assert.equal(joints.Jaw.parent,joints.Head);
 for(const name of ["Idle","Walking","Sitting","Sleeping Idle","Waking","Talking","Scared","Looking Around","Shrugging"])assert.ok(clip(name),name);
 const box=new THREE.Box3().setFromObject(root);const height=box.max.y-box.min.y;
 console.log("rest bounds",box.min.toArray(),box.max.toArray(),"height",height);
 assert.ok(height>.8&&height<3);
});
test("retargeted sitting and sleeping lower hips; waking lifts them",()=>{
 pose("Idle");const normal=position("Hips").y;console.log("standing",normal,position("LeftFoot").toArray(),position("Head").toArray());
 pose("Sitting");const sitting=position("Hips").y;console.log("sitting",sitting,position("LeftFoot").toArray(),position("Head").toArray());
 pose("Sleeping Idle");const sleeping=position("Hips").y,sleepHead=position("Head").y;console.log("sleeping",sleeping,position("LeftFoot").toArray(),position("Head").toArray());
 pose("Waking",clip("Waking").duration-.04);const waking=position("Hips").y;console.log("waking",waking,position("Head").toArray());
 assert.ok(normal-sitting>.25&&normal-sitting<.65);
 assert.ok(normal-sleeping>.65);
 assert.ok(position("Head").y-sleepHead>.3);
 pose("Idle");assert.ok(position("Hips").y-sleeping>.65);
});
test("jaw hinge turns down while skull stays put",()=>{
 pose("Idle");
 const q=joints.Jaw.quaternion.clone(),h=position("Head");
 const tip=joints.Jaw.localToWorld(new THREE.Vector3(0,.4,0));
 joints.Jaw.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),.47));
 root.updateMatrixWorld(true);
 const moved=joints.Jaw.localToWorld(new THREE.Vector3(0,.4,0));
 console.log("jaw tip delta",moved.clone().sub(tip).toArray());
 assert.ok(moved.y<tip.y-.01);
 assert.ok(position("Head").distanceTo(h)<1e-8);
});
test("jaw-weighted mesh vertices actually deform, not just an empty joint",()=>{
 pose("Idle");
 let sample;
 root.traverse(m=>{
   if(!m.isSkinnedMesh)return;
   const jawIndex=m.skeleton.bones.indexOf(joints.Jaw);
   if(jawIndex<0)return;
   const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight;
   for(let i=0;i<si.count;i++){
     if(si.getX(i)!==jawIndex||sw.getX(i)<.99)continue;
     const p=m.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(m.matrixWorld);
     if(!sample||p.y<sample.before.y)sample={m,i,before:p};
   }
 });
 assert.ok(sample,"export must retain actual mandible/teeth weights");
 const h=position("Head");
 joints.Jaw.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),.47));
 root.updateMatrixWorld(true);
 const after=sample.m.getVertexPosition(sample.i,new THREE.Vector3()).applyMatrix4(sample.m.matrixWorld);
 console.log("jaw-weighted vertex descent",sample.before.y-after.y);
 assert.ok(after.y<sample.before.y-.009);
 assert.ok(position("Head").distanceTo(h)<1e-8);
});

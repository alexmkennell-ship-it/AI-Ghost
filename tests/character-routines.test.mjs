import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {gunzipSync} from "node:zlib";
import * as THREE from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {SIGNATURE_ROUTINES,PROP_NAMES,idleClipFor,signatureAllowed,sampleSignature} from "../src/character-routines.js";
import {createCharacterProps} from "../src/character-props.js";
import {SPIRITS} from "../src/spirits.js";
import {createIdleDirector} from "../src/projection.js";
import manifest from "../src/extra-pack.js";
import {fingerTargets} from "../src/fingers.js";
test("every spirit has distinct exclusive local routines and idle style",()=>{
 assert.equal(new Set(Object.keys(SPIRITS).map(idleClipFor)).size,5);
 assert.equal(PROP_NAMES.length,9);
 for(const id of Object.keys(SPIRITS)){
  const own=Object.keys(SIGNATURE_ROUTINES).filter(k=>SIGNATURE_ROUTINES[k].owner===id);assert.ok(own.length>=1);
  for(const kind of Object.keys(SIGNATURE_ROUTINES)){
   assert.equal(signatureAllowed(kind,id,()=>true),own.includes(kind));
   assert.equal(signatureAllowed(kind,id,()=>false),false);
  }
  for(const kind of own){
   const d=createIdleDirector({rng:()=>0,minGap:1,maxGap:1,pace:.35});
   d.reset(0);d.request(kind);const picked=d.next(0,true,k=>signatureAllowed(k,id,()=>true));
   assert.equal(picked.kind,kind);assert.ok(picked.hold>=6);
  }
 }
});
test("each original reach eases in and out, uses declared props and has finite safe targets",()=>{
 for(const [kind,r] of Object.entries(SIGNATURE_ROUTINES)){
  assert.equal(sampleSignature(kind,0).weight,0);assert.equal(sampleSignature(kind,1).weight,0);
  for(let i=0;i<=100;i++){
   const a=sampleSignature(kind,i/100);
   assert.deepEqual(a.props.map(p=>p.name),r.props);
   assert.ok(a.weight>=0&&a.weight<=1);
   for(const p of a.props)assert.ok(p.scale>=0&&p.scale<=1);
   for(const {target:[x,y,z]} of a.arms)assert.ok(Math.abs(x)<.35&&y>.8&&y<1.5&&z>.2&&z<.5);
  }
  assert.ok(sampleSignature(kind,0).props.every(p=>p.scale===0));
  assert.ok(sampleSignature(kind,1).props.every(p=>p.scale===0));
 }
 assert.equal(sampleSignature("coin-trick",.5).props[0].scale,0);
 assert.ok(sampleSignature("coin-trick",.72).props[0].scale>.9);
 assert.ok(fingerTargets({holdingSignature:["Left"]})[0].curl[1]>.7);
});
test("nine embedded prop models load, have physical dimensions, track actor hand and clean up",async()=>{
 const m=manifest.characterProps;
 assert.ok(m.parts.reduce((n,p)=>n+p.bytes,0)<1.5*1024*1024);
 const raw=gunzipSync(Buffer.concat(m.parts.map(p=>fs.readFileSync(new URL("../models/"+p.name,import.meta.url)))));
 const l=raw.readUInt32LE(12),doc=JSON.parse(raw.toString("utf8",20,20+l));
 assert.deepEqual(doc.scenes[0].nodes.map(i=>doc.nodes[i].name).sort(),[...PROP_NAMES].sort());
 // Parse the actual mesh geometry on Node (no DOM image decoder).
 for(const o of doc.materials??[]){delete o.extensions;delete o.normalTexture;delete o.occlusionTexture;delete o.emissiveTexture;delete o.pbrMetallicRoughness?.baseColorTexture;delete o.pbrMetallicRoughness?.metallicRoughnessTexture;}
 delete doc.textures;delete doc.images;delete doc.samplers;
 const j=Buffer.from(JSON.stringify(doc)),pad=(4-j.length%4)%4,b=Buffer.concat([Buffer.alloc(20),j,Buffer.alloc(pad,32),raw.subarray(20+l)]);
 raw.copy(b,0,0,20);b.writeUInt32LE(b.length,8);b.writeUInt32LE(j.length+pad,12);
 const gltf=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),"");
 const scene=new THREE.Scene();
 for(const name of PROP_NAMES){
  const obj=gltf.scene.getObjectByName(name),size=new THREE.Box3().setFromObject(obj,true).getSize(new THREE.Vector3());
  assert.ok(size.length()>.05&&size.length()<1.3,name+":"+size.toArray());
 }
 const props=createCharacterProps(scene,gltf),model=new THREE.Group(),hand=new THREE.Bone(),knuckle=new THREE.Bone();
 model.add(hand);hand.add(knuckle);hand.position.set(-.18,1.12,.38);knuckle.position.set(.02,0,.05);
 const lookup=n=>n.endsWith("Index1")?knuckle:hand;
 for(const kind of Object.keys(SIGNATURE_ROUTINES)){
  props.apply(model,sampleSignature(kind,.28),lookup);assert.deepEqual(props.visible().sort(),[...SIGNATURE_ROUTINES[kind].props].sort());
  props.hide();assert.deepEqual(props.visible(),[]);
 }
 props.apply(model,sampleSignature("compass-check",.3),lookup);
 const compass=scene.getObjectByName("Compass"),start=compass.position.clone();
 model.position.x=2;props.apply(model,sampleSignature("compass-check",.3),lookup);
 assert.ok(Math.abs(compass.position.x-start.x-2)<1e-6);
 props.apply(model,sampleSignature("compass-check",1),lookup);assert.deepEqual(props.visible(),[]);
});

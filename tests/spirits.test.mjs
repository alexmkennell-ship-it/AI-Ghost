import test from "node:test";
import assert from "node:assert/strict";
import {SPIRITS,chooseSpirit,spiritRequest,createArrivalPicker,spiritPrompt} from "../src/spirits.js";
import {voiceRequest,cloudChatPayload} from "../src/voice-profile.js";
import {costumeTrunk,createWardrobe} from "../src/wardrobe.js";
import * as THREE from "three";
import fs from "node:fs";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {loadPackedRig} from "../src/rig-loader.js";
test("documented Pi spirit identities and voice settings stay distinct",()=>{
 assert.deepEqual(Object.values(SPIRITS).map(p=>p.voice),["cedar","echo","ballad","coral","verse"]);
 assert.equal(voiceRequest("Ahoy",false,"mercer").voice,"echo");
 assert.equal(voiceRequest("Ahoy",false,"mercer").pitch,-2);
 assert.match(cloudChatPayload("Name?",[],"addie").persona,/Miss Addie/);
 assert.doesNotMatch(cloudChatPayload("Name?",[],"addie").persona,/October 31, 1889/);
 assert.match(spiritPrompt("silas"),/magician/);
});
test("summon commands are exact and select an actual different occupant",()=>{
 assert.equal(spiritRequest("Hey Bob, summon Captain Mercer","bob"),"mercer");
 assert.equal(spiritRequest("Can you bring Bob back?","silas"),"bob");
 assert.equal(spiritRequest("Talk to Miss Addie","bob"),"addie");
 assert.equal(spiritRequest("What did the captain do?","bob"),null);
 assert.equal(spiritRequest("summon silas","silas"),null);
 for(const id of Object.keys(SPIRITS))for(const r of [0,.2,.6,.99])assert.notEqual(chooseSpirit(id,()=>r),id);
 const pick=createArrivalPicker(()=>0);const first=pick("addie");assert.notEqual(first,pick("addie"));
});
test("wardrobe trunk lid opens physically without translating the trunk",()=>{
 const t=costumeTrunk(),p=t.group.position.clone();t.setOpen(true);for(let i=0;i<60;i++)t.tick(1/60);
 assert.ok(t.openness>.98);t.setOpen(false);for(let i=0;i<60;i++)t.tick(1/60);
 assert.ok(t.openness<.02);assert.ok(p.equals(t.group.position));
});
test("all four wardrobes switch on the real rig and Bob's original mesh indices and colors restore exactly",async()=>{
 const base=new URL("../models/",import.meta.url),bytes=await loadPackedRig(base,()=>{},async url=>new Response(fs.readFileSync(new URL(url))));
 const gltf=await new GLTFLoader().parseAsync(bytes,"");
 const model=new THREE.Group();model.add(gltf.scene);model.updateMatrixWorld(true);
 const head=model.getObjectByName("mixamorigHead");assert.ok(head);
 const snapshots=[];model.traverse(o=>{if(o.isSkinnedMesh)snapshots.push({o,original:o.geometry.index,color:o.material.color.getHexString(),name:o.material.name});});
 const wardrobe=createWardrobe(model,head);
 assert.equal(wardrobe.variantCount,4);assert.equal(wardrobe.active,"bob");
 for(const id of ["mercer","ashcroft","addie","silas"]){
   assert.ok(wardrobe.set(id));assert.equal(wardrobe.active,id);
   assert.ok(snapshots.some(({o,original})=>o.geometry.index.count<original.count));
   const bone=snapshots.find(s=>s.name.startsWith("Aged ivory"));
   assert.equal(bone.o.geometry.index.count,bone.original.count);assert.equal(bone.o.material.color.getHexString(),bone.color);
   assert.equal(head.children.filter(x=>x.isGroup&&x.visible).length,1);
 }
 assert.ok(wardrobe.set("bob"));assert.equal(wardrobe.active,"bob");
 for(const {o,original,color} of snapshots){assert.equal(o.geometry.index,original);assert.equal(o.material.color.getHexString(),color);}
});

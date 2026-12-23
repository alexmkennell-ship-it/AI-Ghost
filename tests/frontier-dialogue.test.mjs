import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import bank from "../src/world-dialogue-data.js";
import {createWorldDialoguePicker} from "../src/world-dialogue.js";
import {fireVolume,makeCrackle} from "../src/fire-audio.js";
import {SPIRITS} from "../src/spirits.js";
import * as THREE from "three";
import {FRONTIER_MODELS} from "../src/frontier.js";
import {CAMP_ASSETS} from "../src/campsite.js";
import {addProps} from "../src/props.js";
test("88 mixed world recordings cover the shared and signature actions, rotate, and have valid non-overlapping offsets",()=>{
 const buffers=bank.parts.map(p=>{const b=readFileSync(new URL("../stories/"+p.name,import.meta.url));assert.equal(b.length,p.bytes);return b;});
 const data=Buffer.concat(buffers);assert.equal(data.length,bank.bytes);
 assert.equal(createHash("sha256").update(data).digest("hex"),bank.sha256);
 const pick=createWorldDialoguePicker(()=>0),all=[];
 assert.deepEqual(Object.keys(bank.lines).sort(),Object.keys(SPIRITS).sort());
 for(const [spirit,contexts] of Object.entries(bank.lines))for(const [kind,variants] of Object.entries(contexts)){
  assert.equal(variants.length,2);const a=pick(spirit,kind),b=pick(spirit,kind),c=pick(spirit,kind);
  assert.notEqual(a.text,b.text);assert.notEqual(b.text,c.text);all.push(...variants);
 }
 assert.equal(all.length,88);
 assert.equal(bank.recordings,88);assert.equal(bank.mixVersion,"voice-lab-v1");
 for(let i=0;i<all.length;i++){
  assert.ok(all[i].duration>0&&all[i].offset+all[i].duration<=bank.duration);
  if(i)assert.ok(all[i].offset>all[i-1].offset+all[i-1].duration);
 }
 assert.equal(pick("unknown","fire"),null);
});
test("fire gain falls off with distance, has a low cap, and reaches zero with no heat",()=>{
 assert.ok(fireVolume(0)>fireVolume(1)&&fireVolume(1)>fireVolume(4));
 assert.ok(fireVolume(0)<=.16);assert.equal(fireVolume(0,0),0);assert.equal(fireVolume(NaN),0);
 const fake={createBuffer(_n,len){const a=new Float32Array(len);return {getChannelData(){return a}};}};
 const a=makeCrackle(fake).getChannelData(0);assert.ok(a.some(v=>Math.abs(v)>.01));assert.ok(a.every(Number.isFinite));assert.equal(a[0],0);assert.equal(a.at(-1),0);
});
test("frontier models replace visuals regardless of load order without breaking movable roots or navigation",()=>{
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}})})};
 try{
  for(const order of [true,false]){
   const props=addProps(new THREE.Scene()),camp=Object.fromEntries(CAMP_ASSETS.map(n=>[n,new THREE.Group()]));
   const frontier=Object.fromEntries(FRONTIER_MODELS.map(n=>[n,new THREE.Group()]));
   assert.equal(props.installFrontier({}),false);
   if(order){assert.ok(props.installFrontier(frontier));assert.ok(props.installCampsite(camp));}
   else{assert.ok(props.installCampsite(camp));assert.ok(props.installFrontier(frontier));}
   assert.ok(props.states().frontierCamp);assert.equal(frontier.SaddleAssembly.parent,camp.SaddleRack);
   assert.equal(frontier.RolledBedroll.parent,camp.Bedroll);
   const initial=props.layout();props.applyLayout({...initial,saddle:{x:2,z:-1.2,yaw:30}});
   assert.ok(frontier.SaddleAssembly.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(2,0,-1.2))<1e-6);
   assert.ok(props.available("coffee"));
  }
 }finally{delete globalThis.document;}
});

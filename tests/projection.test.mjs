import test from "node:test";
import assert from "node:assert/strict";
import { createIdleDirector, createStoryPicker, EVENT_RULES, mayUseCloud, addressedSpeech } from "../src/projection.js";

test("projection never grants cloud access, including typed or wake-word conversation",()=>{
  for(const typed of [false,true])for(const explicit of [false,true])for(const text of ["hey Bob, tell a joke","anything"]){
    assert.equal(mayUseCloud({projection:true,typed,explicit,text}),false);
  }
});
test("normal conversation is deliberate",()=>{
  assert.equal(mayUseCloud({projection:false,typed:true,text:"hi"}),true);
  assert.equal(mayUseCloud({projection:false,typed:false,text:"hey Bob, are you there?"}),true);
  assert.equal(mayUseCloud({projection:false,typed:false,text:"football game tomorrow"}),false);
  assert.equal(addressedSpeech("bobby"),false);
});
test("director waits for readiness and does not repeat immediate routine",()=>{
  const d=createIdleDirector({rng:()=>0,minGap:3,maxGap:3});
  d.reset(0);assert.equal(d.next(2,true),null);
  assert.equal(d.next(6,false),null);
  assert.equal(d.next(6,true).kind,"fire");
  assert.equal(d.next(9,true).kind,"lantern");
});
test("manual fire and lantern events queue safely with no data or server dependencies",()=>{
  const d=createIdleDirector({rng:()=>0,minGap:100,maxGap:100});
  d.reset(0);d.request("not allowed");assert.equal(d.queued,null);
  d.request("lantern");assert.equal(d.next(1,false),null);
  const event=d.next(2,true);assert.equal(event.kind,"lantern");assert.equal(event.effect,"lantern");
  assert.deepEqual(event.stand,[.52,-.91]);assert.equal(d.queued,null);
  d.defer(2);assert.equal(d.next(3,true),null);
});

test("actual 3D props dim and recover locally; tumbleweed emits an event",async()=>{
  const THREE=await import("three");const {addProps}=await import("../src/props.js");
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}})})};
  const scene=new THREE.Scene(),props=addProps(scene);
  assert.ok(scene.children.length>=7);
  assert.deepEqual(props.target("fire").toArray(),[-1.82,.72,-.8]);
  assert.deepEqual(props.target("lantern").toArray(),[.53,1.3,-1.6]);
  props.event("fire");props.event("lantern");
  for(let k=0;k<80;k++)props.tick(k/60,.1);
  assert.ok(props.states().fire>.99);assert.ok(props.states().lantern>.99);assert.equal(props.states().lanternLit,false);
  props.restore("fire");props.restore("lantern");
  for(let k=0;k<80;k++)props.tick(2+k/60,.1);
  assert.ok(props.states().fire>.99);assert.ok(props.states().lantern<.01);assert.equal(props.states().lanternLit,true);
  props.tick(8.1,.1);assert.deepEqual(props.drain(),["tumbleweed"]);assert.deepEqual(props.drain(),[]);
  props.event("wildlife");assert.equal(props.states().animal,true);props.tick(15,.1);assert.equal(props.states().animal,false);
  props.event("thunder");props.tick(15.16,.1);assert.ok(props.states().flash>.5);props.tick(15.6,.1);assert.equal(props.states().flash,0);
  delete globalThis.document;
});

test("the actual voice gateway rejects cloud chat in projection and idle speech never fetches",async()=>{
  const {setCloudAllowed,ask,speak}=await import("../src/voice.js");
  const priorFetch=globalThis.fetch;const priorTimer=globalThis.setTimeout;
  let calls=0;
  globalThis.fetch=async()=>{calls++;throw new Error("network forbidden in this test")};
  // No real audio provider; callback is executed by a zero-delay test clock.
  globalThis.setTimeout=(fn)=>priorTimer(fn,0);
  globalThis.window={};
  try{
    setCloudAllowed(false);
    await assert.rejects(ask("test"),/disabled/);
    await speak("idle line",()=>{},{cloud:true});
    setCloudAllowed(true);await speak("ordinary idle line",()=>{});
    assert.equal(calls,0);
  }finally{
    globalThis.fetch=priorFetch;globalThis.setTimeout=priorTimer;delete globalThis.window;
  }
});

test("director prioritizes extinguished lantern without dropping other queued events",()=>{
 const d=createIdleDirector({rng:()=>.5,minGap:200,maxGap:200});d.reset(0);
 d.request("wildlife");d.request("nap");d.request("lantern");d.request("wildlife");
 assert.equal(d.next(1,true).kind,"lantern");assert.equal(d.next(2,true).kind,"wildlife");assert.equal(d.next(3,true).kind,"nap");
 assert.equal(d.next(4,true),null);
});
test("every listed routine is selectable; stories do not repeat within a cycle",()=>{
 assert.deepEqual(Object.keys(EVENT_RULES).sort(),["card-trick","coffee","coffee-pot","coin-trick","compass-check","custom","fire","lantern","lookout","nap","quiet","shoe-check","specimen","story","sweep","tea-pot","thunder","tumbleweed","wildlife"]);
 const stories=["a","b","c"];const pick=createStoryPicker(stories,()=>0);
 const first=[pick(),pick(),pick()];assert.equal(new Set(first).size,3);assert.notEqual(pick(),first[2]);
});

test("coffee routine holds long enough to pick up, sip, and replace the mug even in demo mode",()=>{
 const d=createIdleDirector({rng:()=>0,minGap:1,maxGap:1,pace:.35});d.reset(0);
 d.request("coffee");const a=d.next(1,true);
 assert.equal(a.kind,"coffee");assert.equal(a.clip,"Sitting");assert.equal(a.seated,true);assert.ok(a.hold>=8);
});
test("campsite install is atomic, mug follows the hand grip, and reset restores it",async()=>{
 const THREE=await import("three");const {addProps}=await import("../src/props.js");const {CAMP_ASSETS}=await import("../src/campsite.js");
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}})})};
 try{
  const scene=new THREE.Scene(),props=addProps(scene);assert.equal(props.available("coffee"),false);
  assert.equal(props.installCampsite({Campfire:new THREE.Group()}),false);
  const pack=Object.fromEntries(CAMP_ASSETS.map(n=>[n,new THREE.Group()]));assert.equal(props.installCampsite(pack),true);
  assert.equal(props.available("coffee"),true);assert.equal(props.states().campsite,true);
  const start=props.states().mug;const grip=props.cupGrip();assert.ok(grip.distanceTo(new THREE.Vector3(1.479,.762,-.32))<.000001);
  const hand=new THREE.Vector3(1.2,1.1,-.2);
  props.holdCup(hand,1.98,.85,new THREE.Vector3(1.1,.8,-.3),1);
  assert.equal(props.states().cupHeld,true);assert.equal(props.states().coffeeSpill,1);
  pack.Mug.updateMatrixWorld(true);assert.ok(pack.Mug.localToWorld(new THREE.Vector3(.101,.061,0)).distanceTo(hand)<1e-6);
  props.restore("coffee");assert.deepEqual(props.states().mug,start);assert.equal(props.states().cupHeld,false);assert.equal(props.states().coffeeSpill,0);
 }finally{delete globalThis.document;}
});

test("saddle sits on its rack and moves rigidly with a customized studio layout",async()=>{
 const THREE=await import("three");const {addProps}=await import("../src/props.js");const {CAMP_ASSETS}=await import("../src/campsite.js");
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}})})};
 try{
  const scene=new THREE.Scene(),props=addProps(scene);
  const pack=Object.fromEntries(CAMP_ASSETS.map(n=>[n,new THREE.Group()]));
  assert.equal(props.installCampsite(pack),true);
  assert.equal(pack.Saddle.parent,pack.SaddleRack);
  assert.deepEqual(pack.Saddle.position.toArray(),[0,.376,0]);
  assert.ok(Math.abs(pack.Saddle.position.y+.154-.535)<.007);
  props.applyLayout({...props.layout(),saddle:{x:2,z:-1.5,yaw:72}});
  assert.ok(pack.Saddle.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(2,.376,-1.5))<1e-6);
  assert.ok(pack.Saddle.getWorldQuaternion(new THREE.Quaternion()).angleTo(pack.SaddleRack.getWorldQuaternion(new THREE.Quaternion()))<1e-6);
 }finally{delete globalThis.document;}
});

test("cattle skull has separate tapering horns, cheekbones, and sculpted colored cavities",async()=>{
 const {cowSkull}=await import("../src/cow-skull.js");const THREE=await import("three");const skull=cowSkull();
 const bounds=new THREE.Box3().setFromObject(skull);assert.ok(bounds.min.y>=0);
 assert.ok(bounds.max.x-bounds.min.x>.49);
 assert.equal(skull.children.filter(x=>x.name==="Tapered horn").length,2);
 assert.equal(skull.children.filter(x=>x.name==="Zygomatic arch").length,2);
 const colors=skull.children[0].geometry.attributes.color.array;
 assert.ok(colors.some(c=>c<.16));assert.ok(colors.some(c=>c>.5));
 for(const m of skull.children){assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite));}
});

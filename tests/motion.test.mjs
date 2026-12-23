import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {gunzipSync} from "node:zlib";
import * as THREE from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {loadPackedRig} from "../src/rig-loader.js";
import {buildMotionClips,prepareChairClothing,CHAIR_APPROACH,CHAIR_SEAT_FORWARD,CHAIR_SCALE,smooth} from "../src/motion.js";
import {extraWorld,horseIdleRig} from "../src/extra-assets.js";
import manifest from "../src/extra-pack.js";
const V=()=>new THREE.Vector3();
async function rig(){
 const url=new URL("../models/",import.meta.url);
 const bytes=await loadPackedRig(url,()=>{},async u=>new Response(fs.readFileSync(new URL(u))));
 const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes,"");
 const model=new THREE.Group();model.add(root);model.updateMatrixWorld(true);
 const b=new THREE.Box3().setFromObject(root),k=1.8/(b.max.y-b.min.y);
 root.scale.multiplyScalar(k);root.position.set(-(b.max.x+b.min.x)*.5*k,-b.min.y*k,-(b.max.z+b.min.z)*.5*k);
 model.updateMatrixWorld(true);return {model,animations};
}
function pose(model,clips){
 const mixer=new THREE.AnimationMixer(model);
 return (name,f)=>{
  const c=clips.find(x=>x.name===name);assert.ok(c,name);
  mixer.stopAllAction();mixer.clipAction(c).reset().play();mixer.setTime(c.duration*Math.min(.999999,f));model.updateMatrixWorld(true);
  return n=>model.getObjectByName("mixamorig"+n).getWorldPosition(V());
 };
}
test("chair transition is authored in metre space and keeps planted feet as the pelvis lowers",async()=>{
 const {model,animations}=await rig(),clips=buildMotionClips(model,animations),sample=pose(model,clips);
 const f0=sample("Chair Sit Down",0),initialLeft=f0("LeftFoot").add(new THREE.Vector3(0,0,CHAIR_APPROACH));
 let previous=1,footDrift=0;
 for(let i=0;i<=60;i++){
  const f=i/60,p=sample("Chair Sit Down",f),hip=p("Hips");
  assert.ok(hip.y<=previous+.005);previous=hip.y;
  const left=p("LeftFoot").add(new THREE.Vector3(0,0,CHAIR_APPROACH*(1-smooth(f))));
  footDrift=Math.max(footDrift,left.distanceTo(initialLeft));
  assert.ok(p("LeftFoot").y>.085&&p("RightFoot").y>.085);
 }
 assert.ok(footDrift<.025,"planted foot drift "+footDrift);
 const seated=sample("Chair Sitting",.5);
 assert.ok(seated("Hips").y>.63&&seated("Hips").y<.70);
 assert.ok(seated("LeftLeg").z+CHAIR_SEAT_FORWARD>.52*CHAIR_SCALE);
 assert.ok(Math.abs(seated("LeftHand").x)<.18&&Math.abs(seated("RightHand").x)<.18);
 const rise=sample("Chair Stand Up",.999);
 assert.ok(rise("Hips").y>.97);
});
test("nap lowers through a crouch and ground-seated pose, then rises continuously",async()=>{
 const {model,animations}=await rig(),clips=buildMotionClips(model,animations),sample=pose(model,clips);
 const lower=sample("Nap Lower",0);assert.ok(lower("Hips").y>.95);
 const middle=sample("Nap Lower",.40);assert.ok(middle("Hips").y>.4&&middle("Hips").y<.65);
 const sit=sample("Nap Lower",.73);assert.ok(sit("Hips").y<.24&&sit("Head").y>.42);
 const sleep=sample("Nap Lower",.999);assert.ok(sleep("Head").y<.18);
 for(const clip of ["Nap Lower","Nap Rise"]){
  let previous;
  for(let i=0;i<=120;i++){
   const p=sample(clip,i/120),h=p("Head");
   assert.ok(h.y>=.095);
   if(previous)assert.ok(h.distanceTo(previous)<.10,clip+" jump "+h.distanceTo(previous));previous=h.clone();
  }
 }
 assert.ok(sample("Nap Rise",1)("Hips").y>.97);
 for(const clip of clips)for(const track of clip.tracks)assert.ok(track.values.every(Number.isFinite),clip.name);
});
test("idle scans the scene and moves his hand without stepping, and coat fold restores without hidden panels",async()=>{
 const {model,animations}=await rig(),clips=buildMotionClips(model,animations),fold=prepareChairClothing(model,clips.find(c=>c.name==="Chair Sitting")),sample=pose(model,clips);
 const first=sample("Camp Idle",0),head=model.getObjectByName("mixamorigHead"),q=head.getWorldQuaternion(new THREE.Quaternion()),hand=first("RightHand"),foot=first("RightFoot");
 const later=sample("Camp Idle",.25);
 assert.ok(q.angleTo(head.getWorldQuaternion(new THREE.Quaternion()))>.3);assert.ok(hand.distanceTo(later("RightHand"))>.12);assert.ok(foot.distanceTo(later("RightFoot"))<.002);
 for(const name of ["Mercer Idle","Ashcroft Idle","Addie Idle","Silas Idle"]){
  const initial=sample(name,0),wrist=initial("RightHand"),foot=initial("RightFoot");
  const action=sample(name,.25);
  assert.ok(wrist.distanceTo(action("RightHand"))>.10,name);
  assert.ok(foot.distanceTo(action("RightFoot"))<.002,name);
 }
 sample("Chair Sitting",.5);
 let coat;model.traverse(m=>{if(m.isSkinnedMesh&&/^Tobacco leather/.test(m.material.name))coat=m;});
 assert.ok(coat);const count=coat.geometry.index.count,original=coat.geometry.attributes.position;
 const morph=coat.geometry.morphAttributes.position.at(-1);
 let vertex=0,d=0;for(let i=0;i<original.count;i++){const n=V().fromBufferAttribute(original,i).distanceTo(V().fromBufferAttribute(morph,i));if(n>d){d=n;vertex=i;}}
 fold.update(0);const before=coat.getVertexPosition(vertex,V());fold.update(1);const after=coat.getVertexPosition(vertex,V());
 assert.ok(before.distanceTo(after)>.05);assert.equal(coat.geometry.index.count,count);fold.update(0);assert.ok(coat.getVertexPosition(vertex,V()).distanceTo(before)<1e-6);
});
async function geometry(name){
 const raw=gunzipSync(Buffer.concat(manifest[name].parts.map(p=>fs.readFileSync(new URL("../models/"+p.name,import.meta.url)))));
 const l=raw.readUInt32LE(12),doc=JSON.parse(raw.toString("utf8",20,20+l));
 for(const m of doc.materials??[]){delete m.extensions;delete m.normalTexture;delete m.occlusionTexture;delete m.emissiveTexture;if(m.pbrMetallicRoughness){delete m.pbrMetallicRoughness.baseColorTexture;delete m.pbrMetallicRoughness.metallicRoughnessTexture;}}
 delete doc.textures;delete doc.images;delete doc.samplers;
 const j=Buffer.from(JSON.stringify(doc)),pad=(4-j.length%4)%4,b=Buffer.concat([Buffer.alloc(20),j,Buffer.alloc(pad,32),raw.subarray(20+l)]);
 raw.copy(b,0,0,20);b.writeUInt32LE(b.length,8);b.writeUInt32LE(j.length+pad,12);
 return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),"");
}
test("horse moves its neck, head, ears and tail with hooves stationary; chicken roams and stays after wildlife event",async()=>{
 const [horse,chicken]=await Promise.all([geometry("horse"),geometry("chicken")]);
 const scene=new THREE.Scene(),world=extraWorld(scene);world.install("horse",horse);world.install("chicken",chicken);
 const idle=horseIdleRig(horse.scene);assert.ok(idle.count>=10);
 const head=horse.scene.getObjectByName("skull_6"),ear=horse.scene.getObjectByName("earL_8"),hoof=horse.scene.getObjectByName("f_toeL_35");
 const h=head.quaternion.clone(),e=ear.quaternion.clone(),foot=hoof.getWorldPosition(V());
 world.setProjection(true);world.tick(.1,[],2.2);const start=world.states().chickenPosition;
 assert.ok(world.states().chickenResident);assert.ok(world.begin(2.2));
 let pecked=false,moved=false;
 for(let i=0;i<240;i++){world.tick(.1,[],2.2);const s=world.states();pecked||=s.chickenPhase==="peck";moved||=Math.abs(s.chickenPosition[0]-start[0])>.5;assert.ok(s.chickenResident);}
 assert.ok(pecked&&moved);assert.ok(!world.states().chickenActive);assert.ok(h.angleTo(head.quaternion)>.01);assert.ok(e.angleTo(ear.quaternion)>.0001);
 assert.ok(hoof.getWorldPosition(V()).distanceTo(foot)<.001);
 world.setProjection(false);assert.ok(!world.states().chickenResident);
});

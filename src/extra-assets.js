// Licensed scenery and critters are served locally. No paid services or AI.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {padBox,clearSegment,inside} from "./navigation.js?v=1.4.8";
import manifest from "./extra-pack.js?v=1.4.8";
const base=new URL(/* @vite-ignore */ "../models/",import.meta.url).href;
export async function loadExtra(name){
  const m=manifest[name];
  const buffers=await Promise.all(m.parts.map(async p=>{
    const r=await fetch(base+p.name+"?v="+m.sha256.slice(0,12));
    if(!r.ok)throw Error(name+" unavailable");
    const b=await r.arrayBuffer();
    if(b.byteLength!==p.bytes)throw Error(name+" incomplete");
    return b;
  }));
  const raw=await new Response(new Blob(buffers).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  if(raw.byteLength!==m.bytes)throw Error(name+" size mismatch");
  if(globalThis.crypto?.subtle){
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",raw)),b=>b.toString(16).padStart(2,"0")).join("");
    if(hash!==m.sha256)throw Error(name+" checksum mismatch");
  }
  return new GLTFLoader().parseAsync(raw,base);
}
function scaleAnimal(gltf,height,face){
  const inner=new THREE.Group(),outer=new THREE.Group();outer.add(inner);inner.add(gltf.scene);
  inner.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(inner,true),h=box.max.y-box.min.y;
  if(!Number.isFinite(h)||h<.001)throw Error("Invalid animal dimensions");
  inner.scale.setScalar(height/h);
  inner.position.set(-(box.min.x+box.max.x)*height/h/2,-box.min.y*height/h,-(box.min.z+box.max.z)*height/h/2);
  const pivot=new THREE.Group();outer.remove(inner);pivot.add(inner);outer.add(pivot);pivot.rotation.y=face;
  outer.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;if(o.isSkinnedMesh)o.frustumCulled=false;}});
  return outer;
}
// A horse at rest still moves its head, neck, ears and tail. Use local
// skeletal offsets, not its fast locomotion clip (which slides while parked).
export function horseIdleRig(root){
 const groups=[];
 root.traverse(b=>{
   if(!b.isBone)return;
   const name=b.name;
   if(/^spine\.?00[1-4]_/.test(name)||/^spine_/.test(name))groups.push({b,q:b.quaternion.clone(),kind:"tail"});
   else if(/^spine\.?01[1-4]_/.test(name))groups.push({b,q:b.quaternion.clone(),kind:"neck"});
   else if(/^skull_/.test(name))groups.push({b,q:b.quaternion.clone(),kind:"head"});
   else if(/^ear\.?[LR]_/.test(name))groups.push({b,q:b.quaternion.clone(),kind:/ear\.?L_/.test(name)?"leftEar":"rightEar"});
 });
 const rotation=new THREE.Quaternion(),axisX=new THREE.Vector3(1,0,0),axisZ=new THREE.Vector3(0,0,1);
 return {
  get count(){return groups.length;},
  update(t){
   const sniff=Math.pow(Math.max(0,Math.sin(t*.39)),4);
   for(const {b,q,kind} of groups){
    let x=0,z=0;
    if(kind==="neck"){x=.035*Math.sin(t*.7)+.055*sniff;z=.035*Math.sin(t*.43);}
    if(kind==="head"){x=.11*Math.sin(t*.7)+.10*sniff;z=.15*Math.sin(t*.43);}
    if(kind==="tail")z=.11*Math.sin(t*1.65)*Math.pow(Math.max(0,Math.sin(t*.37)),2);
    if(kind.endsWith("Ear"))z=.19*Math.pow(Math.max(0,Math.sin(t*2.4+(kind==="leftEar"?0:1.9))),8);
    b.quaternion.copy(q).multiply(rotation.setFromAxisAngle(axisX,x)).multiply(rotation.setFromAxisAngle(axisZ,z));
   }
  }
 };
}
export function extraWorld(scene){
 const assets={cabin:false,chicken:false,horse:false},fixed=[];
 const block=(id,obj)=>{obj.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(obj,true);fixed.push(padBox(id,b.min.x,b.max.x,b.min.z,b.max.z));};
 let chicken=null,horse=null,horseIdle=null,horseTime=0,mixer=null,walk=null,peck=null,current=null;
 let phase="rest",time=0,dir=1,active=false,resident=false,projection=false,originLane=null;
 const play=action=>{
  if(!action||action===current)return;
  action.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play();
  if(current)action.crossFadeFrom(current,.25,false);current=action;
 };
 const setPhase=(next,action)=>{phase=next;time=0;play(action);};
 function startResident(lane){
  if(!chicken||resident)return false;
  originLane=lane;resident=true;chicken.visible=true;dir=1;
  chicken.position.set(-3.2,0,lane);chicken.rotation.y=Math.PI/2;
  setPhase("walk-in",walk);return true;
 }
 function begin(lane=1.75){
  if(!chicken||active)return false;
  if(!resident)startResident(lane);
  active=true;return true;
 }
 function stop(){active=false;resident=false;phase="rest";time=0;originLane=null;current=null;if(chicken)chicken.visible=false;mixer?.stopAllAction();}
 return {
  install(name,gltf){
   if(assets[name])return;
   if(name==="cabin"){
    const cab=gltf.scene;cab.scale.setScalar(.39);cab.position.set(-2.8,0,-8.4);cab.rotation.y=.16;
    cab.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});scene.add(cab);block("cabin",cab);
   }else if(name==="horse"){
    const hm=new THREE.AnimationMixer(gltf.scene);
    if(gltf.animations[0]){hm.clipAction(gltf.animations[0]).play();hm.setTime(0);}
    horse=scaleAnimal(gltf,1.68,0);horse.position.set(2.9,0,-4.5);horse.rotation.y=-.22;scene.add(horse);block("horse",horse);
    horseIdle=horseIdleRig(gltf.scene);
   }else if(name==="chicken"){
    const w=gltf.animations.find(a=>/walk/i.test(a.name)),p=gltf.animations.find(a=>/idlepeck/i.test(a.name));
    if(!w||!p)throw Error("Chicken walk and peck clips missing");
    chicken=scaleAnimal(gltf,.46,-Math.PI/2);chicken.visible=false;
    mixer=new THREE.AnimationMixer(gltf.scene);walk=mixer.clipAction(w);peck=mixer.clipAction(p);scene.add(chicken);
   }assets[name]=true;
  },
  begin,stop,
  setProjection(on){projection=on;if(!on)stop();},
  tick(dt,boxes=[],lane=null){
   horseTime+=dt;horseIdle?.update(horseTime);
   if(projection&&!resident&&lane!==null)startResident(lane);
   if(!resident||!chicken)return;
   time+=dt;mixer.update(dt);
   const at=[chicken.position.x,chicken.position.z];
   if(phase==="walk-in"||phase==="walk-out"){
    const next=[at[0]+dir*dt*.48,at[1]];
    // Pause instead of stepping through a prop or Bob; no respawns/teleporting.
    if(!clearSegment(at,next,boxes)||boxes.some(b=>inside(next,b))){setPhase("peck",peck);return;}
    chicken.position.x=next[0];
    if(phase==="walk-in"&&time>=4.4)setPhase("peck",peck);
    else if(phase==="walk-out"&&(time>=4||Math.abs(next[0])>=2.7)){
     active=false;setPhase("peck",peck);
    }
   }else if(phase==="peck"&&time>=5.3){
    const preferred=Math.abs(at[0])>2.25?-Math.sign(at[0]):dir;
    const free=d=>clearSegment(at,[at[0]+d*.75,at[1]],boxes)&&!boxes.some(b=>inside([at[0]+d*.75,at[1]],b));
    if(free(preferred)||free(-preferred)){
     dir=free(preferred)?preferred:-preferred;setPhase("turn",peck);
    }else{active=false;time=3.5;}
   }else if(phase==="turn"){
    const target=dir*Math.PI/2,delta=Math.atan2(Math.sin(target-chicken.rotation.y),Math.cos(target-chicken.rotation.y));
    chicken.rotation.y+=delta*Math.min(1,dt*7);
    if(Math.abs(delta)<.08)setPhase("walk-out",walk);
   }
  },
  obstacles(){return fixed.map(o=>({...o}));},
  target(){return resident?chicken.position.clone().add(new THREE.Vector3(0,.25,0)):null;},
  get active(){return active;},
  get resident(){return resident;},
  states(){return {...assets,horseAnimated:!!horseIdle?.count,horseTime,chickenActive:active,chickenResident:resident,chickenPhase:phase,chickenPosition:resident?chicken.position.toArray():null,chickenLane:originLane};},
 };
}

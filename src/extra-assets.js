// Licensed scenery and critters are served locally. No paid services or AI.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {padBox} from "./navigation.js?v=1.4.6";
import manifest from "./extra-pack.js?v=1.4.6";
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
export function extraWorld(scene){
  const assets={cabin:false,chicken:false,horse:false},fixed=[];
  const block=(id,obj)=>{obj.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(obj,true);fixed.push(padBox(id,b.min.x,b.max.x,b.min.z,b.max.z));};
  let chicken=null,horse=null,mixer=null,walk=null,peck=null,phase="rest",time=0,dir=1,active=false,passes=0;
  function play(action){if(!action)return;action.reset().play();const other=action===walk?peck:walk;if(other&&other!==action)action.crossFadeFrom(other,.2,false);}
  function begin(lane=1.75){
    if(!chicken||active)return false;
    dir=passes++%2===0?1:-1;phase="walk-in";time=0;active=true;chicken.visible=true;
    chicken.position.set(-dir*3.2,0,lane);
    chicken.rotation.y=dir*Math.PI/2;
    play(walk);return true;
  }
  return {
    install(name,gltf){
      if(assets[name])return;
      if(name==="cabin"){
        const cab=gltf.scene;
        cab.scale.setScalar(.39);cab.position.set(-2.8,0,-8.4);cab.rotation.y=.16;
        cab.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});
        scene.add(cab);block("cabin",cab);
      }else if(name==="horse"){
        // Horse source contains one locomotion clip; park its neutral first frame
        // instead of looping locomotion in place (sliding hooves).
        const hm=new THREE.AnimationMixer(gltf.scene);
        if(gltf.animations[0]){hm.clipAction(gltf.animations[0]).play();hm.setTime(0);}
        horse=scaleAnimal(gltf,1.68,0);
        horse.position.set(2.9,0,-4.5);horse.rotation.y=-.22;scene.add(horse);block("horse",horse);
      }else if(name==="chicken"){
        const w=gltf.animations.find(a=>/walk/i.test(a.name)),p=gltf.animations.find(a=>/idlepeck/i.test(a.name));
        if(!w||!p)throw Error("Chicken walk and peck clips missing");
        chicken=scaleAnimal(gltf,.46,-Math.PI/2);chicken.visible=false;
        mixer=new THREE.AnimationMixer(gltf.scene);walk=mixer.clipAction(w);peck=mixer.clipAction(p);scene.add(chicken);
      }
      assets[name]=true;
    },
    begin, stop(){active=false;phase="rest";if(chicken)chicken.visible=false;mixer?.stopAllAction();},
    setProjection(on){if(!on)this.stop();},
    tick(dt){
      if(!active||!chicken)return;
      time+=dt;mixer.update(dt);
      if(phase==="walk-in"){
        chicken.position.x+=dir*dt*.62;
        if(time>=3.8){phase="peck";time=0;play(peck);}
      }else if(phase==="peck"&&time>=5.3){phase="walk-out";time=0;play(walk);}
      else if(phase==="walk-out"){
        chicken.position.x+=dir*dt*.62;
        if(Math.abs(chicken.position.x)>=3.9&&Math.sign(chicken.position.x)===dir)this.stop();
      }
    },
    obstacles(){return fixed.map(o=>({...o}));},
    target(){return active?chicken.position.clone().add(new THREE.Vector3(0,.25,0)):null;},
    get active(){return active;},
    states(){return {...assets,chickenActive:active,chickenPhase:phase,chickenPosition:active?chicken.position.toArray():null};},
  };
}

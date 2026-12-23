import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {gunzipSync} from "node:zlib";
import * as THREE from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import manifest from "../src/extra-pack.js";
import {frontierTemplates} from "../src/frontier.js";
import {extraWorld} from "../src/extra-assets.js";
import {WESTERN_ASSETS} from "../src/campsite.js";
import {addProps} from "../src/props.js";
import {chairSeatMark,CHAIR_SCALE} from "../src/motion.js";
import {planRoute,seatRoute,chairRoute,padBox,physicalBox,physicalConflicts,checkedRouteStep,napRoute,chooseClearLane,clearSegment} from "../src/navigation.js";

// Geometry-only load of the exact shipped assets, no browser image decoder.
async function loadGeometry(name){
 const raw=gunzipSync(Buffer.concat(manifest[name].parts.map(p=>fs.readFileSync(new URL("../models/"+p.name,import.meta.url)))));
 const n=raw.readUInt32LE(12),doc=JSON.parse(raw.toString("utf8",20,20+n));
 for(const m of doc.materials??[]){delete m.extensions;delete m.normalTexture;delete m.occlusionTexture;delete m.emissiveTexture;if(m.pbrMetallicRoughness){delete m.pbrMetallicRoughness.baseColorTexture;delete m.pbrMetallicRoughness.metallicRoughnessTexture;}}
 delete doc.textures;delete doc.images;delete doc.samplers;
 const j=Buffer.from(JSON.stringify(doc)),pad=(4-j.length%4)%4;
 const b=Buffer.concat([Buffer.alloc(20),j,Buffer.alloc(pad,32),raw.subarray(20+n)]);
 raw.copy(b,0,0,20);b.writeUInt32LE(b.length,8);b.writeUInt32LE(j.length+pad,12);
 return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),"");
}
const safePath=(start,path,boxes)=>{
 assert.ok(path?.length,"route exists");
 for(const p of path){assert.ok(clearSegment(start,p,boxes),JSON.stringify([start,p]));start=p;}
};
test("real packed town, cabin, horse and campsite meshes have separate footprints; default routines remain reachable",async()=>{
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}})})};
 try{
  const scene=new THREE.Scene(),props=addProps(scene),extra=extraWorld(scene);
  const [western,frontier,cabin,horse]=await Promise.all(["western","frontier","cabin","horse"].map(loadGeometry));
  const pack=Object.fromEntries(WESTERN_ASSETS.map(n=>{const o=western.scene.getObjectByName(n).clone(true);o.position.set(0,0,0);o.rotation.set(0,0,0);o.scale.set(1,1,1);return [n,o]}));
  assert.ok(props.installCampsite(pack));assert.ok(props.installFrontier(frontierTemplates(frontier)));
  extra.install("cabin",cabin);extra.install("horse",horse);props.applyLayout({});
  const boxes=[...props.obstacles(),...extra.obstacles()];
  const get=id=>physicalBox(boxes.find(b=>b.id===id));
  assert.ok(get("frontier-CoveredWagon").minX-get("cabin").maxX>.3,"wagon separated horizontally");
  assert.deepEqual(physicalConflicts(boxes),[]);
  const layout=props.layout(),home=[0,0];
  const mark=chairSeatMark(layout.chair);
  const chair=chairRoute(home,[mark.x,mark.z],Math.PI/2,boxes);
  assert.equal(pack.RockingChair.scale.x,CHAIR_SCALE);
  assert.ok(chair);safePath(home,chair.path,boxes);safePath(chair.entry,planRoute(chair.entry,home,boxes),boxes);
  const bench=seatRoute(home,[layout.bench.x,layout.bench.z],"bench",-Math.PI/2,boxes);
  assert.ok(bench);safePath(home,bench.path,boxes);
  safePath(home,planRoute(home,[.72,-1.12],boxes),boxes);
  const nap=napRoute(home,[0,1.6],boxes);assert.ok(nap);assert.deepEqual(nap.end,[0,1.6]);safePath(home,nap.path,boxes);
  const trunk=layout.trunk,yaw=trunk.yaw*Math.PI/180;
  const entry=[trunk.x+.85*Math.sin(yaw),trunk.z+.85*Math.cos(yaw)];
  safePath(home,planRoute(home,entry,boxes),boxes);
  assert.ok(chooseClearLane(-3.4,3.4,[-3.55,-3.85,2.5,3.2],boxes,.09)!==null);
  props.applyLayout({crate:{...layout.chair}});
  assert.ok(props.conflicts().some(p=>p.includes("crate")&&p.includes("chair")));
  props.applyLayout({});assert.deepEqual(props.conflicts(),[]);
 }finally{delete globalThis.document;}
});
test("swept route checks replan around newly placed obstacles and stop at covered destinations",()=>{
 const start=[0,0],end=[3,0],block=padBox("chair",1,2,-.4,.4);
 let step=checkedRouteStep(start,[end],[block],10);
 assert.ok(step.replanned);assert.deepEqual(step.point,start);
 safePath(start,step.route,[block]);
 let p=start,route=step.route;
 while(route.length){step=checkedRouteStep(p,route,[block],.21);assert.ok(!step.blocked);assert.ok(clearSegment(p,step.point,[block]));p=step.point;route=step.route;}
 assert.deepEqual(p,end);
 const covered=padBox("crate",2.7,3.2,-.3,.3);
 assert.deepEqual(checkedRouteStep(start,[end],[covered],10),{point:start,route:[],blocked:true});
});
test("lying envelope and animal paths reject occupied space even when center points are clear",()=>{
 const chair=padBox("chair",.8,1.1,-.1,.1);
 const n=napRoute([0,0],[0,0],[chair]);assert.ok(n);assert.notDeepEqual(n.end,[0,0]);
 assert.equal(chooseClearLane(-3,3,[0,1], [chair],.1),1);
 assert.equal(chooseClearLane(-3,3,[0], [chair],.1),null);
});

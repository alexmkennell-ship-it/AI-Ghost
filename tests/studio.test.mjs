import test from 'node:test';import assert from 'node:assert/strict';
import {padBox,planRoute,clearSegment,inside,seatRoute} from '../src/navigation.js';
import {emptyStudio,putKey,removeKey,sampleTrack,samplePose,validateStudio,readStudio,writeStudio} from '../src/studio-data.js';
test('walking detours around a solid chair and bench with clearance',()=>{
 const boxes=[padBox('chair',-.3,.3,-.4,.4),padBox('bench',.6,1.2,-.6,.2)];
 const start=[-1,0],end=[1.5,0];
 assert.equal(clearSegment(start,end,boxes),false);
 const route=planRoute(start,end,boxes);assert.ok(route.length>1);assert.deepEqual(route.at(-1),end);
 let last=start;for(const point of route){assert.ok(clearSegment(last,point,boxes));assert.ok(!boxes.some(b=>inside(point,b)));last=point;}
});
test('blocked start and destination fail closed rather than walk through',()=>{
 const b=[padBox('chair',-.3,.3,-.4,.4)];assert.equal(planRoute([-1,0],[0,0],b),null);assert.equal(planRoute([0,0],[1,0],b),null);
});
test('seat approach excludes solid seat until transition; other objects remain solid',()=>{
 const boxes=[padBox('chair',.5,1.1,-.3,.3),padBox('crate',1.4,2,-.3,.4)];
 const plan=seatRoute([0,0],[.8,0],'chair',Math.PI/2,boxes);assert.ok(plan);
 let prev=[0,0];for(const p of plan.path){assert.ok(clearSegment(prev,p,boxes));prev=p;}
 assert.ok(!inside(plan.entry,boxes[0]));assert.ok(clearSegment(plan.entry,[.8,0],boxes.slice(1)));
});
test('editable pose keyframes persist, interpolate, can be deleted, and import exactly',()=>{
 const data=emptyStudio();putKey(data,'coffee','Head',0,[0,0,0]);putKey(data,'coffee','Head',4,[-40,6,0]);
 assert.deepEqual(samplePose(data,'coffee',2),{Head:[-20,3,0]});
 putKey(data,'coffee','Head',4,[-36,0,0]);assert.equal(data.poses.coffee.Head.length,2);
 data.marks.coffee={x:.9,z:.2,yaw:null};data.layout.chair={x:1,z:.3,yaw:110};
 const map=new Map(),store={setItem:(k,v)=>map.set(k,v),getItem:k=>map.get(k)};
 writeStudio(store,data);assert.deepEqual(readStudio(store),data);assert.deepEqual(validateStudio(JSON.parse(JSON.stringify(data))),data);
 removeKey(data,'coffee','Head',4);assert.deepEqual(sampleTrack(data.poses.coffee.Head,4),[0,0,0]);
});
test('reject malformed imports, out-of-range positions and prototype-like names',()=>{
 const data=emptyStudio();data.marks.home={x:99,z:0,yaw:0};assert.throws(()=>validateStudio(data));
 assert.throws(()=>validateStudio(JSON.parse('{"version":1,"poses":{"__proto__":{}},"marks":{},"layout":{}}')));
 const invalid=emptyStudio();invalid.poses.coffee={Head:[{t:1,r:[0,0,181]}]};assert.throws(()=>validateStudio(invalid));
});
test('a single mid-routine edit eases back to original at unkeyed endpoints',()=>{
 const data=emptyStudio();putKey(data,'coffee','Head',3,[-30,0,0]);
 assert.deepEqual(samplePose(data,'coffee',0).Head,[0,0,0]);assert.deepEqual(samplePose(data,'coffee',3).Head,[-30,0,0]);
 assert.deepEqual(samplePose(data,'coffee',9).Head,[0,0,0]);
 assert.deepEqual(samplePose(data,'coffee',1.5).Head,[-15,0,0]);
});

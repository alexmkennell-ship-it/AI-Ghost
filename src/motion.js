// Original, locally generated motion bridges for the normalized Blender rig.
// Source clips are used as anchor poses; intermediate body/limb poses are authored
// in metres and solved against the actual rig's joint lengths, not screen space.
import * as THREE from "three";
export const CHAIR_SCALE=.94;
export const CHAIR_SEAT_FORWARD=.18;
export const CHAIR_APPROACH=.55;
export const CHAIR_SIT_SECONDS=2.1;
export const NAP_LOWER_SECONDS=3.8;
export const NAP_RISE_SECONDS=3.6;
export const smooth=t=>{t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t);};
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const Q=()=>new THREE.Quaternion();
export function chairSeatMark(chair,offset=CHAIR_SEAT_FORWARD){
 const yaw=THREE.MathUtils.degToRad(chair.yaw);
 return {x:chair.x+Math.sin(yaw)*offset,z:chair.z+Math.cos(yaw)*offset,yaw:null};
}

export function buildMotionClips(model,source){
 const bones={};model.traverse(b=>{if(b.isBone)bones[b.name.replace(/^mixamorig:?/,"")]=b;});
 const {Hips,Head,Spine,Spine1,Spine2}=bones;
 if(!Hips||!Head||!bones.LeftFoot||!bones.RightFoot)return [];
 const clips=new Map(source.map(c=>[c.name,c]));
 const names=Object.keys(bones);
 const snapshot=()=>Object.fromEntries(names.map(n=>[n,{q:bones[n].quaternion.clone(),p:bones[n].position.clone(),s:bones[n].scale.clone()}]));
 const restore=pose=>{for(const n of names){const b=bones[n],p=pose[n];b.quaternion.copy(p.q);b.position.copy(p.p);b.scale.copy(p.s);}model.updateMatrixWorld(true);};
 const initial=snapshot();
 const sample=(name,time=0)=>{
  restore(initial);
  for(const track of clips.get(name).tracks){
   const [name,property]=track.name.split("."),b=model.getObjectByName(name);
   if(!b?.isBone||!b[property]?.fromArray)continue;
   b[property].fromArray(track.createInterpolant().evaluate(time));
  }model.updateMatrixWorld(true);return snapshot();
 };
 const blend=(a,b,t)=>{
  t=smooth(t);
  return Object.fromEntries(names.map(n=>[n,{q:a[n].q.clone().slerp(b[n].q,t),p:a[n].p.clone().lerp(b[n].p,t),s:a[n].s.clone().lerp(b[n].s,t)}]));
 };
 const pos=b=>b.getWorldPosition(V());
 const setPos=(bone,p)=>{bone.position.copy(bone.parent.worldToLocal(model.localToWorld(p.clone())));model.updateMatrixWorld(true);};
 const localPos=b=>model.worldToLocal(pos(b));
 const worldRotation=b=>b.getWorldQuaternion(Q());
 function setWorldRotation(b,q){b.quaternion.copy(worldRotation(b.parent).invert().multiply(q));model.updateMatrixWorld(true);}
 function aim(b,child,target){
  const o=pos(b),v=pos(child).sub(o).normalize(),d=target.clone().sub(o).normalize();
  if(v.lengthSq()<.5||d.lengthSq()<.5)return;
  setWorldRotation(b,Q().setFromUnitVectors(v,d).multiply(worldRotation(b)));
 }
 function solve(upper,lower,end,target,pole){
  const a=pos(upper),l1=a.distanceTo(pos(lower)),l2=pos(lower).distanceTo(pos(end));
  const d=model.localToWorld(target.clone()).sub(a),len=THREE.MathUtils.clamp(d.length(),Math.abs(l1-l2)+.001,l1+l2-.002);
  d.normalize();
  const bend=pole.clone().applyQuaternion(model.getWorldQuaternion(Q()));
  bend.addScaledVector(d,-bend.dot(d)).normalize();
  const along=(l1*l1-l2*l2+len*len)/(2*len),h=Math.sqrt(Math.max(0,l1*l1-along*along));
  aim(upper,lower,a.clone().addScaledVector(d,along).addScaledVector(bend,h));
  aim(lower,end,a.clone().addScaledVector(d,len));
 }
 function rotateWorld(b,axis,rad){
  setWorldRotation(b,Q().setFromAxisAngle(axis.clone().applyQuaternion(model.getWorldQuaternion(Q())),rad).multiply(worldRotation(b)));
 }
 try{
  const standing=sample("Idle"),sleep=sample("Sleeping Idle"),ground=sample("Waking",.05);
  restore(standing);
  const standHip=localPos(Hips);
  const sides=["Left","Right"],footRot=sides.map(s=>worldRotation(bones[s+"Foot"]));
  const footStart=sides.map(s=>localPos(bones[s+"Foot"]));
  const chairFeet=sides.map((s,i)=>V(footStart[i].x,footStart[i].y,.52));
  // Feet remain in the same world position while the pelvis backs onto the seat.
  // Bring the elbows/hands in front of the armrests as he lowers.
  function chairPose(f){
   const e=smooth(f),offset=CHAIR_APPROACH*(1-e);
   restore(standing);
   setPos(Hips,V(standHip.x,THREE.MathUtils.lerp(standHip.y,.68,e),standHip.z));
   rotateWorld(Hips,V(1,0,0),.19*Math.sin(Math.PI*e));
   for(const [i,s] of sides.entries()){
    const target=chairFeet[i].clone();target.z-=offset;
    const start=footStart[i];target.x=THREE.MathUtils.lerp(start.x,target.x,e);
    solve(bones[s+"UpLeg"],bones[s+"Leg"],bones[s+"Foot"],target,V(0,0,1));
    setWorldRotation(bones[s+"Foot"],footRot[i]);
    const hand=localPos(bones[s+"Hand"]);
    const lap=V((i===0?1:-1)*.105,.86,.34-offset*.16);
    // Hands move inwards and forwards, clear of the wooden arm rails.
    solve(bones[s+"Arm"],bones[s+"ForeArm"],bones[s+"Hand"],hand.lerp(lap,e),V(0,-.30,1));
   }
   return snapshot();
  }
  const seated=chairPose(1);
  // A distinct intermediate crouch makes the descent read as bending the
  // knees, supporting himself on his legs, then rolling gently onto his side.
  function crouch(){
   restore(standing);setPos(Hips,V(standHip.x,.50,.03));
   rotateWorld(Hips,V(1,0,0),.30);
   for(const [i,s] of sides.entries()){
    solve(bones[s+"UpLeg"],bones[s+"Leg"],bones[s+"Foot"],V((i===0?1:-1)*.17,footStart[i].y,.19),V(0,0,1));
    setWorldRotation(bones[s+"Foot"],footRot[i]);
    solve(bones[s+"Arm"],bones[s+"ForeArm"],bones[s+"Hand"],V((i===0?1:-1)*.24,.45,.37),V((i===0?1:-1)*.4,-1,.2));
   }return snapshot();
  }
  const squat=crouch();
  function napPose(f){
   let p;
   if(f<.40)p=blend(standing,squat,f/.40);
   else if(f<.73)p=blend(squat,ground,(f-.40)/.33);
   else p=blend(ground,sleep,(f-.73)/.27);
   restore(p);
   // Prevent interpolation from sinking the main support joints into the
   // ground. End poses are retained exactly.
   if(f>0&&f<1){
    const supports=[["Head",.10],["Hips",.14],["LeftFoot",.065],["RightFoot",.065],["LeftLeg",.07],["RightLeg",.07],["LeftHand",.055],["RightHand",.055]];
    const correction=Math.max(0,...supports.map(([n,y])=>y-localPos(bones[n]).y));
    if(correction>.0001){const h=localPos(Hips);h.y+=correction;setPos(Hips,h);}
   }
   return snapshot();
  }
  function idlePose(f,spirit="bob"){
   restore(standing);
   // Continuous, gentle environment scan: shift weight, look toward the fire,
   // check the horizon, glance down, and settle. The feet never travel.
   const phase=2*Math.PI*f;
   rotateWorld(Spine,V(0,1,0),.11*Math.sin(phase));
   rotateWorld(Spine1,V(0,0,1),.045*Math.sin(phase*2));
   rotateWorld(Spine2,V(1,0,0),.035*Math.sin(phase*3));
   rotateWorld(Head,V(0,1,0),.48*Math.sin(phase));
   rotateWorld(Head,V(1,0,0),.17*Math.sin(phase*2));
   const right=bones.RightHand,reach=localPos(right);
   const left=bones.LeftHand,other=localPos(left);
   const brush=Math.pow(Math.max(0,Math.sin(phase)),4);
   const habits={
    bob:[V(-.10,.92,.20),null,.78],
    mercer:[V(-.24,1.43,.29),null,.90], // shade his eyes
    ashcroft:[V(-.13,1.25,.30),V(.13,1.13,.28),.84], // examine his fingertips
    addie:[V(-.14,1.02,.23),V(.14,1.02,.23),.75], // straighten her apron
    silas:[V(-.30,1.15,.36),V(.28,1.08,.32),.90] // showman's flourish
   };
   const [target,leftTarget,amount]=habits[spirit];
   reach.lerp(target,brush*amount);
   if(leftTarget){other.lerp(leftTarget,brush*amount);solve(bones.LeftArm,bones.LeftForeArm,left,other,V(.7,-1,.15));}
   if(spirit==="mercer")rotateWorld(Head,V(0,1,0),.20*Math.sin(phase));
   if(spirit==="ashcroft")rotateWorld(Head,V(1,0,0),.20*brush);
   if(spirit==="addie")rotateWorld(Head,V(0,0,1),.11*brush);
   if(spirit==="silas")rotateWorld(Spine2,V(1,0,0),.18*brush);
   solve(bones.RightArm,bones.RightForeArm,right,reach,V(-.7,-1,.15));
   return snapshot();
  }
  function make(name,duration,poseAt,hz=24){
   const steps=Math.max(2,Math.ceil(duration*hz)),times=[],frames=[];
   for(let i=0;i<=steps;i++){times.push(duration*i/steps);frames.push(poseAt(i/steps));}
   const tracks=[];
   for(const n of names){
    const b=bones[n],qs=[],ps=[],ss=[];let previous=null;
    for(const frame of frames){
     const {q,p,s}=frame[n],v=q.clone();
     if(previous&&previous.dot(v)<0)v.set(-v.x,-v.y,-v.z,-v.w);
     qs.push(...v.toArray());ps.push(...p.toArray());ss.push(...s.toArray());previous=v;
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(b.name+".quaternion",times,qs),new THREE.VectorKeyframeTrack(b.name+".position",times,ps),new THREE.VectorKeyframeTrack(b.name+".scale",times,ss));
   }
   return new THREE.AnimationClip(name,duration,tracks);
  }
  return [
   make("Chair Sit Down",CHAIR_SIT_SECONDS,chairPose),
   make("Chair Sitting",1,()=>seated,2),
   make("Chair Stand Up",CHAIR_SIT_SECONDS,f=>chairPose(1-f)),
   make("Nap Lower",NAP_LOWER_SECONDS,napPose),
   make("Nap Rise",NAP_RISE_SECONDS,f=>napPose(1-f)),
   make("Camp Idle",14,idlePose,16),
   make("Mercer Idle",16,f=>idlePose(f,"mercer"),12),
   make("Ashcroft Idle",13,f=>idlePose(f,"ashcroft"),12),
   make("Addie Idle",15,f=>idlePose(f,"addie"),12),
   make("Silas Idle",12,f=>idlePose(f,"silas"),12),
  ];
 }finally{restore(initial);}
}

// Fold the original long leather coat tails forward over the lap when Bob
// approaches the rocker. Preserve every triangle (unlike hiding garment
// panels), and morph it back to its original rest shape as he stands.
export function prepareChairClothing(model,seatedClip){
 const meshes=[];model.traverse(m=>{if(m.isSkinnedMesh&&/^Tobacco leather/.test(m.material?.name??""))meshes.push(m);});
 if(!seatedClip||!meshes.length)return {update(){}};
 model.updateMatrixWorld(true);
 const rest=new Map();
 for(const m of meshes){
  const pos=m.geometry.attributes.position,ys=new Float32Array(pos.count);
  for(let i=0;i<pos.count;i++)ys[i]=model.worldToLocal(m.getVertexPosition(i,V()).applyMatrix4(m.matrixWorld)).y;
  rest.set(m,ys);
 }
 const mixer=new THREE.AnimationMixer(model),action=mixer.clipAction(seatedClip);
 action.play();mixer.setTime(.5);model.updateMatrixWorld(true);
 const transforms=[];
 try{
  for(const m of meshes){
   const g=m.geometry,pos=g.attributes.position,si=g.attributes.skinIndex,sw=g.attributes.skinWeight;
   const target=pos.clone(),ys=rest.get(m),frame=model.matrixWorld.clone().invert().multiply(m.matrixWorld).multiply(m.bindMatrixInverse);
   const matrices=m.skeleton.bones.map((b,i)=>b.matrixWorld.clone().multiply(m.skeleton.boneInverses[i]));
   const skin=new THREE.Matrix4(),point=V(),p=V();
   for(let i=0;i<pos.count;i++){
    // Tail fabric below the vest; don't deform lapels or the torso.
    const alpha=1-smooth((ys[i]-.78)/.16);
    if(alpha<.001)continue;
    skin.elements.fill(0);
    for(let j=0;j<4;j++){
     const w=sw.getComponent(i,j);if(!w)continue;
     const a=matrices[si.getComponent(i,j)].elements;
     for(let k=0;k<16;k++)skin.elements[k]+=a[k]*w;
    }
    const toModel=frame.clone().multiply(skin).multiply(m.bindMatrix);
    p.fromBufferAttribute(pos,i);point.copy(p).applyMatrix4(toModel);
    // The front edge of the scaled rocker is ~.33m in front of the
    // seated pelvis. Fold the lower tail over the front of that edge.
    const shift=Math.max(0,.42-point.z)*alpha;
    point.z+=shift;
    if(shift>.01)point.y+=Math.min(.055,shift*.15);
    point.applyMatrix4(toModel.invert());target.setXYZ(i,point.x,point.y,point.z);
   }
   const targets=g.morphAttributes.position??=[];
   const index=targets.length;target.name="Chair coat fold";targets.push(target);g.morphAttributes.position=targets;
   m.updateMorphTargets();transforms.push({m,index});
  }
 }finally{mixer.stopAllAction();model.updateMatrixWorld(true);}
 return {update(weight){for(const {m,index} of transforms)m.morphTargetInfluences[index]=THREE.MathUtils.clamp(weight,0,1);}};
}

// Keep the rocker compact while opening up the leg room: the shipped model's
// two slim front uprights bow a few centimetres outward under the armrests.
// Detect its disconnected geometric components, rather than changing slats,
// rockers, or backrest; unrecognized fallback models are simply scaled.
export function fitRockingChair(chair){
 chair.scale.setScalar(CHAIR_SCALE);chair.updateWorldMatrix(true,true);
 let repaired=0;
 chair.traverse(m=>{
  const g=m.geometry;if(!m.isMesh||!g?.index)return;
  const position=g.attributes.position,idx=g.index.array,parent=new Int32Array(position.count),weld=new Map();
  const matrix=chair.matrixWorld.clone().invert().multiply(m.matrixWorld),inverse=matrix.clone().invert(),p=V();
  for(let i=0;i<position.count;i++){
   parent[i]=i;const key=p.fromBufferAttribute(position,i).toArray().map(v=>Math.round(v*10000)).join(",");
   if(weld.has(key))parent[i]=weld.get(key);else weld.set(key,i);
  }
  function find(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;}
  function join(a,b){parent[find(a)]=find(b);}
  for(let i=0;i<idx.length;i+=3){join(idx[i],idx[i+1]);join(idx[i],idx[i+2]);}
  const parts=new Map();
  for(let i=0;i<position.count;i++){
   const root=find(i),part=parts.get(root)??{vertices:[],bounds:new THREE.Box3()};
   part.vertices.push(i);part.bounds.expandByPoint(p.fromBufferAttribute(position,i).applyMatrix4(matrix));parts.set(root,part);
  }
  const moved=position.clone();
  let changed=false;
  for(const {vertices,bounds:b} of parts.values()){
   if(b.max.x-b.min.x>.065||b.min.z<.25||b.min.y>.18||b.max.y<.80)continue;
   const sign=Math.sign((b.min.x+b.max.x)*.5);
   for(const i of vertices){
    p.fromBufferAttribute(position,i).applyMatrix4(matrix);
    p.x+=sign*.053*smooth((p.y-.34)/.24);
    p.applyMatrix4(inverse);moved.setXYZ(i,p.x,p.y,p.z);
   }
   repaired++;changed=true;
  }
  if(changed){m.geometry=g.clone();m.geometry.setAttribute("position",moved);m.geometry.computeVertexNormals();m.geometry.computeBoundingBox();m.geometry.computeBoundingSphere();}
 });
 return repaired;
}

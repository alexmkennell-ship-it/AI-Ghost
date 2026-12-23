// Rigid articulated finger bones, not elastic skin. The existing Mixamo
// rig groups middle/ring/little fingers; thumb and index are independent.
import * as THREE from "three";
const DIGITS=["Thumb","Index","Ring"],SIDES=["Left","Right"];
const X=new THREE.Vector3(1,0,0),ANGLES=[[10,19,17],[18,29,21],[18,29,21]];
export function rigidifyFingers(model){
 model.updateMatrixWorld(true);
 const frame=model.matrixWorld.clone().invert(),wrists=SIDES.map(side=>model.getObjectByName("mixamorig"+side+"Hand")).filter(Boolean);
 if(wrists.length!==2)return 0;
 const limits=wrists.map(b=>Math.abs(b.getWorldPosition(new THREE.Vector3()).applyMatrix4(frame).x)-.004);
 let repaired=0;
 model.traverse(m=>{
  if(!m.isSkinnedMesh||!/^Aged ivory/.test(m.material?.name??"")||!m.geometry.index)return;
  const {position,skinIndex,skinWeight}=m.geometry.attributes,index=m.geometry.index.array;
  const toModel=frame.clone().multiply(m.skeleton.bones[0].matrixWorld).multiply(m.skeleton.boneInverses[0]).multiply(m.bindMatrix),p=new THREE.Vector3(),parent=new Map(),weld=new Map();
  function find(i){let r=i;while(parent.get(r)!==r)r=parent.get(r);while(i!==r){const n=parent.get(i);parent.set(i,r);i=n;}return r;}
  function join(a,b){if(parent.has(a)&&parent.has(b))parent.set(find(a),find(b));}
  for(let i=0;i<position.count;i++){
   p.fromBufferAttribute(position,i).applyMatrix4(toModel);
   if(Math.abs(p.x)<limits[p.x>=0?0:1])continue;
   parent.set(i,i);
   const key=p.toArray().map(x=>Math.round(x*10000)).join(",");
   if(weld.has(key))join(i,weld.get(key));else weld.set(key,i);
  }
  for(let i=0;i<index.length;i+=3){join(index[i],index[i+1]);join(index[i+1],index[i+2]);join(index[i+2],index[i]);}
  const components=new Map();
  for(const i of parent.keys()){const r=find(i);if(!components.has(r))components.set(r,[]);components.get(r).push(i);}
  for(const vertices of components.values()){
   const counts=new Map();
   for(const i of vertices)for(let j=0;j<4;j++){const b=skinIndex.getComponent(i,j);counts.set(b,(counts.get(b)||0)+skinWeight.getComponent(i,j));}
   const [b]=[...counts].sort((a,b)=>b[1]-a[1])[0]??[];
   if(!/Hand/.test(m.skeleton.bones[b]?.name??""))continue;
   for(const i of vertices){skinIndex.setXYZW(i,b,0,0,0);skinWeight.setXYZW(i,1,0,0,0);}
   repaired++;
  }
  skinIndex.needsUpdate=true;skinWeight.needsUpdate=true;
 });
 return repaired;
}
export function createFingerArticulation(model){
 const groups=SIDES.map(side=>DIGITS.map(digit=>[1,2,3].map(n=>{
  const bone=model.getObjectByName("mixamorig"+side+"Hand"+digit+n);
  return bone?{bone,rest:bone.quaternion.clone()}:null;
 })));
 const state=SIDES.map(()=>({curl:[0,0,0],weight:0}));
 const targetQ=new THREE.Quaternion();
 return {
  get jointCount(){return groups.flat(2).filter(Boolean).length;},
  update(target,dt,remember=()=>{},immediate=false){
   const step=immediate?1:1-Math.exp(-Math.max(0,dt)*12);
   for(let s=0;s<2;s++){
    const pose=target[s],st=state[s];st.weight+=((pose?.weight??0)-st.weight)*step;
    for(let d=0;d<3;d++){
     st.curl[d]+=((pose?.curl[d]??0)-st.curl[d])*step;
     if(st.weight<.002)continue;
     for(let j=0;j<3;j++){
      const part=groups[s][d][j];if(!part)continue;
      remember(part.bone);
      targetQ.copy(part.rest).multiply(new THREE.Quaternion().setFromAxisAngle(X,THREE.MathUtils.degToRad(ANGLES[d][j]*st.curl[d])));
      part.bone.quaternion.slerp(targetQ,st.weight);
     }
    }
   }
  }
 };
}
const open={curl:[.08,.05,.08],weight:.9},grip={curl:[.78,.83,.9],weight:.92};
export function fingerTargets({kind,phase,holdingCup,holdingSignature,rummaging,talking,time=0}){
 if(holdingSignature?.length)return ["Left","Right"].map(side=>holdingSignature.some(p=>p===side||p.side===side)?(holdingSignature.some(p=>p.side===side&&p.grip==="palm")?{curl:[.28,.22,.24],weight:.85}:grip):open);
 if(holdingCup)return [null,grip];
 if(rummaging){const flex=.45+.25*Math.sin(time*4);return [{curl:[.3,flex,flex],weight:.8},grip];}
 if(phase==="inspect"){
  if(kind==="fire")return [open,open];
  if(kind==="lantern")return [null,grip];
 }
 if(talking){const curl=.22+.12*Math.sin(time*2.5);return [{curl:[.18,curl,curl],weight:.32},{curl:[.18,curl,curl],weight:.32}];}
 return [null,null]; // let the original animation drive fingers otherwise
}

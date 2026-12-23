import * as THREE from "three";
// Shared production IK, also used for offline rig verification.
function aimBone(model,bone,child,dest,weight,remember){
  if(!bone||!child||!bone.parent)return;
  const from=bone.getWorldPosition(new THREE.Vector3()), to=child.getWorldPosition(new THREE.Vector3());
  const v=to.sub(from).normalize(),d=dest.clone().sub(from).normalize();
  if(!Number.isFinite(v.dot(d))||v.lengthSq()<.1||d.lengthSq()<.1)return;
  const parent=bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const delta=new THREE.Quaternion().setFromUnitVectors(v,d);
  const local=parent.clone().invert().multiply(delta).multiply(parent);
  remember(bone);
  bone.quaternion.slerp(local.multiply(bone.quaternion.clone()),weight);
  model.updateMatrixWorld(true);
}
export function reachRigHand(model,side,target,weight,remember=()=>{},findJoint=name=>model.getObjectByName("mixamorig"+name)){
  const r={upper:findJoint(side+"Arm"),fore:findJoint(side+"ForeArm"),hand:findJoint(side+"Hand")};
  if(!r.upper||!r.fore||!r.hand)return;
  const start=r.upper.getWorldPosition(new THREE.Vector3()), elbow=r.fore.getWorldPosition(new THREE.Vector3()), hand=r.hand.getWorldPosition(new THREE.Vector3());
  const upperLen=start.distanceTo(elbow),foreLen=elbow.distanceTo(hand);
  if(upperLen<.02||foreLen<.02)return;
  const dir=target.clone().sub(start), distance=Math.min(upperLen+foreLen-.025,Math.max(Math.abs(upperLen-foreLen)+.025,dir.length()));
  dir.normalize();
  const along=(upperLen*upperLen-foreLen*foreLen+distance*distance)/(2*distance);
  const bend=Math.sqrt(Math.max(.00001,upperLen*upperLen-along*along));
  const pole=new THREE.Vector3(side==="Left"?1:-1,-.55,0).applyQuaternion(model.quaternion);
  pole.addScaledVector(dir,-pole.dot(dir)).normalize();
  const desiredElbow=start.clone().addScaledVector(dir,along).addScaledVector(pole,bend);
  aimBone(model,r.upper,r.fore,desiredElbow,weight,remember);
  aimBone(model,r.fore,r.hand,start.clone().addScaledVector(dir,distance),weight,remember);
}
// Orient the anatomical palm as well as reaching with the elbow. The older
// reach solved the wrist position but left the palm facing down (props sat
// on the back of the wrist). Derive the hand frame from actual finger bones.
export function orientRigGrip(model,side,weight,mode="palm",remember=()=>{},findJoint=name=>model.getObjectByName("mixamorig"+name)){
 const wrist=findJoint(side+"Hand"),index=findJoint(side+"HandIndex1"),ring=findJoint(side+"HandRing1");
 if(!wrist?.parent||!index||!ring||weight<=0)return;
 const w=wrist.getWorldPosition(new THREE.Vector3()),i=index.getWorldPosition(new THREE.Vector3()),r=ring.getWorldPosition(new THREE.Vector3());
 const forward=i.clone().add(r).multiplyScalar(.5).sub(w).normalize(),width=r.sub(i).normalize();
 const palm=forward.clone().cross(width).normalize().multiplyScalar(side==="Right"?1:-1);
 if(forward.lengthSq()<.9||palm.lengthSq()<.9)return;
 const actor=model.getWorldQuaternion(new THREE.Quaternion());
 const dest=new THREE.Vector3(0,mode==="palm"?-.08:-.15,1).normalize().applyQuaternion(actor);
 const desiredNormal=(mode==="palm"?new THREE.Vector3(0,1,0):new THREE.Vector3(side==="Right"?1:-1,0,0)).applyQuaternion(actor);
 const q=new THREE.Quaternion().setFromUnitVectors(forward,dest);
 palm.applyQuaternion(q);palm.addScaledVector(dest,-palm.dot(dest)).normalize();
 desiredNormal.addScaledVector(dest,-desiredNormal.dot(dest)).normalize();
 const angle=Math.atan2(dest.dot(palm.clone().cross(desiredNormal)),palm.dot(desiredNormal));
 q.premultiply(new THREE.Quaternion().setFromAxisAngle(dest,angle));
 const parent=wrist.parent.getWorldQuaternion(new THREE.Quaternion());
 const local=parent.clone().invert().multiply(q).multiply(parent).multiply(wrist.quaternion);
 remember(wrist);wrist.quaternion.slerp(local,weight);model.updateMatrixWorld(true);
}

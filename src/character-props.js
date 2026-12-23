import * as THREE from "three";
import {PROP_NAMES} from "./character-routines.js?v=1.4.8";
export function createCharacterProps(scene,gltf){
 const items=new Map();
 for(const name of PROP_NAMES){
  const item=gltf.scene.getObjectByName(name);
  if(!item)throw Error("Missing signature prop "+name);
  items.set(name,item);
 }
 const group=new THREE.Group();group.name="Spirit hand props";
 for(const item of items.values()){
  group.add(item);item.position.set(0,0,0);item.rotation.set(0,0,0);item.visible=false;
  item.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});
 }
 scene.add(group);
 return {
  available:names=>names.every(n=>items.has(n)),
  hide(){for(const o of items.values())o.visible=false;},
  apply(model,frame,findJoint){
   this.hide();
   const q=model.getWorldQuaternion(new THREE.Quaternion());
   for(const p of frame.props){
    const item=items.get(p.name),hand=findJoint(p.side+"Hand");
    if(!item||!hand||p.scale<.002)continue;
    const palm=hand.getWorldPosition(new THREE.Vector3());
    const knuckle=findJoint(p.side+"HandIndex1");
    if(knuckle)palm.lerp(knuckle.getWorldPosition(new THREE.Vector3()),.65);
    item.position.copy(palm).add(new THREE.Vector3(...p.offset).applyQuaternion(q));
    item.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.rotation)));
    item.scale.setScalar(p.scale);item.visible=true;
   }
  },
  visible(){return [...items].filter(([,o])=>o.visible).map(([name])=>name);}
 };
}

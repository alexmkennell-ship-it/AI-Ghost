// Licensed, optimized frontier district. Existing foreground layout stays intact.
import * as THREE from "three";
import {padBox} from "./navigation.js?v=chair-entry-1";
export const FRONTIER_PLACEMENTS=Object.freeze([
 // A staggered town behind Bob's camp. Fronts face the viewer; the side
 // streets and gaps remain open, and no building blocks the camp's routes.
 ["Saloon",-7.2,-12.8,.46,.12],
 ["GeneralStore",-1.65,-16.8,.44,.02],
 ["SheriffOffice",3.05,-13.0,.45,-.06],
 ["Hotel",8.2,-15.1,.48,-.12],
 ["Bank",-12.3,-15.1,.47,.19],
 ["Barbershop",12.4,-12.5,.46,-.24],
 ["Jail",8.8,-21.0,.46,0],
 ["Storefront",-8.5,-20.7,.45,.1],
 ["CoveredWagon",-5.5,-7.7,.58,1.2],
 ["Stagecoach",6.2,-9.6,.58,-1.1],
 ["Signpost",3.65,-6.6,.58,-.15],
 ["Boardwalk",5.8,-17.9,.48,Math.PI/2],
 ["RockArch",-15.4,-22.7,.82,.18],
 ["MineEntrance",15.7,-18.7,.68,-.26],
 ["Saddlebags",-3.65,-4.7,.90,.13],
 ["Boots",-3.74,-5.55,.78,-.24],
 ["Lasso",-4.33,-5.38,.80,.33],
 ["GoldPan",-4.62,-6.13,.70,-.3],
]);
export const FRONTIER_MODELS=Object.freeze([...FRONTIER_PLACEMENTS.map(p=>p[0]),"SaddleAssembly","RolledBedroll","Tumbleweed"]);
export function frontierTemplates(gltf){
 const models={};
 for(const name of FRONTIER_MODELS){
   const root=gltf.scene.getObjectByName(name);
   if(!root)throw Error("Incomplete frontier pack: "+name);
   models[name]=root.clone(true);
   models[name].position.set(0,0,0);models[name].rotation.set(0,0,0);models[name].scale.set(1,1,1);
 }
 return models;
}
export function installFrontierScenery(scene,pack){
 if(!FRONTIER_MODELS.every(n=>pack[n]?.isObject3D))return null;
 const district=new THREE.Group();district.name="Frontier town";
 const obstacles=[];
 for(const [name,x,z,scale,yaw] of FRONTIER_PLACEMENTS){
   const object=pack[name];
   object.position.set(x,0,z);object.rotation.y=yaw;object.scale.setScalar(scale);
   object.traverse(o=>{
     if(!o.isMesh)return;
     // Background geometry uses ambient light but no costly shadow maps.
     o.castShadow=false;o.receiveShadow=true;
   });
   district.add(object);object.updateMatrixWorld(true);
   const bounds=new THREE.Box3().setFromObject(object);
   if(!bounds.isEmpty())obstacles.push(padBox("frontier-"+name,bounds.min.x,bounds.max.x,bounds.min.z,bounds.max.z));
 }
 scene.add(district);
 return {district,obstacles};
}

// Curated western meshes with a local Blender fallback. The stable asset
// roots preserve the interaction coordinates and Studio layouts.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { loadExtra } from "./extra-assets.js?v=1.3.0";
export const CAMP_ASSETS=Object.freeze(["Campfire","LanternPost","Lantern","FireBench","SupplyCrate","CoffeePot","Mug","Bedroll","SaddleRack","Saddle","RockingChair"]);
export const WESTERN_ASSETS=Object.freeze([...CAMP_ASSETS,"CowSkull","SaguaroA","SaguaroB","TrunkBody","TrunkLid"]);
const URL_BASE = new URL(/* @vite-ignore */ "../models/",import.meta.url).href;
function templates(gltf,names){
  const nodes={};
  for(const name of names){
    const template=gltf.scene.getObjectByName(name);
    if(!template)throw new Error("Missing campsite asset: "+name);
    const instance=template.clone(true);
    instance.position.set(0,0,0);instance.rotation.set(0,0,0);instance.scale.set(1,1,1);
    instance.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});nodes[name]=instance;
  }
  return nodes;
}
export async function loadCampsite(){
  try{return templates(await loadExtra("western"),WESTERN_ASSETS);}
  catch(e){console.warn("Western prop pack unavailable, using original Blender pack",e);}
  return templates(await new GLTFLoader().loadAsync(URL_BASE+"campsite.glb"),CAMP_ASSETS);
}

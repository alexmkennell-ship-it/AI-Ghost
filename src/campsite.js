// Static assets made in Blender, exported into one self-contained glTF pack.
// No Meshy, asset service, runtime generation, or paid endpoints.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
export const CAMP_ASSETS=Object.freeze(["Campfire","LanternPost","Lantern","FireBench","SupplyCrate","CoffeePot","Mug","Bedroll","SaddleRack","Saddle","RockingChair"]);
const URL_BASE = new URL(/* @vite-ignore */ "../models/",import.meta.url).href;
export async function loadCampsite(){
  const gltf=await new GLTFLoader().loadAsync(URL_BASE+"campsite.glb");
  const nodes={};
  for(const name of CAMP_ASSETS){
    const template=gltf.scene.getObjectByName(name);
    if(!template)throw new Error("Missing campsite asset: "+name);
    const instance=template.clone(true);
    instance.position.set(0,0,0);instance.rotation.set(0,0,0);instance.scale.set(1,1,1);
    instance.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});nodes[name]=instance;
  }
  return nodes;
}

// User-authored additive joint keyframes and mapped world coordinates.
// Stored by browser; portable as JSON, independent of API or AI.
export const STUDIO_KEY="bob-animation-studio-v1";
export const ROUTINES={idle:8,fire:20,coffee:9,lantern:5,nap:20,story:15,thunder:5,wildlife:5,tumbleweed:5,quiet:4,custom:8};
export const JOINTS=["Hips","Spine","Spine1","Spine2","Neck","Head","Jaw","LeftShoulder","RightShoulder","LeftArm","RightArm","LeftForeArm","RightForeArm","LeftHand","RightHand","LeftUpLeg","RightUpLeg","LeftLeg","RightLeg","LeftFoot","RightFoot","LeftToeBase","RightToeBase"];
export const MARKS=["home","fire","coffee","lantern"];
export const OBJECTS=["fire","bench","chair","crate","lantern","bale","bedroll","saddle"];
const finite=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
export const emptyStudio=()=>({version:1,poses:{},marks:{},layout:{}});
export function validateStudio(input){
  if(!input||input.version!==1||typeof input.poses!=="object"||!input.poses||typeof input.marks!=="object"||!input.marks||typeof input.layout!=="object"||!input.layout)throw Error("Not a Bob Studio file");
  const out=emptyStudio();
  for(const [kind,tracks] of Object.entries(input.poses)){
    if(!Object.hasOwn(ROUTINES,kind)||!tracks||typeof tracks!=="object")throw Error("Invalid behavior");
    out.poses[kind]={};
    for(const [joint,keys] of Object.entries(tracks)){
      if(!JOINTS.includes(joint)||!Array.isArray(keys)||keys.length>300)throw Error("Invalid joint track");
      const frames=keys.map(k=>{
        if(!k||!finite(k.t,0,ROUTINES[kind])||!Array.isArray(k.r)||k.r.length!==3||!k.r.every(v=>finite(v,-180,180)))throw Error("Invalid keyframe");
        return {t:k.t,r:[...k.r]};
      }).sort((a,b)=>a.t-b.t);
      if(frames.some((k,i)=>i&&k.t===frames[i-1].t))throw Error("Duplicate keyframe");
      out.poses[kind][joint]=frames;
    }
  }
  for(const [group,allowed] of [["marks",MARKS],["layout",OBJECTS]])for(const [id,p] of Object.entries(input[group])){
    if(!allowed.includes(id)||!p||!finite(p.x,-5,5)||!finite(p.z,-5,5)||!(p.yaw===null||finite(p.yaw,-180,180)))throw Error("Invalid campsite position");
    out[group][id]={x:p.x,z:p.z,yaw:p.yaw};
  }
  return out;
}
export function readStudio(storage){try{return validateStudio(JSON.parse(storage.getItem(STUDIO_KEY)))}catch{return emptyStudio()}}
export function writeStudio(storage,data){const clean=validateStudio(data);storage.setItem(STUDIO_KEY,JSON.stringify(clean));return clean;}
export function putKey(data,kind,joint,time,rotation){
  const t=Math.round(time*100)/100,track=(data.poses[kind]??={})[joint]??=[];
  const next={t,r:[...rotation]};const i=track.findIndex(k=>k.t===t);
  if(i<0)track.push(next);else track[i]=next;track.sort((a,b)=>a.t-b.t);
}
export function removeKey(data,kind,joint,time){const k=data.poses[kind]?.[joint];if(!k)return;const i=k.findIndex(f=>Math.abs(f.t-time)<.011);if(i>=0)k.splice(i,1);}
export function sampleTrack(keys,time,duration=Infinity){
  if(!keys?.length)return [0,0,0];
  // If the user does not key the endpoints, ease in/out from the original
  // animation instead of applying a one-moment correction to the whole action.
  if(Number.isFinite(duration)){
    if(keys[0].t>0)keys=[{t:0,r:[0,0,0]},...keys];
    if(keys.at(-1).t<duration)keys=[...keys,{t:duration,r:[0,0,0]}];
  }
  if(time<=keys[0].t)return [...keys[0].r];
  if(time>=keys.at(-1).t)return [...keys.at(-1).r];
  const i=keys.findIndex(k=>k.t>=time),a=keys[i-1],b=keys[i];const t=(time-a.t)/(b.t-a.t);
  return a.r.map((v,j)=>v+(b.r[j]-v)*t);
}
export function samplePose(data,kind,time){return Object.fromEntries(Object.entries(data.poses[kind]??{}).filter(([,k])=>k.length).map(([name,k])=>[name,sampleTrack(k,time,ROUTINES[kind])]));}

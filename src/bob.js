import {buildMotionClips,prepareChairClothing,chairSeatMark,CHAIR_SIT_SECONDS,NAP_LOWER_SECONDS,NAP_RISE_SECONDS} from "./motion.js?v=1.4.8";
import {rigidifyFingers,createFingerArticulation,fingerTargets} from "./fingers.js?v=1.4.8";
// Bob the Bone Cowboy — "Dust & Brass" rebuild.
import { dressOutlaw } from "./outlaw.js";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import storyManifest from "./stories.js?v=1.4.8";
import {voiceRecordings,findSavedPhrase,createVoicePicker} from "./voice-profile.js?v=1.4.8";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { createStage } from "./scene.js?v=1.4.8";
import { loadCampsite } from "./campsite.js?v=1.4.8";
import { loadPackedRig } from "./rig-loader.js";
import { unlockAudio, voiceLevel, ask, speak, createEars, setCloudAllowed, playRecording, recordingReady, recordingSpeaking, stopRecording, rememberLocalTurn, isAppleMobile, preparePlayback,clearVoiceHistory,setFireAmbience,fireAmbienceVolume } from "./voice.js?v=1.4.8";
import {planRoute,seatRoute,chairRoute,inside,checkedRouteStep,clearSegment,napRoute} from "./navigation.js?v=1.4.8";
import {readStudio,defaultStudio,ROUTINES,samplePose} from "./studio-data.js?v=1.4.8";
import {firePoseTime} from "./studio-presets.js";
import {createStudio} from "./studio.js?v=1.4.8";
import {createWorldDialoguePicker} from "./world-dialogue.js?v=1.4.8";
import {SPIRITS,validSpirit,chooseSpirit,spiritRequest,createArrivalPicker} from "./spirits.js?v=1.4.8";
import {createWardrobe,clearHangingSleeves,clearSeatedSleeves} from "./wardrobe.js?v=1.4.8";
import {loadExtra} from "./extra-assets.js?v=1.4.8";
import {SIGNATURE_ROUTINES,signatureAllowed,sampleSignature,idleClipFor} from "./character-routines.js?v=1.4.8";
import {createCharacterProps} from "./character-props.js?v=1.4.8";
import { createIdleDirector, createStoryPicker, EVENT_RULES, addressedSpeech, mayUseCloud } from "./projection.js?v=1.4.8";

// Models live in the repo (./models), so they load from the same site as the page.
const FBX_BASE = new URL(/* @vite-ignore */ "../models/", import.meta.url).href;
const RIG = "Waving"; // rig file: skeleton + bones mesh, with the wave baked in
const FILES = {
  "Waving": "bob", "Idle": "idle", "Breathing Idle": "breathing-idle", "Talking": "talking",
  "Laughing": "laughing", "Shrugging": "shrugging", "Shaking Head No": "shaking-head-no",
  "Annoyed Head Shake": "annoyed-head-shake", "Looking Around": "looking-around",
  "Silly Dancing": "silly-dancing", "Sleeping Idle": "sleeping-idle", "Waking": "waking", "Scared": "scared", "Walking": "walking", "Sitting": "sitting",
};
const ANIMS = Object.keys(FILES);
const IDLE = "Idle";
const IDLE_POOL = ["Idle", "Breathing Idle", "Looking Around"];
const SKITS = [
  { anim: "Silly Dancing", lines: ["Watch these bones boogie!", "Dust off them boots, partner!"] },
  { anim: "Waving", lines: ["Howdy there! Don't be shy.", "Over here, partner!"] },
  { anim: "Laughing", lines: ["Heh-heh! Just remembered a good one.", "Ha! That tickles my funny bone."] },
  { anim: "Looking Around", lines: ["Where'd everybody go?", "Quiet as a church mouse out here."] },
  { anim: "Scared", lines: ["Whoa! Thought I saw a live one!", "Yikes! Who's sneakin' up on ol' Bob?"] },
  { anim: "Shrugging", lines: ["Could go either way, I reckon.", "Don't ask me, I'm just a pile o' bones."] },
];
const STORIES = [
  "Reminds me o' a night out near Dusty Creek… wind talkin' through the sage like an old friend.",
  "If bones could dream, I'd be dreamin' of wide skies and quiet trails.",
  "Ain't much a good sunrise can't fix. 'Course, I ain't seen one in about a hundred years.",
  "Funny thing about silence. It's plumb full o' stories if you listen close.",
];
const FILLERS = ["Hmm…", "Well now…", "Lemme chew on that…", "Hold yer horses…"];

window.bobStarted = true;
if(isAppleMobile()){const hint=document.getElementById("wake-hint");if(hint)hint.textContent="Turns on speaker audio. Tap the microphone to talk, or type a message.";}
const $ = (id) => document.getElementById(id);
const ui = {
  gate: $("gate"), bar: $("bar"), loadMsg: $("loadMsg"), loading: $("loading"), ready: $("ready"),
  wake: $("wake"), error: $("error"), errText: $("errText"),
  status: $("status"), statusText: $("statusText"), bgLoad: $("bgLoad"),
  you: $("you"), line: $("line"), mic: $("mic"), form: $("chat"), text: $("text"), send: $("send"),
};

// ---------- state ----------
let stage;
try { stage = createStage(); } catch (e) { window.bobFailed = true; window.bobFail(e.message); throw e; }
const clock = new THREE.Clock();
const clips = new Map();
let bootClearance;
let model, mixer, head, jaw, jawClosed, jawOpening=0, modernRig=false, current = null, base = RIG;
let state = "loading"; // loading | idle | thinking | talking | asleep
let awake = false; // user has pressed "Wake Bob" (sound unlocked)
let ears = null;
let lastInteraction = performance.now();
let lastSkit = 0, lastShift = 0, lastStory = 0;
let linesQueued = 0;
let projection = false, activity = null, controlsTimer = 0;
let currentSpirit="bob",wardrobe=null,possession=null,pendingSpirit=null,autoSpirit=true,fingers=null,chairClothing=null,characterProps=null;
let nextPossession=Infinity;
const pickArrival=createArrivalPicker();
try{autoSpirit=localStorage.getItem("bob-auto-spirit")!=="off";}catch{}
let studioData;try{studioData=readStudio(localStorage);}catch{studioData=defaultStudio();}
let studio=null,studioActive=false,studioPreview=null,poseDraft=null;
const interactionDefaults={home:{x:0,z:0,yaw:0},lantern:{x:.72,z:-1.12,yaw:null},nap:{x:0,z:1.6,yaw:0}};
function interactionPoint(kind){
  if(studioData.marks[kind])return studioData.marks[kind];
  if(kind==="fire"||kind==="coffee"){
    const layout=stage.props?.layout()?.[kind==="fire"?"bench":"chair"];
    return layout?(kind==="coffee"?chairSeatMark(layout):{x:layout.x,z:layout.z,yaw:null}):{x:EVENT_RULES[kind].stand[0],z:EVENT_RULES[kind].stand[1],yaw:null};
  }
  if(kind==="lantern"){
    const post=stage.props?.layout()?.lantern;
    if(post)return {x:post.x-.13,z:post.z+.48,yaw:null};
  }
  return interactionDefaults[kind]??interactionDefaults.home;
}
const pointArray=p=>[p.x,p.z];
function pointYaw(kind,p){
  if(p.yaw!==null&&p.yaw!==undefined)return THREE.MathUtils.degToRad(p.yaw);
  if(kind==="coffee"){
    const chair=stage.props?.layout()?.chair;
    if(chair)return THREE.MathUtils.degToRad(chair.yaw);
  }
  const target=stage.props?.target(EVENT_RULES[kind]?.target);
  return target?Math.atan2(target.x-p.x,target.z-p.z):0;
}
function worldPath(kind,start=pointArray(interactionPoint("home"))){
  const mark=interactionPoint(kind),end=pointArray(mark),boxes=stage.props?.obstacles()??[];
  if(kind==="nap")return napRoute(start,end,boxes);
  if(kind==="coffee"){
    const chair=stage.props?.layout()?.chair;
    if(!chair)return null;
    const route=chairRoute(start,end,THREE.MathUtils.degToRad(chair.yaw),boxes);
    return route?{...route,end}:null;
  }
  if(kind==="fire"){
    const seat=seatRoute(start,end,"bench",pointYaw(kind,mark),boxes);
    return seat?{...seat,end}:null;
  }
  const path=planRoute(start,end,boxes);return path?{path,entry:end,end}:null;
}
function resetToHome(){walk.blocked=false;const h=interactionPoint("home");walk.x=h.x;walk.z=h.z;walk.target=h.x;walk.zTarget=h.z;walk.yaw=walk.yawTarget=pointYaw("home",h);}

// Accelerated local demo via ?projection=1&demo=1 (does not grant API access).
const demo = new URLSearchParams(location.search).has("demo");
const manual=new URLSearchParams(location.search).has("manual");
const director = createIdleDirector({minGap:manual?99999:demo?2:5,maxGap:manual?99999:demo?4:12,pace:demo?.35:1,weightFor:kind=>EVENT_RULES[kind].weight*(kind==="coffee"&&currentSpirit!=="bob"?.35:1)});
const pickVoice=createVoicePicker();
const pickWorldLine=createWorldDialoguePicker();
// The three physical-only wave excuses remain archived; they no longer match
// commands automatically because the new body can actually wave.
const originalStories=voiceRecordings.filter(p=>p.id!=="wave-archive").map(p=>({id:"cedar-"+p.id,voiceId:p.id,text:p.text}));
const pickStory=createStoryPicker([...originalStories,...storyManifest]);
let soundWanted=false;
const audioBtn=$("projection-audio");
const projectionBtn = $("projection-toggle");
if(new URLSearchParams(location.search).has("projection"))setCloudAllowed(false);


const STATUS = { wandering: "Wanderin'", loading: "Loadin'", idle: "Restin'", listening: "Listenin'", thinking: "Thinkin'", talking: "Talkin'", asleep: "Sleepin'", possession:"Changin’ spirits", activity: "Explorin'" };
function setState(s) {
  state = s;
  const shown = s === "idle" && ears?.on ? "listening" : s;
  ui.status.dataset.s = shown;
  ui.statusText.textContent = STATUS[shown] || "Explorin'";
}

// ---------- loading ----------
const loader = new FBXLoader();
const url = (name) => FBX_BASE + FILES[name] + ".fbx";

// Mixamo's moves assume his feet are at 0, but this rig's bind pose has its
// origin at the top of the skull. hipsFix lines the clips' hip height up with
// the skeleton (set once from the rig's own clip), and x/z stay locked to his mark.
let hipsRest = null, hipsFix = null;
function prepClip(clip) {
  // Joint positions come from the (repaired) rig; clips only get to move the hips.
  clip.tracks = clip.tracks.filter((t) => !/\.position$/.test(t.name) || /Hips\.position$/.test(t.name));
  for (const tr of clip.tracks) {
    if (!/Hips\.position$/.test(tr.name)) continue;
    const v = tr.values;
    if (hipsFix === null) hipsFix = hipsRest ? hipsRest.y - v[1] : 0;
    const x0 = hipsRest ? hipsRest.x : v[0], z0 = hipsRest ? hipsRest.z : v[2];
    for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 1] += hipsFix; v[i + 2] = z0; }
  }
  return clip;
}

async function loadClip(name) {
  if (clips.has(name)) return clips.get(name);
  try {
    const fbx = await loader.loadAsync(url(name));
    const clip = fbx.animations?.[0];
    if (clip) {
      clip.name = name;
      clips.set(name, prepClip(clip));
      if (name === IDLE && base === RIG && state === "idle") setBase(IDLE, 0.8);
    }
    return clip || null;
  } catch (e) {
    console.warn("Missing animation:", name, e);
    return null;
  }
}

async function loadRig() {
  if(!new URLSearchParams(location.search).has("legacy")){
    try{await loadProjectionRig();return;}catch(e){console.warn("Refitted rig unavailable; using original",e);}
  }
  const fbx = await loader.loadAsync(url(RIG), (e) => {
    if (e.total) ui.bar.style.width = Math.round((e.loaded / e.total) * 100) + "%";
    ui.loadMsg.textContent = `Diggin' him up… ${(e.loaded / 1048576).toFixed(1)} MB`;
  });

  rigInfo = fixRig(fbx);

  // Measure him from the raw bind-pose geometry. (Box3.setFromObject on skinned
  // meshes reads bone matrices that aren't computed until the first render, so it
  // returns an empty box and he'd come out ~16 m tall.)
  const box = bindBox(fbx);
  const h = box.max.y - box.min.y;
  const k = h > 1e-6 ? 1.8 / h : 1;
  fbx.scale.multiplyScalar(k);
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  fbx.position.set(fbx.position.x - cx * k, fbx.position.y - box.min.y * k, fbx.position.z - cz * k);
  sizeInfo = `raw height ${h.toFixed(2)} → scale ${k.toFixed(4)}`;

  const rim = { uRim: { value: 0.18 }, uRimColor: { value: stage.GHOST.clone() } };
  matReport.length = 0;
  const boneMat = new THREE.MeshStandardMaterial({ color: BONE, roughness: 0.7, metalness: 0, emissive: 0x9dffd8, emissiveIntensity: 0.01 });
  ghostRim(boneMat, rim);
  fbx.traverse((o) => {
    if (/Head$/.test(o.name) && !head) head = o;
    if (/Hips$/.test(o.name) && !hipsRest) hipsRest = o.position.clone();
    if (!o.isMesh) return;
    o.castShadow = true;
    o.frustumCulled = false;
    if (repairNormals(o.geometry)) fixedNormals++;
    const conv = (m) => {
      if (!m.map) return boneMat; // one shared material for all 244 untextured bone pieces
      const nm = toStandard(m, o.geometry);
      matReport.push(`${o.name.slice(0, 18)} | ${m.type} #${m.color?.getHexString()} map:${m.map ? "y" : "n"}`);
      ghostRim(nm, rim);
      return nm;
    };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
  stage.scene.add(fbx);
  stage.fit(1.8);

  model = fbx;
  home.copy(fbx.position);
  model.userData.rim = rim;
  mixer = new THREE.AnimationMixer(model);
  if (fbx.animations?.[0]) { fbx.animations[0].name = RIG; clips.set(RIG, prepClip(fbx.animations[0])); }
  setBase(RIG, 0.3); // he waves until his idle loop arrives
  if (!/[?&]nohat/.test(location.search)) bootClearance = dressOutlaw(model);
}

// The Blender export includes its own clothes, 50 bones and retargeted clips.
async function loadProjectionRig(){
  const loader=new GLTFLoader();
  const clothing=loadExtra("wardrobe").catch(e=>{console.warn("Wardrobe download unavailable",e);return null;});
  const packed=await loadPackedRig(FBX_BASE,(received,total)=>{
    ui.bar.style.width=Math.round(received/total*100)+"%";
    ui.loadMsg.textContent="Diggin' up the refitted cowboy…";
  });
  const gltf=await loader.parseAsync(packed,FBX_BASE);
  const root=gltf.scene;
  const boneList=[];root.traverse(o=>{if(o.isBone)boneList.push(o);});
  const newJaw=boneList.find(o=>o.name.endsWith("Jaw"));
  if(!newJaw||!gltf.animations.some(a=>a.name==="Idle")||!gltf.animations.some(a=>a.name==="Walking"))throw Error("Incomplete refitted rig");
  const container=new THREE.Group();container.add(root);
  // glTF exporter uses metre-scale Blender coordinates with Y up.
  root.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(root);
  const h=box.max.y-box.min.y;
  if(!Number.isFinite(h)||h<.8||h>3)throw Error("Unexpected rig height: "+h);
  // Keep the rig's original animation data and transform, normalizing only the wrapper.
  root.scale.multiplyScalar(1.8/h);
  root.position.set(-(box.max.x+box.min.x)*.5*1.8/h,-box.min.y*1.8/h,-(box.max.z+box.min.z)*.5*1.8/h);
  root.updateMatrixWorld(true);
  const rim={uRim:{value:.18},uRimColor:{value:stage.GHOST.clone()}};
  root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;for(const mat of (Array.isArray(o.material)?o.material:[o.material]))ghostRim(mat,rim);}});
  head=boneList.find(o=>o.name.endsWith("Head"));jaw=newJaw;jawClosed=jaw.quaternion.clone();
  model=container;home.copy(container.position);model.userData.rim=rim;
  mixer=new THREE.AnimationMixer(model);stage.scene.add(model);stage.fit(1.8);
  gltf.animations.forEach(a=>clips.set(a.name,a));
  for(const clip of buildMotionClips(container,gltf.animations))clips.set(clip.name,clip);
  rigidifyFingers(container);
  fingers=createFingerArticulation(container);
  wardrobe=createWardrobe(container,head,await clothing,material=>ghostRim(material,rim));
  chairClothing=prepareChairClothing(container,clips.get("Chair Sitting"));
  modernRig=true;rigInfo="Blender refit • "+boneList.length+" bones";sizeInfo="1.8m normalized";
  setBase(IDLE,0);
}

let sizeInfo = "", rigInfo = "";
const home = new THREE.Vector3();

// ---------- rig repair ----------
// Mixamo auto-rigged this model with soft, blended weights, which is wrong for
// a skeleton made of rigid bones: shoulder blades were glued to the upper arm,
// collarbones were smeared across three joints, and the shoulder pivot sat
// inside the ribcage. Done once on load, in bind pose, before any scaling.
function fixRig(root) {
  if (/[?&]rawrig/.test(location.search)) return "raw rig";
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  if (!meshes.length) return "no skin";

  const V = () => new THREE.Vector3();
  const v = V(), d = V();
  let toShoulder = 0, rigid = 0;
  const moved = [];

  const stats = (m) => {
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, pos = m.geometry.attributes.position;
    const w = new Map(), c = V();
    for (let i = 0; i < si.count; i++) {
      for (let k = 0; k < 4; k++) {
        const x = sw.getComponent(i, k);
        if (x > 0) { const b = si.getComponent(i, k); w.set(b, (w.get(b) || 0) + x); }
      }
      c.add(v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix));
    }
    c.divideScalar(pos.count);
    let dom = -1, best = 0, tot = 0;
    for (const [b, x] of w) { tot += x; if (x > best) { best = x; dom = b; } }
    return { dom, share: tot ? best / tot : 0, centroid: c };
  };
  // FBXLoader gives each extra skeleton its own clone of a shared joint (a child
  // bone with the same name). Treat clones as the joint they copy.
  // FBXLoader nests same-name copies of a shared joint, one per skeleton, several
  // levels deep. Walk up to the outermost one, which is the joint in the hierarchy.
  const real = (b) => { while (b?.parent?.isBone && b.parent.name === b.name) b = b.parent; return b; };
  const bone = (n) => {
    let b = null;
    root.traverse((o) => { if (!b && o.isBone && o.name.endsWith(n)) b = o; });
    return real(b);
  };
  // Index of `target` in this mesh's skeleton, adding it if the mesh never had it.
  const boneIndex = (m, target) => {
    let i = m.skeleton.bones.findIndex((b) => real(b) === target);
    if (i >= 0) return i;
    const bones = [...m.skeleton.bones, target];
    const inv = [...m.skeleton.boneInverses, target.matrixWorld.clone().invert()];
    m.bind(new THREE.Skeleton(bones, inv), m.bindMatrix);
    return bones.length - 1;
  };
  const rebind = (m, bi) => {
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
    for (let i = 0; i < si.count; i++) { si.setXYZW(i, bi, 0, 0, 0); sw.setXYZW(i, 1, 0, 0, 0); }
    si.needsUpdate = sw.needsUpdate = true;
    m.userData.fixed = true;
  };

  for (const side of ["Left", "Right"]) {
    const sh = bone(side + "Shoulder"), arm = bone(side + "Arm"), fore = bone(side + "ForeArm");
    if (!sh || !arm || !fore) continue;
    const A = arm.getWorldPosition(V()), F = fore.getWorldPosition(V());
    const len = A.distanceTo(F), dir = F.clone().sub(A).normalize();
    let humerus = null;
    for (const m of meshes) {
      const bones = m.skeleton.bones, st = stats(m);
      if (real(bones[st.dom]) !== arm) continue;
      const t = d.copy(st.centroid).sub(A).dot(dir) / len;
      if (t < 0.3) { rebind(m, boneIndex(m, sh)); toShoulder++; } // blade / collarbone
      else if (!humerus || m.geometry.attributes.position.count > humerus.geometry.attributes.position.count) humerus = m;
    }
    if (!humerus) continue;
    // New shoulder pivot: just inside the top of the humerus head.
    const pos = humerus.geometry.attributes.position, c = V();
    let sMin = Infinity;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(humerus.bindMatrix);
      c.add(v);
      sMin = Math.min(sMin, d.copy(v).sub(A).dot(dir));
    }
    c.divideScalar(pos.count);
    const sC = d.copy(c).sub(A).dot(dir);
    const P = c.clone().addScaledVector(dir, sMin - sC + 0.06 * len);

    const W = arm.matrixWorld.clone();
    const Fw = F.clone();
    arm.position.copy(arm.parent.worldToLocal(P.clone()));
    arm.updateMatrixWorld(true);
    fore.position.copy(arm.worldToLocal(Fw));
    root.updateMatrixWorld(true);
    // Keep everything bound to the arm exactly where it was: inv' = W'^-1 * W * inv
    const fix = arm.matrixWorld.clone().invert().multiply(W);
    for (const sk of new Set(meshes.map((m) => m.skeleton))) {
      sk.bones.forEach((b, i) => { if (real(b) === arm) sk.boneInverses[i].premultiply(fix); });
    }
    moved.push(`${side[0]}${A.distanceTo(P).toFixed(2)}`);
  }

  // Every other piece that mostly follows one joint becomes rigid on it.
  for (const m of meshes) {
    if (m.userData.fixed) continue;
    const st = stats(m);
    if (st.share > 0.6) { rebind(m, st.dom); rigid++; }
  }
  return `rig: ${toShoulder} to shoulder, ${rigid} rigid, pivot moved ${moved.join(" ")}`;
}
let fixedNormals = 0;
// Some imported bone pieces carry zero-length or NaN normals. Lighting those
// pixels yields NaN, and the bloom pass smears NaN into big black blocks.
function repairNormals(geo) {
  const n = geo.attributes.normal;
  let bad = !n;
  if (n) {
    const a = n.array;
    for (let i = 0; i < a.length; i += 3) {
      const l = a[i] * a[i] + a[i + 1] * a[i + 1] + a[i + 2] * a[i + 2];
      if (!(l > 1e-8)) { bad = true; break; }
    }
  }
  if (bad) {
    geo.deleteAttribute("normal");
    geo.computeVertexNormals();
    const a = geo.attributes.normal.array; // degenerate triangles can still leave zeros
    for (let i = 0; i < a.length; i += 3) {
      if (!(a[i] * a[i] + a[i + 1] * a[i + 1] + a[i + 2] * a[i + 2] > 1e-8)) { a[i] = 0; a[i + 1] = 1; a[i + 2] = 0; }
    }
  }
  return bad;
}
function bindBox(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3(), tmp = new THREE.Box3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    box.union(tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
  });
  return box;
}

// The FBX ships Phong materials whose diffuse comes through black, so rebuild
// each one as a standard PBR material that actually takes the scene's light.
const BONE = new THREE.Color(0xcfc6b2);
const matReport = [];
function toStandard(m, geo) {
  const hasMap = !!m.map;
  if (hasMap) m.map.colorSpace = THREE.SRGBColorSpace;
  const c = m.color ? m.color.clone() : BONE.clone();
  const lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  const nm = new THREE.MeshStandardMaterial({
    name: m.name,
    map: m.map || null,
    normalMap: m.normalMap || null,
    alphaMap: m.alphaMap || null,
    color: hasMap ? 0xffffff : lum < 0.08 ? BONE : c,
    roughness: 0.78,
    metalness: 0.0,
    transparent: m.opacity < 1,
    opacity: m.opacity,
    alphaTest: m.alphaMap ? 0.5 : 0,
    vertexColors: !!geo?.attributes?.color,
    emissive: 0x9dffd8,
    emissiveIntensity: 0.02,
    side: m.side,
  });
  // A texture that never loaded samples as black; drop it once we know.
  if (hasMap) setTimeout(() => {
    const img = nm.map?.image;
    if (!img || !(img.width || img.videoWidth)) { nm.map = null; nm.color.copy(BONE); nm.needsUpdate = true; }
  }, 4000);
  return nm;
}

// Spectral rim light.
function ghostRim(mat, uniforms) {
  mat.onBeforeCompile = (sh) => {
    if (!sh.fragmentShader.includes("vViewPosition")) return;
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uRim;\nuniform vec3 uRimColor;")
      .replace("#include <dithering_fragment>", `
        { float fr = pow(clamp(1.0 - abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.5);
          gl_FragColor.rgb += uRimColor * fr * uRim;
          if (any(isnan(gl_FragColor)) || any(isinf(gl_FragColor))) gl_FragColor = vec4(0.9, 0.87, 0.8, 1.0); }
        #include <dithering_fragment>`);
  };
  mat.needsUpdate = true;
}

// Moves stream in after the rig, one at a time; anything not loaded yet is
// simply skipped until it arrives.
const priority = ["Idle", "Walking", "Looking Around", "Shrugging", "Sitting", "Breathing Idle"];
const PREFETCH = [...priority, ...ANIMS.filter(name=>!priority.includes(name))];
const loading = new Set();
let fetchChain = Promise.resolve();
function ensure(name) {
  if (clips.has(name)) return true;
  if (modernRig) return false;
  if (!loading.has(name) && ANIMS.includes(name)) {
    loading.add(name);
    showBg();
    fetchChain = fetchChain.then(() => loadClip(name)).finally(() => { loading.delete(name); showBg(); });
  }
  return false;
}
function showBg() {
  ui.bgLoad.textContent = loading.size ? `· learnin' ${loading.size} move${loading.size > 1 ? "s" : ""}` : "";
}
function loadRest() { if(!modernRig)PREFETCH.forEach(ensure); }

// ---------- animation ----------
function play(name, { once = false, fade = 0.45 } = {}) {
  ensure(name);
  const clip = clips.get(name);
  if (!clip || !mixer) return Promise.resolve(false);
  const a = mixer.clipAction(clip);
  if (a === current && !once) return Promise.resolve(true);
  a.reset();
  a.enabled = true;
  a.setEffectiveTimeScale(1).setEffectiveWeight(1);
  a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
  a.clampWhenFinished = once;
  if (current && current !== a) a.crossFadeFrom(current, fade, false);
  else a.fadeIn(fade);
  a.play();
  current = a;
  if (!once) return Promise.resolve(true);
  return new Promise((res) => {
    const done=ok=>{mixer.removeEventListener("finished",on);clearTimeout(timer);res(ok);};
    const on=e=>{if(e.action===a)done(true);};
    const timer=setTimeout(()=>done(false),(clip.duration+2)*1000);
    mixer.addEventListener("finished",on);
  });
}

function startMotion(name,fade=.18){
  if(!clips.has(name))return false;
  base=name;play(name,{once:true,fade});return true;
}

function setBase(name, fade = 0.6) {
  if (!ensure(name)) name = clips.has(IDLE) ? IDLE : RIG;
  base = name;
  return play(name, { fade });
}

/** Play a one-shot move, then settle back into whatever the base pose is now. */
async function gesture(name, fade = 0.35) {
  if (!ensure(name)) return; // not downloaded yet; he'll have it next time
  const a = mixer.clipAction(clips.get(name));
  await play(name, { once: true, fade });
  if (current === a) play(base, { fade: 0.6 });
}

// ---------- talking ----------
function moodFor(text) {
  const t = text.toLowerCase();
  if (/\b(ha|haha|hah|heh|hee)\b|funny|😂/.test(t)) return "Laughing";
  if (/^(howdy|hello|hey|well hey|so long|see ya|bye)\b/.test(t)) return "Waving";
  if (/^(no|nope|nah|not)\b/.test(t)) return "Shaking Head No";
  if (/\b(ugh|come on|for cryin'|dadgum|dang it)\b/.test(t)) return "Annoyed Head Shake";
  if (/\b(yikes|whoa|spooky|scared|ghost)\b/.test(t)) return "Scared";
  if (/\b(reckon|maybe|dunno|not sure|guess|beats me)\b/.test(t)) return "Shrugging";
  if (/!$/.test(t) && t.split(/\s+/).length < 7) return "Yelling Out";
  return null;
}

let captionTimer = 0;
function caption(text) {
  clearTimeout(captionTimer);
  ui.line.innerHTML = "";
  const b = document.createElement("b");
  b.textContent = SPIRITS[currentSpirit].short;
  ui.line.append(b, document.createTextNode(text));
  ui.line.classList.add("show");
}
function hideCaption(delay = 2600) {
  clearTimeout(captionTimer);
  captionTimer = setTimeout(() => ui.line.classList.remove("show"), delay);
}

let gestureLoop = 0;
async function say(text, { cloud = false } = {}) {
  // The only paid-speech path is a deliberately requested cloud conversation.
  cloud = !!cloud && !projection;
  linesQueued++;
  await ears?.pause(true);
  await preparePlayback();
  return speak(text, () => {
    if (sitting) { sitting = false; walk.zTarget = 0; }
    setState("talking");
    caption(text);
    const mood = currentSpirit==="bob"?moodFor(text):SPIRITS[currentSpirit].gesture;
    setBase("Talking", 0.4);
    if (mood) gesture(mood);
    clearInterval(gestureLoop);
    if (text.split(/\s+/).length > 14) {
      gestureLoop = setInterval(() => { if (state === "talking" && current === mixer.clipAction(clips.get(base))) gesture("Shrugging"); }, 4200);
    }
  }, { cloud,spirit:currentSpirit }).then(() => {
    if (--linesQueued > 0) return;
    clearInterval(gestureLoop);
    hideCaption();
    lastInteraction = performance.now();
    if (state === "talking") {
      setState("idle");
      setBase(IDLE);
    }
    ears?.pause(false);
  });
}

// Local, original Cedar audio: the analyser already drives the independent
// Blender jaw. The microphone pauses for playback, just as on the old Pi.
async function sayOriginal(take){
  if(!take)return;
  linesQueued++;
  setState("thinking");setBase(IDLE,.35);
  await ears?.pause(true);
  await preparePlayback();
  let started=false;
  try{
    const ok=await playRecording(take.file,{onStart:()=>{
      started=true;setState("talking");caption(take.text);setBase("Talking",.35);
    }});
    if(!ok&&!started)await say(take.text,{cloud:false});
  }finally{
    if(--linesQueued===0){
      hideCaption();lastInteraction=performance.now();
      if(state==="talking"||state==="thinking"){setState("idle");setBase(IDLE,.35);}
      ears?.pause(false);
    }
  }
}

// ---------- conversation ----------
async function hear(text, typed = false, explicit = false) {
  text = text.trim();
  // Projection cannot issue paid requests; normal voice requires Bob's wake word.
  const namedSpirit=currentSpirit!=="bob"&&new RegExp("^\\s*(?:(?:hey|hi|hello)\\s+)?"+SPIRITS[currentSpirit].short.replace(".", "\\.?")+"\\b","i").test(text);
  if (!text || possession || !mayUseCloud({projection, typed, text, explicit:explicit||namedSpirit})) return;
  const requestedSpirit=spiritRequest(text,currentSpirit);
  if(requestedSpirit){requestPossession(requestedSpirit);return;}
  if (activity) stopWorldActivity();
  if (!typed && !explicit && !namedSpirit && !addressedSpeech(text)) return;
  lastInteraction = performance.now();
  ui.you.textContent = `“${text}”`;
  ui.you.classList.add("show");
  setTimeout(() => ui.you.classList.remove("show"), 4000);

  if (wandering) {
    recalled = true;
    recall?.();
    await wandering;
  }
  const t = text.toLowerCase();
  if (state === "asleep") {
    if (!typed && !explicit && !/\bbob\b/.test(t)) return; // he only stirs for his name
    await wake();
    if (/^(hey|hi|wake up),? bob[.!?]*$/.test(t)) return;
  }
  if (/\b(go to sleep|take a nap|nap time|bed ?time|goodnight|good night)\b/.test(t)) return sleep();
  if (currentSpirit==="bob"&&/^hey,? bob[.!?]*$/.test(t)) {
    gesture("Silly Dancing");
    return say("Yee-haw! You hollered, partner?");
  }

  const matched=findSavedPhrase(text);
  if(currentSpirit!=="bob"&&matched?.id==="name")return say(pickArrival(currentSpirit));
  const saved=currentSpirit==="bob"?matched:null;
  if(saved){
    rememberLocalTurn(text,saved.text);
    return sayOriginal(pickVoice(saved.id));
  }
  setState("thinking");
  setBase("Breathing Idle");
  if (Math.random() < 0.4) gesture("Looking Around");
  const filler = setTimeout(() => say(FILLERS[(Math.random() * FILLERS.length) | 0]), 1400);
  let reply,chatSucceeded=false;
  try {
    reply = await ask(text,currentSpirit);
    chatSucceeded=true;
  } catch (e) {
    console.warn("Chat failed:", e);
    reply = /quota|credit|billing/i.test(e.message)
      ? "Well, shoot. My line to the other side's plumb out o' credit. Somebody's gotta top up the OpenAI account 'fore I can jaw proper."
      : /Chat 429/.test(e.message)?"Give these old bones a minute, partner. Then we can jaw some more.":"Dang. Lost my line to the other side for a second there. Try me again?";
  }
  clearTimeout(filler);
  await say(reply, {cloud: chatSucceeded});
}

let fallingAsleep=null;
async function sleep() {
  if (state === "asleep") return;
  await say("Reckon I'll catch me a bone nap…");
  setState("asleep");
  if(clips.has("Nap Lower")){base="Nap Lower";fallingAsleep=play("Nap Lower",{once:true,fade:.2});await fallingAsleep;fallingAsleep=null;}
  if(state==="asleep")setBase("Sleeping Idle",.30);
  caption("Zzz…");
  hideCaption(4000);
}

async function wake() {
  if(fallingAsleep)await fallingAsleep;
  if(clips.has("Nap Rise")){base="Nap Rise";await play("Nap Rise",{once:true,fade:.2});}
  else await gesture("Waking");
  setState("idle");setBase(IDLE,.35);
  await say("Huh? Oh! Mornin', partner.");
}

// ---------- wandering ----------
// Every so often when nobody's talking to him, Bob turns, strolls off the edge
// of the screen, stays gone a little while, and moseys back. Talking to him
// while he's gone calls him straight back.
const WALK_SPEED = 1.05; // m/s, matched to the in-place Walking clip's stride
const OFFSTAGE = 5; // far enough to clear any screen
const walk = { x: 0, target: 0, yaw: 0, yawTarget: 0, active: false, z: 0, zTarget: 0, route: [], blocked:false };
let lastWander = performance.now(), wandering = null, recall = null, recalled = false;
const RETURN_LINES = [
  "Sorry, partner. Had to go check on the horses.",
  "Back! Thought I heard a coyote out yonder.",
  "Just stretchin' these old shins.",
  "Miss me? Course you did.",
];
const sleepFor = (ms) => new Promise((r) => { if (recalled) return r(); const id = setTimeout(r, ms); recall = () => { clearTimeout(id); r(); }; });
const until = (fn) => new Promise((r) => { const t = setInterval(() => { if (fn()) { clearInterval(t); r(); } }, 50); });

async function turnTo(yaw) {
  walk.yawTarget = yaw;
  await until(() => Math.abs(walk.yaw - yaw) < 0.05);
}
async function walkTo(x) {
  const path=planRoute([walk.x,walk.z],[x,0],stage.props?.obstacles()??[]);
  if(!path)return false;
  beginRoute(path);await until(()=>!walk.active);return !walk.blocked;
}

function wander() {
  if (wandering) return wandering;
  if (possession) return;
  if (sitting) return; // he'll go for a stroll another time
  lastWander = performance.now();
  recalled = false;
  wandering = (async () => {
    setState("wandering");
    const dir = Math.random() < 0.5 ? -1 : 1;
    await turnTo(dir * Math.PI / 2);
    if(!await walkTo(dir * OFFSTAGE)){setBase(IDLE);setState("idle");wandering=null;return;}
    setBase(IDLE, 0.3);
    await sleepFor(6000 + Math.random() * 10000); // gone a spell (cut short if called)
    recall = null;
    const side = Math.random() < 0.5 ? dir : -dir; // may come back from the other side
    walk.x = side * OFFSTAGE;walk.z=0;walk.zTarget=0;
    walk.yaw = -side * Math.PI / 2;
    await turnTo(-side * Math.PI / 2);
    await walkTo(0);
    await turnTo(0);
    setBase(IDLE, 0.5);
    setState("idle");
    lastInteraction = performance.now();
    wandering = null;
    if (awake && !recalled) say(RETURN_LINES[(Math.random() * RETURN_LINES.length) | 0]);
  })();
  return wandering;
}

function beginRoute(path){
  walk.blocked=false;walk.route=path.map(p=>[...p]);walk.active=walk.route.length>0;
  if(walk.active){[walk.target,walk.zTarget]=walk.route[0];facePoint(new THREE.Vector3(walk.target,0,walk.zTarget));setBase("Walking",.48);current?.setEffectiveTimeScale(SPIRITS[currentSpirit].gait);}
}
function updateWalk(dt) {
  if (!model) return;
  if(walk.active&&walk.route.length){
    const next=walk.route[0],dx=next[0]-walk.x,dz=next[1]-walk.z,len=Math.hypot(dx,dz);
    if(len>.001)faceYaw(Math.atan2(dx,dz));
    // Turn before advancing, rather than sliding sideways between waypoints.
    if(turned()){
      const result=checkedRouteStep([walk.x,walk.z],walk.route,stage.props?.obstacles()??[],WALK_SPEED*SPIRITS[currentSpirit].gait*dt*Math.max(.25,Math.min(1,len/.30)));
      [walk.x,walk.z]=result.point;walk.route=result.route;walk.blocked=result.blocked;
      if(walk.route.length){[walk.target,walk.zTarget]=walk.route[0];if(result.replanned)facePoint(new THREE.Vector3(walk.target,0,walk.zTarget));}
      else{walk.active=false;walk.target=walk.x;walk.zTarget=walk.z;if(walk.blocked)setBase(IDLE,.25);}

    }
  }else if(!activity&&!studioActive){
    const dz=walk.zTarget-walk.z,zstep=.45*dt;walk.z+=Math.abs(dz)<=zstep?dz:Math.sign(dz)*zstep;
  }
  walk.yaw += (walk.yawTarget - walk.yaw) * Math.min(1, dt * 7);
  syncModelTransform();
}
function syncModelTransform(){
  if(!model)return;
  model.position.y=home.y+(bootClearance?bootClearance():0);
  model.position.x=home.x+walk.x;model.position.z=home.z+walk.z;model.rotation.y=walk.yaw;
  model.updateMatrixWorld(true);
}

// ---------- sitting ----------
// Now and then he plops down on the hay bale behind him for a spell. Talking
// to him (or him starting to talk) stands him back up.
let sitting = false, sitUntil = 0, lastSit = performance.now();
const SIT_Z = -0.5; // hips end up over the middle of the bale (bale center z -0.62)
function sit(ms = 20000 + Math.random() * 25000) {
  if (!clips.has("Sitting") || wandering) return;
  sitting = true;
  walk.zTarget = SIT_Z;
  sitUntil = performance.now() + ms;
  lastSit = performance.now();
  setBase("Sitting", 1.4);
}
function standUp() {
  if (!sitting) return;
  sitting = false;
  walk.zTarget = 0;
  lastSit = performance.now();
  if (state === "idle") setBase(IDLE, 1.1);
}

// ---------- idle life ----------
function idleTick() {
  if(!model||studioActive||possession||linesQueued>0||(ears?.oneShot&&ears.on))return;
  const nowMs=performance.now();
  if(pendingSpirit&&state==="asleep"){setState("idle");setBase(IDLE,1);}
  if(state!=="idle")return;
  const due=autoSpirit&&!manual&&nowMs>=nextPossession&&(projection||awake&&nowMs-lastInteraction>=180000);
  if(wardrobe&&stage.props&&(pendingSpirit||due)){
    if(sitting){standUp();return;}
    if(Math.abs(walk.z-walk.zTarget)>.04)return;
    const target=pendingSpirit??chooseSpirit(currentSpirit);
    pendingSpirit=null;
    if(startPossession(target))return;
    schedulePossession();
  }
  if (projection) {
    if (sitting) { if (performance.now() > sitUntil) standUp(); return; }
    const rule=director.next(performance.now()/1000,!!stage.props&&!wandering,kind=>{
      const spec=EVENT_RULES[kind];
      if(spec.owner)return modernRig&&signatureAllowed(kind,currentSpirit,names=>!!characterProps?.available(names));
      if(!stage.props.available(kind)||(kind==="coffee"&&!modernRig))return false;
      if(kind==="custom"&&!Object.values(studioData.poses.custom??{}).some(keys=>keys.length))return false;
      if(kind==="story"&&(currentSpirit!=="bob"||!modernRig||!soundWanted||!recordingReady()))return false;
      return (!spec.stand||(ensure("Walking")&&!!worldPath(kind,[walk.x,walk.z])))&&(!spec.clip||ensure(spec.clip))&&(!spec.gesture||ensure(spec.gesture));
    });
    if(rule)startWorldActivity(rule);
    else if(!walk.active&&base===IDLE&&current?.getClip().name===IDLE&&clips.has(idleClipFor(currentSpirit)))setBase(idleClipFor(currentSpirit),.85);
    return; // no autonomous cloud speech; projection director is the sole scheduler
  }
  const now = performance.now();
  const quiet = now - lastInteraction;
  if(quiet>5000&&!walk.active&&base===IDLE&&current?.getClip().name===IDLE&&clips.has(idleClipFor(currentSpirit)))setBase(idleClipFor(currentSpirit),.85);

  if (sitting) {
    if (now > sitUntil) standUp();
    return;
  }
  if (quiet > 25000 && now - lastSit > 60000 && clips.has("Sitting") && Math.random() < 0.05) {
    sit();
    return;
  }
  if (quiet > 12000 && now - lastShift > 18000 && !clips.has("Camp Idle")) {
    lastShift = now;
    const pick = IDLE_POOL.filter((n) => n !== base)[(Math.random() * (IDLE_POOL.length - 1)) | 0];
    if (pick && ensure(pick)) setBase(pick, 1.0);
  }
  const canWander = quiet > 40000 && now - lastWander > 75000 && clips.has("Walking");
  if (canWander && Math.random() < 0.04) { wander(); return; }
  if (!awake) return; // no talking before sound is unlocked
  if(currentSpirit!=="bob"){
    if(quiet>22000&&now-lastSkit>45000){lastSkit=now;gesture(SPIRITS[currentSpirit].gesture);say(pickArrival(currentSpirit));}
    return;
  }

  if (quiet > 35000 && now - lastSkit > 70000 + Math.random() * 30000) {
    lastSkit = now;
    const s = SKITS[(Math.random() * SKITS.length) | 0];
    gesture(s.anim); // plays if he's learned it, otherwise starts learning it
    say(s.lines[(Math.random() * s.lines.length) | 0]);
  } else if (quiet > 80000 && now - lastStory > 120000) {
    lastStory = now;
    say(STORIES[(Math.random() * STORIES.length) | 0]);
  } else if (quiet > 200000) {
    sleep();
  }
}
setInterval(idleTick, 1000);

// ---------- cost-free world behaviors ----------
// Movement is a local, finite state machine. All timers live in the frame loop;
// there are no model requests for planning or animation.
function faceYaw(angle) {
  // choose shortest path from the current turn
  walk.yawTarget=walk.yaw+Math.atan2(Math.sin(angle-walk.yaw),Math.cos(angle-walk.yaw));
}
function facePoint(point) { if(point)faceYaw(Math.atan2(point.x-walk.x,point.z-walk.z)); }
function arrived(x,z) { return Math.hypot(x-walk.x,z-walk.z)<.035; }
function turned(){return Math.abs(walk.yawTarget-walk.yaw)<.12;}
function startWorldActivity(rule) {
  if(!projection||activity||state!=="idle"||!stage.props)return;
  if(rule.owner&&!signatureAllowed(rule.kind,currentSpirit,names=>!!characterProps?.available(names)))return;
  const now=performance.now()/1000;
  const nav=rule.stand?worldPath(rule.kind,[walk.x,walk.z]):null;
  if(rule.stand&&!nav){director.defer(now);return;}
  activity={...rule,nav,phase:rule.stand?"turn":"react",started:now,until:now+rule.hold,restored:false};
  const a=activity;
  stage.props.event(rule.kind);
  setState("activity");ui.statusText.textContent=rule.label;
  if(rule.stand){
    facePoint(new THREE.Vector3(nav.path[0][0],0,nav.path[0][1]));setBase(IDLE,.25);
  }else if(rule.kind==="nap"){
    a.phase="nap";a.until=now+rule.hold;setBase("Sleeping Idle",1.5);
  }else if(rule.kind==="story"){
    a.phase="story";const chosen=pickStory();const story=chosen.voiceId?{...chosen,...pickVoice(chosen.voiceId),id:chosen.id}:chosen;a.story=story.id;a.until=now+story.duration+12;
    setBase("Talking",.55);
    if(!soundWanted){a.until=now+.35;return;}
    playRecording(story.file,{onStart:duration=>{if(activity===a){a.until=performance.now()/1000+duration+1;}}}).then(()=>{if(activity===a)a.until=performance.now()/1000+.35;});
  }else{
    if(rule.owner)setBase(IDLE,.65);
    if(rule.gesture)gesture(rule.gesture,.35);
    if(rule.kind==="thunder"&&soundWanted)playRecording("thunder.mp3",{speech:false});
  }
}
function activityDialogue(a){
  if(a.owner||a.lineAttempted||!soundWanted||!recordingReady()||a.kind==="story")return;
  a.lineAttempted=true;
  const take=pickWorldLine(currentSpirit,a.kind);if(!take)return;
  a.lineActive=true;a.line=take.text;a.lineDeadline=performance.now()/1000+12+take.duration;
  playRecording(take.file,{offset:take.offset,duration:take.duration,onStart:()=>{
    if(activity===a&&soundWanted){caption(take.text);a.lineSpeaking=true;a.lineDeadline=performance.now()/1000+take.duration+2;}
  }}).finally(()=>{a.lineActive=false;a.lineSpeaking=false;if(activity===a){hideCaption(600);}});
}
function stopWorldActivity(resetPosition=false){
  if(!activity)return;
  characterProps?.hide();
  stage.props?.restore(activity.kind);
  if(activity.kind==="story"||activity.lineActive||activity.lineSpeaking){stopRecording();hideCaption(0);}
  activity=null;walk.active=false;walk.route=[];
  if(resetPosition)resetToHome();
  walk.target=walk.x;walk.zTarget=walk.z;faceYaw(pointYaw("home",interactionPoint("home")));
  if(state==="activity"){setState("idle");setBase(IDLE,.35);}
}
function beginReturn(a){
  const path=planRoute([walk.x,walk.z],pointArray(interactionPoint("home")),stage.props?.obstacles()??[]);
  if(!path){stopWorldActivity();director.defer(performance.now()/1000);return;}
  a.returnPath=path;facePoint(new THREE.Vector3(path[0][0],0,path[0][1]));a.phase="return-turn";
}
const CHAIR_STEP_SPEED=.38;
function beginChairStep(a,backward){
  a.phase=backward?"back-to-seat":"step-away";
  faceYaw(a.nav.yaw);
  // Playing the in-place gait in reverse makes the planted foot move backwards,
  // rather than showing a seated pose sliding across the ground.
  setBase("Walking",.23);
  if(current){current.time=backward?current.getClip().duration-.001:0;current.setEffectiveTimeScale((backward?-1:1)*CHAIR_STEP_SPEED/WALK_SPEED);}
}
function seatTransitionClear(point){
  const id=activity?.kind==="coffee"?"chair":"bench";
  return clearSegment([walk.x,walk.z],point,(stage.props?.obstacles()??[]).filter(b=>b.id!==id));
}
function stepToward(point,dt){
  if(!seatTransitionClear(point)){walk.blocked=true;return false;}
  const dx=point[0]-walk.x,dz=point[1]-walk.z,d=Math.hypot(dx,dz),s=CHAIR_STEP_SPEED*dt;
  if(d<=s+.001){walk.x=point[0];walk.z=point[1];return true;}
  walk.x+=dx*s/d;walk.z+=dz*s/d;return false;
}
function beginSit(a,now){
  const custom=a.kind==="coffee"&&startMotion("Chair Sit Down");
  if(!custom)setBase("Sitting",1.15);
  a.phase="sit-down";a.transitionElapsed=0;a.transitionDuration=custom?CHAIR_SIT_SECONDS:1.5;
  if(a.kind==="coffee")faceYaw(a.nav.yaw);
}
function tickWorldActivity(now,dt){
  for(const event of stage.props?.drain()||[]){
    if(!projection||manual||studioActive)continue;
    // Keep essential prop events, but don't queue stale passing animals/weeds.
    if(event==="lantern"&&activity?.kind!=="lantern")director.request(event);
    else if(!activity&&arrived(...pointArray(interactionPoint("home"))))director.request(event);
  }
  if(!activity)return;
  const a=activity;
  if(walk.blocked){walk.blocked=false;stopWorldActivity();director.defer(now);return;}
  if(["inspect","react","wake-stand"].includes(a.phase))activityDialogue(a);
  const waitingForLine=a.lineActive&&soundWanted&&now<a.lineDeadline;
  if(!projection||now-a.started>100){stopWorldActivity(true);director.defer(now);return;}
  if(a.phase==="turn"&&turned()){
    beginRoute(a.nav.path);a.phase="approach";
  }else if(a.phase==="approach"&&!walk.active){
    faceYaw(a.nav.yaw??pointYaw(a.kind,interactionPoint(a.kind)));setBase(IDLE,.4);a.phase="face";
  }else if(a.phase==="face"&&turned()){
    if(a.kind==="coffee")beginChairStep(a,true);
    else if(a.kind==="nap"){
      if(startMotion("Nap Lower")){a.phase="lie-down";a.transitionElapsed=0;a.transitionDuration=NAP_LOWER_SECONDS;}
      else{a.phase="nap";a.until=now+a.hold;setBase("Sleeping Idle",1.5);}
    }
    else if(a.seated)beginSit(a,now);
    else{a.phase="inspect";a.until=now+a.hold;a.reachStart=now;}
  }else if(a.phase==="back-to-seat"){
    if(stepToward(a.nav.near,dt))beginSit(a,now);
  }else if(a.phase==="sit-down"){
    // Use the same animation delta as the mixer, even on slower devices.
    a.transitionElapsed=Math.min(a.transitionDuration,a.transitionElapsed+dt);
    const f=THREE.MathUtils.smoothstep(a.transitionElapsed,0,a.transitionDuration),from=a.nav.near??a.nav.entry;
    const point=[THREE.MathUtils.lerp(from[0],a.nav.end[0],f),THREE.MathUtils.lerp(from[1],a.nav.end[1],f)];
    if(!seatTransitionClear(point)){walk.blocked=true;return;}[walk.x,walk.z]=point;
    if(a.transitionElapsed>=a.transitionDuration){
      if(a.kind==="coffee"&&clips.has("Chair Sitting"))setBase("Chair Sitting",.22);
      a.phase="inspect";a.until=now+a.hold;a.reachStart=now;
    }
  }else if(a.phase==="inspect"){
    if(a.kind==="lantern"&&!a.restored&&now>a.reachStart+1.65){stage.props.restore("lantern");a.restored=true;}
    if(a.kind==="coffee"&&now>=a.until){stage.props.resetCup();}
    if(now>=a.until&&!waitingForLine){
      if(a.seated){const custom=a.kind==="coffee"&&startMotion("Chair Stand Up");if(!custom)setBase(IDLE,1.2);a.phase="stand-up";a.transitionElapsed=0;a.transitionDuration=custom?CHAIR_SIT_SECONDS:1.35;}
      else{beginReturn(a);}
    }
  }else if(a.phase==="stand-up"){
    a.transitionElapsed=Math.min(a.transitionDuration,a.transitionElapsed+dt);
    const f=THREE.MathUtils.smoothstep(a.transitionElapsed,0,a.transitionDuration),to=a.nav.near??a.nav.entry;
    const point=[THREE.MathUtils.lerp(a.nav.end[0],to[0],f),THREE.MathUtils.lerp(a.nav.end[1],to[1],f)];
    if(!seatTransitionClear(point)){walk.blocked=true;return;}[walk.x,walk.z]=point;
    if(a.transitionElapsed>=a.transitionDuration){if(a.kind==="coffee")beginChairStep(a,false);else beginReturn(a);}
  }else if(a.phase==="step-away"){
    if(turned()&&stepToward(a.nav.entry,dt)){setBase(IDLE,.25);beginReturn(a);}
  }else if(a.phase==="return-turn"&&turned()){
    beginRoute(a.returnPath);a.phase="return";
  }else if(a.phase==="return"&&!walk.active){
    faceYaw(pointYaw("home",interactionPoint("home")));setBase(IDLE,.4);a.phase="home-turn";
  }else if(a.phase==="home-turn"&&turned()){
    resetToHome();stopWorldActivity();director.defer(now);
  }else if(a.phase==="lie-down"){
    a.transitionElapsed+=dt;
    if(a.transitionElapsed>=a.transitionDuration){a.phase="nap";a.until=now+a.hold;setBase("Sleeping Idle",.28);}
  }else if(a.phase==="nap"&&now>=a.until){
    a.phase="waking";a.transitionElapsed=0;
    if(startMotion("Nap Rise"))a.transitionDuration=NAP_RISE_SECONDS;
    else{const waking=clips.get("Waking");a.transitionDuration=waking?.duration||2;play("Waking",{once:true,fade:.6});}
  }else if(a.phase==="waking"){
    a.transitionElapsed+=dt;
    if(a.transitionElapsed>=a.transitionDuration){a.phase="wake-stand";a.until=now+.8;setBase(IDLE,.4);}
  }else if(["react","story","wake-stand"].includes(a.phase)&&now>=a.until&&!waitingForLine){
    if(a.kind==="nap"&&a.nav)beginReturn(a);
    else{stopWorldActivity();director.defer(now);}
  }
}
// Rigid two-bone reaches, layered over the existing idle clip. Save and restore
// local rotations on each animation frame so additive rotations never accumulate.
const overlay = new Map();
const poseOverlay=new Map();
function clearReach(){for(const [bone,q] of poseOverlay)bone.quaternion.copy(q);poseOverlay.clear();for(const [bone,q] of overlay)bone.quaternion.copy(q);overlay.clear();}
const studioBones=new Map();
function cachedJoint(name){if(!studioBones.has(name))studioBones.set(name,findJoint(name));return studioBones.get(name);}
function currentPose(now){
  if(studioActive&&studioPreview){
    const p=samplePose(studioData,studioPreview.kind,studioPreview.time);
    if(poseDraft)p[poseDraft.joint]=poseDraft.r;
    return p;
  }
  let kind="idle",time=current?.time??0;
  if(activity){
    if(!["inspect","react","nap","story"].includes(activity.phase))return {};
    kind=activity.kind;time=now-(activity.reachStart??activity.started);
    if(kind==="fire")time=firePoseTime(time,activity.hold);
  }else if(state!=="idle"||walk.active)return {};
  if(!projection||SIGNATURE_ROUTINES[kind])return {};
  return samplePose(studioData,kind,time);
}
function applyPose(pose,early){
  if(!Object.keys(pose).length)return;
  const upper=new Set(["Hips","Spine","Spine1","Spine2","Neck","Head"]);
  for(const [name,rotation] of Object.entries(pose)){
    if(upper.has(name)!==early)continue;
    const bone=cachedJoint(name);if(!bone)continue;
    poseOverlay.set(bone,bone.quaternion.clone());
    const [x,y,z]=rotation.map(THREE.MathUtils.degToRad);
    bone.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)));
  }model?.updateMatrixWorld(true);
}
let pendingCup=null;
function updateCupAfterPose(){
  if(!pendingCup)return;const {hand,tilt,drip,lift}=pendingCup;
  stage.props.holdCup(hand.getWorldPosition(new THREE.Vector3()),walk.yaw,tilt,drip,lift);pendingCup=null;
}
function coffeeSip(elapsed){
  const smooth=t=>{const q=THREE.MathUtils.clamp(t,0,1);return q*q*(3-2*q);};
  return smooth((elapsed-2.4)/.8)*(1-smooth((elapsed-4.7)/.8));
}
function findJoint(name){let joint;model?.traverse(o=>{if(!joint&&o.isBone&&o.name.endsWith(name))joint=o;});return joint;}
let reachJoints={};
function aimBone(bone,child,dest,weight){
  if(!bone||!child||!bone.parent)return;
  const from=bone.getWorldPosition(new THREE.Vector3()), to=child.getWorldPosition(new THREE.Vector3());
  const v=to.sub(from).normalize(),d=dest.clone().sub(from).normalize();
  if(!Number.isFinite(v.dot(d))||v.lengthSq()<.1||d.lengthSq()<.1)return;
  const parent=bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const delta=new THREE.Quaternion().setFromUnitVectors(v,d);
  const local=parent.clone().invert().multiply(delta).multiply(parent);
  overlay.set(bone,bone.quaternion.clone());
  bone.quaternion.slerp(local.multiply(bone.quaternion.clone()),weight);
  model.updateMatrixWorld(true);
}
function reachHand(side,target,weight){
  let r=reachJoints[side];
  if(!r)r=reachJoints[side]={upper:findJoint(side+"Arm"),fore:findJoint(side+"ForeArm"),hand:findJoint(side+"Hand")};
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
  aimBone(r.upper,r.fore,desiredElbow,weight);
  aimBone(r.fore,r.hand,start.clone().addScaledVector(dir,distance),weight);
}
function applyWorldReach(now){
  if(!activity||activity.phase!=="inspect"||!activity.reach)return;
  const point=stage.props?.target(activity.target);if(!point)return;
  const a=activity,weight=Math.max(0,Math.min(1,(now-a.reachStart)/.8,(a.until-now)/.75))*.90;
  if(a.kind==="coffee"){
    const homeGrip=stage.props.cupGrip(),hand=findJoint("RightHand");
    if(!homeGrip||!hand||!jaw)return;
    const elapsed=studioActive&&studioPreview?studioPreview.time:now-a.reachStart,forward=new THREE.Vector3(0,0,1).applyQuaternion(model.quaternion);
    const chin=jaw.getWorldPosition(new THREE.Vector3()).addScaledVector(forward,.17);
    const sip=chin.clone().addScaledVector(forward,.12);sip.y-=.085;
    const smooth=t=>{const q=THREE.MathUtils.clamp(t,0,1);return q*q*(3-2*q);};
    const lift=smooth((elapsed-1.5)/1.5)*(1-smooth((elapsed-4.9)/1.7));
    const target=homeGrip.clone().lerp(sip,lift);
    // Raise the wrist over the arm rail during the pickup and return arcs.
    const arc=.18*(Math.sin(Math.PI*smooth(Math.min(1,elapsed/1.5)))+Math.sin(Math.PI*smooth(Math.max(0,Math.min(1,(elapsed-6.8)/.9)))));
    target.y+=arc;
    const reachWeight=elapsed<1.5?smooth(elapsed/.9):elapsed>6.8?1-smooth((elapsed-6.8)/.9):1;
    reachHand("Right",target,reachWeight);
    if(elapsed>=1.5&&elapsed<6.8){
      const tilt=.85*smooth((elapsed-3.1)/.65)*(1-smooth((elapsed-4.35)/.55));
      // Spill the coffee through his ribs at the funniest point of the sip.
      const drip=tilt>.50?findJoint("Spine2")?.getWorldPosition(new THREE.Vector3()).addScaledVector(forward,.13):null;
      pendingCup={hand,tilt,drip,lift};
    }else if(elapsed>=6.8)stage.props.resetCup();
    return;
  }
  if(a.reach==="both"){
    // Hands hover safely on the near side of the flame, with occasional rubbing.
    const wave=Math.sin((studioActive&&studioPreview?studioPreview.time:now-a.reachStart)*2.5)*.035;
    const near=new THREE.Vector3(walk.x-point.x,0,walk.z-point.z).normalize();
    const warm=point.clone().addScaledVector(near,.38);warm.y+=.03;
    const lateral=new THREE.Vector3(near.z,0,-near.x);
    reachHand("Left",warm.clone().addScaledVector(lateral,-.10+wave),weight);
    reachHand("Right",warm.clone().addScaledVector(lateral,.10-wave),weight);
  }else reachHand("Right",point,weight);
}
function showProjectionControl(){
  document.body.classList.add("controls-visible");clearTimeout(controlsTimer);
  controlsTimer=setTimeout(()=>{if($("spirits").open&&projection)showProjectionControl();else document.body.classList.remove("controls-visible");},2300);
}
function setProjection(on, full=false){
  if(possession||on && (state==="talking"||state==="thinking"||wandering||linesQueued))return false;
  projection=!!on;setCloudAllowed(!projection);stage.setProjection(projection);
  document.body.classList.toggle("projection",projection);
  projectionBtn.textContent=projection?"Exit projection (Esc)":"Projection mode";
  projectionBtn.hidden=false;audioBtn.hidden=!projection;
  if(projection){
    ears?.set(false);if(sitting)standUp();
    resetToHome();director.reset(performance.now()/1000);schedulePossession();
    ui.gate.classList.add("gone");showProjectionControl();
    if(full && document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});
  }else{
    stopRecording();stopWorldActivity(true);walk.x=walk.z=walk.target=walk.zTarget=0;walk.yaw=walk.yawTarget=0;soundWanted=false;audioBtn.textContent="Enable sound";
    if(!awake){ui.gate.classList.remove("gone");ui.ready.hidden=false;}
    if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});
  }
  refreshSignatureControls();
  return true;
}
async function enableProjectionSound(){
  try{await unlockAudio();if(!projection)return;soundWanted=recordingReady();audioBtn.textContent=soundWanted?"Mute sound":"Enable sound";}
  catch(e){console.warn("Sound is locked",e);}
}
projectionBtn.addEventListener("click",()=>{if(setProjection(!projection,true)&&projection)enableProjectionSound();});
audioBtn.addEventListener("click",()=>{
  if(soundWanted){soundWanted=false;setFireAmbience(false);stopRecording();hideCaption(0);if(possession)window.speechSynthesis?.cancel();audioBtn.textContent="Enable sound";}
  else enableProjectionSound();
});
window.addEventListener("pointermove",()=>{if(projection)showProjectionControl();});
window.addEventListener("keydown",e=>{if(projection && !studioActive && e.key==="Escape")setProjection(false);});
stage.renderer.domElement.addEventListener("pointerdown",e=>{
  if(!projection||studioActive)return;
  showProjectionControl();
  const kind=stage.hitProp(e);
  if(kind==="trunk")requestPossession("random");else if(kind)director.request(kind);
});
window.bobProjection={
  trigger(kind){if(projection&&(!SIGNATURE_ROUTINES[kind]||signatureAllowed(kind,currentSpirit,names=>!!characterProps?.available(names))))director.request(kind);},
  summon:requestPossession,
  snapshot(){return {signatureProps:characterProps?.visible()??[],signatureAvailable:Object.keys(SIGNATURE_ROUTINES).filter(k=>signatureAllowed(k,currentSpirit,names=>!!characterProps?.available(names))),active:projection,activity:activity?.kind||null,phase:activity?.phase||null,state,spirit:currentSpirit,costume:wardrobe?.active??"bob",fittedWardrobe:wardrobe?.fitted??false,possession:possession?.phase??null,offstage:possession?stage.isOffstage(walk.x,walk.z,possession.side):false,x:walk.x,z:walk.z,yaw:walk.yaw,nav:activity?.nav??null,gait:current?.getEffectiveTimeScale()??0,routeBlocked:walk.blocked,props:stage.props?.states(),rig:modernRig?"blender":"legacy",jaw:jawOpening,ghostLighting:{...stage.ghostLighting(),rim:model?.userData.rim.uRim.value},sound:soundWanted,fireVolume:fireAmbienceVolume(),dialogue:activity?.lineSpeaking?activity.line:null,story:activity?.story||null,clip:base,hipsY:cachedJoint("Hips")?.getWorldPosition(new THREE.Vector3()).y??null,headY:head?.getWorldPosition(new THREE.Vector3()).y??null};}
};

// ---------- animation studio ----------
const studioBtn=$("studio-toggle");
let beforeStudioProjection=false,previewClip=null;
function validateWorld(){
  const h=interactionPoint("home"),boxes=stage.props?.obstacles()??[];
  if(boxes.some(b=>inside([h.x,h.z],b)))return "Home is inside a prop. Move the home marker to open ground.";
  const overlap=stage.props?.conflicts()?.[0];if(overlap)return "Props overlap: "+overlap.join(" / ")+". Move them apart.";
  for(const k of ["fire","coffee","lantern"]){
    if(!stage.props?.available(k))continue;
    if(!worldPath(k,[h.x,h.z]))return k==="coffee"?"The front of the rocking chair is blocked. Move the chair or coffee crate to leave a clear approach.":"No clear route to "+k+". Move its marker or nearby furniture.";
  }
  return null;
}
function setStudioData(data){studioData=data;stage.props?.applyLayout(data.layout);}
function sampleStudio(kind,time){
  if(!studioActive||!model)return;
  const rule=EVENT_RULES[kind];
  let clip=kind==="coffee"&&clips.has("Chair Sitting")?"Chair Sitting":kind==="idle"&&clips.has("Camp Idle")?"Camp Idle":rule?.clip??rule?.gesture??IDLE;
  let clipTime=time+(rule?.seated?1.5:0),napPhase="nap";
  if(kind==="nap"&&clips.has("Nap Lower")){
    if(time<NAP_LOWER_SECONDS){clip="Nap Lower";clipTime=time;napPhase="lie-down";}
    else if(time>=ROUTINES.nap-NAP_RISE_SECONDS){clip="Nap Rise";clipTime=time-(ROUTINES.nap-NAP_RISE_SECONDS);napPhase="waking";}
    else clipTime=time-NAP_LOWER_SECONDS;
  }
  if(previewClip!==clip){
    mixer.stopAllAction();current=null;setBase(clip,0);previewClip=clip;
  }
  // Deterministic clip phase, matching the start of inspection after a 1.5 s sit.
  if(current){const d=current.getClip().duration;current.time=clip==="Nap Lower"||clip==="Nap Rise"?Math.min(d-.00001,clipTime):clipTime%d;mixer.update(0);}
  const nav=kind==="nap"?worldPath("nap"):null;
  const mark=nav?{x:nav.end[0],z:nav.end[1],yaw:0}:interactionPoint(rule?.stand?kind:"home");
  walk.x=mark.x;walk.z=mark.z;walk.yaw=walk.yawTarget=pointYaw(rule?.stand?kind:"home",mark);syncModelTransform();
  const now=performance.now()/1000;
  activity=kind==="idle"?null:{...rule,kind,phase:kind==="nap"?napPhase:rule?.stand?"inspect":kind==="story"?"story":"react",started:now-time,reachStart:now-time,until:now+Math.max(.01,ROUTINES[kind]-time)};
  if(kind!=="coffee")stage.props?.resetCup();
}
function openStudio(){
  if(studioActive||possession||!modernRig||!stage.props)return;
  beforeStudioProjection=projection;
  if(!projection&&!setProjection(true,false))return;
  if(state==="talking"||state==="thinking"||wandering||linesQueued)return;
  stopWorldActivity(true);stopRecording();soundWanted=false;audioBtn.textContent="Enable sound";
  studioActive=true;previewClip=null;walk.active=false;walk.route=[];studioPreview=null;poseDraft=null;
  document.body.classList.add("studio-open");
  if(!studio)studio=createStudio({
    hasJoint:name=>!!cachedJoint(name),data:()=>studioData,
    layout:()=>stage.props.layout(),mark:interactionPoint,obstacles:()=>stage.props.obstacles(),path:k=>worldPath(k),
    validate:validateWorld,
    apply:setStudioData,
    preview(kind,time,draft,view,mapMode){
      studioPreview={kind,time,view,mapMode};poseDraft=draft;
    },
    close(){
      activity=null;studioActive=false;studioPreview=null;poseDraft=null;previewClip=null;stage.props.resetCup();stage.setStudio(null);
      document.body.classList.remove("studio-open");mixer.stopAllAction();current=null;setBase(IDLE,0);setState("idle");resetToHome();syncModelTransform();
      director.reset(performance.now()/1000);
      if(!beforeStudioProjection)setProjection(false);else showProjectionControl();
    }
  });
  studio.open();
}
studioBtn.addEventListener("click",openStudio);
window.bobStudio={
  open:openStudio,
  snapshot(){return {active:studioActive,preview:studioPreview,data:structuredClone(studioData),position:[walk.x,walk.z],route:walk.route.map(p=>[...p]),obstacles:stage.props?.obstacles(),validation:validateWorld(),angles:studioPreview?currentPose(performance.now()/1000):null};}
};

// ---------- arm fix ----------
// This skeleton's wide pelvis and long arms make Mixamo's poses sink the hands
// into his hips. After each animation frame, swing both upper arms outward
// around his forward axis. ?arms=N overrides the angle in degrees.
const Q = new URLSearchParams(location.search);
const ARM_DEG = Number(Q.get("arms")) || 0;
let armL = null, armR = null;
const _pq = new THREE.Quaternion(), _rq = new THREE.Quaternion(), _fwd = new THREE.Vector3();
function spreadArms() {
  if (!ARM_DEG) return;
  if (!armL) model.traverse((o) => {
    if (/LeftArm$/.test(o.name)) armL = o;
    if (/RightArm$/.test(o.name)) armR = o;
  });
  _fwd.set(0, 0, 1).applyQuaternion(model.quaternion);
  for (const [bone, sign] of [[armL, 1], [armR, -1]]) {
    if (!bone?.parent) continue;
    bone.parent.getWorldQuaternion(_pq);
    _rq.setFromAxisAngle(_fwd, sign * THREE.MathUtils.degToRad(ARM_DEG));
    // world-space rotation expressed in the bone's parent space
    bone.quaternion.premultiply(_pq.clone().invert().multiply(_rq).multiply(_pq));
  }
}

// ---------- stage possessions ----------
// The wardrobe swap may happen only after the entire character envelope
// leaves the camera frustum. Routes include the trunk and existing furniture.
function schedulePossession(){nextPossession=performance.now()+(demo?12000:180000*(.7+Math.random()*.7));}
const spiritNote=msg=>{$("spirit-note").textContent=msg;};
$("spirit-auto").checked=autoSpirit;
$("spirit-auto").addEventListener("change",e=>{autoSpirit=e.target.checked;try{localStorage.setItem("bob-auto-spirit",autoSpirit?"on":"off");}catch{}schedulePossession();});
$("spirit-summon").addEventListener("click",()=>requestPossession($("spirit-select").value));
function refreshSignatureControls(){
  const select=$("signature-select"),available=Object.entries(SIGNATURE_ROUTINES).filter(([k])=>modernRig&&signatureAllowed(k,currentSpirit,names=>!!characterProps?.available(names)));
  const remembered=select.value;select.replaceChildren();
  for(const [key,r] of available){const option=document.createElement("option");option.value=key;option.textContent=r.label;select.append(option);}
  if(available.some(([key])=>key===remembered))select.value=remembered;
  $("signature-controls").hidden=!available.length||!projection;
}
$("signature-play").addEventListener("click",()=>{
  if(!projection||possession)return;
  const kind=$("signature-select").value;
  if(!signatureAllowed(kind,currentSpirit,names=>!!characterProps?.available(names)))return;
  director.request(kind);spiritNote("Routine queued for the next idle moment.");
});

$("spirits").addEventListener("toggle",()=>{if(projection)showProjectionControl();});
function requestPossession(id="random"){
  if(!wardrobe||!stage.props||studioActive)return false;
  if(id==="random")id=chooseSpirit(currentSpirit);
  if(!validSpirit(id)||id===currentSpirit||possession)return false;
  pendingSpirit=id;spiritNote("Preparing "+SPIRITS[id].short+"…");$("spirits").open=false;
  return true;
}
function startPossession(id){
  if(!validSpirit(id)||id===currentSpirit||activity||wandering||!wardrobe)return false;
  const trunk=stage.props.layout().trunk,boxes=stage.props.obstacles(),yaw=THREE.MathUtils.degToRad(trunk.yaw);
  const front=[Math.sin(yaw),Math.cos(yaw)],trunkBox=boxes.find(b=>b.id==="trunk");
  let distance=.60;
  let entry=[trunk.x+front[0]*distance,trunk.z+front[1]*distance];
  // For rotated trunks, clear the conservative navigation box without stepping
  // through the lid. Keep the stance as close to the front edge as safe.
  while(trunkBox&&inside(entry,trunkBox)&&distance<1.2){distance+=.035;entry=[trunk.x+front[0]*distance,trunk.z+front[1]*distance];}
  const approach=planRoute([walk.x,walk.z],entry,boxes);
  if(!approach){spiritNote("The trunk approach is blocked. Move it in Animation Studio.");return false;}
  const homePoint=pointArray(interactionPoint("home"));
  // Confirm there is unobstructed access back home before committing.
  if(!planRoute(entry,homePoint,boxes)){spiritNote("No clear return path.");return false;}
  possession={target:id,phase:"shudder",started:performance.now()/1000,elapsed:0,approach,entry,side:trunk.x>=0?1:-1,homePoint,boxes};
  setState("possession");setBase("Annoyed Head Shake",.35);stage.setWardrobeScene(trunk.x);
  ears?.pause(true);$("spirit-summon").disabled=true;projectionBtn.disabled=true;studioBtn.disabled=true;ui.text.disabled=true;ui.send.disabled=true;ui.mic.disabled=true;
  $("spirits").open=false;spiritNote("Changing clothes…");
  return true;
}
function finishPossession(ok=true){
  stage.props?.openTrunk(false);stage.setWardrobeScene(null);
  possession=null;walk.route=[];walk.active=false;walk.target=walk.x;walk.zTarget=walk.z;
  setState("idle");setBase(IDLE,.45);lastInteraction=performance.now();schedulePossession();director.defer(performance.now()/1000);
  $("spirit-summon").disabled=false;projectionBtn.disabled=false;studioBtn.disabled=false;ui.text.disabled=false;ui.send.disabled=false;ui.mic.disabled=!ears;
  ears?.pause(false);spiritNote(ok?"":"The costume route is blocked.");
}
function phase(q,name){q.phase=name;q.elapsed=0;}
function routeExit(q){
  const point=stage.exitPoint(q.entry[1],q.side);
  if(!point)return false;
  const path=planRoute([walk.x,walk.z],point,q.boxes),back=planRoute(point,q.homePoint,q.boxes);
  if(!path||!back)return false;
  q.exit=point;q.returnPath=back;beginRoute(path);phase(q,"exit");return true;
}
function tickPossession(now,dt){
  if(!possession)return;
  const q=possession;if(walk.blocked){walk.blocked=false;finishPossession(false);return;}q.elapsed+=dt;
  if(q.phase==="shudder"&&q.elapsed>1.25){beginRoute(q.approach);phase(q,"to-trunk");}
  else if(q.phase==="to-trunk"&&!walk.active){
    facePoint(stage.props.trunkContents());setBase(IDLE,.3);phase(q,"face-trunk");
  }else if(q.phase==="face-trunk"&&turned()){
    phase(q,"rummage");
  }else if(q.phase==="rummage"){
    if(q.elapsed>.55&&q.elapsed<2.9)stage.props.openTrunk(true);
    if(q.elapsed>=2.9)stage.props.openTrunk(false);
    if(q.elapsed>=3.5&&!routeExit(q))finishPossession(false);
  }else if(q.phase==="exit"&&!walk.active){
    // Never hide or swap the outfit while any part of Bob is in view, even if
    // the phone rotates during the walk. Walk farther if framing changed.
    if(!stage.isOffstage(walk.x,walk.z,q.side)){if(!routeExit(q))finishPossession(false);return;}
    setBase(IDLE,.45);phase(q,"changing");
  }else if(q.phase==="changing"){
    if(!stage.isOffstage(walk.x,walk.z,q.side)){if(!routeExit(q))finishPossession(false);return;}
    if(q.elapsed>=1.65){
      wardrobe.set(q.target);currentSpirit=q.target;refreshSignatureControls();director.reset(performance.now()/1000);clearVoiceHistory();
      $("spirit-active").textContent=SPIRITS[currentSpirit].short;
      beginRoute(q.returnPath);phase(q,"return");
    }
  }else if(q.phase==="return"&&!walk.active){
    faceYaw(pointYaw("home",interactionPoint("home")));setBase(IDLE,.4);phase(q,"entrance");
  }else if(q.phase==="entrance"&&turned()){
    phase(q,"arrival");setBase(IDLE,.4);gesture(SPIRITS[currentSpirit].gesture);
    if((projection&&soundWanted)||(!projection&&awake)){
      say(pickArrival(currentSpirit),{cloud:false}).finally(()=>{if(possession===q)finishPossession();});
    }else if(!projection)caption(SPIRITS[currentSpirit].name+" has arrived.");
  }else if(q.phase==="arrival"&&!((projection&&soundWanted)||(!projection&&awake))&&q.elapsed>=2){
    finishPossession();
  }
}
function applyTrunkReach(now){
  const q=possession;if(q?.phase!=="rummage")return;
  const u=q.elapsed,weight=THREE.MathUtils.clamp(Math.min(u*2,(3.5-u)*2),0,1)*.85;
  // Bend from the waist over the open trunk; keep feet planted and restore
  // the additive rotations before the next mixer update.
  const lean=THREE.MathUtils.clamp(Math.min(u*2,(3.5-u)*2),0,1);
  const axis=new THREE.Vector3(1,0,0).applyQuaternion(model.quaternion);
  for(const [joint,angle] of [["Spine",.48],["Spine1",.34],["Spine2",.12]]){
    const bone=cachedJoint(joint);if(!bone?.parent)continue;
    overlay.set(bone,bone.quaternion.clone());
    const localAxis=axis.clone().applyQuaternion(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(localAxis,angle*lean));
    model.updateMatrixWorld(true);
  }
  const target=u<.85||u>2.85?stage.props.trunkHandle():stage.props.trunkContents();
  target.y+=u<.85?.10:.07+Math.sin(now*5)*.04;
  reachHand("Right",target,weight);
  if(u>.85&&u<2.85){const other=target.clone().add(new THREE.Vector3(-.15,.02,.03));reachHand("Left",other,weight*.8);}
}

// ---------- frame loop ----------
const look = new THREE.Euler();
const lookQ = new THREE.Quaternion();
let yaw = 0, pitch = 0;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  const energy = studioActive?0:voiceLevel();
  clearReach();
  const now=performance.now()/1000;
  if(studioActive&&studioPreview){
    studio?.tick(performance.now());sampleStudio(studioPreview.kind,studioPreview.time);
    const v=studioPreview.view,portrait=innerWidth<=700,focus=studioPreview.mapMode?{x:-.25,z:-.7}:{x:walk.x,z:walk.z};
    const zoom=(studioPreview.mapMode?Math.max(6,v.zoom):v.zoom)*(portrait?Math.max(1.2,.72/stage.camera.aspect):1);
    stage.setStudio({...v,x:focus.x,z:focus.z,zoom,offset:portrait?0:zoom*.16,vertical:portrait?-zoom*.19:0});
  }else{
    mixer?.update(dt);updateWalk(dt);tickPossession(now,dt);tickWorldActivity(now,dt);syncModelTransform();
  }
  pendingCup=null;
  const signature=projection&&!studioActive&&activity?.owner&&activity.phase==="react"?sampleSignature(activity.kind,(now-activity.started)/activity.hold):null;
  const chairWeight=activity?.kind!=="coffee"?0:activity.phase==="inspect"?1:
    activity.phase==="sit-down"?THREE.MathUtils.smoothstep(activity.transitionElapsed,0,activity.transitionDuration):
    activity.phase==="stand-up"?1-THREE.MathUtils.smoothstep(activity.transitionElapsed,0,activity.transitionDuration):0;
  chairClothing?.update(chairWeight);

  if (head && state !== "asleep" && state !== "wandering" && !["lie-down","nap","waking"].includes(activity?.phase)) {
    // follow the visitor with his eyes(ockets); nod along when he talks
    const talking = state === "talking";
    let ty = talking || projection ? 0 : stage.pointer.x * 0.45;
    let tp = (talking || projection ? 0 : stage.pointer.y * 0.2) + Math.sin(t * 9) * energy * 0.12;
    if(activity?.target && ["inspect","react"].includes(activity.phase)){
      const p=stage.props?.target(activity.target);
      if(p){const d=p.sub(head.getWorldPosition(new THREE.Vector3()));
        ty=THREE.MathUtils.clamp(Math.atan2(Math.sin(Math.atan2(d.x,d.z)-walk.yaw),Math.cos(Math.atan2(d.x,d.z)-walk.yaw)),-.65,.65);
        tp=THREE.MathUtils.clamp(-Math.atan2(d.y,Math.hypot(d.x,d.z)),-.48,.48);
      }
    }
    if(possession?.phase==="rummage"){ty=0;tp=.28;}
    if(signature){tp=signature.look[0];ty=signature.look[1];}
    // Look up while the mug reaches his mouth instead of staring at the crate.
    if(activity?.kind==="coffee"&&activity.phase==="inspect"){
      const sip=coffeeSip(studioActive?studioPreview.time:now-activity.reachStart);
      tp=tp*(1-sip)-.38*sip;ty*=1-sip;
    }
    yaw += (ty - yaw) * (studioActive?1:Math.min(1, dt * 3));
    pitch += (tp - pitch) * (studioActive?1:Math.min(1, dt * 6));
    look.set(pitch, yaw, Math.sin(t * 4.3) * energy * 0.06);
    overlay.set(head,head.quaternion.clone());head.quaternion.multiply(lookQ.setFromEuler(look));
  }
  if (model && state !== "asleep") spreadArms();
  if(model&&wardrobe?.fitted&&currentSpirit!=="bob"&&!studioActive&&
     !["Sitting","Sleeping"].includes(base)&&
     (!activity||walk.active)&&(!possession||walk.active)){
    clearHangingSleeves(model,currentSpirit,bone=>{if(!overlay.has(bone))overlay.set(bone,bone.quaternion.clone());});
  }
  const pose=model?currentPose(now):{};
  if(model)applyPose(pose,true);
  applyWorldReach(now);
  applyTrunkReach(now);
  if(jaw&&jawClosed){
    const speaking=state==="talking"||recordingSpeaking();
    const target=speaking?Math.min(1,Math.max(0,(energy-.025)*1.55)):0;
    jawOpening+=(target-jawOpening)*Math.min(1,dt*(target>jawOpening?19:12));
    jaw.quaternion.copy(jawClosed).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),jawOpening*.47));
  }
  if(model){
    applyPose(pose,false);
    if(signature){for(const a of signature.arms)reachHand(a.side,model.localToWorld(new THREE.Vector3(...a.target)),signature.weight);characterProps?.apply(model,signature,cachedJoint);}
    else characterProps?.hide();
    if(wardrobe?.fitted&&base==="Sitting"&&!studioActive){
      const protectedSides=activity?.phase==="inspect"?(activity.kind==="fire"?["Left","Right"]:activity.kind==="coffee"?["Right"]:[]):[];
      clearSeatedSleeves(model,currentSpirit,protectedSides,bone=>{if(!poseOverlay.has(bone))poseOverlay.set(bone,bone.quaternion.clone());});
    }
    fingers?.update(fingerTargets({kind:activity?.kind,phase:activity?.phase,holdingCup:!!pendingCup,holdingSignature:signature?.weight>.2?signature.props.map(p=>p.side):null,rummaging:possession?.phase==="rummage",talking:state==="talking"||recordingSpeaking(),time:studioActive?studioPreview?.time:t}),dt,bone=>{if(!poseOverlay.has(bone))poseOverlay.set(bone,bone.quaternion.clone());},studioActive);
    updateCupAfterPose();
  }
  // Sound follows Bob's distance from his fire, independent of speech/jaw.
  if(projection&&soundWanted&&!studioActive){
    const f=stage.props?.fireAudioAt(walk.x,walk.z);
    setFireAmbience(!!f,f?.distance,f?.heat);
  }else setFireAmbience(false);
  // Voice energy animates the jaw and head only. No speech-driven lighting.
  stage.props?.setActor(walk.x,walk.z,state==="asleep"||["lie-down","nap","waking"].includes(activity?.phase));
  stage.update(dt, t);
}

// ---------- UI ----------
ui.wake.addEventListener("click", async () => {
  try { await unlockAudio(); } catch (e) { console.warn("Audio unlock failed", e); }
  awake = true;schedulePossession();
  ui.gate.classList.add("gone");
  document.body.classList.add("awake");
  lastInteraction = performance.now();

  ears = createEars({
    onHeard: (txt,{explicit=false}={}) => { if (!possession && state !== "talking" && state !== "thinking" && !linesQueued) hear(txt,false,explicit); },
    onState: (on, why) => {
      ui.mic.classList.toggle("on", on);
      if (why === "blocked") ui.mic.title = "Mic is blocked. Allow it in your browser settings.";
      else if(ears?.oneShot)ui.mic.title=on?"Listening — tap to cancel":"Tap to talk to Bob";
      if (state === "idle") setState("idle");
    },
  });
  // On Apple mobile devices, wake-up and every reply stay in playback mode.
  // Other browsers retain the hands-free wake-word mic after the intro.
  if (ears?.oneShot) ui.mic.title="Tap to talk to Bob";
  if (!ears) { ui.mic.disabled = true; ui.mic.title = "This browser can't listen. Type to Bob instead."; }

  if (state === "idle") {
    gesture("Waving");
    if(currentSpirit==="bob")await sayOriginal(pickVoice("name"));else await say(pickArrival(currentSpirit));
  }
  if(ears&&!ears.oneShot&&!projection)ears.set(true);
});

ui.mic.addEventListener("click", () => {
  if(!ears||projection||possession)return;
  if(ears.on)ears.set(false);
  else if(state!=="talking"&&state!=="thinking"&&!linesQueued)ears.set(true);
});

ui.form.addEventListener("submit", (e) => {
  e.preventDefault();
  const v = ui.text.value;
  ui.text.value = "";
  if (possession||state === "thinking" || state === "talking" || linesQueued) return;
  hear(v, true);
});

// ---------- boot ----------
function fail(err) {
  console.error("Boot failed:", err);
  const msg = String(err?.message || err);
  const net = /fetch|network|load|cors/i.test(msg);
  ui.loading.hidden = true;
  ui.ready.hidden = true;
  ui.error.hidden = false;
  ui.errText.textContent = net
    ? `Couldn't download Bob's 3D model.\n${url(RIG)}\n\nThe file host may be down, or it's blocking this site (CORS).\n\nDetails: ${msg}`
    : msg;
}

async function boot() {
  try {
    frame();
    ui.loadMsg.textContent = "Diggin' him up…";
    const camp=stage.props?loadCampsite().then(pack=>stage.props.installCampsite(pack)).catch(e=>{console.warn("Campsite asset pack unavailable; using built-in props",e);return false;}):Promise.resolve(false);
    const extras=stage.props?.installExtras();
    const signatures=stage.props?loadExtra("characterProps").then(gltf=>{characterProps=createCharacterProps(stage.scene,gltf);}).catch(e=>console.warn("Signature props unavailable",e)):Promise.resolve();
    await loadRig();
    await camp;
    await extras;
    await signatures;
    refreshSignatureControls();
    stage.props?.applyLayout(studioData.layout);
    // Preserve pre-wardrobe custom layouts: if their existing home marker
    // happens to occupy the new default trunk, shift only the new prop.
    if(stage.props&&!studioData.layout.trunk){
      const house=pointArray(interactionPoint("home"));
      const conflict=stage.props.obstacles().find(b=>b.id==="trunk"&&inside(house,b));
      if(conflict){const tr=stage.props.layout().trunk;stage.props.applyLayout({...studioData.layout,trunk:{...tr,x:tr.x+(tr.x>=house[0]?1.5:-1.5)}});}
    }
    const issue=validateWorld();
    if(issue){
      if(issue.startsWith("Home is inside")){console.warn("Saved home is blocked; using default map for safety.");studioData={...studioData,marks:{},layout:{}};stage.props?.applyLayout({});}
      else console.warn(issue+" The blocked routine will be skipped until the map is corrected.");
    }
    window.bobBooted = true;
    setState("idle");
    ui.loading.hidden = true;
    ui.ready.hidden = false;
    projectionBtn.hidden=false;studioBtn.hidden=!modernRig||!stage.props;
    $("spirits").hidden=!wardrobe||!stage.props;schedulePossession();
    loadRest();
    const params=new URLSearchParams(location.search);
    if(params.has("projection")){setProjection(true,false);const requested=params.get("activity");if(Object.hasOwn(EVENT_RULES,requested))director.request(requested);}
    if(params.has("studio"))openStudio();
    if(validSpirit(params.get("spirit"))&&params.get("spirit")!=="bob"&&projection)requestPossession(params.get("spirit"));
  } catch (e) {
    fail(e);
  }
}

// ?debug in the URL shows what the animation system is doing (screenshot-friendly).
if (/[?&]debug/.test(location.search)) {
  const box = document.createElement("pre");
  box.style.cssText = "position:fixed;left:8px;top:90px;z-index:20;max-width:92vw;max-height:55vh;overflow:auto;margin:0;padding:8px 10px;font:11px/1.35 ui-monospace,monospace;color:#9dffd8;background:rgba(0,0,0,.75);border-radius:8px;pointer-events:none;white-space:pre-wrap";
  document.body.append(box);
  setInterval(() => {
    const acts = mixer ? mixer._actions.filter((a) => a.isRunning() || a.getEffectiveWeight() > 0.001)
      .map((a) => `${a.getClip().name.slice(0, 22)} w=${a.getEffectiveWeight().toFixed(2)} t=${a.time.toFixed(1)}/${a.getClip().duration.toFixed(1)}${a.paused ? " paused" : ""}`) : [];
    box.textContent = [
      `state=${state} base=${base} awake=${awake}`,
      `clips: ${[...clips.keys()].join(", ")}`,
      `loading: ${[...loading].join(", ") || "-"}`,
      `head bone: ${head?.name || "none"}  ${sizeInfo}  ${rigInfo}  normals fixed: ${fixedNormals}  hipsFix ${hipsFix?.toFixed(2)}`,
      `actions:`, ...acts,
      `materials:`, ...matReport.slice(0, 12),
    ].join("\n");
  }, 500);
}

// ?sit sits him on the bale as soon as the pose has loaded.
if (!Q.has("projection") && /[?&]sit/.test(location.search)) {
  const go = setInterval(() => { if (clips.has("Sitting") && state === "idle") { clearInterval(go); setTimeout(() => sit(600000), 2000); } }, 500);
}
// ?wander sends him for a stroll as soon as his Walking move has loaded.
if (!Q.has("projection") && /[?&]wander/.test(location.search)) {
  const go = setInterval(() => { if (clips.has("Walking") && state === "idle") { clearInterval(go); setTimeout(wander, 2500); } }, 500);
}

window.bob = { wander, play, gesture, say, clips, get state() { return state; } }; // console tinkering
boot();

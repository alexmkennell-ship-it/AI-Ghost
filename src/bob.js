// Bob the Bone Cowboy — v12 "Campfire" rebuild.
import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { createStage } from "./scene.js";
import { unlockAudio, voiceLevel, ask, speak, createEars } from "./voice.js";

// Models live in the repo (./models), so they load from the same site as the page.
const FBX_BASE = new URL("../models/", import.meta.url).href;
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
let model, mixer, head, current = null, base = RIG;
let state = "loading"; // loading | idle | thinking | talking | asleep
let awake = false; // user has pressed "Wake Bob" (sound unlocked)
let ears = null;
let lastInteraction = performance.now();
let lastSkit = 0, lastShift = 0, lastStory = 0;
let linesQueued = 0;

const STATUS = { wandering: "Wanderin'", loading: "Loadin'", idle: "Restin'", listening: "Listenin'", thinking: "Thinkin'", talking: "Talkin'", asleep: "Sleepin'" };
function setState(s) {
  state = s;
  const shown = s === "idle" && ears?.on ? "listening" : s;
  ui.status.dataset.s = shown;
  ui.statusText.textContent = STATUS[shown];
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

  const rim = { uRim: { value: 0.2 }, uRimColor: { value: stage.GHOST.clone() } };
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
  if (!/[?&]nohat/.test(location.search)) { outfit(); dressUp(); }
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

// ---------- outfit: jeans, boots, belt + holster, leather vest ----------
// Rigid pieces built in his bind-pose ("raw") coordinates, measured from the
// FBX skeleton, then pinned to the bone each one should ride on.
function outfit() {
  const B = {};
  model.traverse((o) => {
    if (!o.isBone) return;
    const k = o.name.replace(/^mixamorig:?/, "");
    if (!B[k]) B[k] = o; // first match is the real joint, not a loader copy
  });
  if (!B.Hips || !B.LeftUpLeg || !B.RightUpLeg) return;
  model.updateMatrixWorld(true);
  const R = (x, y, z) => new THREE.Vector3(x, y, z);
  const qm = new THREE.Quaternion(), qb = new THREE.Quaternion();
  // put obj (built in raw model space, at rawPos/rawQuat) onto bone
  const pin = (bone, obj, rawPos, rawQuat = new THREE.Quaternion()) => {
    if (!bone) return;
    obj.position.copy(bone.worldToLocal(model.localToWorld(rawPos.clone())));
    bone.getWorldQuaternion(qb);
    model.getWorldQuaternion(qm);
    obj.quaternion.copy(qb.invert().multiply(qm).multiply(rawQuat));
    obj.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    bone.add(obj);
  };
  const tube = (a, b, r0, r1, mat, seg = 16) => {
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, seg, 1, false), mat);
    const q = new THREE.Quaternion().setFromUnitVectors(R(0, 1, 0), b.clone().sub(a).normalize());
    return { mesh: m, pos: a.clone().add(b).multiplyScalar(0.5), q };
  };

  const denim = new THREE.MeshStandardMaterial({ color: 0x34507a, roughness: 0.92 });
  const boot = new THREE.MeshStandardMaterial({ color: 0x3d2516, roughness: 0.75 });
  const vestLeather = new THREE.MeshStandardMaterial({ color: 0x6a4226, roughness: 0.8, side: THREE.DoubleSide });
  const belt = new THREE.MeshStandardMaterial({ color: 0x24160d, roughness: 0.7 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.5, roughness: 0.35, emissive: 0x2a1600 });
  const holsterLeather = new THREE.MeshStandardMaterial({ color: 0x4a2c17, roughness: 0.75 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.6 });

  // bind-pose joint positions (raw units; his right side is -x)
  for (const side of [1, -1]) {
    const L = side > 0 ? "Left" : "Right";
    const up = R(0.67 * side, -3.21, 0.08), knee = R(0.56 * side, -5.69, 0.02), ankle = R(0.48 * side, -7.77, -0.14);
    // jeans: thigh + shin (shin stops where the boot starts)
    let t = tube(up.clone().add(R(0, 0.15, 0)), knee.clone().add(R(0, -0.08, 0)), 0.44, 0.33, denim);
    pin(B[L + "UpLeg"], t.mesh, t.pos, t.q);
    const bootTop = knee.clone().lerp(ankle, 0.62);
    t = tube(knee.clone().add(R(0, 0.1, 0)), bootTop.clone().add(R(0, -0.05, 0)), 0.33, 0.31, denim);
    pin(B[L + "Leg"], t.mesh, t.pos, t.q);
    // boot shaft (rides the shin) with a darker cuff
    t = tube(bootTop, ankle.clone().add(R(0, -0.15, 0)), 0.34, 0.31, boot);
    pin(B[L + "Leg"], t.mesh, t.pos, t.q);
    // boot foot (rides the foot): sole box + rounded toe + heel
    const foot = new THREE.Group();
    const vamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 1.0), boot);
    vamp.position.set(0, 0.04, 0.05);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), boot);
    toe.scale.set(0.95, 0.62, 1.15);
    toe.position.set(0, -0.02, 0.6);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 1.45), belt);
    sole.position.set(0, -0.14, 0.2);
    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.3), belt);
    heel.position.set(0, -0.2, -0.38);
    foot.add(vamp, toe, sole, heel);
    pin(B[L + "Foot"], foot, R(0.46 * side, -7.96, 0.18));
  }

  // jeans seat + belt + buckle (ride the hips)
  const hipsWear = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.8, 1.45, 24, 1, false), denim);
  seat.scale.z = 0.66;
  seat.position.y = -0.22; // reaches down past the pelvis so no bone shows at the crotch
  const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.89, 0.89, 0.16, 24, 1, true), belt);
  strap.scale.z = 0.64;
  strap.position.y = 0.42;
  strap.material = belt.clone();
  strap.material.side = THREE.DoubleSide;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.05), brass);
  buckle.position.set(0, 0.42, 0.89 * 0.64 + 0.02);
  hipsWear.add(seat, strap, buckle);
  // holster on his right hip (-x), hanging off the belt
  const holster = new THREE.Group();
  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.7, 0.16), holsterLeather);
  pouch.position.y = -0.3;
  const loop = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.2), holsterLeather);
  loop.position.y = 0.05;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.34, 0.12), grip);
  handle.position.set(0, 0.2, -0.04);
  handle.rotation.x = -0.35;
  holster.add(pouch, loop, handle);
  holster.position.set(-0.98, 0.25, 0.08);
  holster.rotation.z = 0.12;
  hipsWear.add(holster);
  pin(B.Hips, hipsWear, R(0, -3.03, 0.06));

  // leather vest around the ribcage, open down the front so the ribs show
  const open = 0.42; // half-angle of the front opening (radians)
  const vestGeo = new THREE.CylinderGeometry(0.8, 0.84, 1.3, 32, 1, true, open, Math.PI * 2 - open * 2);
  const vest = new THREE.Mesh(vestGeo, vestLeather);
  vest.scale.z = 0.68;
  pin(B.Spine2 || B.Spine1, vest, R(0, -1.62, 0.15));
}

// Cowboy hat + bandana, built in code and pinned to his bones so they move with him.
function dressUp() {
  let top = null, neck = null;
  model.traverse((o) => {
    if (/HeadTop_End$/.test(o.name)) top = o;
    if (/Neck$/.test(o.name)) neck = o;
  });
  if (!head || !top) return;
  const d = top.position.length(); // skull height, in the rig's own units
  const up = top.position.clone().normalize();

  const felt = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.9 });
  const band = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.7 });
  const hat = new THREE.Group();
  // crown: lathe profile with a slight pinch at the top
  const crown = new THREE.LatheGeometry([
    new THREE.Vector2(0.001, 0.5), new THREE.Vector2(0.3, 0.52), new THREE.Vector2(0.44, 0.46),
    new THREE.Vector2(0.5, 0.3), new THREE.Vector2(0.52, 0.0),
  ].map((v) => v.multiplyScalar(d)), 40);
  hat.add(new THREE.Mesh(crown, felt));
  // brim: wide ring that curls up at the sides
  const brimGeo = new THREE.CylinderGeometry(1.05 * d, 1.05 * d, 0.035 * d, 64, 1, false);
  const pos = brimGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const side = Math.abs(x) / (1.05 * d);
    pos.setY(i, pos.getY(i) + Math.pow(side, 3) * 0.22 * d - Math.pow(Math.max(0, z / (1.05 * d)), 2) * 0.04 * d);
  }
  brimGeo.computeVertexNormals();
  hat.add(new THREE.Mesh(brimGeo, felt));
  const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.515 * d, 0.525 * d, 0.1 * d, 40, 1, true), band);
  ribbon.position.y = 0.06 * d;
  hat.add(ribbon);
  hat.position.copy(top.position).multiplyScalar(0.6);
  hat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
  hat.rotateX(-0.12); // tipped back a touch
  hat.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.material.side = THREE.DoubleSide; } });
  head.add(hat);

  // Sheriff's star pinned to the left side of his ribcage. The spot comes from
  // the ribcage's measured bind-pose bounds (front at z≈0.62 raw units).
  let spine2 = null;
  model.traverse((o) => { if (!spine2 && o.isBone && /Spine2$/.test(o.name)) spine2 = o; });
  if (spine2) {
    model.updateMatrixWorld(true);
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.055 : 0.13, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      i ? shape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9a63a, metalness: 0.85, roughness: 0.3, emissive: 0x3a2400, emissiveIntensity: 0.3 });
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 }), gold);
    for (let i = 0; i < 5; i++) { // little ball on each point
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), gold);
      ball.position.set(Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.02);
      star.add(ball);
    }
    const world = model.localToWorld(new THREE.Vector3(0.52, -1.3, 0.6));
    star.position.copy(spine2.worldToLocal(world));
    const q = new THREE.Quaternion();
    spine2.getWorldQuaternion(q);
    star.quaternion.copy(q.invert().multiply(model.quaternion));
    star.rotateZ(0.15);
    star.castShadow = true;
    spine2.add(star);
  }

  if (neck) {
    const red = new THREE.MeshStandardMaterial({ color: 0x9c2a22, roughness: 0.85, side: THREE.DoubleSide });
    const kerchief = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * d, 0.36 * d, 0.22 * d, 28, 1, true), red);
    kerchief.add(ring);
    const flap = new THREE.Mesh(new THREE.ConeGeometry(0.26 * d, 0.42 * d, 3, 1), red);
    flap.scale.z = 0.25;
    flap.rotation.x = Math.PI; // point down
    flap.position.set(0, -0.2 * d, 0.3 * d);
    kerchief.add(flap);
    kerchief.position.copy(head.position).multiplyScalar(0.55);
    neck.add(kerchief);
  }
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
const PREFETCH = ANIMS; // each move is well under 1 MB, so grab them all
const loading = new Set();
let fetchChain = Promise.resolve();
function ensure(name) {
  if (clips.has(name)) return true;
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
function loadRest() { PREFETCH.forEach(ensure); }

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
    const on = (e) => { if (e.action === a) { mixer.removeEventListener("finished", on); res(true); } };
    mixer.addEventListener("finished", on);
    setTimeout(() => res(false), (clip.duration + 2) * 1000);
  });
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
  b.textContent = "Bob";
  ui.line.append(b, document.createTextNode(text));
  ui.line.classList.add("show");
}
function hideCaption(delay = 2600) {
  clearTimeout(captionTimer);
  captionTimer = setTimeout(() => ui.line.classList.remove("show"), delay);
}

let gestureLoop = 0;
function say(text) {
  linesQueued++;
  return speak(text, () => {
    if (sitting) { sitting = false; walk.zTarget = 0; }
    setState("talking");
    ears?.pause(true);
    caption(text);
    const mood = moodFor(text);
    setBase("Talking", 0.4);
    if (mood) gesture(mood);
    clearInterval(gestureLoop);
    if (text.split(/\s+/).length > 14) {
      gestureLoop = setInterval(() => { if (state === "talking" && current === mixer.clipAction(clips.get(base))) gesture("Shrugging"); }, 4200);
    }
  }).then(() => {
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

// ---------- conversation ----------
async function hear(text, typed = false) {
  text = text.trim();
  if (!text) return;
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
    if (!typed && !/\bbob\b/.test(t)) return; // he only stirs for his name
    await wake();
    if (/^(hey|hi|wake up),? bob[.!?]*$/.test(t)) return;
  }
  if (/\b(go to sleep|take a nap|nap time|bed ?time|goodnight|good night)\b/.test(t)) return sleep();
  if (/^hey,? bob[.!?]*$/.test(t)) {
    gesture("Silly Dancing");
    return say("Yee-haw! You hollered, partner?");
  }

  setState("thinking");
  setBase("Breathing Idle");
  if (Math.random() < 0.4) gesture("Looking Around");
  const filler = setTimeout(() => say(FILLERS[(Math.random() * FILLERS.length) | 0]), 1400);
  let reply;
  try {
    reply = await ask(text);
  } catch (e) {
    console.warn("Chat failed:", e);
    reply = /quota|credit|billing/i.test(e.message)
      ? "Well, shoot. My line to the other side's plumb out o' credit. Somebody's gotta top up the OpenAI account 'fore I can jaw proper."
      : "Dang. Lost my line to the other side for a second there. Try me again?";
  }
  clearTimeout(filler);
  await say(reply);
}

async function sleep() {
  if (state === "asleep") return;
  await say("Reckon I'll catch me a bone nap…");
  setState("asleep");
  setBase("Sleeping Idle", 1.2);
  caption("Zzz…");
  hideCaption(4000);
}

async function wake() {
  setState("idle");
  await gesture("Waking");
  setBase(IDLE);
  await say("Huh? Oh! Mornin', partner.");
}

// ---------- wandering ----------
// Every so often when nobody's talking to him, Bob turns, strolls off the edge
// of the screen, stays gone a little while, and moseys back. Talking to him
// while he's gone calls him straight back.
const WALK_SPEED = 1.05; // m/s, matched to the in-place Walking clip's stride
const OFFSTAGE = 5; // far enough to clear any screen
const walk = { x: 0, target: 0, yaw: 0, yawTarget: 0, active: false, z: 0, zTarget: 0 };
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
  walk.target = x;
  walk.active = true;
  setBase("Walking", 0.4);
  await until(() => Math.abs(walk.x - x) < 0.02);
  walk.active = false;
}

function wander() {
  if (wandering) return wandering;
  if (sitting) return; // he'll go for a stroll another time
  lastWander = performance.now();
  recalled = false;
  wandering = (async () => {
    setState("wandering");
    const dir = Math.random() < 0.5 ? -1 : 1;
    await turnTo(dir * Math.PI / 2);
    await walkTo(dir * OFFSTAGE);
    setBase(IDLE, 0.3);
    await sleepFor(6000 + Math.random() * 10000); // gone a spell (cut short if called)
    recall = null;
    const side = Math.random() < 0.5 ? dir : -dir; // may come back from the other side
    walk.x = side * OFFSTAGE;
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

function updateWalk(dt) {
  if (!model) return;
  walk.yaw += (walk.yawTarget - walk.yaw) * Math.min(1, dt * 5);
  if (walk.active) {
    const d = walk.target - walk.x, step = WALK_SPEED * dt;
    walk.x += Math.abs(d) <= step ? d : Math.sign(d) * step;
  }
  const dz = walk.zTarget - walk.z, zstep = 0.45 * dt; // step back onto / off the bale
  walk.z += Math.abs(dz) <= zstep ? dz : Math.sign(dz) * zstep;
  model.position.x = home.x + walk.x;
  model.position.z = home.z + walk.z;
  model.rotation.y = walk.yaw;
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
  if (!model || state !== "idle" || linesQueued > 0) return;
  const now = performance.now();
  const quiet = now - lastInteraction;

  if (sitting) {
    if (now > sitUntil) standUp();
    return;
  }
  if (quiet > 25000 && now - lastSit > 60000 && clips.has("Sitting") && Math.random() < 0.05) {
    sit();
    return;
  }
  if (quiet > 12000 && now - lastShift > 18000) {
    lastShift = now;
    const pick = IDLE_POOL.filter((n) => n !== base)[(Math.random() * (IDLE_POOL.length - 1)) | 0];
    if (pick && ensure(pick)) setBase(pick, 1.0);
  }
  const canWander = quiet > 40000 && now - lastWander > 75000 && clips.has("Walking");
  if (canWander && Math.random() < 0.04) { wander(); return; }
  if (!awake) return; // no talking before sound is unlocked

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

// ---------- frame loop ----------
const look = new THREE.Euler();
const lookQ = new THREE.Quaternion();
let yaw = 0, pitch = 0;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  const energy = voiceLevel();
  mixer?.update(dt);
  updateWalk(dt);

  if (head && state !== "asleep" && state !== "wandering") {
    // follow the visitor with his eyes(ockets); nod along when he talks
    const talking = state === "talking";
    const ty = talking ? 0 : stage.pointer.x * 0.45;
    const tp = (talking ? 0 : stage.pointer.y * 0.2) + Math.sin(t * 9) * energy * 0.12;
    yaw += (ty - yaw) * Math.min(1, dt * 3);
    pitch += (tp - pitch) * Math.min(1, dt * 6);
    look.set(pitch, yaw, Math.sin(t * 4.3) * energy * 0.06);
    head.quaternion.multiply(lookQ.setFromEuler(look));
  }
  if (model && state !== "asleep") spreadArms();
  if (model) model.userData.rim.uRim.value = 0.18 + energy * 0.8 + Math.sin(t * 1.3) * 0.05;

  stage.update(dt, t, energy);
}

// ---------- UI ----------
ui.wake.addEventListener("click", async () => {
  try { await unlockAudio(); } catch (e) { console.warn("Audio unlock failed", e); }
  awake = true;
  ui.gate.classList.add("gone");
  document.body.classList.add("awake");
  lastInteraction = performance.now();

  ears = createEars({
    onHeard: (txt) => { if (state !== "talking" && state !== "thinking") hear(txt); },
    onState: (on, why) => {
      ui.mic.classList.toggle("on", on);
      if (why === "blocked") ui.mic.title = "Mic is blocked. Allow it in your browser settings.";
      if (state === "idle") setState("idle");
    },
  });
  if (ears) ears.set(true);
  else { ui.mic.disabled = true; ui.mic.title = "This browser can't listen. Type to Bob instead."; }

  if (state === "idle") {
    gesture("Waving");
    say("Howdy, partner! Name's Bob. What's on your mind?");
  }
});

ui.mic.addEventListener("click", () => ears?.set(!ears.on));

ui.form.addEventListener("submit", (e) => {
  e.preventDefault();
  const v = ui.text.value;
  ui.text.value = "";
  if (state === "thinking") return;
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
    await loadRig();
    window.bobBooted = true;
    setState("idle");
    ui.loading.hidden = true;
    ui.ready.hidden = false;
    loadRest();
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
if (/[?&]sit/.test(location.search)) {
  const go = setInterval(() => { if (clips.has("Sitting") && state === "idle") { clearInterval(go); setTimeout(() => sit(600000), 2000); } }, 500);
}
// ?wander sends him for a stroll as soon as his Walking move has loaded.
if (/[?&]wander/.test(location.search)) {
  const go = setInterval(() => { if (clips.has("Walking") && state === "idle") { clearInterval(go); setTimeout(wander, 2500); } }, 500);
}

window.bob = { wander, play, gesture, say, clips, get state() { return state; } }; // console tinkering
boot();

// Stage: renderer, night-desert set, lighting, bloom, camera framing.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { addProps } from "./props.js?v=1.2.0";

const GHOST = new THREE.Color(0x9dffd8);

export function createStage() {
  const low = new URLSearchParams(location.search).has("low");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: !low, powerPreference: "high-performance" });
  } catch {
    throw new Error("This browser or device can't start 3D graphics (WebGL). Try Chrome or Safari, and make sure hardware acceleration is on.");
  }
  renderer.setPixelRatio(low ? .8 : Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  // A cool twilight horizon separates the dark felt and coat from the mesas.
  const sky = document.createElement("canvas");
  sky.width = 8; sky.height = 512;
  const ctx = sky.getContext("2d"), dusk = ctx.createLinearGradient(0, 0, 0, 512);
  dusk.addColorStop(0, "#132641");
  dusk.addColorStop(0.32, "#304463");
  dusk.addColorStop(0.52, "#9b5742");
  dusk.addColorStop(0.7, "#201717");
  ctx.fillStyle = dusk; ctx.fillRect(0, 0, 8, 512);
  scene.background = new THREE.CanvasTexture(sky);
  scene.background.colorSpace = THREE.SRGBColorSpace;
  scene.fog = new THREE.FogExp2(0x282238, 0.067);

  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.05, 200);
  camera.position.set(0, 1.6, 7);

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight(0x8a9cc0, 0x2a1d12, 0.7));

  const front = new THREE.DirectionalLight(0xfff1dd, 0.8); // soft fill from the viewer so his face/clothes read
  front.position.set(0.6, 2.2, 5);
  scene.add(front);

  const lantern = new THREE.SpotLight(0xffc489, 30, 16, Math.PI / 4.5, 0.55, 1.2); // warm key, front-left
  lantern.position.set(-2.2, 3.0, 2.6);
  lantern.castShadow = true;
  lantern.shadow.mapSize.set(1024, 1024);
  lantern.shadow.bias = -0.0004;
  scene.add(lantern, lantern.target);

  const moon = new THREE.DirectionalLight(0x8fb4ff, 1.6); // cold back rim
  moon.position.set(2.5, 4, -4);
  scene.add(moon);

  const spirit = new THREE.PointLight(GHOST, 0.5, 4, 2); // steady ghost accent, never driven by the voice meter
  spirit.position.set(0, 1.2, 0.6);
  scene.add(spirit);

  // ---------- ground ----------
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(30, 64),
    new THREE.MeshStandardMaterial({ color: 0x1a140f, roughness: 1, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // glowing summoning ring under his boots
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.66, 96),
    new THREE.MeshBasicMaterial({ color: GHOST, transparent: true, opacity: 0.35, toneMapped: false, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.005;
  scene.add(ring);

  const pool = new THREE.Mesh(
    new THREE.CircleGeometry(1.4, 64),
    new THREE.MeshBasicMaterial({ map: radialTexture(), color: GHOST, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.004;
  scene.add(pool);

  // ---------- backdrop: mesas, moon, stars ----------
  scene.add(mesas());
  const moonDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.1, 48),
    new THREE.MeshBasicMaterial({ color: 0xdfe8ff, toneMapped: false, fog: false })
  );
  moonDisc.position.set(2.75, 6.18, -26);
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture(), color: 0x9dc5ff, opacity: .28, transparent: true,
    depthWrite: false, fog: false, blending: THREE.AdditiveBlending
  }));
  aura.position.copy(moonDisc.position);
  aura.position.z -= 0.65;
  aura.scale.setScalar(5.8);
  scene.add(aura);
  scene.add(moonDisc);
  scene.add(stars());
  const dust = dustMotes();
  scene.add(dust);
  const props = /[?&]noprops/.test(location.search) ? null : addProps(scene);
  let projection = false, studioView=null, wardrobeScene=null;

  // ---------- post ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.3, 0.5, 0.95);
  if (!low && !/[?&]nobloom/.test(location.search)) composer.addPass(bloom); // ?nobloom to rule it out
  composer.addPass(new OutputPass());

  // ---------- framing ----------
  const frame = { height: 1.8, look: new THREE.Vector3(0, 1.1, 0), dist: 4.4 };
  const pointer = new THREE.Vector2();
  window.addEventListener("pointermove", (e) => {
    pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  });

  function fit(height) {
    frame.height = height;
    frame.look.set(0, height * (window.innerWidth < window.innerHeight ? 0.42 : 0.55), projection ? -.72 : 0);
    const portrait = window.innerWidth < window.innerHeight;
    // keep head-to-boots in view; pull back further on tall phone screens
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    frame.dist = (height * (portrait ? 1.69 : 1.3) * (projection ? 1.22 : 1)) / 2 / Math.tan(vfov / 2);
    if(projection&&portrait)frame.dist=Math.max(frame.dist,4.65/(2*Math.tan(vfov/2)*camera.aspect)-.6);
    if(wardrobeScene!==null)frame.dist=Math.max(frame.dist,(Math.abs(wardrobeScene)+.75)/(Math.tan(vfov/2)*camera.aspect));
  }

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
    fit(frame.height);
  }
  window.addEventListener("resize", onResize);
  onResize();

  const camPos = new THREE.Vector3();

  function update(dt, t) {
    // Keep the framing steady; voice loudness belongs to the jaw, not the camera.
    const d = frame.dist;
    camPos.set(
      (projection||wardrobeScene!==null) ? 0 : Math.sin(t * 0.13) * 0.18 + pointer.x * 0.35,
      frame.look.y + 0.15 - ((projection||wardrobeScene!==null)?0:pointer.y * 0.15) + ((projection||wardrobeScene!==null)?0:Math.sin(t * 0.21) * 0.04),
      d
    );
    if(studioView){
      const {x,z,angle,elevation,zoom,offset,vertical=0}=studioView;
      const a=angle*Math.PI/180, e=elevation*Math.PI/180, r=zoom;
      const center=new THREE.Vector3(x,1.0,z);
      camPos.set(x+Math.sin(a)*Math.cos(e)*r,1+Math.sin(e)*r,z+Math.cos(a)*Math.cos(e)*r);
      // Shift the composition into the uncovered area beside/below the editor.
      const right=new THREE.Vector3(Math.cos(a),0,-Math.sin(a));
      camPos.addScaledVector(right,offset);center.addScaledVector(right,offset);camPos.y+=vertical;center.y+=vertical;
      camera.position.copy(camPos);camera.lookAt(center);
    }else{
      camera.position.lerp(camPos, Math.min(1, dt * 2.5));camera.lookAt(frame.look);
    }

    lantern.intensity = 30 + Math.sin(t * 9) * 0.8 + Math.sin(t * 23) * 0.5; // lantern flicker
    dust.userData.tick(t);
    props?.tick(t, dt);
    if(low)renderer.render(scene,camera);else composer.render(dt);
  }

  const ray = new THREE.Raycaster();
  const hitProp = (e) => {
    ray.setFromCamera(new THREE.Vector2(e.clientX / window.innerWidth * 2 - 1, 1 - e.clientY / window.innerHeight * 2), camera);
    return props?.pick(ray);
  };
  return { THREE, scene, camera, renderer, fit, update, pointer, GHOST, props, hitProp,
    ghostLighting(){return {spirit:spirit.intensity,ring:ring.material.opacity,pool:pool.material.opacity};},
    setStudio(view){studioView=view;},
    setWardrobeScene(x){wardrobeScene=x;fit(frame.height);},
    // Conservative character envelope, including the larger stage hats.
    isOffstage(x,z,side=1){
      camera.updateMatrixWorld(true);
      for(const dx of [-.68,.68])for(const y of [0,2.25])for(const dz of [-.55,.55]){
        const p=new THREE.Vector3(x+dx,y,z+dz).project(camera);
        if(side*p.x<1.07)return false;
      }
      return true;
    },
    exitPoint(z,side=1){
      // Use both the current camera and the target framing so a slower zoom
      // cannot put a wardrobe swap back on screen.
      const limit=frame.dist*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect+2;
      for(let x=Math.max(4,limit);x<=Math.max(25,limit+8);x+=.5)if(this.isOffstage(x*side,z,side))return [x*side,z];
      return null;
    },
    setProjection(on) { projection=on; props?.setProjection(on); ring.visible=!on; pool.visible=!on; fit(frame.height); }
  };
}

// ---------- props ----------
function radialTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function mesas() {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x202238, fog: false });
  const shapes = [
    [-14, -22, 9, 3.2], [-4, -26, 6, 2.2], [9, -24, 11, 4.2], [20, -20, 7, 2.6], [-24, -16, 8, 2.8],
  ];
  for (const [x, z, w, h] of shapes) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    for (const [u,y] of [[.1,.21],[.14,.56],[.21,.61],[.22,.86],[.28,.89],[.29,1],[.55,.99],
      [.56,.94],[.63,.95],[.65,.75],[.69,.72],[.73,.44],[.83,.33],[.86,.19]]) {
      s.lineTo(w*(u-.5),h*y);
    }
    s.lineTo(w / 2, 0);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), mat);
    m.position.set(x, 0, z);
    m.lookAt(0, 0, 0);
    group.add(m);
  }
  return group;
}

function stars() {
  const n = 900, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI * 0.42;
    const r = 60;
    pos.set([Math.cos(th) * Math.sin(ph) * r, Math.cos(ph) * r * 0.9 + 2, Math.sin(th) * Math.sin(ph) * r - 10], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfe0ff, size: 0.12, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.85 }));
}

function dustMotes() {
  const n = 140, pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos.set([(Math.random() - 0.5) * 5, Math.random() * 2.6, (Math.random() - 0.5) * 3], i * 3);
    seed[i] = Math.random() * 100;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({
    color: 0x9dffd8, size: 0.018, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  const base = pos.slice();
  pts.userData.tick = (t) => {
    const a = g.attributes.position.array;
    for (let i = 0; i < n; i++) {
      const s = seed[i];
      a[i * 3] = base[i * 3] + Math.sin(t * 0.3 + s) * 0.25;
      a[i * 3 + 1] = (base[i * 3 + 1] + t * 0.06 + s) % 2.6;
      a[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.25 + s) * 0.2;
    }
    g.attributes.position.needsUpdate = true;
  };
  return pts;
}

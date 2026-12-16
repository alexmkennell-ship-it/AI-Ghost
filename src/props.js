// Set dressing: campfire, hanging lantern, saguaros, cow skull, tumbleweed.
// All built from simple shapes so there's nothing extra to download.
import * as THREE from "three";

const BONE = 0xcfc6b2;

export function addProps(scene) {
  const ticks = [];
  const add = (obj, shadow = true) => {
    obj.traverse((m) => { if (m.isMesh) { m.castShadow = shadow; m.receiveShadow = true; } });
    scene.add(obj);
    return obj;
  };

  ticks.push(campfire(add, new THREE.Vector3(-0.85, 0, -1.8)));
  ticks.push(lanternPost(add, new THREE.Vector3(0.85, 0, -1.6)));
  add(saguaro(2.6), false).position.set(-2.3, 0, -5.5);
  add(saguaro(3.3, true), false).position.set(2.7, 0, -7);
  add(saguaro(1.9), false).position.set(4.5, 0, -4.5);
  const skull = add(cowSkull());
  skull.scale.setScalar(0.65);
  skull.position.set(0.7, 0, 0.05);
  skull.rotation.y = -1.15;
  ticks.push(tumbleweed(add));
  // Bob's seat, right behind his mark (front edge just behind his hips).
  add(hayBale()).position.set(0, 0, -0.26);

  return (t, dt) => ticks.forEach((f) => f(t, dt));
}

// ---------- campfire ----------
function campfire(add, at) {
  const g = new THREE.Group();
  g.position.copy(at);
  const stone = new THREE.MeshStandardMaterial({ color: 0x4a4540, roughness: 1, flatShading: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.07 + Math.random() * 0.03, 0), stone);
    s.position.set(Math.cos(a) * 0.28, 0.04, Math.sin(a) * 0.28);
    s.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    g.add(s);
  }
  const wood = new THREE.MeshStandardMaterial({ color: 0x3b2616, roughness: 1 });
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.5, 7), wood);
    log.rotation.set(Math.PI / 2 - 0.5, (i / 3) * Math.PI * 2, 0);
    log.position.y = 0.12;
    g.add(log);
  }
  const flames = [];
  const colors = [0xff4a12, 0xff7a22, 0xffa83a, 0xffd36b];
  for (let i = 0; i < 7; i++) {
    const inner = i >= 4;
    const h = inner ? 0.22 + Math.random() * 0.08 : 0.3 + Math.random() * 0.14;
    const f = new THREE.Mesh(
      new THREE.ConeGeometry(inner ? 0.04 : 0.06, h, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: colors[inner ? 3 : i % 3], transparent: true, opacity: inner ? 0.7 : 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })
    );
    const a = (i / 7) * Math.PI * 2, r = inner ? 0.02 : 0.07;
    f.position.set(Math.cos(a) * r, 0.12 + h / 2, Math.sin(a) * r);
    f.userData = { h, a, r, seed: Math.random() * 10 };
    g.add(f);
    flames.push(f);
  }
  const light = new THREE.PointLight(0xff8a3a, 3, 5, 1.6);
  light.position.y = 0.45;
  g.add(light);

  // sparks
  const n = 40, pos = new Float32Array(n * 3), seed = Float32Array.from({ length: n }, () => Math.random());
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const sparks = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffb35c, size: 0.025, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  g.add(sparks);
  add(g);

  return (t) => {
    flames.forEach((f) => {
      const { h, a, r, seed } = f.userData;
      const k = 0.75 + 0.35 * Math.abs(Math.sin(t * 7 + seed)) + Math.sin(t * 19 + seed * 3) * 0.08;
      f.scale.set(1, k, 1);
      f.position.y = 0.12 + (h * k) / 2;
      f.rotation.x = Math.sin(t * 5 + seed) * 0.18;
      f.rotation.z = Math.cos(t * 4 + seed) * 0.18;
      f.position.x = Math.cos(a) * r + Math.sin(t * 6 + seed) * 0.01;
    });

    light.intensity = 3 + Math.sin(t * 11) * 0.5 + Math.sin(t * 27) * 0.3;
    for (let i = 0; i < n; i++) {
      const life = (t * 0.45 + seed[i]) % 1;
      pos[i * 3] = Math.sin(seed[i] * 40 + t) * 0.12 * life;
      pos[i * 3 + 1] = 0.3 + life * 1.3;
      pos[i * 3 + 2] = Math.cos(seed[i] * 31 + t) * 0.12 * life;
    }
    geo.attributes.position.needsUpdate = true;
    sparks.material.opacity = 0.9;
  };
}

// ---------- lantern on a post ----------
function lanternPost(add, at) {
  const g = new THREE.Group();
  g.position.copy(at);
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a321f, roughness: 0.95 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.7, 8), wood);
  post.position.y = 0.85;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.04), wood);
  arm.position.set(-0.18, 1.62, 0);
  g.add(post, arm);

  const lamp = new THREE.Group();
  lamp.position.set(-0.32, 1.6, 0);
  const iron = new THREE.MeshStandardMaterial({ color: 0x1f1d1b, roughness: 0.6, metalness: 0.5 });
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.12, 4), iron);
  chain.position.y = -0.06;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.07, 6), iron);
  cap.position.y = -0.15;
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.14, 12),
    new THREE.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false })
  );
  glass.position.y = -0.25;
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  flame.position.y = -0.25;
  lamp.add(flame);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.025, 6), iron);
  base.position.y = -0.33;
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.16, 0.008), iron);
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    bar.position.set(Math.cos(a) * 0.06, -0.25, Math.sin(a) * 0.06);
    lamp.add(bar);
  }
  lamp.add(chain, cap, glass, base);
  const light = new THREE.PointLight(0xffb066, 2.2, 4.5, 1.6);
  light.position.y = -0.25;
  lamp.add(light);
  g.add(lamp);
  add(g);

  return (t) => {
    lamp.rotation.z = Math.sin(t * 1.3) * 0.05; // sways in the breeze
    light.intensity = 2.2 + Math.sin(t * 13) * 0.12;
  };
}

// ---------- saguaro ----------
function saguaro(h, twoArms = false) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x2c4029, roughness: 0.9 });
  const g = new THREE.Group();
  const r = h * 0.07;
  const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(r, h - r * 2, 6, 12), mat);
  trunk.position.y = h / 2;
  g.add(trunk);
  const arm = (side, y, len) => {
    const a = new THREE.Group();
    const out = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.7, r * 1.6, 4, 10), mat);
    out.rotation.z = Math.PI / 2;
    out.position.x = side * r * 1.4;
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.7, len, 4, 10), mat);
    up.position.set(side * r * 2.6, len / 2, 0);
    a.add(out, up);
    a.position.y = y;
    g.add(a);
  };
  arm(1, h * 0.45, h * 0.3);
  if (twoArms) arm(-1, h * 0.58, h * 0.22);
  return g;
}

// ---------- cow skull ----------
function cowSkull() {
  const mat = new THREE.MeshStandardMaterial({ color: BONE, roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15110d, roughness: 1 });
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), mat);
  head.scale.set(1, 0.7, 1.4);
  head.position.y = 0.07;
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.16, 12), mat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.05, 0.15);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), mat);
  tip.position.set(0, 0.05, 0.23);
  tip.scale.set(1, 0.8, 0.7);
  g.add(head, snout, tip);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), dark);
    eye.position.set(s * 0.055, 0.1, 0.07);
    const horn = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.013, 6, 16, Math.PI * 0.5), mat);
    horn.position.set(s * 0.08, 0.02, -0.05);
    horn.rotation.set(Math.PI / 2 - 0.25, 0, s > 0 ? -0.1 : Math.PI + 0.1);
    g.add(eye, horn);
  }
  return g;
}

// ---------- tumbleweed ----------
function tumbleweed(add) {
  // a tangle of random line segments inside a sphere
  const pts = [];
  for (let i = 0; i < 260; i++) {
    const a = new THREE.Vector3().randomDirection().multiplyScalar(0.2 + Math.random() * 0.1);
    const b = a.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(0.12));
    pts.push(a, b);
  }
  const weed = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x8a6a42, transparent: true, opacity: 0.9 })
  );
  weed.visible = false;
  add(weed, false);
  let start = 8, dir = 1;
  const z = -3.2, span = 6, speed = 1.1;
  return (t) => {
    const p = (t - start) * speed;
    if (p < 0) return;
    if (p > span * 2) { start = t + 20 + Math.random() * 25; dir = -dir; weed.visible = false; return; }
    weed.visible = true;
    const x = dir * (p - span);
    weed.position.set(x, 0.28 + Math.abs(Math.sin(p * 2.2)) * 0.18, z);
    weed.rotation.z = -dir * p * 3.6;
    weed.rotation.x = p * 0.7;
  };
}

// ---------- hay bale ----------
function hayBale() {
  const W = 0.95, H = 0.5, D = 0.46;
  const c = document.createElement("canvas");
  c.width = 256; c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "#b8913f";
  x.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 900; i++) { // straw streaks
    const l = 6 + Math.random() * 22, a = (Math.random() - 0.5) * 0.6;
    x.strokeStyle = `hsla(${38 + Math.random() * 10}, ${45 + Math.random() * 25}%, ${35 + Math.random() * 35}%, 0.8)`;
    x.lineWidth = 1 + Math.random();
    const px = Math.random() * 256, py = Math.random() * 128;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const straw = new THREE.MeshStandardMaterial({ map: tex, color: 0xd8b46a, roughness: 1 });
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(W, H, D, 6, 3, 3);
  const pos = geo.attributes.position; // rough it up so it doesn't look like a crate
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, pos.getX(i) + (Math.random() - 0.5) * 0.02, pos.getY(i) + (Math.random() - 0.5) * 0.02, pos.getZ(i) + (Math.random() - 0.5) * 0.02);
  }
  geo.computeVertexNormals();
  const bale = new THREE.Mesh(geo, straw);
  bale.position.y = H / 2;
  g.add(bale);
  const twine = new THREE.MeshStandardMaterial({ color: 0x5a3b1e, roughness: 0.9 });
  for (const bx of [-0.24, 0.24]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.025, H + 0.012, D + 0.012), twine);
    band.position.set(bx, H / 2, 0);
    g.add(band);
  }
  return g;
}

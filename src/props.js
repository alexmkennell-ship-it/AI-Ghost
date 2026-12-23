import {fitRockingChair} from "./motion.js";
// Set dressing: campfire, hanging lantern, saguaros, cow skull, tumbleweed.
// Blender campsite geometry with local animated lights, wildlife and particles.
import * as THREE from "three";
import {padBox,physicalConflicts,chooseClearLane} from "./navigation.js?v=1.4.7";

import {cowSkull} from "./cow-skull.js";
import {extraWorld,loadExtra} from "./extra-assets.js?v=1.4.7";
import {frontierTemplates,installFrontierScenery} from "./frontier.js?v=1.4.7";
import {costumeTrunk} from "./wardrobe.js?v=1.4.7";

// Rack ridge top is .535 m; the underside of the saddle seat is .154 m.
const SADDLE_SEAT_HEIGHT = .376;

export function addProps(scene) {
  const extras=extraWorld(scene);
  const ticks = [], targets = {}, events = [], movable={}, defaults={};
  const track=(id,obj)=>{movable[id]=obj;defaults[id]={x:obj.position.x,z:obj.position.z,yaw:THREE.MathUtils.radToDeg(obj.rotation.y)};return obj;};
  const add = (obj, shadow = true) => {
    obj.traverse((m) => { if (m.isMesh) { m.castShadow = shadow; m.receiveShadow = true; } });
    scene.add(obj);
    return obj;
  };

  const fire = campfire(add, new THREE.Vector3(-1.82, 0, -.8));
  const lantern = lanternPost(add, new THREE.Vector3(0.85, 0, -1.6));
  targets.fire = track("fire",fire.group); targets.lantern = track("lantern",lantern.group);
  const plants=[[2.6,false,-7.1,-5.5],[3.3,true,4.5,-5.3],[1.9,false,6.1,-5.2]].map(([h,b,x,z])=>{
    const o=add(saguaro(h,b),false);o.position.set(x,0,z);return {o,h,b};
  });
  const skull = add(cowSkull());
  skull.scale.setScalar(0.95);
  skull.position.set(-1.85, 0, .18);
  skull.rotation.y = -1.15;
  const weed = tumbleweed(add, () => events.push("tumbleweed"),()=>lane(-3.4,3.4,[-3.55,-3.85,2.5,3.2],.09));
  targets.weed = weed.group;
  const bale=add(hayBale());bale.position.set(0,0,-.62);track("bale",bale);
  // An actual seat beside the fire: the seated animation rests over this log.
  const seat = new THREE.Group();
  const log = new THREE.Mesh(new THREE.CylinderGeometry(.23,.25,.72,12),new THREE.MeshStandardMaterial({color:0x50321e,roughness:1}));
  log.rotation.z=Math.PI/2;log.position.y=.23;seat.add(log);
  const ends=new THREE.MeshStandardMaterial({color:0x926c40,roughness:1});
  for(const x of [-.365,.365]){
    const end=new THREE.Mesh(new THREE.CircleGeometry(.22,18),ends);end.rotation.y=x>0?Math.PI/2:-Math.PI/2;end.position.set(x,.23,0);seat.add(end);
  }
  seat.position.set(-.82,0,-.8);seat.rotation.y=Math.PI/2;add(seat);track("bench",seat);
  const animal=desertAnimal(add);targets.wildlife=animal.group;
  const trunk=costumeTrunk();trunk.group.position.set(2.56,0,.63);trunk.group.rotation.y=THREE.MathUtils.degToRad(160);track("trunk",add(trunk.group));
  ticks.push((t,dt)=>trunk.tick(dt));
  let frontier=null,frontierPack=null,frontierCamp=false;
  let cachedFootprints=null,actor=null;
  const invalidate=()=>{cachedFootprints=null;};
  let campsite=false,western=false,cup=null,pot=null,cupHeld=false,coffeeSpill=0;
  const coffeeHome=new THREE.Vector3(1.58,.701,-.32);let coffeeYaw=Math.PI;
  const gripLocal=new THREE.Vector3(.101,.061,0);
  const coffeeGrip=()=>gripLocal.clone().applyAxisAngle(new THREE.Vector3(0,1,0),coffeeYaw).add(coffeeHome);
  const resetCup=()=>{if(cup){cup.position.copy(coffeeHome);cup.rotation.set(0,coffeeYaw,0);}cupHeld=false;coffeeSpill=0;};
  // Droplets are emitted only while a held mug tips toward Bob's mouth.
  const dripCount=28,dripPos=new Float32Array(dripCount*3),dripSeed=Array.from({length:dripCount},()=>Math.random());
  const dripGeo=new THREE.BufferGeometry();dripGeo.setAttribute("position",new THREE.BufferAttribute(dripPos,3));
  const drips=new THREE.Points(dripGeo,new THREE.PointsMaterial({color:0x8b5629,size:.024,transparent:true,opacity:.87}));
  drips.visible=false;scene.add(drips);
  const dripOrigin=new THREE.Vector3();
  ticks.push((t)=>{
    drips.visible=coffeeSpill>0;
    if(!drips.visible)return;
    for(let i=0;i<dripCount;i++){
      const p=(t*1.6+dripSeed[i])%1;
      dripPos[i*3]=dripOrigin.x+Math.sin(i*9.4+t*3)*p*.055;
      dripPos[i*3+1]=Math.max(.012,dripOrigin.y-1.55*p*p);
      dripPos[i*3+2]=dripOrigin.z+Math.cos(i*12.3)*p*.05;
    }
    dripGeo.attributes.position.needsUpdate=true;
  });
  const flash = new THREE.DirectionalLight(0xb6d3ff,0);flash.position.set(-4,8,-5);scene.add(flash);
  let flashTime=-100,simTime=0,weatherEnabled=false,nextOutage=55;
  ticks.push(animal.tick,(t)=>{
    simTime=t;
    const elapsed=t-flashTime;
    flash.intensity=elapsed>=0&&elapsed<.35? .95*Math.sin(Math.PI*elapsed/.35):0;
    if(weatherEnabled && t>nextOutage){lantern.extinguish();events.push("lantern");nextOutage=t+95+Math.random()*90;}
  });
  ticks.push(fire.tick, lantern.tick, weed.tick,(_,dt)=>extras.tick(dt,[...obstacles(),...(actor?[actor]:[])],extras.resident?null:lane(-3.2,3.2,[1.75,2.2,2.8,3.4])));
  let wildlifeCount=0;
  function replaceFrontierCamp(){
    if(!frontierPack||!campsite||frontierCamp)return;
    // Retain the exact movable roots so Studio layouts and coffee navigation
    // still describe the same objects. Whole saddle contains its own stand.
    movable.saddle.clear();movable.saddle.add(frontierPack.SaddleAssembly);
    movable.bedroll.clear();movable.bedroll.add(frontierPack.RolledBedroll);
    for(const key of ["SaddleAssembly","RolledBedroll"]){
      frontierPack[key].traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    }
    frontierCamp=true;invalidate();
  }
  function installFrontier(pack){
    if(frontier)return false;
    const result=installFrontierScenery(scene,pack);if(!result)return false;
    frontier=result;frontierPack=pack;weed.replace(pack.Tumbleweed);replaceFrontierCamp();invalidate();return true;
  }
  function obstacles(){
    if(cachedFootprints)return cachedFootprints;
    const size={fire:[.43,.43],lantern:[.07,.07],bench:[.41,.22],chair:[.30,.52],crate:[.36,.29],bale:[.42,.23],bedroll:[.38,.27],saddle:[.39,.31],trunk:[.46,.28]};
    const exact=(id,obj)=>{
      obj.updateWorldMatrix(true,true);const b=new THREE.Box3().setFromObject(obj,true);
      return b.isEmpty()?null:padBox(id,b.min.x,b.max.x,b.min.z,b.max.z);
    };
    const foreground=Object.entries(movable).map(([id,obj])=>{
      // Flames, lantern arm, and moving trunk lid are not floor colliders.
      if(!["fire","lantern","trunk"].includes(id)){
        const b=exact(id,obj);if(b)return b;
      }
      const [w,d]=size[id],c=Math.abs(Math.cos(obj.rotation.y)),s=Math.abs(Math.sin(obj.rotation.y));
      const x=w*c+d*s,z=w*s+d*c;return padBox(id,obj.position.x-x,obj.position.x+x,obj.position.z-z,obj.position.z+z);
    });
    const decor=[exact("cow-skull",skull),...plants.map(({o},i)=>exact("cactus-"+(i+1),o))].filter(Boolean);
    return cachedFootprints=[...foreground,...decor,...extras.obstacles(),...(frontier?.obstacles??[])];
  }
  function lane(fromX,toX,candidates,extra=0){
    return chooseClearLane(fromX,toX,candidates,[...obstacles(),...(actor?[actor]:[])],extra);
  }
  return {
    installFrontier,
    async installExtras(){
      await Promise.all([
        ...["cabin","chicken","horse"].map(async name=>{try{extras.install(name,await loadExtra(name));invalidate();}catch(e){console.warn("Optional "+name+" unavailable",e);}}),
        (async()=>{try{installFrontier(frontierTemplates(await loadExtra("frontier")));}catch(e){console.warn("Optional frontier district unavailable",e);}})()
      ]);
    },
    installCampsite(pack){
      // Validate the entire pack before replacing any placeholder.
      const names=["Campfire","LanternPost","Lantern","FireBench","SupplyCrate","CoffeePot","Mug","Bedroll","SaddleRack","Saddle","RockingChair"];
      if(campsite||!names.every(name=>pack[name]?.isObject3D))return false;
      fire.replace(pack.Campfire);lantern.replace(pack.LanternPost,pack.Lantern);
      seat.clear();seat.add(pack.FireBench);
      const place=(name,x,y,z,yaw=0)=>{
        const o=pack[name];o.position.set(x,y,z);o.rotation.y=yaw;return add(o);
      };
      track("crate",place("SupplyCrate",1.45,0,-.49));
      pot=place("CoffeePot",1.31,.701,-.60,-.24);
      cup=place("Mug",...coffeeHome.toArray(),coffeeYaw);resetCup();
      track("bedroll",place("Bedroll",-2.25,0,-1.96,-.23));
      const rack=track("saddle",place("SaddleRack",-1.24,0,-2.45,.18));
      // Seat on the ridge, with the skirts draped around its sides. Parenting
      // the saddle to the rack also keeps them together in saved studio layouts.
      const saddle=pack.Saddle;saddle.position.set(0,SADDLE_SEAT_HEIGHT,0);saddle.rotation.set(0,0,0);
      saddle.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});
      rack.add(saddle);
      const rocker=track("chair",place("RockingChair",.88,0,.18,Math.PI/2));fitRockingChair(rocker);
      // Scenery models are optional so an old pack remains a complete fallback.
      if(pack.CowSkull){skull.clear();skull.add(pack.CowSkull);}
      if(pack.SaguaroA&&pack.SaguaroB){
        for(const {o,h,b} of plants){
          o.clear();const model=(b?pack.SaguaroB:pack.SaguaroA).clone(true);
          model.scale.setScalar(h);model.traverse(m=>{if(m.isMesh)m.castShadow=false;});o.add(model);
        }
      }
      if(pack.TrunkBody&&pack.TrunkLid)trunk.replace(pack.TrunkBody,pack.TrunkLid);
      western=!!pack.CowSkull;campsite=true;targets.coffee=cup;replaceFrontierCamp();invalidate();return true;
    },
    layout(){return Object.fromEntries(Object.entries(movable).map(([id,o])=>[id,{x:o.position.x,z:o.position.z,yaw:THREE.MathUtils.radToDeg(o.rotation.y)}]));},
    defaultLayout(){return structuredClone(defaults);},
    applyLayout(layout){
      for(const [id,obj] of Object.entries(movable)){
        const v=layout[id]??defaults[id];obj.position.x=v.x;obj.position.z=v.z;obj.rotation.y=THREE.MathUtils.degToRad(v.yaw??defaults[id].yaw);
      }
      if(movable.crate){
        const crate=movable.crate,axis=new THREE.Vector3(0,1,0),rot=crate.rotation.y;
        coffeeHome.copy(new THREE.Vector3(.13,.701,.17).applyAxisAngle(axis,rot).add(crate.position));
        coffeeYaw=Math.PI+rot;
        pot.position.copy(new THREE.Vector3(-.14,.701,-.11).applyAxisAngle(axis,rot).add(crate.position));pot.rotation.y=rot-.24;
        resetCup();
      }
      scene.updateMatrixWorld(true);invalidate();
    },
    obstacles(){return obstacles().map(b=>({...b}));},
    conflicts(){return physicalConflicts(obstacles());},
    setActor(x,z,wide=false){actor={id:"bob",minX:x-(wide?1.13:.37),maxX:x+(wide?1.13:.37),minZ:z-(wide?.48:.37),maxZ:z+(wide?1.02:.37)};},
    fireAudioAt(x,z){return {distance:Math.hypot(x-fire.group.position.x,z-fire.group.position.z),heat:fire.heat};},
    available(kind){return kind!=="coffee"||campsite;},
    openTrunk(on){trunk.setOpen(on);},
    trunkHandle(){return trunk.handle();},
    trunkContents(){return trunk.contents();},
    cupGrip(){return campsite?coffeeGrip():null;},
    holdCup(grip,yaw,tilt=0,spillOrigin=null,twist=1){
      if(!cup||!grip)return;
      cupHeld=true;
      const angle=coffeeYaw+Math.atan2(Math.sin(yaw+Math.PI-coffeeYaw),Math.cos(yaw+Math.PI-coffeeYaw))*twist;
      cup.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),angle).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),tilt));
      cup.position.copy(grip).sub(gripLocal.clone().applyQuaternion(cup.quaternion));
      coffeeSpill=spillOrigin?1:0;if(spillOrigin)dripOrigin.copy(spillOrigin);
    },
    resetCup,
    tick(t, dt) { ticks.forEach(f => f(t, dt)); },
    drain() { return events.splice(0); },
    target(kind) {
      if (kind === "trunk") return trunk.contents();
      if (kind === "fire") return fire.group.position.clone().add(new THREE.Vector3(0, .72, 0));
      if (kind === "lantern") return lantern.group.localToWorld(new THREE.Vector3(-.32,1.30,0));
      if (kind === "weed" && weed.group.visible) return weed.group.position.clone();
      if (kind === "wildlife" && extras.resident && (extras.active||!animal.group.visible)) return extras.target();
      if (kind === "wildlife" && animal.group.visible) return animal.group.position.clone().add(new THREE.Vector3(0,.3,0));
      if (kind === "sky") return new THREE.Vector3(-5,5,-6);
      if (kind === "coffee" && campsite) return coffeeGrip();
      return null;
    },
    event(kind) {
      if (kind === "fire") fire.setHeat(1);
      if (kind === "lantern") lantern.extinguish();
      if (kind === "thunder") {flashTime=simTime;lantern.setWind(.8);}
      if (kind === "wildlife") {if(!extras.active && !animal.group.visible){const chickenLane=lane(-3.9,3.9,[1.75,2.2,2.8,3.4]);if(wildlifeCount++%2!==0||chickenLane===null||!extras.begin(chickenLane)){const rabbitLane=lane(-2.9,2.9,[-3.25,-3.6,1.9,2.4]);if(rabbitLane!==null)animal.start(simTime,rabbitLane);}}}
      if (kind === "tumbleweed") weed.start(simTime);
    },
    restore(kind) {
      if (kind === "fire") fire.setHeat(1);
      if (kind === "lantern") lantern.relight();
      if (kind === "thunder") lantern.setWind(0);
      if (kind === "coffee") resetCup();
    },
    states() { return {fire:fire.heat,lantern:lantern.wind,lanternLit:lantern.lit,animal:animal.group.visible||extras.active,extras:extras.states(),flash:flash.intensity,campsite,western,frontier:!!frontier,frontierCamp,trunkOpen:trunk.openness,cupHeld,coffeeSpill,mug:cup?.position.toArray()??null}; },
    setProjection(on){extras.setProjection(on);weatherEnabled=on;nextOutage=simTime+55+Math.random()*55;if(!on){trunk.setOpen(false);lantern.relight();flashTime=-100;animal.stop();resetCup();events.length=0;}},
    pick(raycaster) {
      const hits = raycaster.intersectObjects([fire.group, lantern.group,trunk.group,...(cup?[cup]:[])], true);
      if (!hits.length) return null;
      let object = hits[0].object;
      while (object && object !== fire.group && object !== lantern.group && object !== trunk.group && object !== cup) object = object.parent;
      return object === fire.group ? "fire" : object === lantern.group ? "lantern" : object===trunk.group?"trunk":object===cup?"coffee":null;
    }
  };
}

// ---------- campfire ----------
function campfire(add, at) {
  const g = new THREE.Group();
  g.position.copy(at);
  const fallback=new THREE.Group();g.add(fallback);
  const stone = new THREE.MeshStandardMaterial({ color: 0x4a4540, roughness: 1, flatShading: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.07 + Math.random() * 0.03, 0), stone);
    s.position.set(Math.cos(a) * 0.28, 0.04, Math.sin(a) * 0.28);
    s.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    fallback.add(s);
  }
  const wood = new THREE.MeshStandardMaterial({ color: 0x3b2616, roughness: 1 });
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.5, 7), wood);
    log.rotation.set(Math.PI / 2 - 0.5, (i / 3) * Math.PI * 2, 0);
    log.position.y = 0.12;
    fallback.add(log);
    // Long bark grooves and contrasting exposed end-grain.
    const bark = new THREE.MeshStandardMaterial({ color: 0x24150e, roughness: 1 });
    for (let k = 0; k < 5; k++) {
      const a = k * Math.PI * 2 / 5;
      const groove = new THREE.Mesh(new THREE.CylinderGeometry(.0035, .005, .44, 4), bark);
      groove.position.set(.038 * Math.cos(a), 0, .038 * Math.sin(a)); log.add(groove);
    }
  }
  const coalMat = new THREE.MeshStandardMaterial({color: 0x64270c, emissive: 0xff4010, emissiveIntensity: .6, roughness: 1});
  for (let i=0;i<15;i++) {
    const coal=new THREE.Mesh(new THREE.DodecahedronGeometry(.025 + Math.random()*.02,0),coalMat);
    const a=i*2.4; coal.position.set(Math.sin(a)*(.045+i*.009),.055,Math.cos(a)*(.045+i*.009)); g.add(coal);
  }
  let heat=1, goal=1;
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
  const smokeN=28,smokePos=new Float32Array(smokeN*3),smokeSeeds=Float32Array.from({length:smokeN},()=>Math.random());
  const smokeGeo=new THREE.BufferGeometry();smokeGeo.setAttribute("position",new THREE.BufferAttribute(smokePos,3));
  const pixels=new Uint8Array(32*32*4);
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    const r=Math.hypot((x-15.5)/15.5,(y-15.5)/15.5),i=(y*32+x)*4;
    pixels[i]=pixels[i+1]=pixels[i+2]=205;
    pixels[i+3]=Math.round(255*Math.pow(Math.max(0,1-r),1.6));
  }
  const smokeMap=new THREE.DataTexture(pixels,32,32,THREE.RGBAFormat);smokeMap.magFilter=THREE.LinearFilter;smokeMap.minFilter=THREE.LinearFilter;smokeMap.needsUpdate=true;
  const smoke=new THREE.Points(smokeGeo,new THREE.PointsMaterial({map:smokeMap,color:0x9b9388,size:.24,transparent:true,opacity:.22,depthWrite:false}));
  smoke.frustumCulled=false;g.add(smoke);
  add(g);

  return { group:g,replace(mesh){g.remove(fallback);g.add(mesh);}, get heat(){return heat;}, setHeat(value){goal=value;}, tick(t,dt=1/60) {
    heat += (goal-heat)*Math.min(1,dt*1.5);
    flames.forEach((f) => {
      const { h, a, r, seed } = f.userData;
      const k = 0.75 + 0.35 * Math.abs(Math.sin(t * 7 + seed)) + Math.sin(t * 19 + seed * 3) * 0.08;
      f.scale.set(.7+.3*heat, k*heat, .7+.3*heat);
      f.position.y = 0.12 + (h * k * heat) / 2;
      f.rotation.x = Math.sin(t * 5 + seed) * 0.18;
      f.rotation.z = Math.cos(t * 4 + seed) * 0.18;
      f.position.x = Math.cos(a) * r + Math.sin(t * 6 + seed) * 0.01;
    });

    light.intensity = heat*(3 + Math.sin(t * 11) * 0.5 + Math.sin(t * 27) * 0.3);
    coalMat.emissiveIntensity=.15+heat*.65;
    for (let i = 0; i < n; i++) {
      const life = (t * 0.45 + seed[i]) % 1;
      pos[i * 3] = Math.sin(seed[i] * 40 + t) * 0.12 * life;
      pos[i * 3 + 1] = 0.3 + life * 1.3;
      pos[i * 3 + 2] = Math.cos(seed[i] * 31 + t) * 0.12 * life;
    }
    geo.attributes.position.needsUpdate = true;
    sparks.material.opacity = 0.9*heat;
    for(let i=0;i<smokeN;i++){
      const life=(t*.18+smokeSeeds[i])%1,spread=.04+life*.19;
      smokePos[i*3]=life*.34+Math.sin(smokeSeeds[i]*40+t*.65)*spread;
      smokePos[i*3+1]=.38+life*1.65;
      smokePos[i*3+2]=Math.cos(smokeSeeds[i]*37+t*.43)*spread;
    }
    smokeGeo.attributes.position.needsUpdate=true;smoke.material.opacity=.22*heat;
  }};
}

// ---------- lantern on a post ----------
function lanternPost(add, at) {
  const g = new THREE.Group();
  g.position.copy(at);
  const fallbackPost = new THREE.Group();g.add(fallbackPost);
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a321f, roughness: 0.95 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.7, 8), wood);
  post.position.y = 0.85;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.04), wood);
  arm.position.set(-0.18, 1.62, 0);
  fallbackPost.add(post, arm);
  const brace=new THREE.Mesh(new THREE.BoxGeometry(.035,.36,.035),wood);
  brace.position.set(-.10,1.45,0); brace.rotation.z=-.72; fallbackPost.add(brace);
  const ironBand=new THREE.MeshStandardMaterial({color:0x242421,roughness:.7,metalness:.55});
  for (const y of [.18,1.48,1.63]) {
    const band=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.027,10),ironBand);band.position.y=y;fallbackPost.add(band);
  }

  const lamp = new THREE.Group();
  lamp.position.set(-0.32, 1.6, 0);
  const fallbackLamp=new THREE.Group();lamp.add(fallbackLamp);
  const iron = new THREE.MeshStandardMaterial({ color: 0x1f1d1b, roughness: 0.6, metalness: 0.5 });
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.12, 4), iron);
  chain.position.y = -0.06;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.07, 6), iron);
  cap.position.y = -0.15;
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.14, 12),
    new THREE.MeshStandardMaterial({ color: 0xffd3a1, emissive:0xffa951, emissiveIntensity:.6, transparent:true, opacity:.32, roughness:.16, metalness:.05, depthWrite:false })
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
    fallbackLamp.add(bar);
  }
  for (const y of [-.17,-.32]) {
    const band=new THREE.Mesh(new THREE.TorusGeometry(.057,.005,6,18),iron);band.rotation.x=Math.PI/2;band.position.y=y;fallbackLamp.add(band);
  }
  const bail=new THREE.Mesh(new THREE.TorusGeometry(.038,.005,6,14,Math.PI),iron);bail.position.y=-.10;fallbackLamp.add(bail);
  fallbackLamp.add(chain, cap, glass, base);
  let glazing=[glass.material];
  const light = new THREE.PointLight(0xffb066, 2.2, 4.5, 1.6);
  light.position.y = -0.25;
  lamp.add(light);
  g.add(lamp);
  add(g);

  let wind=0,goal=0,lit=true,lightLevel=1;
  return {group:g,replace(postModel,lampModel){
    g.remove(fallbackPost);g.add(postModel);lamp.remove(fallbackLamp);lamp.add(lampModel);
    glazing=[];lampModel.traverse(o=>{if(!o.isMesh)return;const mats=Array.isArray(o.material)?o.material:[o.material];for(const m of mats){if(/lantern glass/i.test(m.name)){m.emissive=new THREE.Color(0xffa951);m.emissiveIntensity=.25;m.transparent=true;m.depthWrite=false;glazing.push(m);}}});
  },get wind(){return wind;},get lit(){return lit;},setWind(value){goal=value;},extinguish(){lit=false;goal=1;},relight(){lit=true;goal=0;},tick(t,dt=1/60) {
    wind+=(goal-wind)*Math.min(1,dt*2);
    lamp.rotation.z=Math.sin(t*(1.3+wind*1.8))*(.05+.20*wind);
    lightLevel+=(Number(lit)-lightLevel)*Math.min(1,dt*7);
    const brightness=lightLevel*(1-.45*wind)*(1+Math.sin(t*13)*.06+wind*Math.sin(t*23)*.24);
    flame.visible=lightLevel>.03;
    light.intensity=2.2*brightness;for(const m of glazing)m.emissiveIntensity=.6*brightness;
    flame.scale.setScalar(.65+.35*brightness);
  }};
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
// ---------- tumbleweed ----------
function tumbleweed(add, onPass,chooseLane=()=>-3.55) {
  // a tangle of random line segments inside a sphere
  const pts = [];
  for (let i = 0; i < 260; i++) {
    const a = new THREE.Vector3().randomDirection().multiplyScalar(0.2 + Math.random() * 0.1);
    const b = a.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(0.12));
    pts.push(a, b);
  }
  const placeholder = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x8a6a42, transparent: true, opacity: 0.9 })
  );
  const weed=new THREE.Group();weed.name="Rolling tumbleweed";weed.add(placeholder);
  weed.visible = false;
  add(weed, false);
  let start = 8, dir = 1;
  let z=-3.55;const span = 3.4, speed = 1.1;
  return {group:weed,replace(model){weed.clear();weed.add(model);model.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});},start(t){if(!weed.visible)start=t;},tick(t) {
    const p = (t - start) * speed;
    if (p < 0) return;
    if (p > span * 2) { start = t + 20 + Math.random() * 25; dir = -dir; weed.visible = false; return; }
    if (!weed.visible){const next=chooseLane();if(next===null){start=t+3;return;}z=next;onPass?.();}
    weed.visible = true;
    const x = dir * (p - span);
    weed.position.set(x, 0.28 + Math.abs(Math.sin(p * 2.2)) * 0.18, z);
    weed.rotation.z = -dir * p * 3.6;
    weed.rotation.x = p * 0.7;
  }};
}

// ---------- hay bale ----------
function hayBale() {
  const W = 0.8, H = 0.45, D = 0.42;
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
  for (const bx of [-0.2, 0.2]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.025, H + 0.012, D + 0.012), twine);
    band.position.set(bx, H / 2, 0);
    g.add(band);
  }
  return g;
}

function desertAnimal(add){
  const g=new THREE.Group(), body=new THREE.Group(), fur=new THREE.MeshStandardMaterial({color:0x76604c,roughness:1}), earMat=new THREE.MeshStandardMaterial({color:0x9a7462,roughness:1}), eyeMat=new THREE.MeshBasicMaterial({color:0x15100b});
  const ell=(mat,x,y,z,sx,sy,sz)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(1,10,8),mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);body.add(m);return m;};
  ell(fur,0,.14,0,.10,.13,.18);ell(fur,0,.24,.14,.077,.09,.095);
  ell(fur,0,.16,-.18,.052,.05,.06);
  for(const side of [-1,1]){
    const e=ell(fur,side*.033,.38,.13,.027,.13,.027);e.rotation.z=side*.17;
    const inner=ell(earMat,side*.033,.39,.152,.013,.10,.009);inner.rotation.z=side*.17;
    ell(eyeMat,side*.059,.265,.194,.013,.014,.01);
    ell(fur,side*.07,.035,.12,.038,.035,.07);ell(fur,side*.08,.055,-.075,.062,.05,.10);
  }
  g.add(body);g.visible=false;add(g,false);let start=-Infinity,dir=1;
  return {group:g,start(t,lane=-3.25){if(g.visible)return;start=t;dir=Math.random()<.5?-1:1;g.visible=true;g.rotation.y=dir*Math.PI/2;g.position.set(-dir*2.9,0,lane)},stop(){g.visible=false;start=-Infinity},tick(t){
    if(!g.visible)return;const p=(t-start)/5.5;
    if(p>=1){g.visible=false;return}
    g.position.x=dir*(-2.9+p*5.8);body.position.y=.16*Math.pow(Math.abs(Math.sin(p*12*Math.PI)),1.5);body.rotation.x=.16*Math.sin(p*24*Math.PI);
  }};
}

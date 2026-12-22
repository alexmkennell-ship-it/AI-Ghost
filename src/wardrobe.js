// Stage wardrobe and traveling trunk. Licensed fitted clothing shares the
// existing animated skeleton; fitted Blender hats are rigid head attachments.
import * as THREE from "three";
const M=(color,metalness=0,roughness=.8)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
const mesh=(g,geo,mat,x=0,y=0,z=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;};
const box=(g,w,h,d,mat,x,y,z)=>mesh(g,new THREE.BoxGeometry(w,h,d),mat,x,y,z);
const cyl=(g,rt,rb,h,mat,x,y,z,scaleZ=1)=>{const m=mesh(g,new THREE.CylinderGeometry(rt,rb,h,48),mat,x,y,z);m.scale.z=scaleZ;return m;};
const torus=(g,r,t,mat,x,y,z)=>mesh(g,new THREE.TorusGeometry(r,t,10,40),mat,x,y,z);
const sphere=(g,r,mat,x,y,z,sx=1,sy=1,sz=1)=>{const m=mesh(g,new THREE.SphereGeometry(r,24,14),mat,x,y,z);m.scale.set(sx,sy,sz);return m;};
export function costumeTrunk(){
 const group=new THREE.Group(),lid=new THREE.Group(),clothes=new THREE.Group();
 const wood=[0x664329,0x55341f,0x765032,0x5d3c27].map(c=>M(c)),dark=M(0x24160f),brass=M(0x9b7140,.7,.43),iron=M(0x2b302f,.5,.5);
 const w=.83,d=.49,h=.38;
 box(group,w,h,d,dark,0,h/2,0);
 for(let k=0;k<5;k++){let x=-.33+k*.165;for(const z of [-d/2,d/2])box(group,.157,.32,.024,wood[k%4],x,.19,z);}
 for(let k=0;k<3;k++)for(const x of [-w/2,w/2])box(group,.024,.32,.151,wood[(k+1)%4],x,.19,-.16+k*.16);
 for(const x of [-.36,.36])for(const z of [-.20,.20])box(group,.07,.045,.07,iron,x,.024,z);
 for(const x of [-.31,.31])for(const z of [-.251,.251])box(group,.055,.38,.025,brass,x,.19,z);
 box(group,w+.026,.035,d+.026,iron,0,.36,0);
 // Interior fabric piles are visible under a real hinged lid.
 box(group,.74,.035,.39,dark,0,.39,0);
 for(const [i,color] of [0x203d51,0x754d36,0x7e3047,0x37323b].entries()){
   const x=-.26+i*.17;
   for(let j=0;j<2;j++)box(clothes,.16,.035,.28,M(color),x,.412+j*.035,0).rotation.y=(i%2?.12:-.12);
 }
 group.add(clothes);lid.position.set(0,.39,-d/2);group.add(lid);
 box(lid,w+.035,.057,d+.035,dark,0,.03,d/2);
 for(let i=0;i<6;i++)box(lid,.135,.025,d+.01,wood[i%4],-.339+i*.136,.07,d/2);
 for(const x of [-.31,.31]){
   box(lid,.055,.027,d+.03,brass,x,.086,d/2);
   box(lid,.055,.065,.03,brass,x,.039,d+.005);
 }
 box(lid,.095,.085,.04,brass,0,.035,d+.015);
 const hole=box(lid,.023,.035,.009,dark,0,.034,d+.04);
 box(group,.11,.085,.035,brass,0,.309,d/2+.02);
 for(const x of [-.43,.43]){
   const handle=torus(group,.065,.012,iron,x,.23,0);handle.rotation.y=Math.PI/2;handle.scale.y=.65;
 }
 let openness=0,wanted=0;
 return {group,replace(bodyModel,lidModel){
   for(const child of [...group.children])if(child!==lid&&child!==clothes)group.remove(child);
   group.add(bodyModel);lid.clear();lid.add(lidModel);
 },setOpen(on){wanted=on?1:0;},tick(dt){openness+=(wanted-openness)*Math.min(1,dt*5);lid.rotation.x=-openness*1.77;},get openness(){return openness;},
   handle(){return group.localToWorld(new THREE.Vector3(0,.45,.27));},contents(){return group.localToWorld(new THREE.Vector3(0,.47,0));}};
}
const palette={
 mercer:{"Blackened umber":0x142638,"Burnished leather":0x262b33,"Oxblood":0xc3b69c,"Tobacco leather":0x163047,"Indigo |":0x263d52,"Indigo thread":0x2e4552,"Golden saddle":0x9b753d},
 ashcroft:{"Blackened umber":0x392f2a,"Burnished leather":0x5e4432,"Oxblood":0xe5d8b7,"Tobacco leather":0x665044,"Indigo |":0x343130,"Indigo thread":0x554e40,"Golden saddle":0x938877},
 addie:{"Blackened umber":0x733f52,"Burnished leather":0x623b48,"Oxblood":0xe3c9ae,"Tobacco leather":0x7a4e5e,"Indigo |":0x513b47,"Indigo thread":0xa47887,"Golden saddle":0xc7a993},
 silas:{"Blackened umber":0x17131b,"Burnished leather":0x2d2433,"Oxblood":0x9d192d,"Tobacco leather":0x211e2d,"Indigo |":0x272332,"Indigo thread":0x493a50,"Golden saddle":0xc7a15d}
};
function fallbackHats(id){
 const g=new THREE.Group(),navy=M(0x182b43),black=M(0x191522),gold=M(0xc1a05e,.65,.4),cream=M(0xe2c7a4),wine=M(0x813449),brown=M(0x4b3c32);
 if(id==="mercer"){
   cyl(g,.133,.124,.105,navy,0,.065,0,1.02);cyl(g,.134,.134,.029,gold,0,.013,0,1.02);
   const brim=sphere(g,.135,black,0,-.008,.087,1,.075,.81);brim.rotation.x=-.14;
   const insignia=torus(g,.022,.006,gold,0,.066,.139);box(g,.009,.045,.007,gold,0,.052,.14);box(g,.039,.008,.007,gold,0,.038,.14);
 }else if(id==="ashcroft"){
   cyl(g,.186,.186,.022,brown,0,0,0,.82);sphere(g,.126,brown,0,.029,0,1,.88,1.02);cyl(g,.126,.126,.032,black,0,.024,0,1.04);
   for(const x of [-.043,.043])torus(g,.038,.006,gold,x,-.092,.15);
   box(g,.023,.006,.007,gold,0,-.092,.15);
 }else if(id==="addie"){
   cyl(g,.202,.195,.027,wine,0,.002,0,.93);sphere(g,.131,cream,0,.041,0,1,.75,1.1);cyl(g,.13,.13,.035,wine,0,.022,0,1.04);
   for(const [i,c] of [0xb35669,0xd88b87,0x873047].entries())sphere(g,.039,M(c),.124+i*.016,.042+i*.012,.045-i*.029,1,.7,1);
   for(const x of [-.123,.123]){const ribbon=box(g,.037,.146,.014,wine,x,-.062,-.07);ribbon.rotation.z=x>0?.16:-.16;}
 }else if(id==="silas"){
   cyl(g,.192,.18,.024,black,0,0,0,.87);cyl(g,.139,.125,.20,black,0,.105,0,.96);
   cyl(g,.132,.129,.038,wine,0,.033,0,.97);cyl(g,.141,.141,.012,black,0,.21,0,.96);
   const buckle=box(g,.036,.029,.009,gold,.064,.039,.118);buckle.rotation.z=.18;
 }
 return g;
}
function chest(id){
 const g=new THREE.Group(),gold=M(0xc2a05e,.65,.4),cream=M(0xe1c8a0),wine=M(0x8f2340),black=M(0x22202b);
 if(id==="silas"||id==="ashcroft"){
   const mat=id==="silas"?wine:black;
   for(const x of [-.044,.044]){const bow=sphere(g,.04,mat,x,.11,.105,1.35,.63,.4);bow.rotation.z=x>0?-.2:.2;}
   box(g,.025,.03,.025,mat,0,.11,.11);
   for(let i=0;i<3;i++)sphere(g,.011,gold,0,.03-i*.043,.105);
 }else if(id==="mercer"){
   for(const x of [-.076,.076])for(let j=0;j<3;j++)sphere(g,.015,gold,x,.075-j*.055,.12,1,1,.5);
   box(g,.13,.026,.016,gold,0,.13,.11);
 }else if(id==="addie"){
   // A pointed lace collar and brooch, not a loose cloth that could cut through her hands.
   for(const x of [-.048,.048]){const p=box(g,.08,.042,.017,cream,x,.105,.113);p.rotation.z=x>0?-.55:.55;}
   sphere(g,.025,gold,0,.075,.125,1,1,.45);sphere(g,.017,wine,0,.075,.139,1,1,.5);
 }
 return g;
}
// Garment geometry is authored in the normalized 1.8 m model space in Blender.
// The imported joint map provides indices; only Bob's animated bones survive.
export function bindFittedGarments(model,gltf,decorate=()=>{}){
 const variants={mercer:new THREE.Group(),ashcroft:new THREE.Group(),addie:new THREE.Group(),silas:new THREE.Group()};
 const live=new Map();model.traverse(o=>{if(o.isBone)live.set(o.name,o);});model.updateMatrixWorld(true);
 gltf.scene.updateMatrixWorld(true);
 gltf.scene.traverse(src=>{
   if(!src.isSkinnedMesh)return;
   const id=src.name.split("__")[0],group=variants[id];if(!group)return;
   const bones=src.skeleton.bones.map(b=>live.get(b.name));
   if(bones.some(b=>!b))throw Error("Missing garment joint: "+src.name);
   const geometry=src.geometry.clone();
   // The exported garment has its own neutral joint map; its vertices are
   // already in the model's metre-scale rest space.
   geometry.applyMatrix4(src.matrixWorld);
   const material=src.material.clone();
   // Fabric treatments: ivory lace, dusty mauve dress, midnight captain,
   // brown frock coat, burgundy magician. Keep source texture details.
   if(id==="addie"&&/VRayMtl1SG/.test(material.name))material.color.set(0xb97990);
   else if(id==="mercer")material.color.multiply(new THREE.Color(0xd1deea));
   else if(id==="silas")material.color.multiply(new THREE.Color(0xc6a9b5));
   material.roughness=.86;material.metalness=0;material.side=THREE.DoubleSide;
   material.opacity=1;material.transparent=false;material.depthWrite=true;material.alphaTest=0;material.alphaMap=null;
   decorate(material);
   const mesh=new THREE.SkinnedMesh(geometry,material);mesh.name=src.name;mesh.frustumCulled=false;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
   // Bind at the unchanged T-pose. Inverse matrices include the same normalized
   // root and the mesh follows model translation and rotation without double transforms.
   const inverse=bones.map(b=>b.matrixWorld.clone().invert());
   mesh.bind(new THREE.Skeleton(bones,inverse),model.matrixWorld);
 });
 if(Object.values(variants).some(g=>!g.children.length))throw Error("Incomplete fitted wardrobe");
 for(const [id,g] of Object.entries(variants)){g.name="Fitted_"+id;g.visible=false;model.add(g);}
 return variants;
}
// Work in normalized rig metres, not raw mesh coordinates. Keep the actual
// exposed forearms, wrists and an opaque lower garment beneath Addie's skirt.
function fittedOriginalIndex(m,matrix,dress=false){
 const name=m.material.name,original=m.geometry.index,a=original.array;
 if(/^(Eye sockets|Spectral)/.test(name))return original;
 const pos=m.geometry.attributes.position,p=new THREE.Vector3(),keep=new Uint8Array(pos.count);
 const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight;
 for(let j=0;j<pos.count;j++){
   p.fromBufferAttribute(pos,j).applyMatrix4(matrix);
   if(/^Aged ivory/.test(name)){
     let weight=0;
     for(let k=0;k<4;k++){
       const bone=m.skeleton.bones[si.getComponent(j,k)]?.name??"";
       if(/Head|Jaw|Neck|Hand|Finger|Thumb/.test(bone)
          ||(/ForeArm/.test(bone)&&(dress||Math.abs(p.x)>.682))
          ||(dress&&/(?:Left|Right)Arm$/.test(bone)&&Math.abs(p.x)>.325))weight+=sw.getComponent(j,k);
     }
     keep[j]=weight>.5;
   }else if(/^Indigo/.test(name))keep[j]=p.y<1.045;
   else if(/^(Antique brass|Burnished leather|Charred leather|Golden saddle|Tobacco leather)/.test(name))keep[j]=p.y<.38;
 }
 const out=[];for(let i=0;i<a.length;i+=3)if(keep[a[i]]&&keep[a[i+1]]&&keep[a[i+2]])out.push(a[i],a[i+1],a[i+2]);
 return new THREE.BufferAttribute(new a.constructor(out),1);
}
// Hat geometry was modeled about a seat just above the brow. Bake the
// Blender export transform into a rigid group, so it inherits only Head.
export function fittedHeadwear(gltf,decorate=()=>{}){
 if(!gltf)return {};
 gltf.scene.updateMatrixWorld(true);const result={};
 gltf.scene.traverse(src=>{
   const match=/^Hat_(mercer|ashcroft|addie|silas)__/.exec(src.name);
   if(!match||!src.isMesh||src.isSkinnedMesh)return;
   const id=match[1],group=result[id]??=new THREE.Group();
   group.name="FittedHat_"+id;
   const geometry=src.geometry.clone().applyMatrix4(src.matrixWorld);
   const mat=src.material.clone();mat.side=THREE.DoubleSide;decorate(mat);
   const hat=new THREE.Mesh(geometry,mat);hat.name=src.name;hat.castShadow=true;hat.receiveShadow=true;group.add(hat);
 });
 return result;
}
// Clothing-specific clearance for free-hanging arms. Only used outside
// reaching/sitting poses; the same rig stays in charge of gestures and hands.
export function clearHangingSleeves(model,id,remember=()=>{}){
 const clearance={mercer:.255,ashcroft:.245,addie:.31,silas:.25}[id];
 if(!clearance)return;
 model.updateMatrixWorld(true);
 const outwardAxis=new THREE.Vector3(0,0,1).applyQuaternion(model.getWorldQuaternion(new THREE.Quaternion()));
 for(const [side,sign] of [["Left",1],["Right",-1]]){
   const upper=model.getObjectByName("mixamorig"+side+"Arm"),hand=model.getObjectByName("mixamorig"+side+"Hand");
   if(!upper?.parent||!hand)continue;
   const h=model.worldToLocal(hand.getWorldPosition(new THREE.Vector3())),u=model.worldToLocal(upper.getWorldPosition(new THREE.Vector3()));
   const drop=u.y-h.y;
   // Leave lifted and forward-reaching hands alone.
   if(drop<.24||h.z-u.z>.21||h.z-u.z<-.22)continue;
   const delta=clearance-sign*h.x;
   if(delta<=.008)continue;
   const angle=Math.min(id==="addie"?.28:.18,Math.atan2(delta,drop));
   const axis=outwardAxis.clone().applyQuaternion(upper.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
   remember(upper);
   upper.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis,sign*angle));
   model.updateMatrixWorld(true);
 }
}
// Approximate the thighs as capsules, then gently steer an unoccupied arm
// away from the closest part of either thigh. Keep grasping arms authored.
function seatedContact(model,side){
 const joint=name=>model.getObjectByName("mixamorig"+name);
 const upper=joint(side+"Arm"),fore=joint(side+"ForeArm"),hand=joint(side+"Hand");
 if(!upper?.parent||!fore?.parent||!hand)return null;
 const world=o=>o.getWorldPosition(new THREE.Vector3());
 let nearest=null;
 for(const leg of ["Left","Right"]){
  const hip=joint(leg+"UpLeg"),knee=joint(leg+"Leg");if(!hip||!knee)continue;
  const line=new THREE.Line3(world(hip),world(knee));
  for(const t of [0,.25,.5,.75,1]){
   const point=world(fore).lerp(world(hand),t),closest=line.closestPointToPoint(point,true,new THREE.Vector3());
   const gap=point.distanceTo(closest);
   if(!nearest||gap<nearest.gap)nearest={gap,point,closest,upper,fore,hand};
  }
 }
 return nearest;
}
export function seatedArmClearance(model,side){
 model.updateMatrixWorld(true);return seatedContact(model,side)?.gap??Infinity;
}
export function clearSeatedSleeves(model,id,protectedSides=[],remember=()=>{}){
 const clearance={mercer:.13,ashcroft:.13,addie:.17,silas:.13}[id];
 if(!clearance)return;
 model.updateMatrixWorld(true);
 const rotation=model.getWorldQuaternion(new THREE.Quaternion());
 const up=new THREE.Vector3(0,1,0).applyQuaternion(rotation);
 function aim(bone,end,offset,maxAngle){
  const origin=bone.getWorldPosition(new THREE.Vector3()),dir=end.getWorldPosition(new THREE.Vector3()).sub(origin);
  if(dir.lengthSq()<1e-8)return;
  const q=new THREE.Quaternion().setFromUnitVectors(dir.clone().normalize(),dir.add(offset).normalize());
  const angle=q.angleTo(new THREE.Quaternion());if(angle<1e-5)return;
  q.slerp(new THREE.Quaternion(),1-Math.min(1,maxAngle/angle));
  const parent=bone.parent.getWorldQuaternion(new THREE.Quaternion());
  remember(bone);bone.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent));
  model.updateMatrixWorld(true);
 }
 for(const [side,sign] of [["Left",1],["Right",-1]]){
  if(protectedSides.includes(side))continue;
  const out=new THREE.Vector3(sign,0,0).applyQuaternion(rotation);
  const offset=gap=>up.clone().multiplyScalar(Math.max(0,clearance-gap)*1.15).addScaledVector(out,Math.max(0,clearance-gap)*.85);
  let c=seatedContact(model,side);if(!c||c.gap>=clearance)continue;
  aim(c.upper,c.fore,offset(c.gap),.31);
  c=seatedContact(model,side);if(c&&c.gap<clearance)aim(c.fore,c.hand,offset(c.gap),.40);
 }
}
function tailoredTrousers(m,matrix,dress=false){
 if(!/^Indigo/.test(m.material.name))return null;
 const pos=m.geometry.attributes.position.clone(),inverse=matrix.clone().invert(),p=new THREE.Vector3();
 for(let i=0;i<pos.count;i++){
   p.fromBufferAttribute(pos,i).applyMatrix4(matrix);
   const blend=THREE.MathUtils.smoothstep(p.y,.44,.86);
   const center=Math.sign(p.x)*.105;
   // Slim each leg around its own centre, rather than collapsing both legs inward.
   p.x=center+(p.x-center)*(1-(dress?.22:.12)*blend);
   p.z=.01+(p.z-.01)*(1-(dress?.18:.10)*blend);
   p.applyMatrix4(inverse);pos.setXYZ(i,p.x,p.y,p.z);
 }
 return pos;
}
export function createWardrobe(model,head,fittedGLTF=null,decorate=()=>{}){
 const variants={},parts=[],headWear=/^(Antique brass|Blackened umber|Burnished leather|Charred leather|Golden saddle|Turquoise inlay)/;
 model.updateMatrixWorld(true);
 const spine=model.getObjectByName("mixamorigSpine2");
 // Preserve the original indices and material colors for exact restoration.
 // Build separate masks for the procedural fallback and the fitted wardrobe.
 model.traverse(m=>{
  if(!m.isSkinnedMesh||!m.material?.color||!m.geometry.index)return;
  const original=m.geometry.index,headIndex=m.skeleton.bones.indexOf(head);
  let alternate=original;
  if(headWear.test(m.material.name)&&headIndex>=0){
   const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight;
   const hatVertex=j=>si.getX(j)===headIndex&&sw.getX(j)>.9;
   const a=original.array,out=[];for(let i=0;i<a.length;i+=3)if(![a[i],a[i+1],a[i+2]].every(hatVertex))out.push(a[i],a[i+1],a[i+2]);
   alternate=new THREE.BufferAttribute(new a.constructor(out),1);
  }
  // Skinned bind coordinates differ from the mesh object transform in this GLB.
  const matrix=model.matrixWorld.clone().invert().multiply(m.skeleton.bones[0].matrixWorld).multiply(m.skeleton.boneInverses[0]).multiply(m.bindMatrix);
  parts.push({m,original,alternate,fitted:fittedOriginalIndex(m,matrix),dress:fittedOriginalIndex(m,matrix,true),originalPosition:m.geometry.attributes.position,tailoredPosition:tailoredTrousers(m,matrix),dressPosition:tailoredTrousers(m,matrix,true),color:m.material.color.clone(),visible:m.visible});
 });
 let fitted=null;
 if(fittedGLTF){try{fitted=bindFittedGarments(model,fittedGLTF,decorate);}catch(e){console.warn("Fitted wardrobe unavailable; original outfits retained",e);}}
 const fittedHats=fittedHeadwear(fittedGLTF,decorate);
 for(const id of Object.keys(palette)){
   const hat=fittedHats[id]??fallbackHats(id),vest=chest(id);
   model.add(hat);hat.position.copy(head.getWorldPosition(new THREE.Vector3())).add(fittedHats[id]?new THREE.Vector3(0,.16,.017):new THREE.Vector3(0,.15,.035));model.updateMatrixWorld(true);head.attach(hat);
   if(spine){model.add(vest);vest.position.copy(spine.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0,.045,.058));model.updateMatrixWorld(true);spine.attach(vest);}
   hat.visible=false;vest.visible=false;variants[id]={hat,vest};
 }
 let active="bob";
 return {set(id){
   if(id!=="bob"&&!Object.hasOwn(variants,id))return false;
   for(const {m,original,alternate,fitted:replacement,dress,originalPosition,tailoredPosition,dressPosition,color,visible} of parts){
     m.geometry.setIndex(id==="bob"?original:fitted?(id==="addie"?dress:replacement):alternate);
     if(tailoredPosition)m.geometry.setAttribute("position",id!=="bob"&&fitted?(id==="addie"?dressPosition:tailoredPosition):originalPosition);
     m.visible=visible;
     const tint=Object.entries(palette[id]??{}).find(([key])=>m.material.name.startsWith(key));
     if(fitted&&id!=="bob"&&/^Indigo/.test(m.material.name))m.material.color.set(id==="addie"?0x4b3441:id==="ashcroft"?0x4c4037:0x272b32);
     else if(fitted&&id!=="bob"&&!/^(Aged ivory|Eye sockets|Spectral)/.test(m.material.name))m.material.color.set(0x382d29);
     else if(tint)m.material.color.set(tint[1]);else m.material.color.copy(color);
   }
   for(const [key,{hat,vest}] of Object.entries(variants)){hat.visible=key===id;vest.visible=!fitted&&key===id;}
   if(fitted)for(const [key,group] of Object.entries(fitted))group.visible=key===id;
   active=id;return true;
 },get active(){return active;},get variantCount(){return Object.keys(variants).length;},get fitted(){return !!fitted;}};
}

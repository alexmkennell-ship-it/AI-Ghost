// Original weathered bovine skull, lying dorsal-side up. The orbital and
// nasal cavities are recessed into the actual mesh, not black eyeball meshes.
import * as THREE from "three";

const bone = new THREE.Color(0xd6cbbc);
const cavity = new THREE.Color(0x33291f);
const hornBase = new THREE.Color(0xa8987b);
const hornTip = new THREE.Color(0x665749);
const material = new THREE.MeshStandardMaterial({vertexColors:true,roughness:1});
const {sin,cos,PI,abs,sqrt,max,min} = Math;
const clamp=(v,a=0,b=1)=>max(a,min(b,v));
const smooth=(v)=>{v=clamp(v);return v*v*(3-2*v);};
const distance=(a,b)=>Math.atan2(sin(a-b),cos(a-b));
const grain=(x,y,z)=>sin(x*421+z*120)*sin(z*293-y*303)*.035+sin(x*61+y*83+z*113)*.042;
function mesh(name,positions,colors,indices){
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  const m=new THREE.Mesh(g,material);m.name=name;return m;
}
// Cross sections from the occiput to the incisive bone: broad forehead,
// pronounced orbital processes, a pinched bridge, and a long tapered muzzle.
// z, half-width, bottom, top
const profile=[
 [-.139,.011,.040,.104],[-.122,.063,.019,.128],[-.086,.090,.012,.150],
 [-.045,.105,.015,.159],[-.010,.113,.029,.153],[.025,.098,.030,.144],
 [.059,.069,.024,.119],[.102,.054,.017,.101],[.149,.047,.012,.081],
 [.195,.038,.011,.060],[.226,.030,.012,.047],[.245,.023,.017,.037],
 [.253,.005,.024,.032],
];
function section(z){
  let i=0;while(i<profile.length-2&&z>profile[i+1][0])i++;
  const a=profile[i],b=profile[i+1],t=clamp((z-a[0])/(b[0]-a[0]));
  // Hermite across the measured sections keeps the bony ridges continuous.
  return [1,2,3].map(k=>{
    const p=profile[max(0,i-1)],q=profile[min(profile.length-1,i+2)];
    const m0=(b[k]-p[k])/(b[0]-p[0])*(b[0]-a[0]);
    const m1=(q[k]-a[k])/(q[0]-a[0])*(b[0]-a[0]);
    return (2*t*t*t-3*t*t+1)*a[k]+(t*t*t-2*t*t+t)*m0+(-2*t*t*t+3*t*t)*b[k]+(t*t*t-t*t)*m1;
  });
}
function skullShell(){
  const P=[],C=[],I=[],rows=112,cols=96;
  for(let i=0;i<=rows;i++){
    const z=THREE.MathUtils.lerp(profile[0][0],profile.at(-1)[0],i/rows);
    const [w,low,high]=section(z),cy=(low+high)/2,ry=(high-low)/2;
    for(let j=0;j<=cols;j++){
      const a=j/cols*2*PI;
      // An angular brow and flattened dorsal plate, rather than a smooth ball.
      const angle=sin(a),side=cos(a);
      const x=w*Math.sign(side)*abs(side)**.82;
      const y=cy+ry*Math.sign(angle)*abs(angle)**.76;
      let inset=0,shade=0,ridge=0;
      // Large lateral/forward-facing deep orbits. An elongated brow rim
      // above each opening and the zygomatic arch below frame the cavity.
      for(const s of [-1,1]){
        const middle=s===1?.28:PI-.28;
        const d=sqrt(((z+.007)/.051)**2+(distance(a,middle+(s===1?1:-1)*(z+.007)*3)/.71)**2);
        const hollow=smooth((1.04-d)/.53);
        inset=max(inset,hollow*.77);
        shade=max(shade,smooth((.92-d)/.52)*.89);
        ridge=max(ridge,Math.exp(-(((d-1.01)/.16)**2))*.115);
        // Paired, narrow nasal fossae running toward the open muzzle.
        const nd=sqrt(((z-.167)/.077)**2+(distance(a,PI/2+s*.49)/.31)**2);
        inset=max(inset,smooth((1.0-nd)/.44)*.76);
        shade=max(shade,smooth((.96-nd)/.56)*.88);
        ridge=max(ridge,Math.exp(-(((nd-1.0)/.14)**2))*.055);
        // Maxillary fossa under the cheekbone.
        const cheek=sqrt(((z-.075)/.043)**2+(distance(a,s===1?-.33:PI+.33)/.39)**2);
        inset=max(inset,smooth((1-cheek)/.64)*.37);
        shade=max(shade,smooth((1-cheek)/.7)*.4);
      }
      const irregular=1+.018*sin(z*154+a*7)+.012*cos(z*97-a*9);
      const xx=x*(1-inset+ridge)*irregular;
      const yy=cy+(y-cy)*(1-inset+ridge)*irregular;
      P.push(xx,yy,z+.0009*sin(a*5+z*152));
      const color=bone.clone().lerp(cavity,shade);
      const suture=abs(x-.003*sin(z*165))<.0014&&z<.03&&angle>.8?.12:0;
      color.multiplyScalar(1+grain(xx,yy,z)-suture);C.push(color.r,color.g,color.b);
    }
  }
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
    const k=i*(cols+1)+j;I.push(k,k+1,k+cols+2,k,k+cols+2,k+cols+1);
  }
  for(const end of [0,rows]){
    const z=profile[end===0?0:profile.length-1][0];
    const [,low,high]=section(z),c=P.length/3;P.push(0,(low+high)/2,z);C.push(bone.r,bone.g,bone.b);
    for(let j=0;j<cols;j++){const k=end*(cols+1)+j;I.push(c,end===0?k+1:k,end===0?k:k+1);}
  }
  return mesh("Cranium, recessed orbital and nasal cavities",P,C,I);
}
// Variable-width organic bone along a curved centreline. Rings get smaller
// along the horns, unlike the uniform torus used for the old placeholder.
function curvedBone(name,points,radii,flatten=1,horn=false){
  const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  const rows=54,cols=20,frames=path.computeFrenetFrames(rows,false),P=[],C=[],I=[];
  for(let i=0;i<=rows;i++){
    const t=i/rows,f=t*(radii.length-1),k=min(radii.length-2,Math.floor(f)),r=THREE.MathUtils.lerp(radii[k],radii[k+1],f-k);
    const p=path.getPointAt(t),n=frames.normals[i],b=frames.binormals[i];
    for(let j=0;j<=cols;j++){
      const a=j*2*PI/cols;
      const bump=1+.025*sin(a*5+t*38)+(horn?.055*sin(t*145+a*.4)*(1-t):.016*sin(t*51+a*3));
      const v=p.clone().addScaledVector(n,cos(a)*r*bump).addScaledVector(b,sin(a)*r*flatten*bump);
      P.push(...v.toArray());
      const c=(horn?hornBase.clone().lerp(hornTip,t**1.5):bone.clone()).multiplyScalar(1+grain(v.x,v.y,v.z));
      C.push(c.r,c.g,c.b);
    }
  }
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
    const k=i*(cols+1)+j;I.push(k,k+1,k+cols+2,k,k+cols+2,k+cols+1);
  }
  for(const end of [0,rows]){
    const p=path.getPointAt(end/rows),c=P.length/3;P.push(...p.toArray());const color=horn?(end?hornTip:hornBase):bone;C.push(color.r,color.g,color.b);
    for(let j=0;j<cols;j++){const k=end*(cols+1)+j;I.push(c,end===0?k+1:k,end===0?k:k+1);}
  }
  return mesh(name,P,C,I);
}
export function cowSkull(){
  const g=new THREE.Group();g.name="Weathered cattle skull";g.add(skullShell());
  for(const s of [-1,1]){
    g.add(curvedBone("Tapered horn",[[s*.067,.105,-.092],[s*.117,.11,-.103],[s*.18,.097,-.119],[s*.231,.103,-.157],[s*.257,.14,-.193],[s*.257,.187,-.210]],[.035,.030,.023,.014,.007,.0006],.91,true));
    g.add(curvedBone("Zygomatic arch",[[s*.077,.049,-.064],[s*.108,.048,-.030],[s*.116,.046,.013],[s*.084,.041,.061],[s*.045,.040,.098]],[.016,.014,.012,.010,.006],.75));
    g.add(curvedBone("Supraorbital brow",[[s*.068,.129,-.074],[s*.091,.140,-.045],[s*.105,.130,-.010],[s*.09,.115,.033],[s*.052,.093,.066]],[.013,.013,.010,.009,.004],.9));
    g.add(curvedBone("Nasal bone edge",[[s*.038,.101,.075],[s*.040,.086,.115],[s*.032,.070,.163],[s*.024,.050,.220],[s*.015,.034,.249]],[.006,.005,.004,.004,.002],.7));
  }
  return g;
}

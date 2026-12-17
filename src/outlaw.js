// Dust & Brass. All measurements use Bob's FBX bind space, front toward +Z.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const {sin,cos,PI,abs}=Math, tau=2*PI;
const v=(...xyz)=>new T.Vector3(...xyz);

// Repeatable scuffs, fibre grain and broad variations in the dye.
function hide(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const c=canvas.getContext('2d');
  let seed=735;
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  c.fillStyle='#bababa';c.fillRect(0,0,512,512);
  for(let i=0;i<1300;i++){
    const x=rnd()*512,y=rnd()*512,r=2+36*rnd();
    c.fillStyle=rnd()<.5?'#fff2':'#160f090e';
    c.beginPath();c.ellipse(x,y,r,.45*r,rnd(),0,tau);c.fill();
  }
  for(let i=0;i<2200;i++){
    const x=rnd()*512,y=rnd()*512;
    c.strokeStyle=rnd()<.5?'#fff4':'#29170434';c.lineWidth=.3+rnd();
    c.beginPath();c.moveTo(x,y);c.lineTo(x+rnd()*15,y-rnd()*5);c.stroke();
  }
  const img=c.getImageData(0,0,512,512);
  for(let i=0;i<img.data.length;i+=4){
    const g=img.data[i]+(rnd()-.5)*65;
    img.data[i]=img.data[i+1]=img.data[i+2]=g;
  }
  c.putImageData(img,0,0);
  const map=new T.CanvasTexture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return map;
}

export function dressOutlaw(model){
  const joints={};
  model.updateMatrixWorld(true);
  model.traverse(o=>{if(o.isBone)joints[o.name.replace(/^mixamorig:?/,'')]??=o});
  const map=hide();
  const mat=(color,roughness=.84,metalness=0,emissive=0)=>new T.MeshStandardMaterial({
    color,roughness,metalness,emissive,side:T.DoubleSide,map,bumpMap:map,bumpScale:.026
  });
  const coat=mat(0x673e2b),lapel=mat(0x965532),edge=mat(0xcb8952),dark=mat(0x281916),
    jeans=mat(0x435169),seam=mat(0x727887),boot=mat(0x603622,.62),
    felt=mat(0x493127,.97),rust=mat(0xad231e),fold=mat(0x67171c),cream=mat(0xffcd86),
    gold=mat(0xffba54,.37,.54,0x301704),steel=mat(0x99a3a5,.44,.56),
    turquoise=mat(0x3fb3a4,.36,.15,0x07342d);
  // Bake all the small trims together per bone and material for mobile.
  const parts=new Map();
  let accessory='Base';
  function add(j,m,g){
    if(!j)return;
    if(!parts.has(j))parts.set(j,new Map());
    const slots=parts.get(j);
    if(!slots.has(accessory))slots.set(accessory,new Map());
    const batch=slots.get(accessory);
    if(!batch.has(m))batch.set(m,[]);
    if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
    batch.get(m).push(g);
  }
  function oval(j,m,x,y,z,a,b,c,tilt=0){
    add(j,m,new T.SphereGeometry(1,16,10).scale(a,b,c).rotateZ(tilt).translate(x,y,z));
  }
  function line(j,m,r,points,closed=false){
    const path=new T.CatmullRomCurve3(points.map(p=>v(...p)),closed);
    add(j,m,new T.TubeGeometry(path,Math.max(6,points.length*3),r,6,closed));
  }
  function panel(j,m,rows,n=32,warp=null){
    const p=[],uv=[],ix=[];
    for(let i=0;i<rows.length;i++)for(let k=0;k<=n;k++){
      const u=k/n,[y,rx,rz,cx=0,cz=0,start=0,end=tau]=rows[i],a=start+(end-start)*u;
      let xyz=[cx+rx*sin(a),y,cz+rz*cos(a)];
      if(warp)xyz=warp(xyz,a,i,u);
      p.push(...xyz);uv.push(u,i/(rows.length-1));
      const t=p.length/3-1;
      if(i&&k)ix.push(t-n-2,t-n-1,t,t-n-2,t,t-1);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(ix);g.computeVertexNormals();add(j,m,g);
  }
  function patch(j,m,points){
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
    const g=new T.ShapeGeometry(shape),p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const pt=points.find(([x,y])=>Math.hypot(x-p.getX(i),y-p.getY(i))<1e-5);
      p.setZ(i,pt[2]);
    }
    g.computeVertexNormals();add(j,m,g);
  }
  function star(j,x,y,z,r){
    const pts=Array.from({length:10},(_,i)=>{
      const a=i*PI/5,l=i%2?r*.47:r;
      return [x+sin(a)*l,y+cos(a)*l,z];
    });
    patch(j,gold,pts);
    pts.forEach(([a,b],i)=>{if(!(i%2))oval(j,gold,a,b,z,.016,.016,.016)});
    oval(j,turquoise,x,y,z+.01,.035,.035,.02);
  }
  const H=joints.Head,C=joints.Spine2||joints.Spine1,P=joints.Hips;
  // The original eyeballs share the skull's bone material. Seat the
  // replacements behind the orbital rims, on the same joint as the hat.
  const sockets=new T.MeshBasicMaterial({color:0x080f12,toneMapped:false});
  const glow=new T.MeshBasicMaterial({color:0x37eab7,toneMapped:false});
  const spark=new T.MeshBasicMaterial({color:0xeafffb,toneMapped:false});
  if(H){
    model.traverse(o=>{if(o.isSkinnedMesh&&o.name==='Group31784')o.visible=false});
    for(const s of [-1,1]){
      oval(H,sockets,s*.166,.096,.571,.114,.097,.07);
      oval(H,glow,s*.163,.096,.634,.052,.058,.022);
      oval(H,spark,s*.162,.098,.651,.029,.036,.012);
    }
  }
  accessory='Hat';
  // Rolled felt brim with a narrow welt and a pinched, recessed crown.
  function brim(a,r,h=0){
    const x=sin(a)*r,z=cos(a)*r;
    return [1.26*x,.215+.34*abs(x)**3-.105*z-.05*x+h,.27+1.04*z];
  }
  const ring=fn=>Array.from({length:48},(_,i)=>fn(i*tau/48));
  panel(H,felt,[[0],[0],[0],[0],[0],[0],[0],[0]],72,(_,a,i)=>
    brim(a,[.3,.53,.76,.96,1,1,.78,.3][i],i>=5?-.05:0));
  line(H,lapel,.023,ring(a=>brim(a,1,-.02)),true);
  panel(H,felt,[[.15,.612,.569],[.35,.604,.551],[.64,.56,.49],[.77,.5,.44],
    [.81,.424,.38],[.73,.3,.29],[.714,.001,.001]],64,([x,y,z],a,i)=>
    [x*(1-.23*Math.max(0,cos(a))*(i>=2?1:0)),y-.1*z-.08*x-(i>=3?.078*cos(a)**4:0),.27+z]);
  panel(H,dark,[[.22,.625,.58],[.37,.616,.565]],48,([x,y,z])=>[x,y-.1*z-.06*x,.27+z]);
  line(H,edge,.014,ring(a=>[.62*sin(a),.36-.057*cos(a)-.036*sin(a),.27+.57*cos(a)]),true);
  for(let i=-3;i<=3;i++){
    const a=i*.42;
    oval(H,gold,.625*sin(a),.29-.057*cos(a)-.036*sin(a),.27+.58*cos(a),.038,.038,.032);
  }
  accessory='Feather';
  // A hawk feather tucked behind a turquoise concho.
  patch(H,cream,[[.5,.35,.58],[.55,.66,.5],[.78,.89,.37],[.99,1,.29],[.88,.81,.36],[.76,.74,.42],[.83,.76,.41],[.71,.59,.51]]);
  line(H,dark,.017,[[.52,.32,.605],[.69,.665,.51],[.963,.977,.315]]);
  for(let i=0;i<3;i++)line(H,coat,.028,[[.566+i*.096,.59+i*.105,.57-i*.055],[.71+i*.084,.62+i*.099,.541-i*.063]]);
  oval(H,gold,.53,.33,.593,.106,.116,.045);
  oval(H,turquoise,.53,.33,.627,.067,.082,.03);

  accessory='Base';
  // Cutaway waistcoat and folded lapels. Keep an open V over the ribs.
  // Match the widest ribs below the sternum before tapering to the belt.
  // Derive trim depth from the same cross-sections as the leather.
  const jacket=[[-.84,.42,.36,.21],[-.95,.78,.47,.45],[-1.1,.925,.56,.55],[-1.35,.889,.605,.52],
    [-1.74,.88,.655,.39],[-2.04,.883,.692,.242],[-2.26,.853,.646,.176],
    [-2.37,.829,.589,.15],[-2.55,.795,.503,.14],[-2.7,.86,.52,.14]];
  const chest=(x,y)=>{
    const i=Math.max(1,jacket.findIndex(r=>r[0]<=y));
    const a=jacket[i-1],b=jacket[i],t=(y-a[0])/(b[0]-a[0]);
    const width=a[1]+t*(b[1]-a[1]),depth=a[2]+t*(b[2]-a[2]);
    return .083+depth*Math.sqrt(Math.max(0,1-(x/width)**2));
  };
  panel(C,coat,jacket.map(([y,x,z,a])=>[y,x,z,0,.083,a,tau-a]),56,([x,y,z],a,i)=>
    [x,y+(i===jacket.length-1?.18*abs(x):0),z+.012*sin(a*12)*sin(i)]);
  for(const s of [-1,1]){
    const onVest=(pts,lift)=>pts.map(([x,y])=>[s*x,y,chest(x,y)+lift]);
    const cut=onVest([[.26,-.91],[.705,-1.07],[.639,-1.3],[.77,-1.355],[.514,-1.8],[.213,-2.1],[.346,-1.741],[.407,-1.41]],.072);
    patch(C,lapel,cut);line(C,edge,.014,cut,true);
    line(C,edge,.016,onVest([[.22,-2.04],[.147,-2.26],[.13,-2.4],[.115,-2.65],[.54,-2.59],[.79,-2.55]],.02));
    for(let i=0;i<3;i++){
      const y=-2.119-.182*i;
      oval(C,gold,.23*s,y,chest(.23,y)+.024,.04,.04,.028);
    }
    line(C,dark,.034,onVest([[.41,-2.131],[.58,-2.086],[.725,-2.044]],.026));
  }
  accessory='Badge';
  star(C,.541,-1.531,.712,.174);
  accessory='Sling';
  const beltPath=[[-.69,-1.01],[-.641,-1.29],[-.511,-1.73],[-.373,-2.14],[-.331,-2.35],[-.32,-2.56]];
  line(C,dark,.105,beltPath.map(([x,y])=>[x,y,chest(x,y)+.126]));
  for(let i=0;i<6;i++){
    const y=-1.24-.178*i,x=-.66+.052*i,z=chest(x,y)+.224;
    line(C,gold,.048,[[x-.085,y-.022,z],[x+.082,y+.025,z]]);
    oval(C,edge,x+.093,y+.028,z,.061,.046,.046,.3);
  }
  accessory='Bandana';
  // Pleated red neckerchief with a stitched border and two torn ends.
  panel(C,rust,[[-.69,.328,.312,0,.115],[-.777,.448,.39,0,.123],[-.874,.462,.386,0,.127],
    [-.922,.581,.446,0,.148],[-1.059,.619,.509,0,.15],[-1.091,.582,.557,0,.151]],40,
    ([x,y,z],a,i)=>[x,y+.05*sin(a*2)-.12*Math.max(cos(a),0)**3*i/5,z]);
  const bib=[[-.5,-.978,.569],[-.305,-1.293,.749],[.075,-1.718,.81],[.29,-1.28,.729],[.502,-1.046,.61],[.032,-1.094,.788]];
  patch(C,rust,bib);
  line(C,cream,.012,[[-.417,-1.065,.671],[-.26,-1.294,.779],[.064,-1.634,.83],[.26,-1.261,.759],[.424,-1.102,.688]]);
  line(C,fold,.026,[[-.441,-.91,.437],[-.21,-1.003,.585],[.11,-1.051,.641],[.415,-.93,.464]]);
  for(let i=0;i<5;i++)oval(C,cream,-.19+.079*i,-1.214-.043*i,.804,.017,.029,.014,.64);
  oval(C,fold,-.51,-.936,.4,.163,.135,.133);
  patch(C,rust,[[-.52,-.85,.375],[-1.22,-.92,.086],[-1.07,-1.01,.159],[-1.16,-1.15,.149],[-.49,-1.018,.434]]);
  accessory='Base';
  // The pelvis and leg meshes are completely inside the clothing. Skip
  // drawing them so their rigid edges cannot poke through a bent joint.
  const bounds=new T.Box3(),inverseRoot=model.matrixWorld.clone().invert();
  model.traverse(o=>{
    if(!o.isSkinnedMesh||!o.geometry.boundingBox)return;
    bounds.copy(o.geometry.boundingBox).applyMatrix4(new T.Matrix4().multiplyMatrices(inverseRoot,o.matrixWorld));
    if(bounds.max.y < -2.53 && bounds.min.x > -1.6 && bounds.max.x < 1.6)o.visible=false;
  });
  // Sculpted seat. Raise the centre hem into the inseam.
  panel(P,jeans,[[-2.52,.77,.46,0,.07],[-2.86,.922,.572,0,.07],[-3.15,1.012,.618,0,.07],
    [-3.391,1.047,.543,0,.06],[-3.781,.931,.468,0,.06],[-3.83,.69,.36,0,.06],[-3.847,.44,.205,0,.05],[-3.86,.02,.01,0,.05]],40,
    ([x,y,z],a,i)=>[x,y+(i===4?.105*Math.exp(-x*x*8):0),z]);
  panel(P,dark,[[-2.52,.896,.555,0,.08],[-2.58,.952,.606,0,.08],[-2.88,.979,.629,0,.08],[-2.921,.95,.593,0,.08]],40,
    ([x,y,z])=>[x,y+.114*x,z]);
  for(const dy of [-2.57,-2.876])line(P,edge,.017,ring(a=>[.97*sin(a),dy+.11*sin(a),.08+.625*cos(a)]),true);
  for(const a of [-1.3,-.98,-.66,.66,.98,1.3]){
    const x=.983*sin(a);
    line(P,boot,.052,[[x,-2.51+.11*x,.08+.638*cos(a)],[x,-2.913+.11*x,.08+.654*cos(a)]]);
    oval(P,gold,x,-2.708+.11*x,.09+.686*cos(a),.039,.039,.036);
  }
  oval(P,gold,0,-2.717,.72,.332,.231,.065,.093);
  oval(P,dark,0,-2.717,.76,.279,.185,.052,.093);
  star(P,0,-2.717,.827,.142);
  line(P,gold,.018,[[.315,-2.72,.743],[.623,-3.111,.722],[.893,-3.108,.528],[1.038,-2.861,.275]]);
  accessory='Holster';
  // Shaped holster, flap, keeper, grip and metal cap.
  panel(P,boot,[[-2.886,.249,.255,-1.049,.32],[-3.057,.268,.287,-1.071,.341],[-3.356,.235,.253,-1.116,.35],
    [-3.829,.165,.183,-1.158,.361],[-3.954,.105,.096,-1.154,.349],[-3.99,.001,.001,-1.148,.349]]);
  line(P,dark,.105,[[-1.063,-2.958,.308],[-1.031,-2.641,.28],[-1.224,-2.53,.213]]);
  line(P,steel,.04,[[-1.225,-2.434,.21],[-1.318,-2.582,.219]]);
  line(P,edge,.02,[[-1.293,-2.894,.354],[-1.06,-2.955,.589],[-.851,-2.882,.429]]);
  line(P,dark,.065,[[-1.32,-3.237,.381],[-1.099,-3.273,.61],[-.92,-3.246,.514]]);
  oval(P,gold,-1.099,-3.27,.67,.058,.058,.039);

  for(const s of [-1,1]){
    accessory='Base';
    const side=s>0?'Left':'Right',thigh=joints[side+'UpLeg'],shin=joints[side+'Leg'],foot=joints[side+'Foot'];
    const mirror=pts=>pts.map(([x,y,z])=>[s*x,y,z]);
    const leg=(joint,m,rows)=>panel(joint,m,rows.map(([y,x,r,d,z])=>[y,r,d,x*s,z]),28,
      ([x,y,z],a,i)=>[x,y+.05*sin(a*2+i*1.34),z+.012*cos(6*a+i)]);
    leg(thigh,jeans,[[-3.04,.61,.317,.37,.069],[-3.36,.589,.49,.538,.091],[-3.68,.579,.528,.52,.074],
      [-4.11,.6,.46,.465,.06],[-4.69,.602,.39,.41,.062],[-5.12,.575,.356,.37,.046],
      [-5.265,.564,.378,.395,.043],[-5.39,.564,.334,.357,.056],[-5.53,.557,.357,.364,.042],
      [-5.689,.563,.337,.35,.03],[-5.84,.558,.299,.291,.02],[-5.92,.56,.16,.16,.02]]);
    leg(shin,jeans,[[-5.559,.564,.311,.305,.01],[-5.755,.562,.341,.349,.023],[-5.93,.56,.34,.319,-.013],
      [-6.09,.55,.363,.349,-.033],[-6.22,.541,.351,.326,-.051],[-6.36,.531,.39,.354,-.061],[-6.56,.53,.329,.32,-.069],[-6.81,.51,.303,.294,-.081]]);
    line(thigh,seam,.012,mirror([[.922,-3.66,.455],[.921,-4.07,.401],[.862,-4.72,.361],[.832,-5.23,.328],[.8,-5.65,.291]]));
    accessory='Coat tails';
    // Split riding coat. Each panel rides its corresponding thigh.
    const tail=[[-2.82,.61,.45,.523,0],[-3.27,.59,.59,.653,.04],[-3.88,.579,.609,.62,.03],
      [-4.66,.62,.63,.593,-.108],[-5.68,.66,.702,.62,-.334],[-5.975,.68,.729,.633,-.409]];
    panel(thigh,coat,tail.map(([y,x,r,d,z])=>[y,r,d,s*x,z,s*.746,s*4.43]),38,
      ([x,y,z],a,i,u)=>[x+.034*sin(a*8)*i/5,y+(i===5?.585*(1-u)**6+.062*sin(24*a):0),z+.067*sin(7*a)*i/5]);
    line(thigh,lapel,.032,mirror(tail.map(([y,x,r,d,z],i)=>[x+.68*r,y+(i===5?.573:0),z+.74*d-.055*i/5])));
    accessory='Base';
    // Scalloped boot tops, raised leather piping and heel spurs.
    leg(shin,boot,[[-6.439,.54,.405,.394,-.055],[-6.625,.534,.417,.398,-.064],[-6.96,.516,.365,.342,-.102],
      [-7.386,.496,.306,.292,-.112],[-7.514,.49,.334,.313,-.13],[-7.724,.483,.316,.316,-.138],[-7.916,.477,.311,.351,-.139]]);
    line(shin,edge,.028,ring(a=>[s*.54+.411*sin(a),-6.435+.086*sin(a)**2,.398*cos(a)-.055]),true);
    for(const sign of [-1,1])line(shin,lapel,.024,mirror([[.54+.286*sign,-6.524,.225],[.54+.151*sign,-6.732,.316],[.513+.119*sign,-6.997,.224],[.512,-7.161,.208]]));
    line(shin,dark,.077,mirror([[.802,-7.481,-.081],[.493,-7.55,.213],[.227,-7.498,-.073]]));
    oval(shin,gold,.719*s,-7.491,.139,.076,.077,.059);
    const shoe=rows=>rows.map(([y,w,l,z])=>[y,w,l,.452*s,z]);
    panel(foot,boot,shoe([[-7.608,.25,.276,-.136],[-7.795,.306,.41,-.046],[-7.926,.326,.619,.151],[-7.992,.326,.776,.291],[-8.121,.329,.809,.287]]));
    panel(foot,dark,shoe([[-8.102,.342,.833,.288],[-8.187,.35,.833,.288],[-8.214,.31,.804,.281],[-8.216,.001,.001,.28]]));
    oval(foot,dark,.46*s,-8.175,-.237,.311,.12,.33);
    line(foot,steel,.034,mirror([[.751,-7.998,-.114],[.703,-8,-.427],[.47,-8,-.613],[.47,-7.947,-.749]]));
    oval(foot,gold,.471*s,-7.939,-.762,.035,.116,.116);
  }
  const wardrobe=new Map();
  for(const [joint,slots] of parts)for(const [name,batch] of slots){
    const group=new T.Group();
    group.name='Outlaw_'+joint.name+'_'+name;
    if(!wardrobe.has(name))wardrobe.set(name,[]);
    wardrobe.get(name).push(group);
    const inverse=new T.Matrix4().copy(joint.matrixWorld).invert().multiply(model.matrixWorld);
    for(const [m,list] of batch){
      const geo=mergeGeometries(list);
      // Tip the front of the brim up without separating the feather.
      if(name==='Hat'||name==='Feather'){
        geo.translate(0,-.215,-.27).rotateX(-.145).translate(0,.289,.27);
      }
      geo.applyMatrix4(inverse);
      const mesh=new T.Mesh(geo,m);
      mesh.castShadow=true;
      group.add(mesh);
    }
    joint.add(group);
  }
  // Project sole and heel contact points through the two animated feet.
  // Only compensate penetration. Preserve any air time in dance clips.
  const soles=[];
  for(const s of [-1,1]){
    const foot=joints[s>0?'LeftFoot':'RightFoot'];
    if(!foot)continue;
    const probes=[[-8.214,.28],[-8.187,1.105],[-8.295,-.237],[-8.184,-.53]];
    soles.push({foot,points:probes.map(([y,z])=>foot.worldToLocal(model.localToWorld(v(s*.452,y,z))))});
  }
  const probe=v();
  const clearance=()=>{
    let min=0;
    for(const {foot,points} of soles){
      foot.updateWorldMatrix(true,false);
      for(const p of points)min=Math.min(min,probe.copy(p).applyMatrix4(foot.matrixWorld).y);
    }
    return Math.min(.12,-min);
  };
  const rack=document.getElementById('gear');
  if(!rack)return clearance;
  const choices=rack.querySelector('fieldset');
  const key='bob.outlaw.v1';
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
  const controls=new Map();
  function apply(){
    for(const [name,box] of controls){
      box.disabled=name==='Feather'&&!controls.get('Hat').checked;
      for(const g of wardrobe.get(name))g.visible=box.checked&&!box.disabled;
    }
  }
  for(const name of ['Hat','Feather','Bandana','Badge','Sling','Holster','Coat tails']){
    if(!wardrobe.has(name))continue;
    const label=document.createElement('label'),box=document.createElement('input');
    box.type='checkbox';box.checked=saved[name]!==false;
    controls.set(name,box);label.append(box,name);choices.append(label);
    box.onchange=()=>{
      apply();
      try{localStorage.setItem(key,JSON.stringify(Object.fromEntries([...controls].map(([n,c])=>[n,c.checked]))))}catch{}
    };
  }
  apply();rack.hidden=false;
  document.addEventListener('pointerdown',e=>{if(!rack.contains(e.target))rack.open=false});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')rack.open=false});
  return clearance;
}

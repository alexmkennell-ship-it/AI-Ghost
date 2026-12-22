import {defaultStudio,migrateStudio,readStudio,writeStudio,validateStudio,putKey,removeKey,sampleTrack,ROUTINES,JOINTS,MARKS,OBJECTS} from "./studio-data.js?v=1.4.6";

const titles={idle:"Standing idle",fire:"Warm hands / bench",coffee:"Drink coffee / chair",lantern:"Relight lantern",nap:"Nap",story:"Tell a story",thunder:"Thunder reaction",wildlife:"Wildlife reaction",tumbleweed:"Tumbleweed reaction",quiet:"Stretch",custom:"Custom idle (your animation)",home:"Home position",bench:"Fire bench",chair:"Rocking chair",crate:"Coffee crate",bale:"Hay bale",bedroll:"Bedroll",saddle:"Saddle rack",trunk:"Wardrobe trunk"};
const label=id=>titles[id]??id.replace(/([a-z])([A-Z])/g,"$1 $2");
const round=n=>Math.round(n*100)/100;
export function createStudio(api){
  const panel=document.createElement("aside");panel.id="animation-studio";panel.hidden=true;
  panel.innerHTML=`
  <header class="studio-header"><div><h2>Bob's Studio</h2><p>Animation & campsite</p></div><button type="button" id="studio-close" aria-label="Close studio">×</button></header>
  <div class="studio-tabs" role="tablist"><button id="studio-pose-tab" role="tab" aria-selected="true">Animation</button><button id="studio-map-tab" role="tab" aria-selected="false">Campsite</button></div>
  <section id="studio-pose">
    <label for="studio-routine">Behavior</label><select id="studio-routine"></select>
    <div class="studio-line"><button id="studio-play">▶ Play</button><button id="studio-rewind">↺ Start</button><output id="studio-time">0.00 s</output></div>
    <input id="studio-timeline" type="range" min="0" max="9" step=".01" value="0" aria-label="Behavior time"/>
    <div class="studio-keylist" id="studio-keys" aria-label="Saved keyframes"></div>
    <label for="studio-joint">Joint</label><select id="studio-joint"></select>
    <div class="studio-note">Adjust a joint at any moment and add a keyframe. Transitions ease smoothly between poses.</div>
    <div id="studio-angles"></div>
    <div class="studio-line"><button id="studio-key" class="studio-primary">+ Keyframe</button><button id="studio-remove-key">Delete key</button><button id="studio-zero">Zero joint</button></div>
  </section>
  <section id="studio-map-section" hidden>
    <label for="studio-map-item">Select a marker or prop</label><select id="studio-map-item"></select>
    <canvas id="studio-map" width="640" height="460" aria-label="Top down campsite map. Touch or click to place the selected item"></canvas>
    <div class="studio-note">Tap the map or enter coordinates. Shaded outlines show Bob's walking clearance; blue line shows his walking route.</div>
    <div id="studio-position-controls"></div><label class="studio-check"><input id="studio-auto-yaw" type="checkbox"> Face target automatically</label>
    <button id="studio-reset-item">Reset selected position</button><output id="studio-route-status"></output>
  </section>
  <details class="studio-camera"><summary>Camera</summary><div id="studio-camera-controls"></div></details>
  <div class="studio-footer"><button class="studio-primary" id="studio-save">Save changes</button><button id="studio-export">Export JSON</button><button id="studio-import">Import</button><input type="file" id="studio-file" accept=".json,application/json" hidden><button id="studio-reset-all">Reset all</button></div>
  <output id="studio-status" aria-live="polite">Changes stay on this device until exported.</output>`;
  document.body.append(panel);
  const el=id=>panel.querySelector("#studio-"+id);
  const select=(sel,items)=>{sel.replaceChildren(...items.map(([id,text])=>{const o=document.createElement("option");o.value=id;o.textContent=text;return o;}));};
  select(el("routine"),Object.keys(ROUTINES).map(k=>[k,label(k)]));el("routine").value="coffee";
  select(el("joint"),JOINTS.filter(api.hasJoint).map(k=>[k,label(k)]));el("joint").value="Head";
  select(el("map-item"),[...MARKS.map(k=>["mark:"+k,"Bob • "+label(k)]),...OBJECTS.filter(k=>api.layout()[k]).map(k=>["layout:"+k,"Prop • "+label(k)])]);
  let working=structuredClone(api.data()),active=false,dirty=false,playing=false,time=0,kind="coffee",joint="Head",draft=[0,0,0],draftDirty=false,mode="pose",last=0,dragging=false,mapTransform=null;
  const view={angle:0,elevation:9,zoom:3.7};
  let angleInputs=[],positionInputs=[];
  function range(container,id,title,min,max,step,value,callback){
    const row=document.createElement("label");row.className="studio-range";
    const span=document.createElement("span");span.textContent=title;
    const i=document.createElement("input");i.id="studio-"+id;i.type="range";i.min=min;i.max=max;i.step=step;i.value=value;
    const v=document.createElement("output");v.value=i.value;row.append(span,i,v);container.append(row);
    i.addEventListener("input",()=>{v.value=i.value;callback(Number(i.value));});
    return {i,v,set(n){i.value=n;v.value=String(round(n));}};
  }
  for(let i=0;i<3;i++)angleInputs.push(range(el("angles"),"axis-"+i,["Pitch / X","Twist / Y","Roll / Z"][i],-180,180,1,0,n=>{playing=false;draft[i]=n;draftDirty=true;api.preview(kind,time,{joint,r:draft},view);markUnsaved("Pose preview — add a keyframe or save to keep it.");updatePlay();}));
  for(const [key,title,min,max,step] of [["angle","Orbit",-180,180,1],["elevation","Elevation",0,65,1],["zoom","Distance",1.8,7,.1]])range(el("camera-controls"),"camera-"+key,title,min,max,step,view[key],n=>{view[key]=n;preview();});
  for(const [key,title,min,max,step] of [["x","X (left/right)",-5,5,.01],["z","Z (front/back)",-5,5,.01],["yaw","Yaw (degrees)",-180,180,1]]){
    const row=document.createElement("label");row.className="studio-number";const span=document.createElement("span");span.textContent=title;
    const input=document.createElement("input");input.id="studio-pos-"+key;input.type="number";input.min=min;input.max=max;input.step=step;row.append(span,input);el("position-controls").append(row);
    input.addEventListener("change",()=>{const n=Number(input.value);if(!Number.isFinite(n))return;const p=mapPosition();p[key]=key==="yaw"&&el("auto-yaw").checked?null:Math.min(max,Math.max(min,n));setPosition(p);});
    positionInputs.push({key,input});
  }
  function markUnsaved(msg="Unsaved changes"){el("status").textContent=msg;}
  function changed(){dirty=true;markUnsaved();}
  function updatePlay(){el("play").textContent=playing?"❚❚ Pause":"▶ Play";}
  function refreshAngles(){draftDirty=false;draft=sampleTrack(working.poses[kind]?.[joint],time,ROUTINES[kind]);angleInputs.forEach((i,n)=>i.set(draft[n]));}
  function refreshKeys(){
    const keys=working.poses[kind]?.[joint]??[];
    el("keys").replaceChildren(...keys.map(f=>{const b=document.createElement("button");b.textContent=f.t.toFixed(2)+"s";b.className=Math.abs(time-f.t)<.011?"selected":"";b.onclick=()=>seek(f.t);return b;}));
    el("remove-key").disabled=!keys.some(f=>Math.abs(time-f.t)<.011);
  }
  function commitDraft(){if(!draftDirty)return;putKey(working,kind,joint,time,draft);api.apply(working);draftDirty=false;changed();}
  function seek(t){commitDraft();playing=false;time=Math.min(ROUTINES[kind],Math.max(0,t));refreshAngles();updatePlay();renderTime();preview();}
  function renderTime(){el("timeline").value=time;el("time").value=time.toFixed(2)+" s";refreshKeys();}
  function preview(){
    const [g,k]=mapGroup(),mapKind=g==="mark"?(k==="home"?"idle":k):"idle";
    api.preview(mode==="map"?mapKind:kind,time,mode==="pose"?{joint,r:draft}:null,view,mode==="map");
  }
  function setRoutine(k){commitDraft();kind=k;el("routine").value=k;el("timeline").max=ROUTINES[k];seek(0);}
  function mapGroup(){return el("map-item").value.split(":");}
  function mapPosition(){
    const [group,key]=mapGroup(),p=group==="layout"?api.layout()[key]:api.mark(key);
    return {...p};
  }
  function setPosition(p){
    const [group,key]=mapGroup();
    if(group==="layout"&&p.yaw===null)p.yaw=0;
    working[group==="mark"?"marks":"layout"][key]={x:round(p.x),z:round(p.z),yaw:p.yaw===null?null:round(p.yaw)};
    api.apply(working);changed();refreshMap();preview();
  }
  function refreshMap(){
    const [group,key]=mapGroup(),p=mapPosition();if(!p)return;
    for(const {key:k,input} of positionInputs)input.value=round(p[k]??0);
    el("auto-yaw").checked=p.yaw===null;el("auto-yaw").disabled=group==="layout"||key==="home";el("pos-yaw").disabled=el("auto-yaw").checked;
    const map=el("map"),ctx=map.getContext("2d"),w=map.width,h=map.height;
    // Fit the playable area, not the entire desert. Keep the transform fixed
    // while dragging so the selected marker does not jump under the pointer.
    const points=[...Object.values(api.layout()),...MARKS.map(k=>api.mark(k))];
    const minX=Math.min(-3.2,...points.map(p=>p.x-.8)),maxX=Math.max(2.8,...points.map(p=>p.x+.8));
    const minZ=Math.min(-3.3,...points.map(p=>p.z-.8)),maxZ=Math.max(1.5,...points.map(p=>p.z+.8));
    if(!dragging||!mapTransform)mapTransform={cx:(minX+maxX)/2,cz:(minZ+maxZ)/2,scale:Math.min(w/(maxX-minX),h/(maxZ-minZ))};
    const {cx,cz,scale}=mapTransform,project=(x,z)=>[w/2+(x-cx)*scale,h/2+(z-cz)*scale];
    ctx.fillStyle="#12191e";ctx.fillRect(0,0,w,h);ctx.lineWidth=1;ctx.strokeStyle="#243038";
    for(let n=-5;n<=5;n++){let [x,y]=project(n,n);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
    ctx.font="20px system-ui";ctx.fillStyle="#8b9caa";ctx.fillText("Front / viewer",12,h-12);ctx.fillText("Back",12,23);
    for(const b of api.obstacles()){
      const [x,y]=project(b.minX,b.minZ);ctx.fillStyle="#ad7b4239";ctx.strokeStyle="#cc9a5b99";ctx.fillRect(x,y,(b.maxX-b.minX)*scale,(b.maxZ-b.minZ)*scale);ctx.strokeRect(x,y,(b.maxX-b.minX)*scale,(b.maxZ-b.minZ)*scale);
    }
    const routeKind=group==="mark"&&key!=="home"?key:group==="layout"&&["bench","fire"].includes(key)?"fire":group==="layout"&&key==="lantern"?"lantern":kind==="coffee"||kind==="fire"||kind==="lantern"||kind==="nap"?kind:"coffee";
    const nav=api.path(routeKind),home=api.mark("home");
    if(nav){ctx.strokeStyle="#6ebfff";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(...project(home.x,home.z));for(const a of nav.path)ctx.lineTo(...project(...a));ctx.stroke();if(nav.near){ctx.setLineDash([7,4]);ctx.beginPath();ctx.moveTo(...project(...nav.entry));ctx.lineTo(...project(...nav.near));ctx.stroke();}
    ctx.setLineDash([2,4]);ctx.beginPath();ctx.moveTo(...project(...(nav.near??nav.entry)));ctx.lineTo(...project(...nav.end));ctx.stroke();ctx.setLineDash([]);}
    const names={fire:"Fire",bench:"Bench",chair:"Chair",crate:"Crate",lantern:"Lantern",bale:"Bale",bedroll:"Bedroll",saddle:"Saddle",trunk:"Trunk"};
    ctx.font="20px system-ui";
    for(const [id,v] of Object.entries(api.layout())){const [x,y]=project(v.x,v.z);ctx.fillStyle=group==="layout"&&key===id?"#ffd389":"#b88d60";ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fill();ctx.fillStyle="#dfc2a4";ctx.fillText(names[id],x+10,y-10);}
    for(const id of MARKS){const v=api.mark(id),[x,y]=project(v.x,v.z);const selected=group==="mark"&&key===id;ctx.strokeStyle=selected?"#fff":"#8fffd1";ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,selected?10:9,0,Math.PI*2);ctx.stroke();if(selected||id==="home"){ctx.fillStyle="#8fffd1";ctx.fillText(id,x+11,y+22);}}
    const invalid=api.validate();
    el("route-status").textContent=invalid??(nav?nav.near?"Clear route. Dashed = backstep; dotted = sit / stand.":"Clear walking route. Dotted line = sit / stand.":"No route selected.");
    el("route-status").classList.toggle("error",!!invalid);
  }
  function switchTab(next){commitDraft();mode=next;playing=false;updatePlay();el("pose").hidden=next!=="pose";el("map-section").hidden=next!=="map";el("pose-tab").setAttribute("aria-selected",next==="pose");el("map-tab").setAttribute("aria-selected",next==="map");if(next==="map")refreshMap();preview();}
  el("pose-tab").onclick=()=>switchTab("pose");el("map-tab").onclick=()=>switchTab("map");
  el("routine").onchange=()=>setRoutine(el("routine").value);
  el("joint").onchange=()=>{commitDraft();joint=el("joint").value;refreshAngles();refreshKeys();preview();};
  el("timeline").oninput=()=>seek(Number(el("timeline").value));el("rewind").onclick=()=>seek(0);
  el("play").onclick=()=>{commitDraft();if(!playing&&time>=ROUTINES[kind])time=0;playing=!playing;last=performance.now();refreshAngles();updatePlay();preview();};
  el("key").onclick=()=>{putKey(working,kind,joint,time,draft);api.apply(working);draftDirty=false;changed();refreshKeys();markUnsaved("Keyframe added — save changes to keep it.");};
  el("remove-key").onclick=()=>{removeKey(working,kind,joint,time);api.apply(working);changed();refreshAngles();refreshKeys();preview();};
  el("zero").onclick=()=>{draft=[0,0,0];draftDirty=true;angleInputs.forEach(i=>i.set(0));preview();markUnsaved("Zero offset preview — add a keyframe to keep it.");};
  el("map-item").onchange=()=>{const [g,k]=mapGroup();if(g==="mark"&&k!=="home"){kind=k;el("routine").value=k;el("timeline").max=ROUTINES[k];time=0;refreshAngles();}refreshMap();preview();};
  el("auto-yaw").onchange=()=>{const p=mapPosition();p.yaw=el("auto-yaw").checked?null:Number(el("pos-yaw").value);setPosition(p);};
  el("reset-item").onclick=()=>{const [g,k]=mapGroup();delete working[g==="mark"?"marks":"layout"][k];api.apply(working);changed();refreshMap();preview();};
  const map=el("map");
  const mapMove=e=>{const r=map.getBoundingClientRect(),{scale,cx,cz}=mapTransform,p=mapPosition();
    p.x=Math.max(-5,Math.min(5,cx+((e.clientX-r.left)*map.width/r.width-map.width/2)/scale));p.z=Math.max(-5,Math.min(5,cz+((e.clientY-r.top)*map.height/r.height-map.height/2)/scale));setPosition(p);};
  map.onpointerdown=e=>{dragging=true;map.setPointerCapture(e.pointerId);mapMove(e);};map.onpointermove=e=>{if(dragging)mapMove(e);};map.onpointerup=map.onpointercancel=()=>{dragging=false;refreshMap();};
  el("save").onclick=()=>{commitDraft();const error=api.validate();if(error){markUnsaved(error);return;}try{working=writeStudio(localStorage,working);api.apply(working);dirty=false;markUnsaved("Saved on this device. Projection will use these edits.");}catch(e){markUnsaved("Could not save: "+e.message);}};
  el("export").onclick=()=>{commitDraft();const file=new Blob([JSON.stringify(validateStudio(working),null,2)],{type:"application/json"});const url=URL.createObjectURL(file),a=document.createElement("a");a.href=url;a.download="bob-studio.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);markUnsaved("Exported the current edits as bob-studio.json.");};
  el("import").onclick=()=>el("file").click();el("file").onchange=async()=>{const file=el("file").files[0];if(!file)return;try{if(file.size>1024*1024)throw Error("File too large");const next=migrateStudio(JSON.parse(await file.text()));working=next;draftDirty=false;api.apply(working);dirty=true;refreshAngles();refreshKeys();refreshMap();preview();markUnsaved("Imported. Check routes and save when ready.");}catch(e){markUnsaved("Import failed: "+e.message);}finally{el("file").value="";}};
  el("reset-all").onclick=()=>{if(!confirm("Restore Bob’s polished default poses and original campsite positions? Save to make the reset permanent."))return;working=defaultStudio();draftDirty=false;api.apply(working);changed();refreshAngles();refreshMap();refreshKeys();preview();};
  function close(){if((dirty||draftDirty)&&!confirm("Discard unsaved studio changes?"))return;active=false;playing=false;panel.hidden=true;let persisted;try{persisted=readStudio(localStorage);}catch{persisted=defaultStudio();}api.apply(persisted);api.close();}
  el("close").onclick=close;
  return {
    open(){if(active)return;working=structuredClone(api.data());active=true;dirty=false;draftDirty=false;panel.hidden=false;el("status").textContent="Changes stay on this device until exported.";setRoutine("coffee");switchTab("pose");},
    tick(now){if(!active||!playing)return;time+=Math.min(.1,(now-last)/1000);last=now;if(time>=ROUTINES[kind]){time=ROUTINES[kind];playing=false;updatePlay();}refreshAngles();renderTime();preview();},
    close,
    get active(){return active;},
  };
}

import {CHAIR_APPROACH} from "./motion.js";
// A small visibility-graph planner in campsite X/Z coordinates. All colliders
// include clearance for Bob's torso; a seat may be entered ONLY while sitting.
export const CLEARANCE=.22;
export const inside=(p,b)=>p[0]>b.minX+1e-7&&p[0]<b.maxX-1e-7&&p[1]>b.minZ+1e-7&&p[1]<b.maxZ-1e-7;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function padBox(id,minX,maxX,minZ,maxZ,pad=CLEARANCE){return {id,minX:minX-pad,maxX:maxX+pad,minZ:minZ-pad,maxZ:maxZ+pad,pad};}
export function clearSegment(a,b,boxes){
  // Slab intersection against the open rectangle; grazing a boundary is fine.
  return !boxes.some(r=>{
    let lo=0,hi=1;
    for(const [i,min,max] of [[0,r.minX+1e-6,r.maxX-1e-6],[1,r.minZ+1e-6,r.maxZ-1e-6]]){
      const d=b[i]-a[i];
      if(Math.abs(d)<1e-10){if(a[i]<=min||a[i]>=max)return false;continue;}
      let t0=(min-a[i])/d,t1=(max-a[i])/d;if(t0>t1)[t0,t1]=[t1,t0];
      lo=Math.max(lo,t0);hi=Math.min(hi,t1);if(lo>=hi)return false;
    }return hi>lo;
  });
}
export function planRoute(start,end,boxes){
  if(boxes.some(b=>inside(start,b)||inside(end,b)))return null;
  if(clearSegment(start,end,boxes))return [end.slice()];
  const nudge=.025;
  const nodes=[start,end,...boxes.flatMap(b=>[[b.minX-nudge,b.minZ-nudge],[b.minX-nudge,b.maxZ+nudge],[b.maxX+nudge,b.minZ-nudge],[b.maxX+nudge,b.maxZ+nudge]]).filter(p=>!boxes.some(b=>inside(p,b)))];
  const d=nodes.map(()=>Infinity),prev=nodes.map(()=>-1),visited=new Set();d[0]=0;
  for(let k=0;k<nodes.length;k++){
    let u=-1;for(let i=0;i<nodes.length;i++)if(!visited.has(i)&&(u<0||d[i]<d[u]))u=i;
    if(u<0||!Number.isFinite(d[u]))return null;
    if(u===1){const path=[];while(u!==0){path.unshift(nodes[u].slice());u=prev[u];}return path;}
    visited.add(u);
    for(let v=0;v<nodes.length;v++){
      if(visited.has(v)||!clearSegment(nodes[u],nodes[v],boxes))continue;
      const cost=d[u]+distance(nodes[u],nodes[v]);if(cost<d[v]){d[v]=cost;prev[v]=u;}
    }
  }return null;
}
// Locate a clear standing spot adjacent to a seat, then route there. The final
// short approach is reserved for sit/stand transitions (not walking through it).
export function seatRoute(start,seat,boxId,yaw,boxes){
  const box=boxes.find(b=>b.id===boxId);if(!box||!inside(seat,box))return null;
  const other=boxes.filter(b=>b!==box);if(other.some(b=>inside(seat,b)))return null;
  const front=[Math.sin(yaw),Math.cos(yaw)];
  const candidates=[];
  for(let i=0;i<16;i++){
    const a=yaw+i*Math.PI/8,dx=Math.sin(a),dz=Math.cos(a);
    const tx=dx>.001?(box.maxX-seat[0])/dx:dx<-.001?(box.minX-seat[0])/dx:Infinity;
    const tz=dz>.001?(box.maxZ-seat[1])/dz:dz<-.001?(box.minZ-seat[1])/dz:Infinity;
    const t=Math.max(0,Math.min(tx,tz))+.06;
    const entry=[seat[0]+dx*t,seat[1]+dz*t];
    if(!clearSegment(entry,seat,other))continue;
    const path=planRoute(start,entry,boxes);if(!path)continue;
    let cost=distance(start,path[0]);for(let j=1;j<path.length;j++)cost+=distance(path[j-1],path[j]);
    cost+=.45*(1-dx*front[0]-dz*front[1]);candidates.push({entry,path,cost});
  }
  candidates.sort((a,b)=>a.cost-b.cost);
  return candidates[0]??null;
}

// A backed chair must be entered from the front, never through its back or arm.
// Route around the full padded footprint, then backstep to the front edge of
// the seat; only the short final lowering movement crosses that seat edge.
export function chairRoute(start,seat,yaw,boxes){
  const chair=boxes.find(b=>b.id==="chair");
  if(!chair||!inside(seat,chair))return null;
  const other=boxes.filter(b=>b!==chair);
  const dx=Math.sin(yaw),dz=Math.cos(yaw);
  const tx=dx>.001?(chair.maxX-seat[0])/dx:dx<-.001?(chair.minX-seat[0])/dx:Infinity;
  const tz=dz>.001?(chair.maxZ-seat[1])/dz:dz<-.001?(chair.minZ-seat[1])/dz:Infinity;
  const distance=Math.min(tx,tz)+.075;
  if(!Number.isFinite(distance)||distance<CHAIR_APPROACH+.025)return null;
  const entry=[seat[0]+dx*distance,seat[1]+dz*distance];
  const nearDistance=CHAIR_APPROACH;
  const near=[seat[0]+dx*nearDistance,seat[1]+dz*nearDistance];
  if(!clearSegment(entry,seat,other))return null;
  const path=planRoute(start,entry,boxes);
  return path?{entry,near,path,yaw}:null;
}

// Actual prop footprints are distinct from the larger navigation keep-out
// boxes. Padding may overlap by design; solid geometry may not.
export function physicalBox(box){
 const p=box.pad??0;
 return {id:box.id,minX:box.minX+p,maxX:box.maxX-p,minZ:box.minZ+p,maxZ:box.maxZ-p};
}
export function boxesOverlap(a,b,tolerance=0){
 return Math.min(a.maxX,b.maxX)-Math.max(a.minX,b.minX)>tolerance&&Math.min(a.maxZ,b.maxZ)-Math.max(a.minZ,b.minZ)>tolerance;
}
export function physicalConflicts(boxes,tolerance=.025){
 const raw=boxes.map(physicalBox),out=[];
 for(let i=0;i<raw.length;i++)for(let j=i+1;j<raw.length;j++)if(boxesOverlap(raw[i],raw[j],tolerance))out.push([raw[i].id,raw[j].id]);
 return out;
}
// Every movement step is swept, not just tested at its endpoint. If the
// scenery has changed after planning, try a fresh path to the same goal.
export function checkedRouteStep(start,route,boxes,step){
 if(!route.length)return {point:start.slice(),route:[],blocked:false};
 let path=route;
 if(!clearSegment(start,path[0],boxes)||boxes.some(b=>inside(start,b)||inside(path[0],b))){
  path=planRoute(start,route.at(-1),boxes);
  if(!path)return {point:start.slice(),route:[],blocked:true};
  return {point:start.slice(),route:path,blocked:false,replanned:true};
 }
 const next=path[0],len=distance(start,next),f=len?Math.min(1,Math.max(0,step)/len):1;
 const point=[start[0]+(next[0]-start[0])*f,start[1]+(next[1]-start[1])*f];
 return {point,route:f>=1?path.slice(1):path,blocked:false};
}
// A lying skeleton extends much farther sideways than a standing actor.
// Check the full sleep envelope before routing to a nap spot.
export function napRoute(start,preferred,boxes){
 const candidates=[preferred,[0,1.6],[-1.5,1.7],[1,2.15],[-1.6,2.3],[0,2.8]];
 for(const p of candidates){
  const envelope={minX:p[0]-1.13,maxX:p[0]+1.13,minZ:p[1]-.48,maxZ:p[1]+1.02};
  if(boxes.some(b=>boxesOverlap(envelope,physicalBox(b),-.04)))continue;
  const path=planRoute(start,p,boxes);if(path)return {path,entry:p.slice(),end:p.slice(),yaw:0};
 }
 return null;
}
export function chooseClearLane(fromX,toX,candidates,boxes,extra=.0){
 const padded=extra?boxes.map(b=>padBox(b.id,b.minX,b.maxX,b.minZ,b.maxZ,extra)):boxes;
 return candidates.find(z=>clearSegment([fromX,z],[toX,z],padded)&&!padded.some(b=>inside([fromX,z],b)||inside([toX,z],b)))??null;
}

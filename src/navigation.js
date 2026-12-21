// A small visibility-graph planner in campsite X/Z coordinates. All colliders
// include clearance for Bob's torso; a seat may be entered ONLY while sitting.
export const CLEARANCE=.17;
export const inside=(p,b)=>p[0]>b.minX+1e-7&&p[0]<b.maxX-1e-7&&p[1]>b.minZ+1e-7&&p[1]<b.maxZ-1e-7;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function padBox(id,minX,maxX,minZ,maxZ,pad=CLEARANCE){return {id,minX:minX-pad,maxX:maxX+pad,minZ:minZ-pad,maxZ:maxZ+pad};}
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
  if(!Number.isFinite(distance)||distance<.29)return null;
  const entry=[seat[0]+dx*distance,seat[1]+dz*distance];
  const near=[seat[0]+dx*.27,seat[1]+dz*.27];
  if(!clearSegment(entry,seat,other))return null;
  const path=planRoute(start,entry,boxes);
  return path?{entry,near,path,yaw}:null;
}

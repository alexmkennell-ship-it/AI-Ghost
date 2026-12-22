// Gentle, original fire crackle. It bypasses the speech analyser so it cannot
// accidentally animate Bob's jaw. Distance is measured from Bob to the fire.
export function fireVolume(distance,heat=1){
 if(!Number.isFinite(distance)||!Number.isFinite(heat))return 0;
 const d=Math.max(0,distance);
 return .16*Math.max(0,Math.min(1,heat))/(1+(d/1.45)**2);
}
export function makeCrackle(ctx){
 const rate=22050,seconds=16,b=ctx.createBuffer(1,rate*seconds,rate),a=b.getChannelData(0);
 let low=0,mid=0,seed=75413;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<a.length;i++){
  const n=rand()*2-1;
  low=.991*low+.009*n;mid=.87*mid+.13*n;
  a[i]=low*.7+mid*.12;
 }
 // Small snapping embers, with occasional deeper pops.
 for(let count=0;count<155;count++){
  const start=Math.floor(rand()*(a.length-2000)),amp=.075+rand()*.30;
  const len=Math.round(rate*(.007+rand()*.036));
  let smooth=0;
  for(let j=0;j<len;j++){
   const n=rand()*2-1;smooth=.78*smooth+.22*n;
   a[start+j]+=amp*(n*.6+smooth)*Math.exp(-6*j/len);
  }
 }
 const fade=700;
 for(let i=0;i<fade;i++){const w=i/fade;a[i]*=w;a[a.length-1-i]*=w;}
 a[0]=0;a[a.length-1]=0;
 return b;
}

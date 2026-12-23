// Original character-specific pantomimes. Times are normalized so demo pacing
// cannot cut off the final pose. Positions are actor-local metres (left = +X).
const rule=(owner,label,props,hold=[8,12])=>Object.freeze({owner,label,props,hold,effect:"signature",weight:7,cooldown:24});
export const SIGNATURE_ROUTINES=Object.freeze({
 "shoe-check":rule("bob","Checking the horseshoe",["Horseshoe"]),
 "coffee-pot":rule("bob","Inspecting the coffee pot",["CoffeePot"]),
 "compass-check":rule("mercer","Checking his bearing",["Compass"]),
 "lookout":rule("mercer","Scanning the horizon",["Spyglass"]),
 "specimen":rule("ashcroft","Examining a mineral specimen",["Magnifier","Nuggets"]),
 "sweep":rule("addie","Sweeping the campsite",["Broom"],[11,15]),
 "tea-pot":rule("addie","Checking the kettle",["CoffeePot"]),
 "card-trick":rule("silas","Practicing a card flourish",["Cards"]),
 "coin-trick":rule("silas","Practicing a disappearing coin trick",["Coins"])
});
export const PROP_NAMES=[...new Set(Object.values(SIGNATURE_ROUTINES).flatMap(r=>r.props))];
export const idleClipFor=spirit=>({bob:"Camp Idle",mercer:"Mercer Idle",ashcroft:"Ashcroft Idle",addie:"Addie Idle",silas:"Silas Idle"}[spirit]??"Camp Idle");
export const signatureAllowed=(kind,spirit,available)=>!!SIGNATURE_ROUTINES[kind]&&SIGNATURE_ROUTINES[kind].owner===spirit&&available(SIGNATURE_ROUTINES[kind].props);
const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
export function sampleSignature(kind,progress){
 const p=Math.max(0,Math.min(1,progress)),weight=smooth(p/.19)*smooth((1-p)/.19);
 const phase=Math.PI*2*p,osc=Math.sin(phase*2);
 const right=(x,y,z)=>({side:"Right",target:[x,y,z]});
 const left=(x,y,z)=>({side:"Left",target:[x,y,z]});
 const prop=(name,side,offset,rotation=[0,0,0],visibility=1)=>({name,side,offset,rotation,visibility});
 let arms=[],props=[],look=[.22,0];
 switch(kind){
  case "shoe-check":
   arms=[right(-.19,1.12,.38)];props=[prop("Horseshoe","Right",[0,.02,.05],[.2,phase*.14,osc*.35])];break;
  case "coffee-pot": case "tea-pot":
   arms=[right(-.25,1.04,.39),left(.15,1.12,.38)];props=[prop("CoffeePot","Right",[.065,-.035,.04],[0,.22,osc*.14])];break;
  case "compass-check":
   arms=[right(-.16,1.14,.37),left(.16,1.08,.37)];props=[prop("Compass","Right",[.015,.045,.05],[.06,osc*.2,0])];look=[.32,0];break;
  case "lookout":
   arms=[right(-.12,1.43,.32),left(.12,1.35,.42)];props=[prop("Spyglass","Right",[.025,.035,.10],[.06,Math.PI+osc*.27,0])];look=[-.04,osc*.25];break;
  case "specimen":
   arms=[right(-.18,1.33,.36),left(.11,1.12,.38)];props=[prop("Magnifier","Right",[.075,.04,.055],[1.05,Math.PI,.10+osc*.12]),prop("Nuggets","Left",[0,.035,.04])];look=[.28,.12];break;
  case "sweep":
   arms=[right(-.18+.13*osc,.89,.35),left(.08+.10*osc,1.17,.31)];
   props=[prop("Broom","Right",[0,-.29,.04],[Math.PI+.08,0,osc*.16])];look=[.32,osc*.18];break;
  case "card-trick":
   arms=[right(-.16,1.11+.10*osc,.39),left(.18,1.11-.08*osc,.40)];
   props=[prop("Cards","Right",[.03,.04,.045],[.2,osc*.50,osc*.30])];look=[.13,osc*.17];break;
  case "coin-trick":
   arms=[right(-.18,1.09+.11*osc,.40),left(.17,1.10-.10*osc,.38)];
   props=[prop("Coins","Right",[0,.035,.05],[0,0,0],1-smooth((p-.35)/.09)*smooth((.66-p)/.09))];look=[.12,-osc*.25];break;
 }
 // Props materialize gently as a spirit starts the trick and vanish with the
 // reverse ease. No world-space prop is left behind on possession or exit.
 const reveal=smooth((p-.10)/.10)*smooth((.90-p)/.10);
 return {weight,arms,props:props.map(o=>({...o,scale:reveal*o.visibility})),look:look.map(x=>x*weight)};
}

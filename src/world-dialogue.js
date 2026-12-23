// Match the canonical script to the exact recording, never an old take with
// different words. Newly written cues remain caption-only until recorded.
import bank from "./world-dialogue-data.js?v=1.4.8";
import {WORLD_LINES} from "./dialogue-lines.js?v=1.4.8";
import {SIGNATURE_ROUTINES} from "./character-routines.js?v=1.4.8";
export function createWorldDialoguePicker(rng=Math.random){
 const cycles=new Map();
 return (spirit,kind)=>{
  const options=WORLD_LINES[spirit]?.[kind];if(!options?.length)return null;
  const key=spirit+":"+kind;
  const c=cycles.get(key)??{remaining:[],last:null};
  if(!c.remaining.length)c.remaining=[...options];
  let available=c.remaining.filter(v=>v!==c.last);if(!available.length)available=c.remaining;
  const text=available[Math.floor(rng()*available.length)];
  c.remaining=c.remaining.filter(v=>v!==text);c.last=text;cycles.set(key,c);
  const take=bank.lines[spirit]?.[kind]?.find(v=>v.text===text);
  return take?{...take,file:"world-dialogue.mp3"}:{text,file:null,duration:Math.min(4.2,Math.max(2.2,text.length*.058))};
 };
}
// Speak only once the relevant action is on screen, never on the walk there.
// Signature props are fully revealed at 20% of the animation.
export function dialogueCueReady(a,now){
 if(SIGNATURE_ROUTINES[a.kind])return a.phase==="react"&&a.progress>=.22&&a.progress<.73;
 if(a.kind==="nap")return a.phase==="wake-stand";
 if(a.kind==="lantern")return a.phase==="inspect"&&a.restored;
 if(a.kind==="coffee")return a.phase==="inspect"&&now-a.reachStart>=1;
 return ["inspect","react"].includes(a.phase);
}
// Keep the prop in the actor's grip if playback is loading/finishing. Resume
// the eased release instead of completing the action while the line plays.
export function advanceSignatureProgress(progress,dt,hold,waiting){
 return Math.min(waiting?Math.max(progress,.80):1,progress+Math.max(0,dt)/hold);
}

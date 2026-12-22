// Local prerecorded activity dialogue. Shuffle each character/context without
// repeating immediately; never ask the chat or TTS service to improvise.
import bank from "./world-dialogue-data.js?v=1.4.0";
export function createWorldDialoguePicker(rng=Math.random){
 const cycles=new Map();
 return (spirit,kind)=>{
  const options=bank.lines[spirit]?.[kind];if(!options?.length)return null;
  const key=spirit+":"+kind;
  const c=cycles.get(key)??{remaining:[],last:null};
  if(!c.remaining.length)c.remaining=[...options];
  let available=c.remaining.filter(v=>v!==c.last);if(!available.length)available=c.remaining;
  const take=available[Math.floor(rng()*available.length)];
  c.remaining=c.remaining.filter(v=>v!==take);c.last=take;cycles.set(key,c);
  return {...take,file:"world-dialogue.mp3"};
 };
}

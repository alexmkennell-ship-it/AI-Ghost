// Pure, deterministic scheduling policy; no API, timers, audio or rendering.
import {SIGNATURE_ROUTINES} from "./character-routines.js?v=1.4.8";
export const EVENT_RULES = Object.freeze({
  fire: {label:"Warmin' these old bones", effect:"warm", target:"fire", stand:[-.82,-.8], hold:[13,27], reach:"both", clip:"Sitting", seated:true, weight:4, cooldown:45},
  lantern:{label:"Relightin' the lantern",effect:"lantern",target:"lantern",stand:[.52,-.91],hold:[4,6],reach:"right",weight:2,cooldown:60},
  coffee:{label:"Coffee break",effect:"coffee",target:"coffee",stand:[.88,.18],hold:[8.5,10.5],reach:"right",clip:"Sitting",seated:true,weight:3,cooldown:55},
  tumbleweed:{label:"Watchin' the tumbleweed",effect:"watch",target:"weed",hold:[4,6],gesture:"Looking Around",weight:0,cooldown:10},
  thunder:{label:"Storm's a-brewin'",effect:"thunder",target:"sky",hold:[4,7],gesture:"Scared",weight:1,cooldown:100},
  wildlife:{label:"What's rustlin' out there?",effect:"wildlife",target:"wildlife",hold:[5,8],gesture:"Looking Around",weight:2,cooldown:45},
  nap:{label:"Catchin' some shut-eye",effect:"nap",stand:[0,1.6],hold:[17,43],clip:"Sleeping Idle",weight:2,cooldown:100},
  story:{label:"A tall tale",effect:"story",hold:[10,18],clip:"Talking",weight:3,cooldown:40},
  custom:{label:"A little somethin’ different",effect:"gesture",hold:8,weight:2,cooldown:45},
  ...SIGNATURE_ROUTINES,
  quiet:{label:"Stretchin' these bones",effect:"gesture",hold:[3,5],gesture:"Shrugging",weight:2,cooldown:15},
});
const value=(v,rng)=>Array.isArray(v)?v[0]+(v[1]-v[0])*rng():v;
export function createIdleDirector({rng=Math.random,minGap=18,maxGap=35,pace=1,weightFor=kind=>EVENT_RULES[kind].weight}={}){
  let due=Infinity,last=null,pending=[],completed={};
  const schedule=now=>{due=now+(minGap+(maxGap-minGap)*rng())};
  return {
    reset(now){pending=[];last=null;completed={};schedule(now)},
    request(kind){if(Object.hasOwn(EVENT_RULES,kind)&&!pending.includes(kind))pending.push(kind)},
    next(now,ready,eligible=()=>true){
      if(!ready)return null;
      // Relighting takes priority, then thunder, then remaining events in FIFO order.
      const queued=[...pending].sort((a,b)=>Number(b==="lantern")-Number(a==="lantern")||Number(b==="thunder")-Number(a==="thunder"));
      let kind=queued.find(k=>eligible(k));
      if(!kind){
        if(now<due)return null;
        const choices=Object.keys(EVENT_RULES).filter(k=>k!==last&&eligible(k)&&weightFor(k)>0&&(now-(completed[k]??-Infinity))>=EVENT_RULES[k].cooldown*pace);
        if(!choices.length){schedule(now);return null}
        let ticket=rng()*choices.reduce((s,k)=>s+weightFor(k),0);
        kind=choices.find(k=>(ticket-=weightFor(k))<0)||choices.at(-1);
      }
      pending=pending.filter(k=>k!==kind);
      last=kind;completed[kind]=now;schedule(now);
      const rule=EVENT_RULES[kind];
      return {kind,...rule,hold:kind==="custom"?8:rule.owner?Math.max(6,value(rule.hold,rng)*pace):kind==="coffee"?Math.max(8,value(rule.hold,rng)*pace):kind==="lantern"?Math.max(3.5,value(rule.hold,rng)*pace):value(rule.hold,rng)*pace};
    },
    defer(now){schedule(now)},
    get queued(){return pending[0]??null},
    get queues(){return [...pending]},
  };
}
export function createStoryPicker(stories,rng=Math.random){
  let remaining=[],last=null;
  return ()=>{
    if(!remaining.length)remaining=[...stories];
    const candidates=remaining.filter(s=>s!==last);
    const selected=(candidates.length?candidates:remaining)[Math.floor(rng()*(candidates.length||remaining.length))];
    remaining=remaining.filter(s=>s!==selected);last=selected;return selected;
  };
}
export function addressedSpeech(text){
  return /^\s*(?:(?:hey|hi|hello|okay|ok)\s+)?bob\b[\s,!.:-]*/i.test(String(text));
}
export function mayUseCloud({projection,typed,text,explicit=false}){
  return !projection&&(typed||explicit||addressedSpeech(text));
}

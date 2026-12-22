import test from "node:test";
import assert from "node:assert/strict";
import {createEars,isAppleMobile,setAudioSession} from "../src/voice.js";
function setup(oneShot,{delay=0,timeout=40,autoEnd=true}={}){
  let instance;const events=[],nav={audioSession:{set type(v){events.push("route:"+v)}}};
  class Recognition {
    constructor(){instance=this;}
    start(){events.push("start");}
    abort(){events.push("abort");if(autoEnd)setTimeout(()=>this.end(),8);}
    end(){events.push("end");this.onend?.();}
    result(text){this.onresult?.({results:[Object.assign([{transcript:text}],{isFinal:true})]});}
  }
  const ears=createEars({Recognition,nav,oneShot,releaseDelay:delay,releaseTimeout:timeout,onHeard:(text,meta)=>events.push(["heard",text,meta.explicit]),onState:(v,why)=>events.push("mic:"+v+(why?":"+why:""))});
  return {ears,instance,events};
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
test("Apple mobile detection includes iPad desktop UA, not desktop Mac",()=>{
  assert.equal(isAppleMobile({userAgent:"iPhone"}),true);
  assert.equal(isAppleMobile({userAgent:"iPad"}),true);
  assert.equal(isAppleMobile({userAgent:"Macintosh",platform:"MacIntel",maxTouchPoints:5}),true);
  assert.equal(isAppleMobile({userAgent:"Macintosh",platform:"MacIntel",maxTouchPoints:0}),false);
  assert.equal(isAppleMobile({userAgent:"Android"}),false);
  assert.doesNotThrow(()=>setAudioSession("playback",{}));
});
test("tap-to-talk waits for the recognition end, switches to playback, and does not reopen",async()=>{
  const {ears,instance,events}=setup(true);
  assert.equal(ears.on,false);assert.equal(instance.continuous,false);
  await ears.set(true);assert.equal(ears.on,true);
  assert.ok(events.indexOf("route:play-and-record")<events.indexOf("start"));
  instance.result("What's your name?");
  assert.equal(ears.on,false);assert.ok(events.includes("abort"));
  assert.ok(!events.some(x=>Array.isArray(x)));
  await delay(25);
  assert.ok(events.indexOf("end")<events.indexOf("route:playback"));
  assert.deepEqual(events.find(x=>Array.isArray(x)),["heard","What's your name?",true]);
  await ears.pause(true);await ears.pause(false);await delay(275);
  assert.equal(events.filter(x=>x==="start").length,1);
});
test("hands-free browsers pause capture before speech and rearm when the line ends",async()=>{
  const {ears,instance,events}=setup(false);
  await ears.set(true);assert.equal(instance.continuous,true);
  const paused=ears.pause(true);assert.equal(events.at(-1),"abort");
  await paused;assert.ok(events.indexOf("end")<events.indexOf("route:playback"));
  await ears.pause(false);assert.equal(events.filter(x=>x==="start").length,2);
  await ears.set(false);
});
test("if WebKit omits onend, the bounded fallback releases playback and never retries capture",async()=>{
  const {ears,events}=setup(true,{timeout:15,autoEnd:false});
  await ears.set(true);await ears.set(false);
  assert.equal(ears.on,false);assert.ok(events.includes("route:playback"));
  await delay(275);assert.equal(events.filter(x=>x==="start").length,1);
});

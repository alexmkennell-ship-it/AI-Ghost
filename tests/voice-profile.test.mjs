import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,statSync} from "node:fs";
import {ORIGINAL_VOICE,BOB_CHARACTER,voiceRecordings,findSavedPhrase,createVoicePicker,cloudChatPayload,voiceRequest} from "../src/voice-profile.js";
import {fetchTTS,setCloudAllowed} from "../src/voice.js";

test("all nine original Cedar takes are included in the static assets",()=>{
  assert.equal(voiceRecordings.length,3);
  assert.equal(voiceRecordings.reduce((n,p)=>n+p.variants.length,0),9);
  for(const p of voiceRecordings){
    assert.equal(p.voice,"cedar");
    for(const v of p.variants){
      assert.match(v.sourceSha256,/^[a-f0-9]{64}$/);
      const url=new URL("../stories/"+v.file,import.meta.url);
      assert.ok(statSync(url).size>15000);
      assert.ok(v.duration>4&&v.duration<14);
      assert.equal(readFileSync(url).subarray(0,3).toString(),"ID3");
    }
  }
});
test("only exact supported phrases avoid paid chat, including a wake-word prefix",()=>{
  for(const p of ["What's your name?","Hey Bob, who are you?","Bob: what is your name?"])assert.equal(findSavedPhrase(p)?.id,"name");
  assert.equal(findSavedPhrase("How did you die?")?.id,"death");
  assert.equal(findSavedPhrase("Can you wave?"),null);
  assert.equal(findSavedPhrase("Who are you going to visit?"),null);
  assert.equal(findSavedPhrase(""),null);
});
test("original variants rotate without an immediate repeat across cycles",()=>{
  const pick=createVoicePicker(()=>0);
  const first=[pick("name"),pick("name"),pick("name")];
  assert.equal(new Set(first.map(t=>t.file)).size,3);
  const next=pick("name");
  assert.notEqual(next.file,first.at(-1).file);
  assert.equal(next.voice,"cedar");
  assert.equal(pick("missing"),null);
});
test("original voice profile retains character canon and preferred Cedar settings",()=>{
  assert.equal(ORIGINAL_VOICE.voice,"cedar");assert.equal(ORIGINAL_VOICE.speed,1);assert.equal(ORIGINAL_VOICE.pitch,0);
  assert.match(BOB_CHARACTER,/October 31, 1889/);assert.match(BOB_CHARACTER,/Margaret Bell/);assert.match(BOB_CHARACTER,/movable arms/);
  const req=cloudChatPayload("Howdy",[]);assert.equal(req.prompt,"Howdy");assert.equal(req.persona,BOB_CHARACTER);assert.deepEqual(req.history,[]);
  assert.equal(voiceRequest("Hello").voice,"cedar");assert.equal(voiceRequest("Hello",true).voice,"onyx");
  assert.ok(!JSON.stringify(voiceRequest("Hello")).includes("OPENAI_API_KEY"));
});
test("explicit cloud speech attempts Cedar; compatibility only on unsupported voice; projection never fetches",async()=>{
 const oldFetch=globalThis.fetch;const requests=[];
 try{
  globalThis.fetch=async(url,options)=>{
   requests.push(JSON.parse(options.body));
   return requests.length===1?new Response("Invalid voice: unsupported",{status:400}):new Response(new Uint8Array([1,2,3]),{status:200});
  };
  setCloudAllowed(true);assert.equal((await fetchTTS("line")).byteLength,3);
  assert.deepEqual(requests.map(r=>r.voice),["cedar","onyx"]);
  requests.length=0;globalThis.fetch=async(url,opts)=>{requests.push(JSON.parse(opts.body));return new Response("rate limited",{status:429});};
  await assert.rejects(fetchTTS("line"),/429/);assert.equal(requests.length,1);
  setCloudAllowed(false);await assert.rejects(fetchTTS("line"),/disabled/);assert.equal(requests.length,1);
 }finally{setCloudAllowed(true);globalThis.fetch=oldFetch;}
});

test("live speech applies each spirit's approved base and user-tuned pitch/speed without double changing cadence",async()=>{
 const {liveVoicePlan}=await import("../src/voice-tone.js");
 const {SPIRITS}=await import("../src/spirits.js");
 const {VOICE_TUNING}=await import("../src/voice-tuning.js");
 for(const [id,p] of Object.entries(SPIRITS)){
  const plan=liveVoicePlan("hello",false,id);
  const tune=VOICE_TUNING[id];
  assert.equal(tune.basePitch,p.pitch);assert.equal(tune.baseSpeed,p.speed);assert.equal(tune.voice,p.voice);
  assert.equal(plan.playbackRate,2**((p.pitch+tune.pitch)/12));
  assert.ok(Math.abs(plan.request.speed*plan.playbackRate-p.speed*tune.speed)<1e-9);
  assert.equal(plan.request.voice,p.voice);
  assert.ok(plan.request.instructions.length>30);
 }
 const fallback=liveVoicePlan("hello",true,"bob");
 assert.equal(fallback.request.voice,"onyx");assert.ok(fallback.playbackRate<1);
});

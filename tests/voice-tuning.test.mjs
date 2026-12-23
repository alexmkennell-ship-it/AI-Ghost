import test from "node:test";
import assert from "node:assert/strict";
import {VOICE_TUNING,EQ_BANDS,connectVoiceMix,dbToGain} from "../src/voice-tuning.js";
test("Alex's exported five mixes are preserved exactly",()=>{
 assert.deepEqual(Object.values(VOICE_TUNING).map(p=>[p.voice,p.bass,p.body,p.presence,p.treble,p.pitch,p.speed,p.gain]),[
  ["cedar",10,10,10,-7,-.5,.9,-2],
  ["echo",8.5,4,0,-10,-1,.95,0],
  ["ballad",0,0,0,0,0,1,0],
  ["coral",0,0,0,0,.5,1.05,0],
  ["verse",7.5,6.5,10,0,-1,1,0]
 ]);
 assert.deepEqual(EQ_BANDS.map(b=>[b.type,b.hz,b.Q]),[["lowshelf",150,undefined],["peaking",500,1],["peaking",2700,1],["highshelf",5000,undefined]]);
});
test("live EQ matches voice lab frequency, shelf/Q and output gain; chain has a safety compressor",()=>{
 const nodes=[];
 const create=type=>{const n={kind:type,frequency:{},gain:{},Q:{},threshold:{},knee:{},ratio:{},attack:{},release:{},connect(d){this.connected=d},disconnect(){this.disconnected=true}};nodes.push(n);return n;};
 const ctx={createBiquadFilter:()=>create("filter"),createGain:()=>create("gain"),createDynamicsCompressor:()=>create("limiter")};
 const source=create("source"),dest=create("destination");
 const dispose=connectVoiceMix(ctx,source,dest,"bob");
 assert.deepEqual(nodes.slice(2,6).map(n=>[n.type,n.frequency.value,n.Q.value,n.gain.value]),[
  ["lowshelf",150,undefined,10],["peaking",500,1,10],["peaking",2700,1,10],["highshelf",5000,undefined,-7]
 ]);
 assert.equal(nodes[6].gain.value,dbToGain(-2));assert.equal(nodes[7].threshold.value,-2);
 assert.equal(nodes[7].ratio.value,16);assert.equal(nodes[7].connected,dest);
 dispose();assert.ok(nodes.filter(n=>n!==dest).every(n=>n.disconnected));
});

test("all twelve active Cedar archive takes and stories get checksummed mixed copies while originals remain intact",async()=>{
 const {default:archive}=await import("../src/archive-tuning-data.js");
 const {default:stories}=await import("../src/stories.js");
 const {voiceRecordings}=await import("../src/voice-profile.js");
 const {createHash}=await import("node:crypto");
 const {readFileSync}=await import("node:fs");
 const expected=[...stories.map(v=>v.file),...voiceRecordings.filter(r=>r.id!=="wave-archive").flatMap(r=>r.variants.map(v=>v.file))];
 assert.deepEqual(Object.keys(archive.clips).sort(),expected.sort());assert.equal(archive.mixVersion,"voice-lab-v1");
 for(const [original,tuned] of Object.entries(archive.clips)){
  assert.equal(tuned.file,"tuned-"+original);
  const old=readFileSync(new URL("../stories/"+original,import.meta.url)),newAudio=readFileSync(new URL("../stories/"+tuned.file,import.meta.url));
  const sha=b=>createHash("sha256").update(b).digest("hex");
  assert.equal(sha(old),tuned.sourceSha256);assert.equal(newAudio.length,tuned.bytes);assert.equal(sha(newAudio),tuned.sha256);
  assert.ok(tuned.duration>0);assert.notEqual(tuned.sha256,tuned.sourceSha256);
 }
});


test("complete bank manifests cover all 165 approved recording requests exactly; no caption-only signature lines remain",async()=>{
 const {execFileSync}=await import("node:child_process");
 const {createHash}=await import("node:crypto");
 const {default:world}=await import("../src/world-dialogue-data.js");
 const {default:idle}=await import("../src/idle-dialogue-data.js");
 const {createWorldDialoguePicker}=await import("../src/world-dialogue.js");
 const raw=execFileSync(process.execPath,["scripts/voice-recording-plan.mjs"],{encoding:"utf8"});
 const plan=JSON.parse(raw),digest=createHash("sha256").update(raw).digest("hex");
 assert.equal(world.planSha256,digest);assert.equal(idle.planSha256,digest);
 assert.equal(world.recordings+idle.recordings,165);
 const actual=[];
 for(const [spirit,actions] of Object.entries(world.lines))for(const [action,lines] of Object.entries(actions))
  for(const [i,take] of lines.entries())actual.push({id:`world-${spirit}-${action}-${i+1}`,spirit,action,text:take.text,bank:"world"});
 for(const [spirit,lines] of Object.entries(idle.lines))for(const [i,text] of Object.keys(lines).entries())
  actual.push({id:`idle-${spirit}-${i+1}`,spirit,text,bank:"idle"});
 assert.deepEqual(actual,plan.map(({id,spirit,action,text,bank})=>({id,spirit,...(action?{action}:{}),text,bank})));
 const pick=createWorldDialoguePicker(()=>0);
 for(const [spirit,actions] of Object.entries(world.lines))for(const [action,lines] of Object.entries(actions))
  for(const t of lines){const chosen=pick(spirit,action);assert.equal(chosen.file,"world-dialogue.mp3");assert.ok(lines.some(l=>l.text===chosen.text&&l.offset===chosen.offset&&l.duration===chosen.duration));}
});

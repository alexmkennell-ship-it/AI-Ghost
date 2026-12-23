import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {SPIRITS} from "../src/spirits.js";
import {SIGNATURE_ROUTINES} from "../src/character-routines.js";
import {WORLD_LINES} from "../src/dialogue-lines.js";
import {SPOKEN_LINES} from "../src/spoken-lines.js";
import {createWorldDialoguePicker,dialogueCueReady,advanceSignatureProgress} from "../src/world-dialogue.js";
import {cloudChatPayload,voiceRequest} from "../src/voice-profile.js";
import bank from "../src/world-dialogue-data.js";
test("all nine signature routines have two unique, owner-only, action-specific lines",()=>{
 const pick=createWorldDialoguePicker(()=>0);
 for(const [kind,{owner}] of Object.entries(SIGNATURE_ROUTINES)){
  const lines=WORLD_LINES[owner][kind];assert.equal(lines.length,2);
  const a=pick(owner,kind),b=pick(owner,kind),c=pick(owner,kind);
  assert.notEqual(a.text,b.text);assert.equal(c.text,a.text);
  for(const id of Object.keys(SPIRITS).filter(id=>id!==owner))assert.equal(pick(id,kind),null);
  assert.equal(dialogueCueReady({kind,phase:"react",progress:.1},0),false);
  assert.equal(dialogueCueReady({kind,phase:"react",progress:.22},0),true);
  assert.equal(dialogueCueReady({kind,phase:"react",progress:.9},0),false);
  assert.equal(dialogueCueReady({kind,phase:"return",progress:.5},0),false);
 }
});
test("cues wait for visible props, restoration, seated reach or waking; extended dialogue never rewinds the pose",()=>{
 assert.equal(dialogueCueReady({kind:"lantern",phase:"inspect",restored:false},5),false);
 assert.equal(dialogueCueReady({kind:"lantern",phase:"inspect",restored:true},5),true);
 assert.equal(dialogueCueReady({kind:"coffee",phase:"inspect",reachStart:4},4.5),false);
 assert.equal(dialogueCueReady({kind:"coffee",phase:"inspect",reachStart:4},5),true);
 assert.equal(dialogueCueReady({kind:"nap",phase:"nap"},5),false);
 assert.equal(dialogueCueReady({kind:"nap",phase:"wake-stand"},5),true);
 assert.equal(advanceSignatureProgress(.79,1,8,true),.8);
 assert.equal(advanceSignatureProgress(.8,1,8,false),.925);
 assert.equal(advanceSignatureProgress(.85,1,8,true),.85);
});
test("never pair rewritten text with an old audio clip",()=>{
 const pick=createWorldDialoguePicker(()=>0);
 for(const [spirit,contexts] of Object.entries(WORLD_LINES))for(const [kind,lines] of Object.entries(contexts))
  for(let i=0;i<lines.length;i++){
   const take=pick(spirit,kind),match=bank.lines[spirit]?.[kind]?.find(t=>t.text===take.text);
   if(match){assert.equal(take.file,"world-dialogue.mp3");assert.equal(take.offset,match.offset);}
   else assert.equal(take.file,null);
  }
});
test("the approved voice profiles and all planned lines are first-person character writing, not narration",()=>{
 const plan=JSON.parse(execFileSync(process.execPath,["scripts/voice-recording-plan.mjs"],{encoding:"utf8"}));
 assert.equal(plan.filter(p=>p.bank==="world").length,88);
 assert.equal(new Set(plan.map(p=>p.id)).size,plan.length);
 for(const [spirit,p] of Object.entries(SPIRITS)){
  const req=voiceRequest("Hello",false,spirit);
  assert.equal(req.voice,p.voice);assert.equal(req.speed,p.speed);assert.equal(req.pitch,p.pitch);
  assert.ok(req.instructions.length<=1000);
  assert.match(cloudChatPayload("How are you?",[],spirit).persona,/first person/);
  assert.ok(plan.some(t=>t.spirit===spirit&&t.text===p.lines[0]));
  for(const text of Object.values(SPOKEN_LINES[spirit]).flat())assert.ok(plan.some(t=>t.spirit===spirit&&t.text===text));
 }
 assert.equal(voiceRequest("Hello",false,"mercer").pitch,0);
 assert.equal(voiceRequest("Hello",false,"mercer").speed,1);
 assert.match(voiceRequest("Hello",false,"mercer").instructions,/weather-beaten.*New England/);
 assert.ok(plan.every(t=>!/(?:ol' Bob|who put this old sea dog|every captain needs|a captain deserves|amazing waking skeleton|A man of absolutely no flesh)/i.test(t.text)));
});

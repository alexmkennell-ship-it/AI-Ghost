import test from "node:test";
import assert from "node:assert/strict";
import {ask,clearVoiceHistory,rememberLocalTurn,setCloudAllowed} from "../src/voice.js";
import {chatPayload} from "../backend/worker.js";
test("the client remembers prior replies, avoids duplicate current turns, and drops failed or cleared turns",async()=>{
 const original=globalThis.fetch;const sent=[];let fail=false;
 try{
  setCloudAllowed(true);clearVoiceHistory();
  globalThis.fetch=async(_url,opts)=>{
   sent.push(JSON.parse(opts.body));
   return fail?Response.json({error:"unavailable"},{status:503}):Response.json({reply:"Reply "+sent.length});
  };
  rememberLocalTurn("What's your name?","Bob Graves");
  await ask("Where are you from?");
  await ask("Where are you from?");
  assert.equal(sent[0].history.length,2);
  assert.deepEqual(sent[1].history.slice(-2),[{role:"user",content:"Where are you from?"},{role:"assistant",content:"Reply 1"}]);
  const wire=chatPayload(sent[1]);assert.equal(wire.messages.at(-1).content,"Where are you from?");
  fail=true;await assert.rejects(ask("failed question"),/503/);
  fail=false;await ask("try again");
  assert.ok(!sent.at(-1).history.some(m=>m.content==="failed question"));
  clearVoiceHistory();
  await ask("Who are you?","addie");
  assert.equal(sent.at(-1).history.length,0);assert.match(sent.at(-1).persona,/Miss Addie/);
 }finally{clearVoiceHistory();setCloudAllowed(true);globalThis.fetch=original;}
});

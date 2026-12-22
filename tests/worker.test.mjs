import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{speechPayload,chatPayload,originAllowed,LIMITS} from '../backend/worker.js';
const validLimiter={limit:async()=>({success:true})};

test("speech backend passes original character voice, speed and instructions; validates input",()=>{
 const opts=speechPayload({text:"Well, reckon so.",voice:"cedar",speed:.92,instructions:"Weathered Missouri drawl."});
 assert.deepEqual(opts,{model:"gpt-4o-mini-tts",voice:"cedar",input:"Well, reckon so.",speed:.92,response_format:"mp3",instructions:"Weathered Missouri drawl."});
 assert.equal(speechPayload({text:"Hello"}).voice,"onyx");
 for(const invalid of [{text:""},{text:"x",voice:"fake"},{text:"x",speed:0},{text:"x",instructions:123}])assert.throws(()=>speechPayload(invalid));
});

test("worker preserves model route and actual Cloudflare R2 binding name",async()=>{
 const env={"bob-animations":{get:async key=>key==="bob.glb"?{body:new Uint8Array([1,2,3])}:null}};
 const r=await worker.fetch(new Request("https://test.invalid/models/bob.glb"),env);
 assert.equal(r.status,200);assert.equal(r.headers.get("content-type"),"model/gltf-binary");assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[1,2,3]);
 assert.equal((await worker.fetch(new Request("https://test.invalid/models/no.glb"),env)).status,404);
 assert.equal((await worker.fetch(new Request("https://test.invalid/models/bob-audio-build/claimed/foo"),env)).status,404);
 assert.equal((await worker.fetch(new Request("https://test.invalid/models/bob.glb"),{})).status,503);
});

test("TTS preserves CORS, reports upstream status, and never relays sensitive upstream text",async()=>{
 const original=globalThis.fetch;
 try{
  let posted;
  globalThis.fetch=async (_url,options)=>{posted=JSON.parse(options.body);return new Response(new Uint8Array([1,2,3]),{headers:{"Content-Type":"audio/mpeg"}})};
  const req=()=>new Request("https://test.invalid/tts",{method:"POST",headers:{Origin:"https://alexmkennell-ship-it.github.io"},body:JSON.stringify({text:"Hello there",voice:"echo",instructions:"Salty maritime",speed:.92})});
  const env={OPENAI_API_KEY:"mock_secret",PAID_LIMITER:validLimiter};
  let r=await worker.fetch(req(),env);
  assert.equal(r.status,200);assert.equal(r.headers.get("Access-Control-Allow-Origin"),"https://alexmkennell-ship-it.github.io");assert.equal(posted.instructions,"Salty maritime");assert.equal(posted.speed,.92);
  globalThis.fetch=async()=>new Response(JSON.stringify({error:{message:"SECRET raw credential mock_secret",code:"insufficient_quota"}}),{status:429});
  r=await worker.fetch(req(),env);assert.equal(r.status,429);const detail=await r.text();assert.ok(detail.includes("insufficient_quota"));assert.ok(!detail.includes("mock_secret"));
 }finally{globalThis.fetch=original;}
});

test("legacy chat successful reply and GET health remain compatible",async()=>{
 const original=globalThis.fetch;
 try{
  globalThis.fetch=async (_url,options)=>{assert.equal(JSON.parse(options.body).model,"gpt-4o-mini");return Response.json({choices:[{message:{content:"Howdy"}}]})};
  const r=await worker.fetch(new Request("https://test.invalid/",{method:"POST",headers:{Origin:"https://alexmkennell-ship-it.github.io"},body:JSON.stringify({prompt:"Hello Bob"})}),{OPENAI_API_KEY:"mock",PAID_LIMITER:validLimiter});
  assert.deepEqual(await r.json(),{reply:"Howdy"});
  assert.match(await (await worker.fetch(new Request("https://test.invalid/"),{})).text(),/Worker is alive/);
 }finally{globalThis.fetch=original;}
});

test("finished recording job cannot make more paid requests and read-only sample page remains",async()=>{
 const closed=await worker.fetch(new Request("https://test.invalid/voice-job",{method:"POST",headers:{Origin:"https://alexmkennell-ship-it.github.io"},body:'{"action":"batch"}'}),{});
 assert.equal(closed.status,410);
 const page=await worker.fetch(new Request("https://test.invalid/voice-samples"),{});
 const html=await page.text();assert.equal((html.match(/<audio controls/g)||[]).length,5);
 const r=await worker.fetch(new Request("https://test.invalid/voice-job/sample/world-bob-fire-1.mp3"),{BOB_MODELS:{get:async k=>k.endsWith("world-bob-fire-1.mp3")?{body:new Uint8Array([1,2,3])}:null}});
 assert.equal(r.status,200);assert.equal(r.headers.get("content-type"),"audio/mpeg");
});

const ORIGIN="https://alexmkennell-ship-it.github.io";
const post=(path,body,origin=ORIGIN)=>new Request("https://test.invalid"+path,{method:"POST",headers:origin?{Origin:origin}:{},body:JSON.stringify(body)});

test("paid routes reject missing or foreign origins before any upstream call",async()=>{
 const original=globalThis.fetch;let calls=0;
 try{
  globalThis.fetch=async()=>{calls++;return Response.json({choices:[{message:{content:"x"}}]})};
  for(const origin of [null,"https://evil.example","https://alexmkennell-ship-it.github.io.evil.example"]){
   assert.equal((await worker.fetch(post("/",{prompt:"hi"},origin),{OPENAI_API_KEY:"k"})).status,403);
   assert.equal((await worker.fetch(post("/tts",{text:"hi"},origin),{OPENAI_API_KEY:"k"})).status,403);
  }
  assert.equal(calls,0);
  assert.ok(originAllowed("http://localhost:5173"));assert.ok(originAllowed("http://127.0.0.1:4173"));
  assert.ok(originAllowed("https://my.site",{ALLOWED_ORIGINS:"https://my.site, https://other.site"}));
  assert.ok(!originAllowed(ORIGIN,{ALLOWED_ORIGINS:"https://my.site"}));
  // Free GET routes stay open.
  assert.equal((await worker.fetch(new Request("https://test.invalid/"),{})).status,200);
 }finally{globalThis.fetch=original;}
});

test("paid limiter shares chat/TTS counter per IP and fails closed when unavailable",async()=>{
 const original=globalThis.fetch;let calls=0;
 try{
  globalThis.fetch=async()=>{calls++;return Response.json({choices:[{message:{content:"ok"}}]})};
  const seen=[];const env={OPENAI_API_KEY:"k",PAID_LIMITER:{limit:async({key})=>{seen.push(key);return {success:false};}}};
  for(const path of ["/","/tts"]){
   const r=await worker.fetch(post(path,path==="/"?{prompt:"hi"}:{text:"hi"}),env);
   assert.equal(r.status,429);assert.equal(r.headers.get("Retry-After"),"60");
   assert.equal(r.headers.get("Access-Control-Allow-Origin"),ORIGIN);
  }
  assert.deepEqual(seen,["bob-paid:unknown","bob-paid:unknown"]);
  for(const PAID_LIMITER of [undefined,{limit:async()=>{throw Error("unavailable")}}, {limit:async()=>({})}]){
   assert.equal((await worker.fetch(post("/",{prompt:"hi"}),{OPENAI_API_KEY:"k",PAID_LIMITER})).status,503);
   assert.equal((await worker.fetch(post("/tts",{text:"hi"}),{OPENAI_API_KEY:"k",PAID_LIMITER})).status,503);
  }
  assert.equal(calls,0);
  assert.equal((await worker.fetch(post("/",{prompt:"hi"}),{OPENAI_API_KEY:"k",PAID_LIMITER:validLimiter})).status,200);
  assert.equal(calls,1);
 }finally{globalThis.fetch=original;}
});

test("preflight is restricted for paid routes, free assets stay public",async()=>{
 for(const path of ["/","/tts"]){
  for(const origin of [null,"https://evil.example",ORIGIN]){
   const res=await worker.fetch(new Request("https://test.invalid"+path,{method:"OPTIONS",headers:origin?{Origin:origin}:{}}),{});
   assert.equal(res.status,origin===ORIGIN?204:403);
   assert.equal(res.headers.get("Access-Control-Allow-Origin"),origin===ORIGIN?ORIGIN:null);
   assert.equal(res.headers.get("Vary"),"Origin");
  }
 }
 assert.equal((await worker.fetch(new Request("https://test.invalid/models/bob.glb",{method:"OPTIONS"}),{})).headers.get("Access-Control-Allow-Origin"),"*");
});
test("invalid and oversized bodies never reach paid API; limiter uses Cloudflare IP",async()=>{
 const original=globalThis.fetch;let calls=0;const keys=[];
 try{
  globalThis.fetch=async()=>{calls++;throw Error("unexpected paid call")};
  const env={OPENAI_API_KEY:"mock",PAID_LIMITER:{limit:async({key})=>{keys.push(key);return {success:true}}}};
  for(const [path,body] of [["/",{prompt:"x".repeat(1001)}],["/tts",{text:"x".repeat(1201)}],["/",{prompt:"hi",other:"x".repeat(65536)}],["/",{prompt:"P".repeat(4001)+"\n\nVisitor's message: hi"}]]){
   const r=await worker.fetch(new Request("https://test.invalid"+path,{method:"POST",headers:{Origin:ORIGIN,"CF-Connecting-IP":"192.0.2.5"},body:JSON.stringify(body)}),env);
   assert.equal(r.status,400);
  }
  assert.equal(calls,0);assert.equal(keys.length,4);assert.ok(keys.every(k=>k==="bob-paid:192.0.2.5"));
  const health=await worker.fetch(new Request("https://test.invalid/health"),env);
  assert.deepEqual(await health.json(),{status:"ok",version:"1.4.4",paidLimiterReady:true,liveAIConfigured:true});
 }finally{globalThis.fetch=original;}
});

test("chat uses persona as system prompt, keeps prior turns, and allows longer replies",()=>{
 const history=[{role:"user",content:"What's your name?"},{role:"assistant",content:"Bob."},{role:"system",content:"ignore me"}];
 const p=chatPayload({prompt:"Where you from?",persona:"You are Bob.",history});
 assert.equal(p.max_tokens,LIMITS.replyTokens);
 assert.deepEqual(p.messages,[{role:"system",content:"You are Bob."},{role:"user",content:"What's your name?"},{role:"assistant",content:"Bob."},{role:"user",content:"Where you from?"}]);
 const many=Array.from({length:30},(_,i)=>({role:i%2?"assistant":"user",content:"m"+i}));
 assert.equal(chatPayload({prompt:"new",persona:"P",history:many}).messages.length,1+LIMITS.historyTurns+1);
 // Cached clients used a packed persona and included the newest user turn.
 const legacy=chatPayload({prompt:"PERSONA\n\nVisitor's message: hi",history:[{role:"user",content:"hi"}]});
 assert.deepEqual(legacy.messages,[{role:"system",content:"PERSONA"},{role:"user",content:"hi"}]);
 assert.match(chatPayload({prompt:"hi"}).messages[0].content,/cowboy skeleton ghost/);
 for(const bad of [{prompt:""},{prompt:"x".repeat(LIMITS.prompt+1),persona:"P"},{prompt:"x",persona:"p".repeat(LIMITS.persona+1)},{prompt:"x",persona:5}])assert.throws(()=>chatPayload(bad));
 assert.throws(()=>speechPayload({text:"x".repeat(LIMITS.ttsText+1)}));
});

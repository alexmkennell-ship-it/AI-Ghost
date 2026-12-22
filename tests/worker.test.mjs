import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{speechPayload} from '../backend/worker.js';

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
  const req=()=>new Request("https://test.invalid/tts",{method:"POST",body:JSON.stringify({text:"Hello there",voice:"echo",instructions:"Salty maritime",speed:.92})});
  const env={OPENAI_API_KEY:"mock_secret"};
  let r=await worker.fetch(req(),env);
  assert.equal(r.status,200);assert.equal(r.headers.get("Access-Control-Allow-Origin"),"*");assert.equal(posted.instructions,"Salty maritime");assert.equal(posted.speed,.92);
  globalThis.fetch=async()=>new Response(JSON.stringify({error:{message:"SECRET raw credential mock_secret",code:"insufficient_quota"}}),{status:429});
  r=await worker.fetch(req(),env);assert.equal(r.status,429);const detail=await r.text();assert.ok(detail.includes("insufficient_quota"));assert.ok(!detail.includes("mock_secret"));
 }finally{globalThis.fetch=original;}
});

test("legacy chat successful reply and GET health remain compatible",async()=>{
 const original=globalThis.fetch;
 try{
  globalThis.fetch=async (_url,options)=>{assert.equal(JSON.parse(options.body).model,"gpt-4o-mini");return Response.json({choices:[{message:{content:"Howdy"}}]})};
  const r=await worker.fetch(new Request("https://test.invalid/",{method:"POST",body:JSON.stringify({prompt:"Hello Bob"})}),{OPENAI_API_KEY:"mock"});
  assert.deepEqual(await r.json(),{reply:"Howdy"});
  assert.match(await (await worker.fetch(new Request("https://test.invalid/"),{})).text(),/Worker is alive/);
 }finally{globalThis.fetch=original;}
});

test("finished recording job cannot make more paid requests and read-only sample page remains",async()=>{
 const closed=await worker.fetch(new Request("https://test.invalid/voice-job",{method:"POST",body:'{"action":"batch"}'}),{});
 assert.equal(closed.status,410);
 const page=await worker.fetch(new Request("https://test.invalid/voice-samples"),{});
 const html=await page.text();assert.equal((html.match(/<audio controls/g)||[]).length,5);
 const r=await worker.fetch(new Request("https://test.invalid/voice-job/sample/world-bob-fire-1.mp3"),{BOB_MODELS:{get:async k=>k.endsWith("world-bob-fire-1.mp3")?{body:new Uint8Array([1,2,3])}:null}});
 assert.equal(r.status,200);assert.equal(r.headers.get("content-type"),"audio/mpeg");
});

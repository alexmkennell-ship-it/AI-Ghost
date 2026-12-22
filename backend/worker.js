// Bob v1.4.4: bounded paid routes. Secret remains in Cloudflare.
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type"};
// Paid routes (chat + live TTS) only answer Bob's own pages. Override with the
// ALLOWED_ORIGINS variable (comma-separated) without redeploying code.
const DEFAULT_ORIGINS=["https://alexmkennell-ship-it.github.io"];
const LOCAL_ORIGIN=/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
export function originAllowed(origin,env={}){
  if(!origin)return false;
  const list=(typeof env.ALLOWED_ORIGINS==="string"&&env.ALLOWED_ORIGINS.trim()
    ?env.ALLOWED_ORIGINS.split(","):DEFAULT_ORIGINS).map(o=>o.trim()).filter(Boolean);
  return list.includes(origin)||LOCAL_ORIGIN.test(origin);
}
// A single approximate 15/minute Cloudflare counter per IP for both paid routes.
// No missing/unavailable binding or malformed response may authorize a request.
async function paidGate(request,env){
  const limiter=env.PAID_LIMITER;
  if(!limiter||typeof limiter.limit!=="function")return 503;
  const ip=request.headers.get("CF-Connecting-IP")||"unknown";
  try{
    const result=await limiter.limit({key:"bob-paid:"+ip});
    return result?.success===true?200:result?.success===false?429:503;
  }catch{return 503;}
}
export const LIMITS=Object.freeze({ttsText:1200,prompt:1000,legacyPrompt:6000,persona:4000,historyTurns:8,historyText:1000,replyTokens:250,requestBytes:65536});
const DEFAULT_PERSONA="You are Bob, a raspy-voiced cowboy skeleton ghost. Respond with humor, mischief, and western slang. Be family-friendly. Usually keep it brief, but give a natural longer reply when asked.";
const LEGACY_MARKER="\n\nVisitor's message: ";
export function chatPayload(body){
  if(!body||typeof body.prompt!=="string"||!body.prompt.trim())throw Error("Missing prompt");
  if(body.persona!=null&&typeof body.persona!=="string")throw Error("Invalid persona");
  let prompt=body.prompt,persona=body.persona?.trim()||DEFAULT_PERSONA;
  const legacy=!body.persona?.trim();
  if(legacy){
    if(prompt.length>LIMITS.legacyPrompt)throw Error("Prompt too long");
    // Recognize the cached v1.4.3 packed persona contract, but enforce separate limits.
    const marker=prompt.indexOf(LEGACY_MARKER);
    if(marker>0){persona=prompt.slice(0,marker);prompt=prompt.slice(marker+LEGACY_MARKER.length);}
  }
  if(persona.length>LIMITS.persona)throw Error("Persona too long");
  if(!prompt.trim()||prompt.length>LIMITS.prompt)throw Error("Prompt too long or missing");
  const history=Array.isArray(body.history)?body.history
    .filter(m=>m&&(m.role==="user"||m.role==="assistant")&&typeof m.content==="string"&&m.content.trim())
    .map(m=>({role:m.role,content:m.content.slice(0,LIMITS.historyText)})): [];
  // Only cached clients included the current prompt in history. A new client
  // can intentionally repeat an earlier question; do not discard that turn.
  const last=history[history.length-1];
  if(legacy&&last?.role==="user"&&last.content===prompt)history.pop();
  return {model:"gpt-4o-mini",max_tokens:LIMITS.replyTokens,messages:[
    {role:"system",content:persona},...history.slice(-LIMITS.historyTurns),{role:"user",content:prompt}]};
}
// Bound body bytes even if Content-Length is omitted or false.
async function readPaidBody(request){
  if(Number(request.headers.get("content-length"))>LIMITS.requestBytes)throw Error("Request too large");
  if(!request.body)throw Error("Missing request body");
  const reader=request.body.getReader();
  const decoder=new TextDecoder("utf-8",{fatal:true});let size=0,raw="";
  try{
    for(;;){
      const {value,done}=await reader.read();if(done)break;
      size+=value.byteLength;
      if(size>LIMITS.requestBytes){await reader.cancel();throw Error("Request too large");}
      raw+=decoder.decode(value,{stream:true});
    }
    raw+=decoder.decode();return JSON.parse(raw);
  }finally{reader.releaseLock();}
}
function paidCors(origin,allowed){
 return {...(allowed?{"Access-Control-Allow-Origin":origin}:{}),"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin","Cache-Control":"no-store"};
}
function withPaidCors(response,headers){
 const h=new Headers(response.headers);for(const k of ["Access-Control-Allow-Origin","Access-Control-Allow-Methods","Access-Control-Allow-Headers"])h.delete(k);
 for(const [k,v] of Object.entries(headers))h.set(k,v);
 return new Response(response.body,{status:response.status,headers:h});
}
const storage=env=>env.BOB_MODELS??env["bob-animations"];
const voices = new Set(["alloy","ash","ballad","coral","echo","fable","nova","onyx","sage","shimmer","verse","marin","cedar"]);
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store",...headers}});
export function speechPayload(body){
  if(!body || typeof body.text!=="string" || !body.text.trim() || body.text.length>LIMITS.ttsText)throw Error("Missing or oversized text for TTS");
  const voice=body.voice==null?"onyx":body.voice;
  if(!voices.has(voice))throw Error("Unsupported voice");
  const speed=body.speed??1;
  if(typeof speed!=="number"||!Number.isFinite(speed)||speed<.25||speed>4)throw Error("Invalid speed");
  const instructions=body.instructions??"";
  if(typeof instructions!=="string"||instructions.length>1000)throw Error("Invalid instructions");
  return {model:"gpt-4o-mini-tts",voice,input:body.text, speed,response_format:"mp3",...(instructions?{instructions}:{})};
}
async function speech(body,env){
  return fetch("https://api.openai.com/v1/audio/speech",{method:"POST",headers:{Authorization:`Bearer ${env.OPENAI_API_KEY}`,"Content-Type":"application/json"},body:JSON.stringify(speechPayload(body))});
}
async function safeUpstream(response){
  // Never relay upstream error bodies or credentials.
  const status=[400,401,403,404,422,429,500,502,503].includes(response.status)?response.status:502;
  let code="";
  try { const c=(await response.json())?.error?.code;if(typeof c==="string"&&/^[a-z_]{1,64}$/.test(c))code=c; }catch{}
  return json({error:"Speech service rejected request",code},status);
}
// Permanent, read-only sample player; the one-time paid recording route is
// intentionally not part of the release. The key prefix is a completed job.
const completedSamples=[{"id":"world-bob-fire-1","name":"Bob Graves","text":"Reckon these old bones could use a little sunshine."},{"id":"world-mercer-fire-1","name":"Captain Mercer","text":"A fine hearth. Could warm a whole crew by that."},{"id":"world-ashcroft-fire-1","name":"Dr. Ashcroft","text":"Remarkable. Thermodynamics, right before our very eyes."},{"id":"world-addie-fire-1","name":"Miss Addie","text":"Come warm yourself, dear. There's room for everyone."},{"id":"world-silas-fire-1","name":"Silas Vane","text":"Behold! Warmth without a single woolly mitten."}];
const samplePrefix="bob-audio-build/a7988256775f2382b900/clips/";
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function samplePage(){
  const cards=completedSamples.map(r=>'<section><h2>'+escapeHTML(r.name)+'</h2><p>'+escapeHTML(r.text)+'</p><audio controls preload="none" src="/voice-job/sample/'+r.id+'.mp3"></audio></section>').join("");
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Meet the voices</title><style>body{font:16px system-ui;background:#201a16;color:#efe3cc;max-width:720px;margin:32px auto;padding:16px}h1{color:#f7ce8c}section{padding:16px;border:1px solid #6d5440;border-radius:10px;margin:12px 0}audio{width:100%}</style></head><body><h1>Meet the voices</h1><p>Listen to the five AI-generated character samples.</p>'+cards+'</body></html>',{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
}

export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname==="/health"&&request.method==="GET")return json({status:"ok",version:"1.4.4",paidLimiterReady:typeof env.PAID_LIMITER?.limit==="function",liveAIConfigured:!!env.OPENAI_API_KEY});
    const paidPath=url.pathname==="/"||url.pathname==="/tts";
    if(paidPath&&(request.method==="POST"||request.method==="OPTIONS")){
      const origin=request.headers.get("Origin"),allowed=originAllowed(origin,env);
      const headers=paidCors(origin,allowed);
      if(!allowed)return withPaidCors(json({error:"Origin not allowed"},403),headers);
      if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
      return withPaidCors(await paidFetch(request,env,url),headers);
    }
    if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
    if(request.method==="GET"&&url.pathname==="/voice-samples")return samplePage();
    if(request.method==="GET"&&url.pathname.startsWith("/voice-job/sample/")){
      const id=url.pathname.slice("/voice-job/sample/".length).replace(/\.mp3$/,"");
      if(!completedSamples.some(r=>r.id===id))return json({error:"Unknown sample"},404);
      const bucket=storage(env);if(!bucket)return json({error:"Sample storage unavailable"},503);
      const obj=await bucket.get(samplePrefix+id+".mp3");
      return obj?new Response(obj.body,{headers:{"Content-Type":"audio/mpeg","Cache-Control":"public,max-age=3600"}}):json({error:"Sample unavailable"},404);
    }
    if(url.pathname.startsWith("/voice-job"))return json({error:"Recording job closed"},410);
    if(url.pathname==="/story-recording")return json({error:"Story recording job closed"},410);
    if(url.pathname.startsWith("/models/")){
      const key=url.pathname.slice("/models/".length);
      if(key.startsWith("bob-audio-build/"))return new Response("Model not found",{status:404,headers:cors});
      const bucket=storage(env);
      if(!bucket)return new Response("Model storage unavailable",{status:503,headers:cors});
      const object=await bucket.get(key);
      if(!object)return new Response("Model not found",{status:404,headers:cors});
      return new Response(object.body,{headers:{...cors,"Content-Type":"model/gltf-binary"}});
    }
    return new Response("👻 Bob's Worker is alive!",{headers:cors});
  },
};
async function paidFetch(request,env,url){
    // Gate before parsing or calling any upstream service.
    const gate=await paidGate(request,env);
    if(gate!==200)return gate===429?json({error:"Slow down, partner"},429,{"Retry-After":"60"}):json({error:"Paid service temporarily unavailable"},503);
    if(!env.OPENAI_API_KEY)return json({error:"Paid service temporarily unavailable"},503);
    if(url.pathname==="/tts"&&request.method==="POST"){
      let body;
      try{body=await readPaidBody(request);speechPayload(body);}catch(e){return json({error:e.message==="Unsupported voice"?"Unsupported voice":"Invalid speech request"},400);}
      try{
        const res=await speech(body,env);
        if(!res.ok)return safeUpstream(res);
        if(!res.headers.get("content-type")?.includes("audio/"))return json({error:"Speech service did not return audio"},502);
        return new Response(res.body,{headers:{...cors,"Content-Type":"audio/mpeg","Cache-Control":"no-store"}});
      }catch{return json({error:"Speech service unavailable"},502);}
    }
    if(url.pathname==="/"&&request.method==="POST"){
      let payload;
      try{payload=chatPayload(await readPaidBody(request));}catch(e){return json({error:e.message||"Invalid chat request"},400);}
      try{
        const resp=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{Authorization:`Bearer ${env.OPENAI_API_KEY}`,"Content-Type":"application/json"},body:JSON.stringify(payload)});
        if(!resp.ok)return json({error:"Chat service unavailable"},resp.status===429?429:502);
        const data=await resp.json();
        return json({reply:data.choices?.[0]?.message?.content||"Well shoot, reckon I’m tongue-tied, partner."});
      }catch{return json({error:"Chat service unavailable"},502);}
    }
    return json({error:"Not found"},404);
}

// Bob's existing Worker: voice update for 1.4.2. Secret remains in Cloudflare.
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type"};
const storage=env=>env.BOB_MODELS??env["bob-animations"];
const voices = new Set(["alloy","ash","ballad","coral","echo","fable","nova","onyx","sage","shimmer","verse","marin","cedar"]);
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store",...headers}});
export function speechPayload(body){
  if(!body || typeof body.text!=="string" || !body.text.trim() || body.text.length>4096)throw Error("Missing or oversized text for TTS");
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
    if(url.pathname==="/tts"&&request.method==="POST"){
      let body;
      try{body=await request.json();speechPayload(body);}catch(e){return json({error:e.message==="Unsupported voice"?"Unsupported voice":"Invalid speech request"},400);}
      try{
        const res=await speech(body,env);
        if(!res.ok)return safeUpstream(res);
        if(!res.headers.get("content-type")?.includes("audio/"))return json({error:"Speech service did not return audio"},502);
        return new Response(res.body,{headers:{...cors,"Content-Type":"audio/mpeg","Cache-Control":"no-store"}});
      }catch{return json({error:"Speech service unavailable"},502);}
    }
    if(url.pathname==="/"&&request.method==="POST"){
      try{
        const {prompt=""}=await request.json();
        if(!prompt)return json({error:"Missing prompt"},400);
        const resp=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{Authorization:`Bearer ${env.OPENAI_API_KEY}`,"Content-Type":"application/json"},body:JSON.stringify({model:"gpt-4o-mini",messages:[{role:"system",content:"You are Bob, a raspy-voiced cowboy skeleton ghost. Respond with humor, mischief, and western slang. Keep it brief."},{role:"user",content:prompt}],max_tokens:100})});
        if(!resp.ok)return json({error:"Chat service unavailable"},resp.status===429?429:502);
        const data=await resp.json();
        return json({reply:data.choices?.[0]?.message?.content||"Well shoot, reckon I’m tongue-tied, partner."});
      }catch{return json({error:"Chat service unavailable"},502);}
    }
    return new Response("👻 Bob's Worker is alive!",{headers:cors});
  },
};

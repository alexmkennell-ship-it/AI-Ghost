// Voice: talking to the worker, playing Bob's TTS with a live loudness meter,
// and listening through the browser's speech recognition.

import {cloudChatPayload} from "./voice-profile.js?v=1.4.8";
import {liveVoicePlan} from "./voice-tone.js?v=1.4.8";
import {connectVoiceMix,tuningFor} from "./voice-tuning.js?v=1.4.8";

import dialogueBank from "./world-dialogue-data.js?v=1.4.8";
import idleBank from "./idle-dialogue-data.js?v=1.4.8";
import archiveTuning from "./archive-tuning-data.js?v=1.4.8";
import {fireVolume,makeCrackle} from "./fire-audio.js?v=1.4.8";
import {SPIRITS} from "./spirits.js?v=1.4.8";

export const WORKER_URL = "https://ghostaiv1.alexmkennell.workers.dev";

let ctx = null;
let analyser = null;
let meter = null;
let level = 0; // smoothed 0..1 loudness of whatever Bob is saying right now
let cloudAllowed=true;
export function setCloudAllowed(allowed){cloudAllowed=!!allowed;}
let ambientSource=null,ambientGain=null,ambientTarget=0;
// Dedicated loop; no network request, no voice-meter input, no paid audio.
export function setFireAmbience(enabled,distance=0,heat=1){
 const target=enabled&&ctx?.state==="running"?fireVolume(distance,heat):0;
 if(!ctx||(!ambientSource&&!target)){ambientTarget=0;return;}
 if(!ambientSource&&target){
   ambientSource=ctx.createBufferSource();ambientSource.buffer=makeCrackle(ctx);ambientSource.loop=true;
   ambientGain=ctx.createGain();ambientGain.gain.value=0;
   ambientSource.connect(ambientGain);ambientGain.connect(ctx.destination);ambientSource.start();
 }
 if(!ambientGain)return;
 if(Math.abs(target-ambientTarget)>.00015||!target&&ambientTarget){
   ambientTarget=target;ambientGain.gain.setTargetAtTime(target,ctx.currentTime,.18);
 }
}
export function fireAmbienceVolume(){return ambientTarget;}
let fakeTalk = 0; // >0 while the browser's built-in voice is talking (no analyser available)

// iOS/iPadOS can route simultaneous mic + WebAudio through the phone receiver.
// Use media playback outside a deliberately active recognition turn.
export function isAppleMobile(nav=globalThis.navigator) {
  return !!nav&&(/iPhone|iPad|iPod/i.test(nav.userAgent??"")||
    (nav.platform==="MacIntel"&&(nav.maxTouchPoints??0)>1));
}
export function setAudioSession(type,nav=globalThis.navigator){
  try{if(nav?.audioSession)nav.audioSession.type=type;}catch{/* older browsers own routing */}
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function preparePlayback(){
  setAudioSession("playback");
  if(ctx&&ctx.state!=="running"){
    // Safari may briefly interrupt the context while changing audio categories.
    try{await Promise.race([ctx.resume(),wait(1200)]);}catch{/* fallback if locked */}
  }
  return ctx?.state==="running";
}


/** Must run inside a real tap/click so the browser allows sound. */
export async function unlockAudio() {
  setAudioSession("playback");
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.connect(ctx.destination);
    meter = new Uint8Array(analyser.fftSize);
  }
  if (ctx.state !== "running") await ctx.resume();
  // play one silent sample: iOS needs this to fully open the audio path
  const b = ctx.createBuffer(1, 1, 22050);
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.connect(ctx.destination);
  s.start(0);
}

/** Smoothed voice energy, 0..1. Call once per frame. */
export function voiceLevel() {
  let raw = 0;
  if (analyser && meter) {
    analyser.getByteTimeDomainData(meter);
    let sum = 0;
    for (let i = 0; i < meter.length; i++) {
      const v = (meter[i] - 128) / 128;
      sum += v * v;
    }
    raw = Math.min(1, Math.sqrt(sum / meter.length) * 4);
  }
  if (fakeTalk > 0) raw = Math.max(raw, 0.25 + 0.25 * Math.abs(Math.sin(performance.now() / 90)));
  level += (raw - level) * (raw > level ? 0.5 : 0.15);
  return level;
}

// ---------- chat ----------
const history = [];
let historyEpoch=0;
export function clearVoiceHistory(){history.length=0;historyEpoch++;}
export function rememberLocalTurn(prompt,reply){
  history.push({role:"user",content:prompt},{role:"assistant",content:reply});
  if(history.length>24)history.splice(0,history.length-24);
}

export async function ask(prompt,spirit="bob") {
  if(!cloudAllowed)throw new Error("Cloud conversation disabled in projection mode");
  const payload = cloudChatPayload(prompt,history,spirit);
  const epoch=historyEpoch;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctl.signal,
    });
    if (!r.ok) throw new Error(`Chat ${r.status}: ${(await r.text()).slice(0, 300)}`);
    const ct = r.headers.get("content-type") || "";
    let reply = "";
    if (ct.includes("json")) {
      const j = await r.json();
      reply = j?.reply || j?.text || j?.message || j?.response || "";
    } else {
      reply = (await r.text()).trim();
    }
    reply = reply || "I’m not quite sure what to say to that.";
    if(epoch===historyEpoch)rememberLocalTurn(prompt,reply);
    return reply;
  } finally {
    clearTimeout(timer);
  }
}

// ---------- speaking ----------
let queue = Promise.resolve();

/**
 * Queue a line for Bob to say. Lines never get dropped; they play in order.
 * onStart(text) fires when this line actually begins.
 */
export function speak(text, onStart, { cloud = false, spirit="bob" } = {}) {
  // Explicit opt-in only. Idle lines never request paid speech.
  cloud=!!cloud && cloudAllowed;
  const pending = cloud && ctx && text ? fetchTTSClip(text,spirit).catch((e) => e) : null;
  const run = () => (cloud ? speakNow(text, onStart, pending,spirit) : speakLocal(text,onStart,spirit)).catch((e) => console.warn("speak failed", e));
  queue = queue.then(run, run);
  return queue;
}

/** Pre-fetches TTS audio so it is ready by the time the queue reaches it. */
// Keep the existing working proxy. Prefer the original Cedar voice; old
// proxies may reject it. Only retry a clear unsupported-voice client error,
// not a timeout, API quota failure, or a successful but malformed reply.
async function fetchTTSClip(text,spirit="bob") {
  if(!cloudAllowed)throw new Error("Cloud speech disabled in projection mode");
  let plan;
  const send=compatible=>{plan=liveVoicePlan(text,compatible,spirit);return fetch(`${WORKER_URL}/tts`,{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(plan.request),
  });};
  let r=await send(false);
  if(!r.ok&&(r.status===400||r.status===422)){
    const detail=await r.text();
    if(spirit==="bob"&&cloudAllowed&&/voice/i.test(detail)&&/unsupported|invalid|not (?:supported|allowed)|must be one of|allowed values/i.test(detail))r=await send(true);
    else throw new Error(`TTS ${r.status}`);
  }
  if(!r.ok)throw new Error(`TTS ${r.status}`);
  return {data:await r.arrayBuffer(),playbackRate:plan.playbackRate};
}
export async function fetchTTS(text,spirit="bob"){return (await fetchTTSClip(text,spirit)).data;}

// Stored phrases work even on browsers that expose no local speech-synthesis
// voice (notably some iPhones). No microphone or extra API request is involved.
async function speakLocal(text,onStart,spirit){
  const take=idleBank.lines[spirit]?.[text];
  const token=recordingToken;
  if(take && await playRecording("idle-dialogue.mp3",{...take,onStart:()=>onStart?.(text)}))return;
  if(token!==recordingToken)return;
  if(!cloudAllowed){onStart?.(text);await wait(Math.min(4000,Math.max(1800,text.length*58)));return;}
  return browserVoice(text,onStart,true,spirit);
}
async function speakNow(text, onStart, pending,spirit) {
  if (!text) return;
  let buf = null,playbackRate=1;
  try {
    if (!ctx || !pending) throw new Error("audio locked");
    const clip = await pending;
    if (clip instanceof Error) throw clip;
    buf = await ctx.decodeAudioData(clip.data);playbackRate=clip.playbackRate;
  } catch (e) {
    console.warn("TTS unavailable, using browser voice:", e.message);
    return browserVoice(text, onStart, true,spirit);
  }
  if(!await preparePlayback())return browserVoice(text,onStart,true,spirit);
  onStart?.(text);
  await new Promise((resolve) => {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value=playbackRate;
    const disconnect=connectVoiceMix(ctx,src,analyser,spirit);
    src.onended = ()=>{disconnect();resolve();};
    src.start();
  });
}

function browserVoice(text, onStart, localOnly = true,spirit="bob") {
  setAudioSession("playback");
  return new Promise((resolve) => {
    let started = false, finished = false;
    const est = 900 + text.length * 60; // rough speaking time
    const begin = () => { if (started) return; started = true; fakeTalk++; onStart?.(text); };
    const done = () => { if (finished) return; finished = true; if (started) fakeTalk = Math.max(0, fakeTalk - 1); resolve(); };
    // If the browser voice never starts (iOS can silently refuse), still show the
    // caption and move on so Bob never gets stuck "thinkin'".
    setTimeout(() => { if (!started) { begin(); setTimeout(done, est); } }, 2500);
    setTimeout(done, est + 8000);
    if (!("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    const voices = speechSynthesis.getVoices().filter(v => !localOnly || v.localService === true);
    const p=SPIRITS[spirit]??SPIRITS.bob;
    const preferred=voices.filter(v=>v.lang===p.lang);
    const match=spirit==="addie"?/female|samantha|karen|moira|zira|susan|serena/i:/male|daniel|fred|alex|guy|thomas|oliver/i;
    u.voice=preferred.find(v=>match.test(v.name))||preferred[0]||voices.find(v=>/^en/.test(v.lang)&&match.test(v.name))||voices.find(v=>/^en/.test(v.lang))||null;
    // Never fall back to an unspecified potentially network-backed voice.
    if (!u.voice || !ctx) { begin(); setTimeout(done, est); return; }
    const tuning=tuningFor(spirit);
    u.pitch = Math.max(0,Math.min(2,p.localPitch*2**(tuning.pitch/12)));
    u.rate = Math.max(.1,Math.min(10,p.localRate*tuning.speed));
    u.onstart = begin;
    u.onend = done;
    u.onerror = done;
    speechSynthesis.speak(u);
  });
}

// ---------- listening ----------
export function createEars({onHeard,onState,oneShot=isAppleMobile(),nav=globalThis.navigator,
  Recognition=globalThis.window?.SpeechRecognition||globalThis.window?.webkitSpeechRecognition,
  releaseDelay=oneShot?180:0,releaseTimeout=1500}={}){
  if(!Recognition)return null;
  const rec=new Recognition();
  rec.continuous=!oneShot;rec.interimResults=false;rec.lang="en-US";
  let want=false,paused=false,running=false,stopping=false,restartTimer=0,stopTimer=0;
  let pending=null,finishPending=null;
  const show=(why)=>onState?.(want,why);
  const playback=()=>setAudioSession("playback",nav);
  const settle=()=>{
    running=false;stopping=false;clearTimeout(stopTimer);
    if(paused||!want)playback();
    const done=finishPending;pending=null;finishPending=null;
    if(done){if(releaseDelay)setTimeout(done,releaseDelay);else done();}
    if(want&&!paused){clearTimeout(restartTimer);restartTimer=setTimeout(sync,250);}
    show();
  };
  function stopCapture(){
    clearTimeout(restartTimer);
    if(!running){playback();return pending??Promise.resolve();}
    if(pending)return pending;
    stopping=true;
    const promise=new Promise(resolve=>{finishPending=resolve;});
    pending=promise;
    // Some WebKit versions do not deliver an end callback after abort. Don't
    // keep Bob silent forever; fail closed on the mic and restore playback.
    stopTimer=setTimeout(()=>{want=false;settle();},releaseTimeout);
    try{if(typeof rec.abort==="function")rec.abort();else rec.stop();}catch{settle();}
    return promise;
  }
  function sync(){
    const should=want&&!paused;
    if(!should)return stopCapture();
    if(running||stopping)return Promise.resolve();
    setAudioSession("play-and-record",nav);
    try{running=true;rec.start();}catch{running=false;want=false;playback();show("blocked");}
    return Promise.resolve();
  }
  rec.onresult=e=>{
    if(!want||paused||stopping)return;
    const result=e.results[e.results.length-1];
    if(!result?.isFinal)return;
    const txt=result[0]?.transcript?.trim();
    if(oneShot){
      want=false;show();
      // Pause recognition as soon as the final transcript arrives, before
      // any AI request or recorded reply attempts to play.
      const released=stopCapture();
      if(txt)released.then(()=>onHeard?.(txt,{explicit:true}));
    }else if(txt)onHeard?.(txt,{explicit:false});
  };
  rec.onend=()=>{
    if(oneShot){want=false;show();}
    settle();
  };
  rec.onerror=e=>{
    if(e.error==="not-allowed"||e.error==="service-not-allowed"){
      want=false;show("blocked");stopCapture();
    }else if(oneShot){want=false;show();stopCapture();}
  };
  return {
    oneShot,
    get on(){return want;},
    set(v){want=!!v;show();return sync();},
    pause(v){paused=!!v;return sync();}
  };
}

// Static recordings, decoded from the site's own bundled assets. The projection
// player has no knowledge of WORKER_URL or speech-synthesis services.
let recordedSource=null,recordingToken=0,recordingActive=false,recordedEffect=null;
const banks={"world-dialogue.mp3":dialogueBank,"idle-dialogue.mp3":idleBank};
const recordedBuffers=new Map();
export function recordingReady(){return ctx?.state==="running";}
export function recordingSpeaking(){return recordingActive;}
export function stopRecording(){
  recordingToken++;recordingActive=false;
  for(const src of [recordedSource,recordedEffect]){try{src?.stop();}catch{}}
  recordedSource=null;recordedEffect=null;level=0;
}
export async function playRecording(file,{speech=true,onStart,offset=0,duration=null}={}){
  if(!ctx||!(/^[a-z-]+\.mp3$/.test(file)))return false;
  const token=recordingToken;
  if(!await preparePlayback()||token!==recordingToken)return false;
  const archive=speech?archiveTuning.clips[file]:null;
  const asset=archive?.file??file;
  let buf=recordedBuffers.get(asset);
  try{
    if(!buf){
      const url=new URL(/* @vite-ignore */ "../stories/"+asset,import.meta.url);
      url.searchParams.set("v","1.4.8");
      if(url.origin!==location.origin)throw new Error("Local recordings only");
      let data;
      const bank=banks[file];
      if(bank){
        const parts=await Promise.all(bank.parts.map(async p=>{
          const r=await fetch(new URL(p.name,url));if(!r.ok)throw Error("Dialogue unavailable");
          const b=await r.arrayBuffer();if(b.byteLength!==p.bytes)throw Error("Dialogue clip incomplete");return b;
        }));
        data=await new Blob(parts).arrayBuffer();if(data.byteLength!==bank.bytes)throw Error("Dialogue size mismatch");
        if(globalThis.crypto?.subtle){
          const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),x=>x.toString(16).padStart(2,"0")).join("");
          if(hash!==bank.sha256)throw Error("Dialogue checksum mismatch");
        }
      }else{
        const response=await fetch(url);if(!response.ok)throw new Error("Recording unavailable");
        data=await response.arrayBuffer();
        if(archive){
          if(data.byteLength!==archive.bytes)throw Error("Tuned archive incomplete");
          if(globalThis.crypto?.subtle){
            const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),x=>x.toString(16).padStart(2,"0")).join("");
            if(hash!==archive.sha256)throw Error("Tuned archive checksum mismatch");
          }
        }
      }
      buf=await ctx.decodeAudioData(data);
      // Avoid starting an asynchronous recording after projection exited.
      if(token!==recordingToken)return false;
      recordedBuffers.set(asset,buf);
    }
    if(token!==recordingToken||!recordingReady())return false;
    if(!Number.isFinite(offset)||offset<0||offset>=buf.duration||(duration!==null&&(!Number.isFinite(duration)||duration<=0||offset+duration>buf.duration+.05)))return false;
    return await new Promise(resolve=>{
      const src=ctx.createBufferSource();src.buffer=buf;
      if(speech){recordedSource=src;recordingActive=true;src.connect(analyser);}
      else{recordedEffect=src;const gain=ctx.createGain();gain.gain.value=.25;src.connect(gain);gain.connect(ctx.destination);}
      src.onended=()=>{if(recordedSource===src){recordedSource=null;recordingActive=false;}if(recordedEffect===src)recordedEffect=null;resolve(true);};
      if(duration===null)src.start(0,offset);else src.start(0,offset,duration);onStart?.(duration??buf.duration);
    });
  }catch(e){console.warn("Local recording unavailable",e);return false;}
}

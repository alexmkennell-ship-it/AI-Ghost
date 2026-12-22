// Voice: talking to the worker, playing Bob's TTS with a live loudness meter,
// and listening through the browser's speech recognition.

import {cloudChatPayload,voiceRequest} from "./voice-profile.js";

export const WORKER_URL = "https://ghostaiv1.alexmkennell.workers.dev";

let ctx = null;
let analyser = null;
let meter = null;
let level = 0; // smoothed 0..1 loudness of whatever Bob is saying right now
let cloudAllowed=true;
export function setCloudAllowed(allowed){cloudAllowed=!!allowed;}
let fakeTalk = 0; // >0 while the browser's built-in voice is talking (no analyser available)

/** Must run inside a real tap/click so the browser allows sound. */
export async function unlockAudio() {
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
export function rememberLocalTurn(prompt,reply){
  history.push({role:"user",content:prompt},{role:"assistant",content:reply});
  if(history.length>24)history.splice(0,history.length-24);
}

export async function ask(prompt) {
  if(!cloudAllowed)throw new Error("Cloud conversation disabled in projection mode");
  history.push({ role: "user", content: prompt });
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // `history` is extra context; the worker can ignore it if it doesn't use it
      body: JSON.stringify(cloudChatPayload(prompt,history)),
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
    reply = reply || "Well shoot, reckon I'm tongue-tied.";
    history.push({ role: "assistant", content: reply });
    if(history.length>24)history.splice(0,history.length-24);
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
export function speak(text, onStart, { cloud = false } = {}) {
  // Explicit opt-in only. Idle lines never request paid speech.
  cloud=!!cloud && cloudAllowed;
  const pending = cloud && ctx && text ? fetchTTS(text).catch((e) => e) : null;
  const run = () => (cloud ? speakNow(text, onStart, pending) : browserVoice(text, onStart, true)).catch((e) => console.warn("speak failed", e));
  queue = queue.then(run, run);
  return queue;
}

/** Pre-fetches TTS audio so it is ready by the time the queue reaches it. */
// Keep the existing working proxy. Prefer the original Cedar voice; old
// proxies may reject it. Only retry a clear unsupported-voice client error,
// not a timeout, API quota failure, or a successful but malformed reply.
export async function fetchTTS(text) {
  if(!cloudAllowed)throw new Error("Cloud speech disabled in projection mode");
  const send=compatible=>fetch(`${WORKER_URL}/tts`,{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(voiceRequest(text,compatible)),
  });
  let r=await send(false);
  if(!r.ok&&(r.status===400||r.status===422)){
    const detail=await r.text();
    if(cloudAllowed&&/voice/i.test(detail)&&/unsupported|invalid|not (?:supported|allowed)|must be one of|allowed values/i.test(detail))r=await send(true);
    else throw new Error(`TTS ${r.status}`);
  }
  if(!r.ok)throw new Error(`TTS ${r.status}`);
  return r.arrayBuffer();
}

async function speakNow(text, onStart, pending) {
  if (!text) return;
  let buf = null;
  try {
    if (!ctx || !pending) throw new Error("audio locked");
    const data = await pending;
    if (data instanceof Error) throw data;
    buf = await ctx.decodeAudioData(data);
  } catch (e) {
    console.warn("TTS unavailable, using browser voice:", e.message);
    return browserVoice(text, onStart, true);
  }
  onStart?.(text);
  await new Promise((resolve) => {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(analyser);
    src.onended = resolve;
    src.start();
  });
}

function browserVoice(text, onStart, localOnly = true) {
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
    u.voice = voices.find((v) => /en-US/.test(v.lang) && /male|daniel|fred|alex|guy/i.test(v.name)) || voices.find((v) => /^en/.test(v.lang)) || null;
    // Never fall back to an unspecified potentially network-backed voice.
    if (!u.voice || !ctx) { begin(); setTimeout(done, est); return; }
    u.pitch = 0.55;
    u.rate = 0.9;
    u.onstart = begin;
    u.onend = done;
    u.onerror = done;
    speechSynthesis.speak(u);
  });
}

// ---------- listening ----------
export function createEars({ onHeard, onState }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;

  const rec = new SR();
  rec.continuous = true;
  rec.interimResults = false;
  rec.lang = "en-US";

  let want = false; // user wants the mic on
  let paused = false; // muted while Bob talks so he doesn't hear himself
  let running = false;

  const sync = () => {
    const should = want && !paused;
    if (should && !running) { try { rec.start(); running = true; } catch {} }
    if (!should && running) { try { rec.stop(); } catch {} }
    onState?.(want);
  };

  rec.onresult = (e) => {
    const r = e.results[e.results.length - 1];
    if (r.isFinal) onHeard(r[0].transcript.trim());
  };
  rec.onend = () => { running = false; setTimeout(sync, 250); };
  rec.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") { want = false; onState?.(false, "blocked"); }
  };

  return {
    get on() { return want; },
    set(v) { want = v; sync(); },
    pause(v) { paused = v; sync(); },
  };
}

// Static recordings, decoded from the site's own bundled assets. The projection
// player has no knowledge of WORKER_URL or speech-synthesis services.
let recordedSource=null,recordingToken=0,recordingActive=false,recordedEffect=null;
const recordedBuffers=new Map();
export function recordingReady(){return ctx?.state==="running";}
export function recordingSpeaking(){return recordingActive;}
export function stopRecording(){
  recordingToken++;recordingActive=false;
  for(const src of [recordedSource,recordedEffect]){try{src?.stop();}catch{}}
  recordedSource=null;recordedEffect=null;level=0;
}
export async function playRecording(file,{speech=true,onStart}={}){
  if(!recordingReady()||!(/^[a-z-]+\.mp3$/.test(file)))return false;
  const token=recordingToken;
  let buf=recordedBuffers.get(file);
  try{
    if(!buf){
      const url=new URL(/* @vite-ignore */ "../stories/"+file,import.meta.url);
      if(url.origin!==location.origin)throw new Error("Local recordings only");
      const response=await fetch(url);if(!response.ok)throw new Error("Recording unavailable");
      buf=await ctx.decodeAudioData(await response.arrayBuffer());
      // Avoid starting an asynchronous recording after projection exited.
      if(token!==recordingToken)return false;
      recordedBuffers.set(file,buf);
    }
    if(token!==recordingToken||!recordingReady())return false;
    return await new Promise(resolve=>{
      const src=ctx.createBufferSource();src.buffer=buf;
      if(speech){recordedSource=src;recordingActive=true;src.connect(analyser);}
      else{recordedEffect=src;const gain=ctx.createGain();gain.gain.value=.25;src.connect(gain);gain.connect(ctx.destination);}
      src.onended=()=>{if(recordedSource===src){recordedSource=null;recordingActive=false;}if(recordedEffect===src)recordedEffect=null;resolve(true);};
      src.start();onStart?.(buf.duration);
    });
  }catch(e){console.warn("Local recording unavailable",e);return false;}
}

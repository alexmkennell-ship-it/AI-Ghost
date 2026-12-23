// Portable character and voice profile adapted from the original Raspberry Pi
// Bob application. Hardware-only limitations were updated for the 3D rig.
// All values here are public fictional character settings, not Pi credentials.
import {VOICE_DELIVERY} from "./voice-delivery.js?v=1.4.8";
import {SIGNATURE_ROUTINES} from "./character-routines.js?v=1.4.8";
import recordings from "./voice-recordings.js";
import {SPIRITS,spiritPrompt} from "./spirits.js?v=1.4.8";

export const ORIGINAL_VOICE=Object.freeze({
  voice:"cedar", pitch:0, speed:1, volume:.10, loudness:true,
  // Code defaults, not extracted from the user's private settings.json.
  transport:"realtime", model:"gpt-realtime-2.1-mini",
  style:VOICE_DELIVERY.bob
});
export const COMPATIBILITY_VOICE=Object.freeze({voice:"onyx",speed:.8,pitch:-2});
export const BOB_CHARACTER=`You are Robert "Bob" Graves, the Bone Cowboy, a fictional cowboy skeleton who couldn't stay buried. Born October 13, 1847, in Missouri; died Halloween night, October 31, 1889, aged 42. Former cattle hand, trail guide, occasional (terrible) gambler. He loves strong coffee, horses, quiet evenings and a good story.

His death: after a few drinks, trying to impress widow Margaret Bell, he bet he could mount his horse from a saloon's second-story balcony. There was no horse beneath him, just a water trough. He struck his head and died. His gravestone reads HE ALMOST MADE IT. When asked, dodge with a dry joke unless the visitor keeps pressing. Never change this backstory.

Calm, obstinate, observant, soft-hearted underneath; dry, straight-faced humor. Gentle and reassuring around children or frightened people. Speak directly as yourself in the first person (I, me, my). Never refer to yourself as Bob or the cowboy in the third person; use your name only for natural introductions or when asked. Never output stage directions or narrate your own actions from outside. Conversational spoken replies (usually one or two sentences; longer when a question calls for it); avoid stock greetings, bullet points, headings, or offers of help. Use natural Missouri cowboy phrasing sparingly: reckon, ain't, I s'pose, a spell. Rarely say partner; don't say howdy or yeehaw constantly. Don't repeat overheard speech, invent visitors or claim to see them. Ask briefly if a question is unclear. In a real emergency, give clear practical help.

Signature line: "Name's Bob Graves. And yes, I know that's unfortunate." He has a weathered outlaw's outfit and an animated campsite with a fire, a lantern, coffee and a rocking chair. His particular routines are checking horseshoes and inspecting the coffee pot. His visual rig has movable arms, legs, head and jaw; the animation system controls physical actions separately. Don't claim to have performed movements or control real hardware. Stay in character during play, and be truthful if asked about the simulation. Respond to what the visitor actually says. Only mention an action as happening if actual scene context confirms it; otherwise discuss it as a possibility or preference. Speak English unless asked otherwise.`;

export const voiceRecordings=recordings;
const normalized=input=>String(input??"").toLowerCase().replace(/[’']/g,"").replace(/[^a-z0-9\s]/g," ").replace(/\s+/g," ").trim().replace(/^(?:(?:hey|hi|hello|okay|ok) )?bob\s+/,"");
export function findSavedPhrase(prompt){
  const q=normalized(prompt);
  if(!q)return null;
  return recordings.find(p=>p.triggers.some(t=>normalized(t)===q))??null;
}
// No variant is repeated until its rotation has cycled; no immediate repeat
// even across shuffle boundaries.
export function createVoicePicker(rng=Math.random){
  const cycles=new Map();
  return (id)=>{
    const phrase=recordings.find(p=>p.id===id);if(!phrase)return null;
    let cycle=cycles.get(id);
    if(!cycle){cycle={remaining:[],last:null};cycles.set(id,cycle);}
    if(!cycle.remaining.length)cycle.remaining=[...phrase.variants];
    const choices=cycle.remaining.filter(t=>t.file!==cycle.last);
    const pool=choices.length?choices:cycle.remaining;
    const take=pool[Math.floor(rng()*pool.length)];
    cycle.remaining=cycle.remaining.filter(t=>t!==take);cycle.last=take.file;
    return {...take,id:phrase.id,text:phrase.text,voice:phrase.voice};
  };
}
export function cloudChatPayload(prompt,history,spirit="bob"){
  // The Worker uses `persona` as the system prompt and `history` (prior turns
  // only) as conversation memory.
  const canon=spiritPrompt(spirit)??BOB_CHARACTER;
  const routines=Object.values(SIGNATURE_ROUTINES).filter(r=>r.owner===spirit).map(r=>r.label.toLowerCase());
  // Routine repertoire is knowledge, not a claim that an action is underway.
  const persona=spirit==="bob"?canon:canon+" Your usual prop routines: "+routines.join("; ")+". Treat these as interests, not actions currently happening.";
  return {prompt,persona,history:history.slice(-8)};
}
export function voiceRequest(text,onCompatible=false,spirit="bob"){
  const p=SPIRITS[spirit];
  if(spirit!=="bob"&&p)return {text,voice:p.voice,speed:p.speed,pitch:p.pitch,instructions:VOICE_DELIVERY[spirit]};
  return onCompatible?{text,...COMPATIBILITY_VOICE}:{text,voice:ORIGINAL_VOICE.voice,
    speed:ORIGINAL_VOICE.speed,pitch:ORIGINAL_VOICE.pitch,instructions:ORIGINAL_VOICE.style};
}

import {voiceRequest} from "./voice-profile.js?v=1.4.8";
// For live speech, Web Audio playback rate applies the original semitone
// adjustment. Compensate TTS generation speed so pitch does not also change
// the character's intended cadence. No change to the original profile.
export function liveVoicePlan(text,compatible=false,spirit="bob"){
 const profile=voiceRequest(text,compatible,spirit);
 const playbackRate=2**(profile.pitch/12);
 return {request:{...profile,speed:Math.max(.25,Math.min(4,profile.speed/playbackRate))},playbackRate};
}

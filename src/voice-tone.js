import {voiceRequest} from "./voice-profile.js?v=1.4.8";
import {tuningFor} from "./voice-tuning.js?v=1.4.8";
// Live playback uses the approved base + Alex's additional pitch offset.
// Compensate TTS generation speed to preserve the desired overall cadence.
// This is an approximation of separately formant-preserved offline DSP.
export function liveVoicePlan(text,compatible=false,spirit="bob"){
 const profile=voiceRequest(text,compatible,spirit),mix=tuningFor(spirit);
 const pitch=profile.pitch+mix.pitch,speed=profile.speed*mix.speed;
 const playbackRate=2**(pitch/12);
 return {request:{...profile,pitch,speed:Math.max(.25,Math.min(4,speed/playbackRate))},playbackRate};
}

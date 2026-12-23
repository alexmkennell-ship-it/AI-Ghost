// Exact presets exported by Alex from the temporary voice lab.
// Pitch is additive semitones; speed multiplies the approved base speed.
// All EQ and output gains are dB. Preserve the user-chosen gains; protect the
// output with a limiter rather than quietly changing their mix.
export const MIX_VERSION="voice-lab-v1";
export const VOICE_TUNING=Object.freeze({
 bob:Object.freeze({voice:"cedar",basePitch:0,baseSpeed:1,bass:10,body:10,presence:10,treble:-7,pitch:-.5,speed:.9,gain:-2}),
 mercer:Object.freeze({voice:"echo",basePitch:0,baseSpeed:1,bass:8.5,body:4,presence:0,treble:-10,pitch:-1,speed:.95,gain:0}),
 ashcroft:Object.freeze({voice:"ballad",basePitch:.5,baseSpeed:1.05,bass:0,body:0,presence:0,treble:0,pitch:0,speed:1,gain:0}),
 addie:Object.freeze({voice:"coral",basePitch:-1,baseSpeed:.95,bass:0,body:0,presence:0,treble:0,pitch:.5,speed:1.05,gain:0}),
 silas:Object.freeze({voice:"verse",basePitch:0,baseSpeed:1,bass:7.5,body:6.5,presence:10,treble:0,pitch:-1,speed:1,gain:0})
});
export const EQ_BANDS=Object.freeze([
 {key:"bass",type:"lowshelf",hz:150},
 {key:"body",type:"peaking",hz:500,Q:1},
 {key:"presence",type:"peaking",hz:2700,Q:1},
 {key:"treble",type:"highshelf",hz:5000}
].map(v=>Object.freeze(v)));
export const tuningFor=spirit=>VOICE_TUNING[spirit]??VOICE_TUNING.bob;
export const dbToGain=db=>10**(db/20);
// Only unbaked live speech uses this chain. The stored banks are rendered
// with the corresponding filters offline, so do not apply the EQ twice.
export function connectVoiceMix(context,source,destination,spirit){
 const p=tuningFor(spirit);
 const filters=EQ_BANDS.map(b=>{
  const node=context.createBiquadFilter();node.type=b.type;node.frequency.value=b.hz;node.gain.value=p[b.key];if(b.Q)node.Q.value=b.Q;return node;
 });
 const gain=context.createGain();gain.gain.value=dbToGain(p.gain);
 const limiter=context.createDynamicsCompressor();
 limiter.threshold.value=-2;limiter.knee.value=0;limiter.ratio.value=16;limiter.attack.value=.003;limiter.release.value=.12;
 const chain=[source,...filters,gain,limiter,destination];
 for(let i=0;i<chain.length-1;i++)chain[i].connect(chain[i+1]);
 return ()=>{for(const n of chain.slice(0,-1))n.disconnect();};
}

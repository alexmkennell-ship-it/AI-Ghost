// The original Pi's documented spirit names, voice presets and styles.
// New stage dialogue/costumes are original; there are no paid arrival calls.
export const SPIRITS=Object.freeze({
 bob:{name:"Bob Graves",short:"Bob",voice:"cedar",pitch:0,speed:1,lang:"en-US",localPitch:.55,localRate:.9,gesture:"Shrugging",gait:1,lines:["Well, somebody's been wearin' my clothes again.","My bones, my hat, my coffee. Finally."]},
 mercer:{name:"Captain Mercer",short:"Captain Mercer",voice:"echo",pitch:0,speed:1,lang:"en-US",localPitch:.90,localRate:1,gesture:"Looking Around",gait:.86,style:"Weathered coastal New England sea captain: audible old Massachusetts seaboard accent, non-rhotic R in harbor and starboard, deliberate rough-edged delivery, salty maritime phrasing and dry humor; never a pirate caricature.",lines:["All hands on deck! Hang on... where's the blasted ocean?","Mercer reporting. How did I end up so far from the sea?"]},
 ashcroft:{name:"Dr. Ashcroft",short:"Dr. Ashcroft",voice:"ballad",pitch:.5,speed:1.05,lang:"en-GB",localPitch:1.12,localRate:1.08,gesture:"Shrugging",gait:.95,style:"Victorian English scientist: unmistakable educated southern English Received Pronunciation, non-rhotic R, long broad A, crisp consonants, precise clipped cadence; curious, pompously polite. Avoid American pronunciation.",lines:["Fascinating! I can walk about without so much as a pulse.","Doctor Ashcroft, at your service. The anatomy here is most peculiar."]},
 addie:{name:"Miss Addie",short:"Miss Addie",voice:"coral",pitch:-1,speed:.95,lang:"en-IE",localPitch:1.32,localRate:.92,gesture:"Waving",gait:.83,style:"Warm Irish boardinghouse keeper: clearly audible Irish English vowel shapes, rhotic R and gentle melodic rise and fall, warm conversational cadence. Practical, kind and gently teasing; never a stage-Irish caricature.",lines:["Well now, I could do with a little tidying up.","Miss Addie, dear. Come warm yourself by the fire."]},
 silas:{name:"Silas Vane",short:"Silas Vane",voice:"verse",pitch:0,speed:1,lang:"en-US",localPitch:.95,localRate:1.04,gesture:"Waving",gait:1.08,style:"Victorian New York vaudeville magician: audible old New York City accent, rounded AW vowels, rapid showman patter, deliberate theatrical emphasis and mischievous timing. Charming, not a cartoon gangster.",lines:["Well, look at me! Not a stitch of flesh.","Silas Vane! For my next trick, I shall make this coffee disappear."]}
});
export const spiritIds=Object.keys(SPIRITS);
export const validSpirit=id=>Object.hasOwn(SPIRITS,id);
export function chooseSpirit(current,rng=Math.random){
 if(current!=="bob"&&rng()<.5)return "bob";
 const options=spiritIds.filter(id=>id!=="bob"&&id!==current);
 return options[Math.floor(rng()*options.length)];
}
export function spiritRequest(text,current){
 const q=String(text).toLowerCase().replace(/[^a-z\s]/g," ").replace(/\s+/g," ").trim().replace(/^(?:hey )?bob\s+/,"");
 const m=q.match(/^(?:(?:can|could|would) you )?(?:please )?(?:summon|bring(?: back)?|get(?: back)?|switch to|(?:let me )?(?:talk|speak|chat) (?:to|with)) (?:the )?(.+?)(?: back)?(?: please)?$/);
 if(!m)return null;
 const aliases={bob:"bob","bob graves":"bob",mercer:"mercer","captain mercer":"mercer",captain:"mercer",pirate:"mercer","dr ashcroft":"ashcroft","doctor ashcroft":"ashcroft",ashcroft:"ashcroft",doctor:"ashcroft",professor:"ashcroft","miss addie":"addie",addie:"addie",silas:"silas","silas vane":"silas",magician:"silas","a spirit":"random",spirit:"random","another spirit":"random",random:"random"};
 const id=Object.hasOwn(aliases,m[1])?aliases[m[1]]:null;
 return id===current?null:id;
}
export function spiritPrompt(id){
 const p=SPIRITS[id];
 if(!p||id==="bob")return null;
 return `You are ${p.name}, a fictional visiting spirit who has temporarily borrowed Bob Graves's animated skeleton body in a Western campsite. ${p.style} Your distinctive costume is already on. Speak directly as yourself in the first person (I, me, my), never narrate yourself in the third person. Introduce yourself naturally only when appropriate. No stage directions or descriptions of yourself from outside. Speak in character with family-friendly, conversational replies; usually brief, but give a natural longer answer when asked. You are not Bob; do not use his memories or death story as your own. Be truthful about the simulation and give practical help in real emergencies. Respond to the visitor rather than narrating a scene. Your character has distinctive prop routines, but do not claim to be doing one unless the actual scene context confirms it. Do not claim to control any physical hardware.`;
}
export function createArrivalPicker(rng=Math.random){
 const used={};
 return id=>{const lines=SPIRITS[id].lines;const choices=lines.filter(x=>x!==used[id]);return used[id]=choices[Math.floor(rng()*choices.length)];};
}

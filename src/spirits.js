// The original Pi's documented spirit names, voice presets and styles.
// New stage dialogue/costumes are original; there are no paid arrival calls.
export const SPIRITS=Object.freeze({
 bob:{name:"Bob Graves",short:"Bob",voice:"cedar",pitch:0,speed:1,lang:"en-US",localPitch:.55,localRate:.9,gesture:"Shrugging",gait:1,lines:["Well, somebody's been wearin' my clothes again.","My bones, my hat, my coffee. Finally."]},
 mercer:{name:"Captain Mercer",short:"Captain Mercer",voice:"echo",pitch:-2,speed:.92,lang:"en-US",localPitch:.62,localRate:.84,gesture:"Looking Around",gait:.86,style:"Weathered New England sea captain; measured, salty, maritime, dry.",lines:["All hands on deck! Hang on... where's the blasted ocean?","Mercer reporting. Who put this old sea dog in the desert?"]},
 ashcroft:{name:"Dr. Ashcroft",short:"Dr. Ashcroft",voice:"ballad",pitch:.5,speed:1.05,lang:"en-GB",localPitch:1.12,localRate:1.08,gesture:"Shrugging",gait:.95,style:"Victorian English know-it-all and scientist; precise, curious, pompously polite.",lines:["Fascinating! A fully ambulatory skeleton, and not a single pulse.","Doctor Ashcroft, at your service. The anatomy here is most peculiar."]},
 addie:{name:"Miss Addie",short:"Miss Addie",voice:"coral",pitch:-1,speed:.95,lang:"en-IE",localPitch:1.32,localRate:.92,gesture:"Waving",gait:.83,style:"Warm boardinghouse keeper, soft Irish lilt, practical, kind, gently teasing.",lines:["Well now, who left this poor fellow's clothes in such a state?","Miss Addie, dear. Come warm yourself by the fire."]},
 silas:{name:"Silas Vane",short:"Silas Vane",voice:"verse",pitch:0,speed:1,lang:"en-US",localPitch:.95,localRate:1.04,gesture:"Waving",gait:1.08,style:"Victorian stage magician with New York showman delivery; charming, theatrical, mischievous.",lines:["Ladies and gentlemen, behold! A man of absolutely no flesh!","Silas Vane! For my next trick, I shall make this coffee disappear."]}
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
 return `You are ${p.name}, a fictional visiting spirit who has temporarily borrowed Bob Graves's animated skeleton body in a Western campsite. ${p.style} Your distinctive costume is already on. Speak in character with family-friendly, conversational replies; usually brief, but give a natural longer answer when asked. You are not Bob; do not use his memories or death story as your own. Be truthful about the simulation and give practical help in real emergencies. Do not claim to control any physical hardware.`;
}
export function createArrivalPicker(rng=Math.random){
 const used={};
 return id=>{const lines=SPIRITS[id].lines;const choices=lines.filter(x=>x!==used[id]);return used[id]=choices[Math.floor(rng()*choices.length)];};
}

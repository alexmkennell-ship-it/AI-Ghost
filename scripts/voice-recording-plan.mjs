// Read-only recording plan: prints JSON, makes NO speech API requests.
// The next bank generator should use these exact requests, then update audio
// and manifests together. Apply the pitch shift separately with formants
// preserved (as in the approved auditions) rather than changing their speed.
import {WORLD_LINES} from "../src/dialogue-lines.js";
import {SPOKEN_LINES,SKITS,STORIES,FILLERS,RETURN_LINES} from "../src/spoken-lines.js";
import {SPIRITS} from "../src/spirits.js";
import {voiceRequest} from "../src/voice-profile.js";
const plan=[];
for(const [spirit,contexts] of Object.entries(WORLD_LINES))
 for(const [action,lines] of Object.entries(contexts))
  lines.forEach((text,i)=>plan.push({id:`world-${spirit}-${action}-${i+1}`,bank:"world",spirit,action,...voiceRequest(text,false,spirit)}));
for(const [spirit,profile] of Object.entries(SPIRITS)){
 // Bob's older skits and stories still run in conversation mode. Other spirits
 // now use their own short lines instead of copies of Bob's generic responses.
 const bobOnly=spirit==="bob"?[...FILLERS,...SKITS.flatMap(s=>s.lines),...STORIES,...RETURN_LINES,"Yee-haw! You hollered, partner?"]:[];
 const utterances=[...new Set([...bobOnly,...profile.lines,...Object.values(SPOKEN_LINES[spirit]).flat(),"Hmm…"])];
 utterances.forEach((text,i)=>plan.push({id:`idle-${spirit}-${i+1}`,bank:"idle",spirit,...voiceRequest(text,false,spirit)}));
}
console.log(JSON.stringify(plan,null,2));

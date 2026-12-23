import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import idle from "../src/idle-dialogue-data.js";
import {SPIRITS} from "../src/spirits.js";
test("70 local idle recordings cover every character arrival and common phrases",()=>{
 const data=Buffer.concat(idle.parts.map(p=>{const b=readFileSync(new URL("../stories/"+p.name,import.meta.url));assert.equal(b.length,p.bytes);return b;}));
 assert.equal(data.length,idle.bytes);assert.equal(createHash("sha256").update(data).digest("hex"),idle.sha256);
 let count=0;let prev=0;
 for(const [spirit,p] of Object.entries(SPIRITS)){
  assert.ok(idle.lines[spirit]["Hmm…"]);
  assert.ok(p.lines.some(text=>idle.lines[spirit][text]),"At least one exact legacy arrival remains for "+spirit);
  for(const v of Object.values(idle.lines[spirit])){assert.ok(v.offset>=prev&&v.duration>0&&v.offset+v.duration<=idle.duration);prev=v.offset+v.duration;count++;}
 }
 assert.equal(count,70);
});

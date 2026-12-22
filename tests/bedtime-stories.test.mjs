import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import storyManifest from "../src/stories.js";
import worker from "../backend/worker.js";

test("six Cedar bedtime stories are complete verified local MP3s",()=>{
 assert.deepEqual(storyManifest.map(s=>s.id),["horse","creek","bones","lantern","coyote","coffee"]);
 for(const s of storyManifest){
  assert.equal(s.voice,"cedar");
  assert.equal(s.file,s.id+".mp3");
  assert.ok(s.duration>7&&s.duration<60);
  assert.ok(s.text.length>100);
  const data=readFileSync(new URL("../stories/"+s.file,import.meta.url));
  assert.equal(data.length,s.bytes);
  assert.equal(createHash("sha256").update(data).digest("hex"),s.sha256);
  assert.ok(data.subarray(0,3).toString()==="ID3"||data[0]===0xff);
 }
 const bob=readFileSync(new URL("../src/bob.js",import.meta.url),"utf8");
 const player=readFileSync(new URL("../src/voice.js",import.meta.url),"utf8");
 const version=JSON.parse(readFileSync(new URL("../package.json",import.meta.url),"utf8")).version;
 assert.ok(bob.includes('./stories.js?v='+version));
 assert.ok(bob.includes('playRecording(story.file,{onStart:'));
 assert.ok(player.includes('url.searchParams.set("v","'+version+'")'));
 assert.ok(player.includes('if(url.origin!==location.origin)'));
});
test("temporary bedtime generation route is closed for GET and POST",async()=>{
 for(const method of ["GET","POST"]){
  const response=await worker.fetch(new Request("https://test.invalid/story-recording",{method,...(method==="POST"?{body:'{"action":"record"}'}:{})}),{});
  assert.equal(response.status,410);
 }
});

import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
test("version labels, package metadata and release entrypoint agree",()=>{
  const {version}=JSON.parse(read("package.json"));
  const lock=JSON.parse(read("package-lock.json"));
  assert.match(version,/^\d+\.\d+\.\d+$/);
  assert.equal(lock.version,version);
  assert.equal(lock.packages[""].version,version);
  const html=read("index.html");
  for(const id of ["app-version","gate-version","projection-version"]){
    assert.ok(html.includes('id="'+id+'">v'+version+'</span>'),id);
  }
  assert.ok(html.includes("./src/main.js?v="+version));
  assert.ok(read("src/main.js").includes("./bob.js?v="+version));
  assert.ok(read("src/bob.js").includes("./scene.js?v="+version));
});

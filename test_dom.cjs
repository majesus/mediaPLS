// npm install jsdom -- then node test_dom.cjs
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const dom = new JSDOM(fs.readFileSync(__dirname+"/index.html","utf8"), {runScripts:"outside-only"});
const w=dom.window;
w.eval(fs.readFileSync(__dirname+"/app.js","utf8")+"\nwindow.api={state,makeR,parseCSV,demo,tab,prepared,topo};");
(async()=>{
  await w.document.getElementById("demo").onclick();
  assert.equal(w.api.state.rows.length,240);
  assert.equal(w.document.querySelectorAll("#grid input:checked").length,9);
  assert.equal(w.api.state.paths.length,3);
  assert.equal(w.api.prepared().n,240);
  assert.throws(()=>w.api.parseCSV("a,a\n1,2"));
  w.api.state.paths.push(["C3","C1"]);
  assert.throws(()=>w.api.topo());
  w.api.state.paths.pop();
  const {code,prep}=w.api.makeR();
  assert.match(code,/estimate_pls/);
  assert.match(code,/mode_A/);
  const dir=process.env.MEDIAPLS_TEST_DIR||"/tmp/mediapls-test";
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(dir+"/analysis_data.csv",prep.data);
  fs.writeFileSync(dir+"/demo.R",code);
  console.log("PASS: synthetic data, 9 allocations, 3 paths, CSV validation, cyclic-model rejection, R script");
})().catch(e=>{console.error(e);process.exitCode=1;});

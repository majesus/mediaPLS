// npm install jsdom -- then node test_dom.cjs
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const dom = new JSDOM(fs.readFileSync(__dirname+"/index.html","utf8"), {runScripts:"outside-only",pretendToBeVisual:true,url:"https://majesus.github.io/mediaPLS/"});
const w=dom.window;
w.eval(fs.readFileSync(__dirname+"/app.js","utf8")+"\nwindow.api={numeric,suspectMissingCodes,missingCode,buildReport,modelSvg,structuralSvg,svgLoadings,svgHtmt,svgPredict,svgMicom,svgSegments,resultFigures,mdTable,mermaidModel,state,makeR,makeNcaR,makeModeration,makeGroups,moderationPlot,renderNca,renderResults,collectIssues,renderIssues,explainBlock,parseCSV,demo,tab,prepared,topo,graph,beginCalculation,endCalculation,pythonCall,guard,output,renderExtra,renderExtraControls,xRequest,cellFlag,projectSnapshot,decodeProject,openProject,registryCsv,resultCell,renderNca,prepareRCache,ensureRPackages,closeR,R_CACHE_PATH,loadDemo,repsValue,contract,fimixKLimit,groupLevels,groupLevel,xMemory,flagSummary,svgMicom,setRuntime(r){runtime=r;}};");
(async()=>{
  const ui=w.document.createElement("div");
  const magnitudes=[{f2:.019},{f2:.02},{f2:.15},{f2:.35},{f2:-.001},{f2:null}];
  ui.innerHTML=w.api.output("Tamaños del efecto f²",magnitudes,"",{open:true});
  assert.deepEqual([...ui.querySelectorAll(".magnitude-tag")].map(x=>x.textContent),
    ["inferior a 0,02","pequeño","mediano","grande","negativo · revisar","No estimable"]);
  assert.equal(ui.querySelectorAll(".mk").length,0);
  assert.ok(ui.querySelector(".reading.rd-info"));
  ui.innerHTML=w.api.output("Cuellos de botella · Facilidad",[{outcome_level_pct:50,required_condition_pct:"NN"}],"",{center:true});
  assert.ok([...ui.querySelectorAll("th, td")].every(x=>x.classList.contains("result-number")));
  assert.equal(w.document.getElementById("mod-reps").value,"200");
  assert.ok(w.document.getElementById("results").nextElementSibling.matches(".session-downloads"));
  assert.match(w.document.querySelector(".session-downloads .download-scope").textContent,/toda la sesión/);
  const footer=w.document.querySelector(".pipeline-page");
  const previous=footer.querySelector('[data-pipeline="previous"]');
  const next=footer.querySelector('[data-pipeline="next"]');
  assert.equal(previous.hidden,true);
  assert.match(next.textContent,/Configuración del modelo/);
  next.click();
  const measure=w.document.getElementById("measure-dialog");
  const structure=w.document.getElementById("structure-dialog");
  assert.equal(w.document.getElementById("model").hidden,false);
  assert.equal(measure.open,false);
  assert.equal(w.document.querySelectorAll("dialog [data-pipeline]").length,0);
  /* Editores incrustados: el contenido vive en el bloque y se traslada a la ventana al ampliarlo. */
  assert.equal(w.document.getElementById("measure-content").parentNode.id,"measure-home");
  w.document.getElementById("open-measure").click();
  assert.equal(measure.open,true);
  assert.equal(w.document.getElementById("measure-content").parentNode.id,"measure-modal");
  measure.querySelector('.dialog-foot [data-close="measure"]').click();
  assert.equal(w.document.getElementById("measure-content").parentNode.id,"measure-home");
  w.document.getElementById("open-structure").click();
  assert.equal(structure.open,true);
  structure.querySelector('.dialog-foot [data-close="structure"]').click();
  assert.equal(w.document.getElementById("structure-content").parentNode.id,"structure-home");
  assert.match(previous.textContent,/Datos/);
  next.click();
  assert.equal(w.document.getElementById("estimate").hidden,false);
  assert.match(next.textContent,/NCA/);
  next.click();
  next.click();
  next.click();
  assert.equal(w.document.getElementById("audit").hidden,false);
  assert.match(previous.textContent,/Avanzados/);
  assert.equal(next.hidden,true);
  previous.click();
  assert.equal(w.document.getElementById("advanced").hidden,false);
  w.api.tab("data");
  await w.document.getElementById("demo").onclick();
  w.api.tab("estimate");
  assert.match(w.document.getElementById("engine-note").textContent,/Programa de cálculo: el motor local \(Python\)/);
  const est=w.document.getElementById("estimator");est.value="plsc";est.dispatchEvent(new w.Event("change"));
  assert.match(w.document.getElementById("engine-note").textContent,/Programa de cálculo: SEMinR \(R\)/);
  const eng=w.document.getElementById("engine");eng.value="python";eng.dispatchEvent(new w.Event("change"));
  assert.match(w.document.getElementById("engine-note").textContent,/No aplicable/);
  eng.value="auto";eng.dispatchEvent(new w.Event("change"));est.value="pls";est.dispatchEvent(new w.Event("change"));
  w.api.tab("data");
  assert.equal(w.document.getElementById("data").hidden,false);
  assert.equal(w.document.getElementById("model").hidden,true);
  assert.match(w.document.getElementById("descriptive").innerHTML,/Distribución de los indicadores/);
  assert.equal(w.document.getElementById("to-measure"),null);
  assert.equal(w.api.state.headers.at(-1),"GRUPO");
  assert.deepEqual([...new Set(w.api.state.rows.map(r=>r[9]))].sort(),["A","B"]);
  w.api.tab("data");
  assert.equal(w.api.state.rows.length,240);
  assert.equal(w.document.querySelectorAll("#grid input:checked").length,9);
  assert.equal(w.api.state.paths.length,3);
  assert.equal(w.api.prepared().n,240);
  const doc=w.document;
  const control=id=>doc.getElementById(id);
  const trigger=control("run-mod");
  w.api.tab("advanced");
  let closed=0;
  w.api.setRuntime({close(){closed++;}});
  const pending=w.api.guard(async()=>{
    const job=w.api.beginCalculation("Interacción",trigger);
    job.backend="r";
    try {
      job.stage("Cargando R");
      assert.equal(control("job-meter").hasAttribute("value"),false);
      job.stage("Bootstrap",20,200);
      assert.equal(control("job-meter").value,20);
      assert.equal(control("job-meter").max,200);
      await job.wait(new Promise(()=>{}));
      assert.fail("Cancelled work must never publish results");
    } finally {w.api.endCalculation(job);}
  })();
  assert.equal(trigger.disabled,true);
  assert.equal(control("cancel-job").disabled,false);
  control("cancel-job").click();
  await pending;
  assert.equal(closed,1);
  assert.equal(trigger.disabled,false);
  assert.equal(control("job-panel").hidden,true);
  assert.match(control("advanced-status").textContent,/cancelado/);
  assert.equal(w.api.state.paths.length,3);

  w.api.tab("estimate");
  const workers=[];
  w.Worker=class extends w.EventTarget {
    constructor(){super();workers.push(this);}
    terminate(){this.terminated=true;}
    postMessage({id}){
      this.dispatchEvent(new w.MessageEvent("message",{data:{id,phase:"Ajustando el modelo"}}));
      if(workers.length===2)this.dispatchEvent(new w.MessageEvent("message",{data:{id,result:{ok:true}}}));
    }
  };
  const startPython=()=>w.api.beginCalculation("Estimación PLS-SEM",control("run"));
  const first=startPython();
  const python=w.api.pythonCall({},first);
  assert.equal(control("job-stage").textContent,"Ajustando el modelo");
  control("cancel-job").click();
  await assert.rejects(python,{name:"AbortError"});
  w.api.endCalculation(first);
  assert.equal(workers[0].terminated,true);
  const second=startPython();
  try {assert.equal((await w.api.pythonCall({},second)).ok,true);}
  finally {w.api.endCalculation(second);}
  control("boot").value="200";
  const phases=w.api.makeR();
  assert.equal(phases.code,phases.fitCode+phases.diagnosticsCode+phases.bootstrapCode+phases.reportCode);
  assert.doesNotMatch(phases.fitCode,/bootstrap_model/);
  assert.match(phases.bootstrapCode,/nboot=200/);
  control("boot").value="0";
  assert.equal(doc.querySelectorAll("#graph [data-edge]").length,3);
  assert.equal(doc.querySelectorAll("#graph-zoom [data-edge]").length,3);
  const direct=doc.querySelector('#graph [data-edge="C1-C3"] path');
  assert.match(direct.getAttribute("d"),/ V .* H .* V /);
  w.api.graph(true);
  const mobile=doc.querySelector("#graph svg");
  assert.ok(+mobile.getAttribute("width")<=300);
  assert.equal(mobile.querySelectorAll("[data-edge]").length,3);
  assert.match(mobile.querySelector('[data-edge="C1-C3"] path').getAttribute("d"),/ H .* V .* H /);
  w.api.graph(false);
  doc.getElementById("open-measure").click();
  assert.equal(doc.getElementById("measure-dialog").open,true);
  assert.equal(doc.querySelectorAll("[data-why]").length,0);
  assert.equal(doc.querySelectorAll("#grid input").length,54);
  const choose=(label,checked)=>{
    const b=[...doc.querySelectorAll("#grid input")].find(x=>x.getAttribute("aria-label")===label);
    b.checked=checked;b.dispatchEvent(new w.Event("change",{bubbles:true}));
  };
  w.confirm=()=>false;
  choose("FAC1 → Facilidad · F",true);
  assert.equal(w.api.state.constructs[0].type,"R");
  w.confirm=()=>true;
  choose("FAC1 → Facilidad · F",true);
  assert.equal(w.api.state.constructs[0].type,"F");
  assert.equal(doc.querySelectorAll("#grid .mode-f input:checked").length,3);
  choose("FAC1 → Facilidad · R",true);
  assert.equal(w.api.state.constructs[0].type,"R");
  assert.equal(doc.querySelectorAll("#grid input:checked").length,9);
  doc.querySelector('[data-close="measure"]').click();
  doc.getElementById("open-structure").click();
  assert.equal(doc.getElementById("structure-dialog").open,true);
  const change=(name,checked)=>{
    const b=[...doc.querySelectorAll("#path-grid input")].find(x=>x.getAttribute("aria-label")===name);
    b.checked=checked;b.dispatchEvent(new w.Event("change",{bubbles:true}));
  };
  change("Facilidad → Intención",false);
  assert.equal(doc.querySelectorAll("#graph [data-edge]").length,2);
  change("Facilidad → Intención",true);
  assert.equal(doc.querySelectorAll("#graph [data-edge]").length,3);
  assert.equal(doc.querySelectorAll("#graph-zoom [data-edge]").length,3);
  change("Intención → Facilidad",true);
  assert.equal(w.api.state.paths.length,3);
  assert.equal(doc.getElementById("structure-error").hidden,false);
  doc.querySelector('[data-close="structure"]').click();
  assert.equal(doc.getElementById("objective"),null);
  assert.equal(doc.getElementById("design"),null);
  w.api.state.constructs.forEach(c=>c.why="");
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
  w.api.state.constructs[0].type="F";
  fs.writeFileSync(dir+"/demo_formative.R",w.api.makeR().code);
  w.api.state.constructs[0].type="R";
  fs.writeFileSync(dir+"/demo_nca.R",w.api.makeNcaR(["C1","C2"],"C3","ce_fdh",100,20260712));
  fs.writeFileSync(dir+"/demo_nca_cr.R",w.api.makeNcaR(["C1","C2"],"C3","cr_fdh",100,20260712));
  /* Alcance teórico: puntuaciones 0-100 con la escala declarada y scope = c(0, 100, 0, 100) */
  const theo=w.api.makeNcaR(["C1","C2"],"C3","ce_fdh",100,20260712,false,[1,7]);
  assert.match(theo,/mediapls_scores100\(fit, 1, 7\)/);assert.match(theo,/scope=c\(0, 100, 0, 100\)/);
  assert.doesNotMatch(w.api.makeNcaR(["C1","C2"],"C3","ce_fdh",100,20260712),/scope=c\(0, 100/);
  fs.writeFileSync(dir+"/demo_nca_theo.R",theo);
  fs.writeFileSync(dir+"/demo_nca_theo_cr.R",w.api.makeNcaR(["C1","C2"],"C3","cr_fdh",100,20260712,true,[1,7]));
  assert.match(fs.readFileSync(dir+"/demo_nca_theo_cr.R","utf8"),/scope=c\(0, 100, 0, 100\)/);
  assert.doesNotMatch(fs.readFileSync(dir+"/demo_nca_theo_cr.R","utf8"),/mediapls_scores100/);
  {const sel=doc.getElementById("nca-scope");assert.equal(doc.getElementById("nca-scale-field").hidden,true);
   sel.value="theoretical";sel.dispatchEvent(new w.Event("change",{bubbles:true}));
   assert.equal(doc.getElementById("nca-scale-field").hidden,false);assert.equal(doc.getElementById("nca-scope-hint").hidden,false);
   sel.value="empirical";sel.dispatchEvent(new w.Event("change",{bubbles:true}));assert.equal(doc.getElementById("nca-scale-field").hidden,true);}
  doc.getElementById("boot").value="200";
  fs.writeFileSync(dir+"/demo_boot.R",w.api.makeR().code);
  /* PLSc: los bloques R pasan a reflective() (SEMinR aplica la corrección consistente); F sigue en Modo B. */
  doc.getElementById("estimator").value="plsc";
  const plsc=w.api.makeR().code;
  assert.match(plsc,/reflective\("C1", c\("I0","I1","I2"\)\)/);
  assert.doesNotMatch(plsc,/mode_A/);
  fs.writeFileSync(dir+"/demo_plsc.R",plsc);
  doc.getElementById("boot").value="0";
  fs.writeFileSync(dir+"/demo_plsc_noboot.R",w.api.makeR().code);
  doc.getElementById("estimator").value="pls";
  /* Constructos de segundo orden: alta por la interfaz, restricciones y script de SEMinR (higher_composite). */
  {const keep={constructs:w.api.state.constructs,paths:w.api.state.paths,serial:w.api.state.serial};
   const [c1,c2,c3]=keep.constructs;
   w.api.state.constructs=keep.constructs.map(c=>({...c}));w.api.state.paths=[["C1","C2"],["C1","C3"],["C2","C3"]];
   w.eval("renderHoc()");doc.getElementById("hoc-name").value="Segundo orden";
   w.document.querySelectorAll("#hoc-dim-list input").forEach(e=>{e.checked=e.value==="C1"||e.value==="C2";});
   doc.getElementById("add-hoc").onclick();                                  /* alta por la interfaz con las trayectorias de las dimensiones */
   const created=w.api.state.constructs.find(c=>c.type==="H");
   assert.equal(JSON.stringify([created.dims,created.hmode]),JSON.stringify([["C1","C2"],"A"]));
   assert.equal(JSON.stringify(w.api.state.paths),JSON.stringify([["C4","C3"]]));   /* C1→C3 y C2→C3 pasan a HOC→C3; C1→C2 se elimina */
   assert.equal(doc.querySelectorAll("#hoc-list li").length,1);
   assert.equal(doc.querySelectorAll("#path-grid thead th").length,1+2);            /* origen + C3 + HOC: las dimensiones no aparecen */
   assert.equal(doc.querySelectorAll("#grid thead th").length,1+3);           /* matriz de medida sin la columna del HOC */
   assert.equal(doc.querySelectorAll("#graph g[data-node]").length,4);        /* el grafo dibuja dimensiones, HOC y C3 */
   assert.equal(doc.querySelectorAll("#graph g[data-hoc]").length,2);         /* flechas discontinuas dimensión → HOC */
   doc.querySelector("#hoc-list button[data-hoc]").click();
   assert.equal(w.api.state.constructs.filter(c=>c.type==="H").length,0);
   assert.equal(w.api.state.paths.length,3);                                   /* trayectorias originales restauradas */
   w.api.state.paths=[["C4","C3"]];
   w.api.state.constructs.push({id:"C4",name:"Segundo orden",type:"H",items:[],dims:["C1","C2"],hmode:"A",why:""});
   const hocCode=w.api.makeR().code;
   assert.match(hocCode,/higher_composite\("C4", c\("C1","C2"\), weights = correlation_weights\)/);
   assert.match(hocCode,/paths\(from="C4", to="C3"\)/);
   assert.ok(hocCode.indexOf("higher_composite")>hocCode.indexOf('composite("C3"'));
   fs.writeFileSync(dir+"/demo_hoc.R",hocCode.replace(/^set\.seed.*$/m,"set.seed(1)"));
   doc.getElementById("boot").value="200";
   fs.writeFileSync(dir+"/demo_hoc_boot.R",w.api.makeR().code.replace(/^set\.seed.*$/m,"set.seed(1)"));
   doc.getElementById("boot").value="0";
   w.api.state.constructs.find(c=>c.type==="H").hmode="B";
   const hocB=w.api.makeR().code;assert.match(hocB,/weights = regression_weights\)/);
   fs.writeFileSync(dir+"/demo_hocB.R",hocB.replace(/^set\.seed.*$/m,"set.seed(1)"));
   w.api.state.constructs.find(c=>c.type==="H").hmode="A";
   assert.throws(()=>w.api.makeModeration("C4","C3","C3",100),/segundo orden/);
   doc.getElementById("estimator").value="plsc";assert.throws(()=>w.api.prepared(),/PLSc/);doc.getElementById("estimator").value="pls";
   w.api.state.constructs=keep.constructs;w.api.state.paths=keep.paths;w.api.state.serial=keep.serial;}
  doc.getElementById("boot").value="200";
  w.api.renderResults({paths:[{from:"C1",to:"C2",beta:-.2}],r2:[{construct:"C2",R2:.04}],
    formative_VIF:[{construct:"C1",indicator:"I0",VIF:2.1}],
    inner_VIF:[{outcome:"C3",predictor:"C2",VIF:1.6}],
    item_descriptives:[{Termino:"I0",Mean:4.01,Median:4}],
    item_correlations:[{Termino:"I0",I0:1,I1:.6}],
    information_criteria:[{section:"AIC",rows:[{metric:"C3",value:20}]}]},prep);
  assert.equal(doc.querySelectorAll("#results .headline").length,2);
  assert.match(doc.querySelector("#results .headline").textContent, /Facilidad → Utilidad/);
  assert.equal(doc.querySelectorAll("#results pre").length,0);
  /* Descriptivos, correlaciones entre indicadores y ausentes por indicador viven en Datos › Descriptivo: no se duplican aquí. */
  assert.equal(doc.querySelectorAll('#results [role="region"] table').length,5);
  assert.equal(doc.querySelector('[aria-label="Valores ausentes"]'),null);
  assert.equal(doc.querySelector('[aria-label="Descriptivos de indicadores"]'),null);
  assert.match(doc.getElementById("results").textContent,/Resumen en lenguaje claro/);
  assert.match(doc.querySelector('[aria-label="VIF formativo"]').textContent,/ConstructoIndicadorVIFCriterioFacilidadFAC12,100C/);
  /* PLSc inadmisible en la estimación principal: aviso visible, ningún criterio marcado y resumen que remite al aviso. */
  {const inad={paths:[{from:"C1",to:"C2",beta:.9}],r2:[{construct:"C2",R2:.8}],
     loadings:[{Termino:"I0",C1:1.03,C2:0},{Termino:"I1",C1:.4,C2:0}],reliability:[{Termino:"C1",alpha:.5,rhoA:1.2,rhoC:.6,AVE:.3}],
     admissibility:{inadmissible:true,warnings:"The PLSc solution is inadmissible: standardized loading above one (I0).",loadings_over_1:[{indicator:"I0",construct:"C1",loading:1.031}],rhoA_out:[{construct:"C1",rhoA:1.2}]}};
   w.api.renderResults(inad,prep);
   const alert=doc.querySelector("#results .plsc-inadmissible");
   assert.ok(alert);assert.match(alert.textContent,/1,031/);assert.match(alert.textContent,/ρA fuera de \(0, 1\]/);
   assert.equal(doc.querySelectorAll("#results td.fl").length,0);
   assert.match(doc.querySelector("#results .reading-main, #results details.reading")?.textContent||"",/inadmisible/);
   w.api.renderResults({...inad,admissibility:{inadmissible:false,warnings:[],loadings_over_1:{},rhoA_out:{}}},prep);
   assert.equal(doc.querySelector("#results .plsc-inadmissible"),null);assert.ok(doc.querySelectorAll("#results td.fl").length>0);}
  w.api.renderNca({conditions:["C1"],outcome:"C3",engine:"NCA",version:"fixture",ceiling:"ce_fdh",permutations:100,
    effects:[{condition:"C1",d:.1,p_value:.02}],raw:"$salida R",
    diagnostics:[{condition:"C1",metric:"Fit",value:90}],
    bottlenecks:{C1:[{outcome_level_pct:20,required_condition_pct:"NN"},{outcome_level_pct:80,required_condition_pct:40}]},
    plots:{C1:{scope:[0,1,0,1],points:[[0,.4],[1,1]],ceiling:[[0,.4],[1,.4],[1,1]]}}});
  assert.equal(doc.querySelectorAll("#nca-results .headline").length,1);
  assert.equal(doc.querySelectorAll("#nca-results figure svg").length,2);
  assert.equal(doc.querySelectorAll("#nca-results pre").length,0);
  assert.ok(doc.querySelector('[aria-label="Diagnósticos de NCA"] table'));
  const ncaBlocks=doc.querySelectorAll("#nca-results .nca-figures");
  assert.equal(ncaBlocks.length,2); /* líneas de techo y cuellos de botella en bloques separados */
  assert.equal(ncaBlocks[1].querySelectorAll("figure circle").length,1);
  assert.equal(doc.querySelectorAll("#nca-results .fig-dl").length,2);
  assert.doesNotMatch(doc.querySelector("#nca-results").innerHTML,/NaN/);
  fs.writeFileSync(dir+"/payload.json",JSON.stringify({action:"estimate",csv:prep.data,contract:{constructs:w.api.state.constructs,paths:w.api.state.paths,bootstrap:200,seed:20260712}}));
  w.eval(fs.readFileSync(__dirname+"/assets/js/selectores.js","utf8"));
  assert.equal(doc.querySelectorAll("details.ssel").length,doc.querySelectorAll("select").length);
  /* Avisos modales: un requisito sin cumplir ya no se pierde en la barra de estado. */
  await w.api.guard(async()=>{throw Error("Confirma la comparabilidad del instrumento y la codificación.");})();
  assert.equal(doc.getElementById("alert-dialog").hasAttribute("open"),true);
  assert.equal(doc.getElementById("alert-heading").textContent,"Revise antes de continuar");
  assert.match(doc.getElementById("alert-body").textContent,/comparabilidad/);
  doc.getElementById("alert-ok").click();assert.equal(doc.getElementById("alert-dialog").hasAttribute("open"),false);
  const fe=w.eval("friendlyError(\"Error in `loadNamespace(j)`: there is no package called ‘quadprog’\")");
  assert.equal(fe.title,"Falta una dependencia en el navegador");assert.match(fe.text,/quadprog/);assert.match(fe.text,/MICOM/);
  await w.api.guard(async()=>{const e=new Error("x");e.name="AbortError";throw e;})();
  assert.equal(doc.getElementById("alert-dialog").hasAttribute("open"),false);   /* cancelar no es un error */
  const mod=w.api.makeModeration("C1","C2","C3",200);
  assert.match(mod.code,/interaction_term\(iv="C1", moderator="C2", method=two_stage\)/);
  assert.match(mod.code,/paths\(from="C1\*C2", to="C3"\)/);
  assert.throws(()=>w.api.makeModeration("C1","C3","C2",200),/ciclo/);
  assert.doesNotMatch(mod.code,/reflective\(|plsc=TRUE/);
  const estSel=doc.getElementById("estimator");estSel.value="plsc";
  const modC=w.api.makeModeration("C1","C2","C3",200);
  assert.match(modC.code,/reflective\("C1", c\(/);
  assert.doesNotMatch(modC.code,/composite\("C1"/);
  assert.match(modC.code,/200,\d+,plsc=TRUE\)/);
  assert.equal(modC.meta.estimator,"plsc");
  assert.equal(w.eval("plscItems({estimator:\"plsc\",admissible:false},\"mod\")").map(i=>i.worst).join(),"bad,ok");
  assert.equal(w.eval("plscItems({estimator:\"pls\"},\"mod\")").length,0);
  estSel.value="pls";
  const points=[-1,0,1].flatMap(m=>[-1,0,1].map(x=>({moderator:m,x,y:x*(1+m)})));
  doc.getElementById("mod-results").innerHTML=w.api.moderationPlot({lines:points}, mod.meta);
  assert.equal(doc.querySelectorAll("#mod-results polyline").length,3);
  w.api.state.headers.push("Grupo");
  w.api.state.rows.forEach((row,i)=>row.push(i%2?"B":"A"));
  const groups=w.api.makeGroups("10","A","B",199);
  assert.equal(groups.prep.groups.filter(v=>v===1).length,120);
  assert.equal(groups.prep.groups.filter(v=>v===2).length,120);
  assert.match(groups.code,/list\(c\("C1","C2"\)/);assert.match(groups.code,/composite\("C1"/);
  assert.doesNotMatch(groups.code,/reflective\(|plsc=TRUE/);
  estSel.value="plsc";
  const groupsC=w.api.makeGroups("10","A","B",199);
  assert.match(groupsC.code,/reflective\("C1", c\(/);
  assert.match(groupsC.code,/,plsc=TRUE\)/);
  estSel.value="pls";
  // Umbrales críticos y lectura sencilla
  const html=w.api.output("Cargas externas",[{construct:"C1",indicator:"I0",loading:.82},{construct:"C1",indicator:"I1",loading:.55},{construct:"C1",indicator:"I2",loading:.31}],"x");
  const box=doc.createElement("div");box.innerHTML=html;
  assert.equal(box.querySelectorAll("td.fl-ok").length,1);
  assert.equal(box.querySelectorAll("td.fl-warn").length,1);
  assert.equal(box.querySelectorAll("td.fl-bad").length,1);
  /* Marcas C / R / NC: columna final con la peor marca de la fila; en matrices HTMT, junto a cada valor. */
  assert.deepEqual([...box.querySelectorAll("td.mk-col i.mk")].map(e=>e.textContent),["C","R","NC"]);
  const mbox=doc.createElement("div");mbox.innerHTML=w.api.output("HTMT · reflectivos",[{construct:"C2",C1:.72},{construct:"C3",C1:.88}],"x");
  assert.equal(mbox.querySelectorAll("th.mk-col").length,0);
  assert.deepEqual([...mbox.querySelectorAll("td i.mk")].map(e=>e.textContent),["C","R"]);
  assert.match(box.querySelector(".reading").textContent,/1 de 3 valores cumplen el criterio «carga ≥ 0,708»\. No cumple: .+\. Requiere revisión: .+\./);
  /* HTMT: < 0,85 cumple; 0,85–0,90 revisar; ≥ 0,90 no cumple (ningún criterio de Henseler et al., 2015). */
  assert.equal(w.api.cellFlag("HTMT",.87,{},"HTMT · reflectivos").flag,"warn");
  assert.equal(w.api.cellFlag("HTMT",.91,{},"HTMT · reflectivos").flag,"bad");
  assert.equal(w.api.cellFlag("C2",1.03,{construct:"C1"},"HTMT · reflectivos").flag,"bad");
  assert.equal(w.api.cellFlag("p_value",.07,{},"Bootstrap").flag,"bad");   // p binario, coherente con el IC
  assert.equal(w.api.cellFlag("C1",1,{Termino:"C1"},"HTMT · reflectivos"),null);
  assert.equal(w.api.cellFlag("p_value",.01,{},"Bootstrap").flag,"ok");
  assert.equal(w.api.cellFlag("p_compositional",.2,{},"MICOM").flag,"ok");
  assert.equal(w.api.cellFlag("ci2.5",-.1,{"ci2.5":-.1,"ci97.5":.3},"Efectos").flag,"bad");
  assert.equal(w.api.cellFlag("ci2.5",.1,{"ci2.5":.1,"ci97.5":.3},"Efectos").flag,"ok");
  // Panel de análisis adicionales
  w.api.tab("advanced");w.api.renderExtraControls();
  assert.equal(doc.querySelectorAll("#x-kind option").length,10);
  doc.getElementById("x-kind").value="ipma";w.api.renderExtraControls();
  assert.equal(doc.querySelectorAll("#x-target option").length,3);
  assert.equal(w.api.xRequest("ipma").options.scale_min,null);
  doc.getElementById("x-scale").value="1,7";assert.equal(w.api.xRequest("ipma").options.scale_max,7);
  doc.getElementById("x-kind").value="modmed";w.api.renderExtraControls();
  assert.throws(()=>w.api.xRequest("modmed"),/cuatro constructos|trayectorias/);
  doc.getElementById("x-kind").value="ipma";w.api.renderExtraControls();
  w.api.renderExtra("ipma",{target:"C3",ipma:[{construct:"C1",importance:.5,importance_std:.5,performance:40,prioridad:"Prioridad de mejora"},
    {construct:"C2",importance:.2,importance_std:.2,performance:70,prioridad:"Baja prioridad"}],mean_importance:.35,mean_performance:55,
    performance_target:50,lectura:["Conviene priorizar: C1."],nota:"n"},{});
  assert.equal(doc.querySelectorAll("#x-results circle").length,2);
  assert.match(doc.getElementById("x-results").textContent,/En palabras sencillas/);
  /* Los cuadrantes del IPMA son una clasificación de gestión, no un criterio de calidad: no llevan marca C/R/NC. */
  assert.equal(doc.querySelectorAll("#x-results td.fl-bad").length,0);
  /* IPMA de indicadores: segunda figura y tabla propias */
  w.api.renderExtra("ipma",{target:"C3",ipma:[{construct:"C1",importance:.5,importance_std:.5,performance:40,prioridad:"Prioridad de mejora"}],mean_importance:.5,mean_performance:40,
    indicators:[{construct:"C1",indicator:"I0",weight_rescaled:.4,importance:.2,performance:35,prioridad:"Prioridad de mejora"},{construct:"C1",indicator:"I1",weight_rescaled:.6,importance:.3,performance:44,prioridad:"Mantener"}],
    mean_importance_indicators:.25,mean_performance_indicators:39.5,performance_target:50,lectura:["x"],nota:"n"},{});
  assert.equal(doc.querySelectorAll("#x-results svg").length,2);
  assert.equal(doc.querySelectorAll("#x-results svg")[1].querySelectorAll("circle").length,2);
  assert.match(doc.getElementById("x-results").textContent,/IPMA por indicador/);
  // BIPMA, robustez NCA y potencia
  doc.getElementById("x-kind").value="bipma";w.api.renderExtraControls();
  assert.equal(doc.querySelectorAll("#x-target option").length,3);
  assert.equal(w.api.xRequest("bipma").options.level,80);
  w.api.renderExtra("bipma",{target:"C3",bipma:[
    {construct:"C1",importance:.5,importance_std:.5,performance:40,prioridad:"Prioridad de mejora",d:.22,p_value:.002,necesidad:"Respaldada",nivel_requerido_pct:39.5,casos_bajo_pct:31.7},
    {construct:"C2",importance:.2,importance_std:.2,performance:70,prioridad:"Baja prioridad",d:.06,p_value:.4,necesidad:"No respaldada",nivel_requerido_pct:null,casos_bajo_pct:null}],
    mean_importance:.35,mean_performance:55,performance_target:50,lectura:["Prioridad máxima: C1."],nota:"n"},{});
  assert.match(doc.getElementById("x-results").textContent,/1 necesaria\(s\)/);
  assert.ok(doc.querySelectorAll("#x-results td.fl-ok").length>=3);
  doc.getElementById("x-kind").value="ncarob";w.api.renderExtraControls();
  assert.equal(w.api.xRequest("ncarob").options.scale_min,null);
  doc.getElementById("x-scale").value="1,7";assert.equal(w.api.xRequest("ncarob").options.scale_max,7);
  const rob={outcome:"C3",executed_local:3,required:6,scale_declared:false,permutations:500,seed:1,lectura:["Se ejecutaron 3 de las 6 comprobaciones en el motor local."],
    robustness:[{construct:"C1",d:.22,p_value:.002,veredicto_base:true,c3_d_alternativo_0_20:true,c4_p_alternativo_0_01:true,c6_nivel_requerido_50_80_90:"1 / 2 / 3",coherente_con_base:true}]};
  w.api.renderExtra("ncarob",rob,{});
  assert.match(doc.getElementById("x-results").querySelector(".result-headlines").textContent,/3 de 6 comprobaciones/);
  w.__mediaplsMergeRobustness(rob,{version:"5.1.0",rows:[{construct:"C1",c1_ceiling_alternativo:true,d_cr_fdh:.2,c5_sin_atipicos:false,n_atipicos:4,d_sin_atipicos:.08}]});
  assert.equal(rob.robustness[0].coherente_con_base,false);   // sin atípicos la conclusión cambia
  assert.match(rob.lectura[0],/5 de las 6/);
  w.api.renderExtra("ncarob",rob,{});
  assert.match(doc.getElementById("x-results").querySelector(".result-headlines").textContent,/5 de 6 comprobaciones/);
  assert.match(doc.getElementById("x-results").querySelector(".result-headlines").textContent,/frágil/);
  // Auditoría 2026-12-11, PLS-06: un fallo de la detección de atípicos no cuenta como comprobación ni como «0 atípicos»
  const rob2={outcome:"C3",executed_local:3,required:6,scale_declared:false,permutations:500,seed:1,lectura:["Se ejecutaron 3 de las 6 comprobaciones en el motor local."],
    robustness:[{construct:"C1",d:.22,p_value:.002,veredicto_base:true,c3_d_alternativo_0_20:true,c4_p_alternativo_0_01:true,c6_nivel_requerido_50_80_90:"1 / 2 / NA",coherente_con_base:true}]};
  w.__mediaplsMergeRobustness(rob2,{version:"5.1.0",rows:[{construct:"C1",c1_ceiling_alternativo:true,d_cr_fdh:.2,c5_sin_atipicos:null,n_atipicos:null,d_sin_atipicos:null,
    atipicos_estado:"No evaluable (fallo de la detección)",atipicos_error:"fallo inyectado"}]});
  assert.equal(rob2.r_checks,1);assert.equal(rob2.robustness[0].coherente_con_base,true);
  assert.match(rob2.lectura[0],/4 de las 6/);assert.match(rob2.lectura.at(-1),/no equivale a «0 atípicos»/);assert.match(rob2.lectura.at(-1),/fallo inyectado/);
  w.api.renderExtra("ncarob",rob2,{});
  assert.match(doc.getElementById("x-results").querySelector(".result-headlines").textContent,/4 de 6 comprobaciones/);
  assert.match(doc.getElementById("x-results").textContent,/No evaluable \(fallo de la detección\)/);
  // PLS-07: la tarjeta de PLSpredict no oculta un Q²predict ≤ 0 (caso de la auditoría: Q² = −0,278 y +0,028, ambos mejores que LM)
  w.api.renderExtra("predict",{folds:5,repetitions:1,seed:5,lectura:["x"],metrics:[],insample:[],predictions:[],
    constructs:[{construct:"C3",indicadores:2,PLS_mejor_que_LM:2,Q2_no_positivo:1,valoracion:"Poder predictivo alto · Q² ≤ 0 en algún indicador"}]},{});
  const ph=doc.getElementById("x-results").querySelector(".result-headlines").textContent;
  assert.match(ph,/alto \(evidencia mixta\)/);assert.match(ph,/1 de 2 indicadores no superan a la media/);
  // PLS-08: CVPAT con empate exacto: «No evaluable», sin p = 0
  w.api.renderExtra("cvpat",{folds:5,lectura:["x"],nota:"n",cvpat:[{construct:"Global",benchmark:"Modelo lineal (LM)",loss_PLS:1,loss_benchmark:1,diferencia:0,t:null,p_one:null,p_value:null,n:300,evaluable:false}]},{});
  const ch=doc.getElementById("x-results").querySelector(".result-headlines").textContent;
  assert.match(ch,/No evaluable/);assert.doesNotMatch(ch,/p /);
  // PLS-04: MICOM local sin permutaciones válidas suficientes: «No evaluable», nunca «Supera» ni invariancia
  const micomNa={n_a:150,n_b:150,permutations:10,evaluable:false,lectura:["x"],nota:"n",micom:[
    {construct:"C1",c_corr:.99,c_q05:null,p_composicional:null,paso2:null,paso2_estado:"No evaluable (0 de 10 permutaciones válidas; se exige el 90 %)",perm_solicitadas:10,perm_validas:0,perm_descartadas:10,
     dif_media:0,media_ic_inf:-.1,media_ic_sup:.1,dif_logvar:0,var_ic_inf:-.1,var_ic_sup:.1,paso3_media:true,paso3_var:true,resultado:"No evaluable"}]};
  w.api.renderExtra("micom",micomNa,{meta:{groupA:"A",groupB:"B"}});
  const mh=doc.getElementById("x-results");
  assert.match(mh.querySelector(".result-headlines").textContent,/No evaluable/);
  assert.doesNotMatch(mh.querySelector(".result-headlines").textContent,/Invariancia/);
  assert.match(mh.innerHTML,/>No evaluable<\/text>/);assert.doesNotMatch(mh.innerHTML,/>Supera<\/text>/);
  assert.match(mh.textContent,/Permutaciones válidas/);
  doc.getElementById("x-kind").value="power";w.api.renderExtraControls();
  const pq=w.api.xRequest("power");assert.equal(pq.prep,null);assert.equal(JSON.stringify(pq.options.sizes),"[50,100,200,300]");
  w.api.renderExtra("power",{power:[{n:50,d_objetivo:.3,potencia:.52,adecuada:false},{n:100,d_objetivo:.3,potencia:.86,adecuada:true}],lectura:["x"],nota:"n"},{});
  assert.equal(doc.querySelectorAll("#x-results td.fl-bad").length>=1,true);
  assert.match(doc.getElementById("x-results").textContent,/n ≥ 100/);
  // Auditoría final: MICOM paso 3 (diferencia observada dentro del intervalo de permutación), recuentos enteros, p < 0,001 y una sola prueba por fila
  {
    const mic={micom:[{construct:"C1",c_corr:.999,c_perm_media:1,c_q05:.998,p_composicional:.4,paso2:true,dif_media:.07,media_ic_inf:-.2,media_ic_sup:.2,p_media:.5,dif_logvar:.5,var_ic_inf:-.3,var_ic_sup:.3,p_varianza:.01,paso3_media:true,paso3_var:false,resultado:"Invariancia parcial"}]};
    assert.equal(w.api.cellFlag("media_ic_inf",-.2,mic.micom[0],"MICOM · pasos 2 y 3").flag,"ok");
    assert.equal(w.api.cellFlag("var_ic_sup",.3,mic.micom[0],"MICOM · pasos 2 y 3").flag,"warn");
    const bp={from:"C1",to:"C2",beta:.2,boot_se:.1,t:1.97,p_two:.0502,"ci2.5":-.001,"ci97.5":.4};
    assert.equal(w.api.cellFlag("t",1.97,bp,"Bootstrap de trayectorias"),null);
    assert.equal(w.api.cellFlag("T Stat.",5,{Termino:"C1 -> C2","T Stat.":5},"Bootstrap de HTMT · reflectivos"),null);
    assert.equal(w.api.cellFlag("MAE_difference_PLS_minus_LM",.01,{},"Predicción fuera de muestra (indicadores)"),null);
    assert.equal(w.api.cellFlag("p_value",.2,{p_one:.1,p_value:.2},"CVPAT"),null);
    assert.equal(w.api.resultCell(.0009990009,"p_value"),"< 0,001");
    assert.equal(w.api.resultCell(.0004,"p_two"),"< 0,001");
    assert.equal(w.api.resultCell(3,"indicadores"),"3");
    const meta=w.api.output("Remuestras",{nboot:200,nboot_minimum:180},"n");
    assert.match(meta,/>200</);assert.doesNotMatch(meta,/200,000/);
  }
  // Informe .md y figuras de resultados (solo con resultados calculados)
  {
    const cs=w.api.state.constructs.map(c=>c.id),[A,B,C]=cs;
    assert.throws(()=>w.api.buildReport(),/Estime el modelo/);
    const res={engine:"PLS-PM local (Python)",version:"1.2.0",R:"No es una ejecución de SEMinR; validación cruzada requerida",
      paths:[{from:A,to:B,beta:.56,t:6.1,evidencia:"Efecto distinto de cero"},{from:B,to:C,beta:.42,t:5,evidencia:"Efecto distinto de cero"},{from:A,to:C,beta:.05,t:.6,evidencia:"No concluyente"}],
      r2:[{construct:B,R2:.32},{construct:C,R2:.36}],
      loadings:w.api.state.constructs.flatMap(c=>c.items.map((i,k)=>({construct:c.id,indicator:"I"+i,loading:k?0.9:0.55}))),
      reliability:cs.map(c=>({construct:c,alpha:.87,rhoC:.92,AVE:.79})),
      HTMT:cs.map(a=>({construct:a,...Object.fromEntries(cs.map(b=>[b,a===b?1:.64]))}))};
    w.api.state.result={contract:{...w.api.state.constructs.length?{source:"demo.csv",sha256:"abc",n:240,missing:"reject",seed:731,bootstrap:0}:{}},engine:"local",data:{n:240,initial:240,excluded:0},results:res};
    w.api.state.extras={predict:{result:{folds:10,metrics:[{indicator:"I3",PLS_RMSE:1.07,LM_RMSE:1.08,Q2_predict:.2}],insample:[],constructs:[{construct:B,indicadores:1,PLS_mejor_que_LM:1,valoracion:"Poder predictivo alto"}],lectura:["PLS supera al LM."]},options:{folds:10,repetitions:1}}};
    const md=w.api.buildReport();
    for(const re of [/^# Informe de resultados PLS-SEM/m,/## 1\. Métodos/,/### 1\.3 Estimación/,/## 2\. Diagrama estructural/,/```mermaid/,/data:image\/svg\+xml;base64,/,
      /\*\*Tabla 1\.\*\* Especificación del modelo de medida/,/\| Constructo \|/,/motor local de mediaPLS|no es una ejecución de SEMinR/,/PLSpredict \(Shmueli et al\., 2019\)/,/\*\*\[COMPLETAR/,/## Referencias/,/Henseler, J\., Ringle, C\. M\., y Sarstedt, M\. \(2015\)/])
      assert.match(md,re,String(re));
    assert.match(md,/No se ejecutó bootstrap/);assert.match(md,/CITATION\.cff/);assert.doesNotMatch(md,/^---\ntitle:/);
    const qmd=w.api.buildReport({quarto:true});
    assert.match(qmd,/^---\ntitle: "Informe de resultados PLS-SEM"\nlang: es\nformat:\n  pdf: default/);assert.match(qmd,/```\{mermaid\}/);assert.doesNotMatch(qmd,/<details>/);
    // Rediseño: lecturas plegadas, leyenda de una línea sin iconos, relleno sin ticks, informe accesible desde NCA y análisis adicionales
    {
      const html=w.api.resultFigures(res);
      assert.match(html,/class="fig-actions"/);assert.doesNotMatch(html,/<p class="hint">[^<]*<button/);
      const cargas=w.api.svgLoadings(res);
      assert.equal(new Set([...cargas.matchAll(/<rect x="\d+" y="[\d.]+" width="[\d.]+" height="12" fill="(#[0-9A-F]+)"/g)].map(m=>m[1])).size>=3,true);
      assert.equal(w.document.querySelectorAll("#estimate .rep-md,#nca .rep-md,#advanced .rep-md").length,3);
      w.eval("reportState()");
      w.eval("renderDescriptive()");
      assert.match(w.document.getElementById("descriptive").innerHTML,/Distribución de los indicadores/);
      assert.equal(w.document.querySelectorAll("#descriptive details.reading").length>=4,true);
      assert.equal(w.document.querySelectorAll("#descriptive details.reading[open]").length,0);
      assert.equal(w.document.querySelectorAll("#descriptive svg").length>=1,true);
      assert.match(w.api.buildReport(),/Estadísticos descriptivos de los indicadores/);
      // Diagnósticos: valores de referencia calculados con R nativo (mahalanobis, Mardia manual, solve(cor), NCA::nca_analysis CE-FDH) sobre el ejemplo sintético
      w.api.state.paths=[[A,B],[A,C],[B,C]];w.eval("renderDescriptive()");
      const dg=w.eval("(()=>{const g=diagTargets(),it=[...new Set(g.flatMap(x=>x.items))],cc=completeCases(it).rows,d2=mahalanobisD2(cc),m=mardiaTest(cc),v=vifBlock(g[0].items),n=diagNca(g);return {n:cc.length,s:d2.reduce((a,b)=>a+b,0),mx:Math.max(...d2),b1:m.b1,b2:m.b2,kp:m.kurtP,sp:m.skewP,v:v[0],d:n.map(q=>q.c.d)}})()");
      const near=(x,y,t)=>assert.equal(Math.abs(x-y)<t,true,x+" vs "+y);
      assert.equal(dg.n,240);near(dg.s,239*9,1e-6);near(dg.mx,23.34588,1e-4);near(dg.b1,4.109941,1e-5);near(dg.b2,96.56699,1e-4);near(dg.kp,0.1804637,1e-6);near(dg.sp,0.4985953,1e-6);near(dg.v,2.256329,1e-5);
      assert.equal(dg.d.length,3);near(dg.d[0],0.2973856,1e-6);near(dg.d[1],0.2525952,1e-6);near(dg.d[2],0.2385621,1e-6);
      assert.match(w.document.getElementById("descriptive").textContent,/Diagnóstico previo/);
      assert.match(w.api.buildReport(),/Normalidad multivariante \(Mardia\)/);assert.match(w.api.buildReport(),/NCA preliminar/);
      // Linealidad: referencias de R nativo (lm + anova para RESET; lm con término cuadrático) sobre puntuaciones sintéticas con semilla fija
      {
        let sd=12345;const rnd=()=>{sd|=0;sd=sd+0x6D2B79F5|0;let t=Math.imul(sd^sd>>>15,1|sd);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
        const nrm=()=>Math.sqrt(-2*Math.log(rnd()+1e-12))*Math.cos(2*Math.PI*rnd());
        const n=200,A=[],B=[],C=[];for(let i=0;i<n;i++){const a=nrm();A.push(a);B.push(.5*a+.3*a*a+.7*nrm());}for(let i=0;i<n;i++)C.push(.4*A[i]+.3*B[i]+.8*nrm());
        const rr={paths:[{from:"A",to:"B"},{from:"A",to:"C"},{from:"B",to:"C"}],scores:{A,B,C}};
        w.window.__lin=rr;const ld=w.eval("linearityData(window.__lin)");
        const nr=(x,y,t)=>assert.equal(Math.abs(x-y)<t,true,x+" vs "+y);
        nr(ld[0].reset.F,19.89376,1e-4);nr(ld[0].reset.p,1.361612e-8,1e-12);nr(ld[0].quad[0].b,0.223121,1e-5);nr(ld[0].quad[0].t,6.197655,1e-5);nr(ld[0].quad[0].p,3.290691e-9,1e-13);nr(ld[0].quad[0].dR2,0.09608336,1e-7);
        nr(ld[1].reset.F,0.7631662,1e-6);nr(ld[1].reset.p,0.4675753,1e-6);nr(ld[1].quad[0].t,-0.9095429,1e-6);nr(ld[1].quad[1].p,0.5659877,1e-6);nr(ld[1].quad[1].dR2,0.0009809838,1e-8);
        const html=w.eval("linearityHtml(window.__lin)");assert.match(html,/Linealidad de las trayectorias/);assert.doesNotMatch(html,/<details class="result-section" open/);assert.match(html,/class="rfig"/);
        {const R0=w.api.state.result.results,sv={scores:R0.scores,paths:R0.paths};R0.scores=rr.scores;R0.paths=rr.paths;assert.match(w.api.buildReport(),/Linealidad de las trayectorias \(RESET/);R0.scores=sv.scores;R0.paths=sv.paths;}
      }
      if(process.env.PREVIEW2)fs.writeFileSync(process.env.PREVIEW2,'<link rel="stylesheet" href="assets/css/consola.css"><link rel="stylesheet" href="style.css"><body><div class="page">'+w.document.getElementById("descriptive").innerHTML+'</div></body>');
      assert.equal([...w.document.querySelectorAll(".rep-md,.rep-qmd")].every(b=>b.disabled===false),true);
      assert.match(w.document.querySelector("#nca .rep-scope").textContent,/NCA \(aún no ejecutado\)/);
      if(process.env.PREVIEW)fs.writeFileSync(process.env.PREVIEW,'<link rel="stylesheet" href="assets/css/consola.css"><link rel="stylesheet" href="style.css"><body><div class="page"><div class="panel">'+html+'</div></div>'+w.document.querySelector("footer.pie").outerHTML+'</body>');
    }
    assert.match(md,/✓/);assert.match(md,/✕/);                      // marcas de umbral en las tablas (cargas 0,55)
    assert.doesNotMatch(md,/Ringle y Sarstedt, 2016|ipma\)/);   // solo se citan los análisis ejecutados: IPMA no se ejecutó
    const svg=w.api.structuralSvg(res);
    assert.match(svg,/β = 0,56 \*/);assert.match(svg,/β = 0,05(?! \*)/);assert.match(svg,/R² = 0,32/);assert.match(svg,/xmlns=/);
    assert.match(w.api.svgLoadings(res),/0,550/);assert.match(w.api.svgHtmt(res),/0,64/);
    assert.match(w.api.mermaidModel(res),/flowchart LR[\s\S]*-->/);
    // matrices de SEMinR (cargas y HTMT en formato ancho)
    const rr={...res,loadings:w.api.state.constructs.flatMap(c=>c.items.map(i=>({Termino:"I"+i,...Object.fromEntries(cs.map(k=>[k,k===c.id?.88:0]))}))),HTMT:cs.map(a=>({Termino:a,...Object.fromEntries(cs.map(b=>[b,a===b?1:.7]))}))};
    assert.match(w.api.svgLoadings(rr),/0,880/);assert.match(w.api.svgHtmt(rr),/0,70/);
    // las figuras de la página usan el mismo código y quedan registradas para descargar
    w.api.state.figs={};assert.match(w.api.resultFigures(res),/data-fig="diagrama-estructural"/);assert.ok(Object.keys(w.api.state.figs).length>=3);
    assert.match(w.api.svgPredict(w.api.state.extras.predict.result),/PLSpredict/);
    assert.equal(w.api.svgMicom({micom:[]}),"");assert.equal(w.api.svgSegments({}),"");
    w.api.state.extras.ipma={result:{target:C,ipma:[{construct:A,importance:.4,performance:45}],mean_importance:.4,mean_performance:45},options:{target:C,scale_min:1,scale_max:7}};
    w.api.state.extras.cvpat={result:{},options:{folds:10}};
    w.api.state.advanced={mod:{configuration:mod.meta,result:{version:"2.6.0",n:240,reps:200,usable:200,
      seed:731,lines:points,ci:[.1,.3],beta:.2,slopes:[{moderator:0,slope:.2}],bootstrap_method:"Bootstrap SEMinR"}},
      mga:{configuration:{column:"Grupo",groupA:"A",groupB:"B"},result:{version:"0.7.1",n_a:120,n_b:120,valid:199,reps:199,
        seed:731,compositional:true,micom:[{construct:A,p_compositional:.1}],mga:[{path:"C2 ~ C1",p_holm:.04}]}}};
    {const blocked={...w.api.state.advanced.mga.result,mga:undefined,mga_blocked:"Comparación de trayectorias bloqueada: solución PLSc inadmisible en el grupo A."};
      const keep=w.api.state.advanced.mga.result;w.api.state.advanced.mga.result=blocked;
      assert.match(w.api.buildReport(),/Invariancia parcial\. Comparación de trayectorias bloqueada: solución PLSc inadmisible en el grupo A\./);   // PLS-05
      w.api.state.advanced.mga.result=keep;}
    for(const text of [w.api.buildReport(),w.api.buildReport({quarto:true})]) {
      assert.match(text,/rango teórico declarado de 1 a 7/);
      assert.match(text,/dos referencias: la media de entrenamiento de cada indicador endógeno/);
      assert.match(text,/contraste unilateral de menor pérdida/);
      assert.match(text,/valor p bilateral para alertar de mayor pérdida frente a LM/);
      assert.match(text,/Pendientes simples · Utilidad/);
      assert.match(text,/Invariancia de medida \(MICOM\)/);
      assert.match(text,/Comparación de trayectorias/);
    }
    {const rr=w.api.state.result.results,keep=rr.admissibility;   // PLSc inadmisible: nota en el informe y tablas de estimación sin ✓▲✕
     rr.admissibility={inadmissible:true,warnings:[],loadings_over_1:[{indicator:"I0",construct:"C1",loading:1.02}],rhoA_out:{}};
     const rep=w.api.buildReport();assert.match(rep,/\*\*Solución PLSc inadmisible\.\*\*/);
     const i0=rep.indexOf("Solución PLSc inadmisible"),est=rep.slice(i0,rep.slice(i0).search(/\n#{2,3} /)+i0);assert.match(est,/Trayectorias/);assert.match(est,/Cargas externas/);
     assert.doesNotMatch(est,/[✓▲✕]/);rr.admissibility=keep;}
    // El informe principal no confunde el adaptador WebR con bootstrap_model nativo.
    {
      const fit=w.api.state.result, cfg=fit.contract, r=fit.results;
      const keep={engine:fit.engine,reps:cfg.bootstrap,runtime:r.runtime};
      fit.engine="r";cfg.bootstrap=200;
      r.runtime={bootstrap:"mediaPLS (adaptador secuencial con reestimación en SEMinR)"};
      const section=()=>w.api.buildReport().split("### 1.3 Estimación y remuestreo")[1].split("### 1.4")[0];
      assert.match(section(),/Implementación del remuestreo: mediaPLS \(adaptador secuencial/);
      assert.doesNotMatch(section(),/seminr::bootstrap_model/);
      r.runtime={bootstrap:"seminr::bootstrap_model"};
      assert.match(section(),/Implementación del remuestreo: seminr::bootstrap_model/);
      delete r.runtime.bootstrap;
      assert.match(section(),/no registró qué implementación de remuestreo se usó/);
      fit.engine=keep.engine;cfg.bootstrap=keep.reps;r.runtime=keep.runtime;
    }
    // Atribuir por resultado: cSEM no es motor de ningún cálculo del navegador.
    w.api.tab("audit");
    const ledger=doc.getElementById("methods-results");
    assert.match(ledger.textContent,/Paquete seminr \(R\)/);
    assert.doesNotMatch(ledger.textContent,/cSEM/);
    const keepExtras=w.api.state.extras;
    w.api.state.extras={ncarob:{options:{perms:199},result:{r_executed:false,r_version:"no debe figurar"}}};
    w.api.tab("audit");
    assert.match(ledger.textContent,/Solo comprobaciones locales de NCA/);
    assert.ok(!doc.getElementById("method-ref-ncaPkg"));
    w.api.state.extras.ncarob.result={r_executed:true,r_checks:1,r_version:"5.1.0",r_runtime:{webr:"0.5.4",R:"R 4.5.1"}};
    w.api.tab("audit");
    assert.match(ledger.textContent,/paquete NCA \(R\) 5\.1\.0/);
    assert.match(ledger.textContent,/comprobación de atípicos parcial/);
    assert.equal(doc.querySelectorAll("#method-ref-ncaPkg").length,1);
    w.api.state.extras=keepExtras;
    w.api.tab("estimate");
    w.api.state.result=null;w.api.state.extras={};w.api.state.advanced={};
  }
  assert.equal(w.api.resultCell(0.2174,"d"),"0,22");assert.equal(w.api.resultCell(0.3,"d"),"0,30");assert.equal(w.api.resultCell(0,"p_value"),"< 0,001");
  // NCA: veredicto y cuellos de botella solo para condiciones respaldadas
  w.api.state.nca=null;
  const samplePlot={scope:[0,1,0,1],points:[[0,.4],[1,1]],ceiling:[[0,.4],[1,.4],[1,1]]};
  w.api.renderNca({conditions:["C1","C2"],engine:"NCA",version:"1",ceiling:"ce_fdh",permutations:1000,outcome:"C3",
    effects:[{condition:"C1",d:.25,p_value:.01,effect_size_label:"medium"},{condition:"C2",d:.09996,p_value:.01,effect_size_label:"small"}],
    bottlenecks:{C1:[{outcome_level_pct:50,required_condition_pct:20}],C2:[{outcome_level_pct:50,required_condition_pct:10}]},
    plots:{C1:samplePlot,C2:samplePlot},diagnostics:[]});
  assert.equal(doc.querySelectorAll("#nca-results figure").length,3);
  assert.match(doc.getElementById("nca-results").textContent,/0,09996/);
  const ncaHtml=doc.getElementById("nca-results").textContent;
  assert.match(ncaHtml,/Tamaño del efecto, prueba de permutación y veredicto/);
  assert.doesNotMatch(ncaHtml,/Veredicto cuantitativo de necesidad/);   // una sola tabla de d y p, sin duplicados
  assert.match(ncaHtml,/Respaldada/);
  assert.equal([...doc.querySelectorAll("#nca-results summary")].filter(e=>/Cuellos de botella/.test(e.textContent)).length,1);
  assert.match(ncaHtml,/pequeño/);
  assert.match(ncaHtml,/Faltan por responder las tres preguntas/);
  assert.match(w.api.registryCsv({pls:{r2:[{construct:"C3",R2:.5}]}}),/"R00001","pls","r2 · [^"]*","R2","0.5","0,500"/);
  // CR-FDH must use the already fitted local scores, even when SEMinR is unavailable.
  w.TextEncoder=TextEncoder;
  w.TextDecoder=TextDecoder;
  w.api.tab("nca");
  control("outcome").value="C3";
  control("outcome").onchange();
  control("conditions").querySelector('[value="C1"]').checked=true;
  control("conditions").querySelector('[value="C2"]').checked=true;
  control("ceiling").value="cr_fdh";
  control("confirmed").checked=true;
  const localFit={engine:"python",results:{scores:{C1:[.125,-.125],C2:[-.25,.25],C3:[.5,-.5]}}};
  w.api.state.result=localFit;
  const checkedPackages=[],writes=[],scripts=[];
  w.api.setRuntime({
    evalRBoolean(code){checkedPackages.push(code);return true;},
    evalRVoid(code){scripts.push(code);},
    FS:{
      writeFile(file,data){writes.push([file,new TextDecoder().decode(data)]);},
      readFile(){return new TextEncoder().encode(JSON.stringify({
        version:"5.1.0",effects:[{condition:"C1",d:.25,p_value:.01}],
        plots:{C1:samplePlot}
      }));}
    }
  });
  await control("run-nca").onclick();
  assert.equal(w.api.state.result,localFit);
  assert.equal(w.api.state.nca.ceiling,"cr_fdh");
  assert.match(control("nca-status").textContent,/NCA completado/);
  assert.equal(checkedPackages.length,2);
  assert.ok(checkedPackages.every(code=>!/seminr/.test(code)));
  assert.deepEqual(writes,[["mediaPLS-NCA-puntuaciones.csv",'"C1","C2","C3"\n"0.125","-0.25","0.5"\n"-0.125","0.25","-0.5"']]);
  assert.match(scripts[0],/method <- "cr_fdh"/);
  assert.match(scripts[0],/read.csv/);
  fs.writeFileSync(dir+"/demo_nca_cr_scores.R",w.api.makeNcaR(["C1","C2"],"C3","cr_fdh",100,20260712,true));

  w.api.state.nca=null;
  w.api.setRuntime({evalRBoolean(){return false;},installPackages(){throw Error("Paquete no disponible");}});
  await control("run-nca").onclick();
  assert.match(control("nca-status").textContent,/Paquete no disponible/);
  assert.match(control("nca-results").textContent,/Descargar puntuaciones para R.*Descargar script NCA/);
  assert.equal(w.api.state.nca,null);
  {
    const saved={h:w.api.state.headers,r:w.api.state.rows};
    w.api.state.headers=["a","b"];w.api.state.rows=[["3","4"],["-99","5"],["2","-99"],["6","7"]];
    const mc=w.document.getElementById("misscode");assert.ok(mc);mc.value="";
    assert.equal(w.api.numeric("-99"),-99);
    assert.equal(JSON.stringify(w.api.suspectMissingCodes()),JSON.stringify([[-99,2]]));
    mc.value="-99";
    assert.equal(w.api.numeric("-99"),null);assert.equal(w.api.numeric("-98"),-98);assert.equal(w.api.numeric("3"),3);
    assert.equal(w.api.suspectMissingCodes().length,0);
    mc.value="";w.api.state.headers=saved.h;w.api.state.rows=saved.r;
  }
  // Auditoría: cargas de SEMinR (matriz indicador × constructo) marcadas, título de criterios de información sin «[object Object]» y aviso de PLSc en análisis locales
  {
    const cs=w.api.state.constructs.filter(c=>c.items.length>1),[c1]=cs,i0="I"+c1.items[0],i1="I"+c1.items[1];
    const other=w.api.state.constructs.find(c=>c!==c1);
    const loadings=[{Termino:i0,[c1.id]:.85,[other.id]:0},{Termino:i1,[c1.id]:.55,[other.id]:0}];
    assert.equal(w.api.cellFlag(c1.id,.85,loadings[0],"Cargas externas")?.flag,"ok");
    assert.equal(w.api.cellFlag(c1.id,.55,loadings[1],"Cargas externas")?.flag,"warn");
    assert.equal(w.api.cellFlag(other.id,0,loadings[0],"Cargas externas"),null);
    const cs2=w.api.state.constructs.map(c=>c.id);
    w.api.renderResults({engine:"SEMinR",version:"2.6.0",R:"R",paths:[],r2:[],loadings,information_criteria:[{section:{},rows:[{Termino:"AIC",[cs2[1]]:-10}]}]},{n:10,missing:0,initial:10,missingByItem:[]});
    assert.doesNotMatch(doc.getElementById("results").textContent,/\[object Object\]/);
    assert.match(doc.getElementById("results").textContent,/Criterios de información/);
    doc.getElementById("estimator").value="plsc";
    w.api.renderExtra("cvpat",{cvpat:[],lectura:["x"],plsc_ignored:true,nota:"Aviso: la estimación principal usa PLSc"},{});
    assert.match(doc.getElementById("x-results").textContent,/usa PLSc/);
    doc.getElementById("estimator").value="pls";
  }
  // Biblioteca de WebR: sesiones frías y restauradas, cancelación, exclusión
  // entre pestañas, borrado y rutas temporales sin tocar datos ni resultados.
  {
    const disk=new Set();
    let locked=false;
    const cachePath=w.api.R_CACHE_PATH;
    Object.defineProperty(w.navigator,"locks",{value:{async request(key,opt,cb){
      assert.equal(key,cachePath);assert.equal(opt.ifAvailable,true);
      if(locked)return cb(null);
      locked=true;
      try{return await cb({name:key});}finally{locked=false;}
    }},configurable:true});
    let pendingDelete=null, deleteCount=0, deferDelete=false;
    Object.defineProperty(w,"indexedDB",{value:{deleteDatabase(path){
      assert.equal(path,cachePath);
      const request={};
      deleteCount++;
      if(deferDelete)pendingDelete=request;
      else queueMicrotask(()=>{disk.clear();request.onsuccess();});
      return request;
    }},configurable:true});
    const makeJob=()=>{
      const controller=new w.AbortController();
      return {signal:controller.signal,controller,stage(){},wait:p=>Promise.resolve(p)};
    };
    const makeR=({badRead=false,badWrite=false,badInstall=false}={})=>{
      const have=new Set(), calls=[],paths=[];
      let mounted=false;
      return {calls,paths,have,FS:{
       mkdir(p){assert.equal(p,cachePath);calls.push("mkdir");},
       mount(type,options,p){assert.equal(type,"IDBFS");assert.equal(p,cachePath);mounted=true;calls.push("mount");},
       syncfs(read){
        assert.ok(mounted);
        calls.push(read?"read":"write");
        if(read&&badRead||!read&&badWrite)throw Error("Almacenamiento no disponible");
        if(read)disk.forEach(p=>have.add(p));
        else have.forEach(p=>disk.add(p));
       }
      },evalRVoid(code){paths.push(code);},
      evalRBoolean(code){return have.has(JSON.parse(code.match(/requireNamespace\(([^,]+)/)[1]));},
      installPackages([p],op){
       calls.push((op?.mount===false?"extract:":"temporary:")+p);
       if(op?.mount===false&&badInstall)throw Error("binario no extraíble");
       have.add(p);
      },close(){calls.push("close");}};
    };
    const tick=()=>new Promise(r=>setImmediate(r));
    const packages=["seminr","jsonlite","NCA"];
    const first=makeR(), j=makeJob();
    await w.api.prepareRCache(first,j);
    await w.api.ensureRPackages(first,packages,j);
    assert.deepEqual(first.calls,["mkdir","mount","read","extract:seminr","extract:jsonlite","extract:NCA","write"]);
    assert.equal(first.paths.length,1);
    const secondTab=makeR();
    await w.api.prepareRCache(secondTab,j);
    await w.api.ensureRPackages(secondTab,["NCA"],j);
    assert.deepEqual(secondTab.calls,["temporary:NCA"]);
    w.api.closeR(first);await tick();
    const warm=makeR();
    await w.api.prepareRCache(warm,j);
    await w.api.ensureRPackages(warm,packages,j);
    assert.deepEqual(warm.calls,["mkdir","mount","read"]);
    assert.deepEqual(Array.from(warm.have),packages);
    w.api.closeR(warm);await tick();
    w.api.setRuntime(null);
    const priorResult=w.api.state.result;
    await control("clear-r-cache").onclick();
    assert.equal(disk.size,0);
    assert.equal(w.api.state.result,priorResult);
    assert.match(control("r-cache-status").textContent,/Paquetes eliminados/);
    deferDelete=true;
    const clearing=control("clear-r-cache").onclick();
    await tick();
    pendingDelete.onblocked?.();
    assert.match(control("r-cache-status").textContent,/pendiente/);
    assert.equal(control("contract").disabled,false);
    assert.equal(control("demo").disabled,false);
    assert.equal(control("clear-r-cache").getAttribute("aria-disabled"),"true");
    await control("clear-r-cache").onclick();
    assert.equal(deleteCount,2);
    const duringDelete=makeR();
    await w.api.prepareRCache(duringDelete,j);
    await w.api.ensureRPackages(duringDelete,["NCA"],j);
    assert.deepEqual(duringDelete.calls,["temporary:NCA"]);
    pendingDelete.onsuccess();
    await clearing;await tick();
    assert.equal(w.api.state.result,priorResult);
    assert.match(control("r-cache-status").textContent,/Paquetes eliminados/);
    assert.notEqual(control("clear-r-cache").getAttribute("aria-disabled"),"true");
    const afterDelete=makeR();
    await w.api.prepareRCache(afterDelete,j);
    await w.api.ensureRPackages(afterDelete,["NCA"],j);
    assert.deepEqual(afterDelete.calls,["mkdir","mount","read","extract:NCA","write"]);
    w.api.closeR(afterDelete);await tick();
    disk.clear();
    const failing=control("clear-r-cache").onclick();
    await tick();
    pendingDelete.onerror();
    await failing;await tick();
    assert.match(control("r-cache-status").textContent,/No se pudo limpiar/);
    assert.notEqual(control("clear-r-cache").getAttribute("aria-disabled"),"true");
    const unavailable=makeR({badRead:true});
    await w.api.prepareRCache(unavailable,j);
    await w.api.ensureRPackages(unavailable,["NCA"],j);
    assert.ok(unavailable.calls.includes("temporary:NCA"));
    assert.deepEqual(unavailable.paths,[]);
    w.api.closeR(unavailable);await tick();
    const fallback=makeR({badInstall:true});
    await w.api.prepareRCache(fallback,j);
    await w.api.ensureRPackages(fallback,["NCA"],j);
    assert.deepEqual(fallback.calls,["mkdir","mount","read","extract:NCA","temporary:NCA"]);
    assert.match(fallback.paths.at(-1),/setdiff/);
    w.api.closeR(fallback);await tick();
    const quota=makeR({badWrite:true});
    await w.api.prepareRCache(quota,j);
    await w.api.ensureRPackages(quota,["NCA"],j);
    assert.ok(quota.have.has("NCA")); assert.equal(disk.size,0);
    w.api.closeR(quota);await tick();
    const cancelled=makeJob();
    cancelled.controller.abort();
    const unused=makeR();
    await w.api.prepareRCache(unused,cancelled);
    assert.deepEqual(unused.calls,[]);
    Object.defineProperty(w,"indexedDB",{get(){throw Error("SecurityError");},configurable:true});
    const restricted=makeR();
    await w.api.prepareRCache(restricted,j);
    await w.api.ensureRPackages(restricted,["NCA"],j);
    assert.deepEqual(restricted.calls,["temporary:NCA"]);
    console.log("PASS: biblioteca WebR (fría/caliente), dos pestañas, borrado y respaldo temporal");
  }
  {
    const anterior=new JSDOM(fs.readFileSync(__dirname+"/index.html","utf8"), {runScripts:"outside-only",url:"https://majesus.github.io/mediaPLS/"});
    anterior.window.document.getElementById("clear-r-cache").remove();
    anterior.window.eval(fs.readFileSync(__dirname+"/app.js","utf8"));
    assert.equal(typeof anterior.window.document.getElementById("demo").onclick,"function");
    anterior.window.close();
  }
  {
    const notebook=new JSDOM(fs.readFileSync(__dirname+"/index.html","utf8"),{runScripts:"outside-only",url:"https://majesus.github.io/mediaPLS/"});
    const v=notebook.window;
    v.eval(fs.readFileSync(__dirname+"/app.js","utf8")+"\nwindow.p={state,projectSnapshot,decodeProject,encodeProject,openProject,loadDemo,tab};");
    await new Promise(resolve=>setImmediate(resolve));
    await v.p.loadDemo();
    const d=v.document;
    d.getElementById("seed").value="400";
    d.getElementById("mod-reps").value="custom";
    d.getElementById("mod-reps-custom").value="850";
    v.p.tab("nca");
    const plain=v.p.projectSnapshot();
    for(const [count,fields,limit] of [[2,1001,"1.000 columnas"],[250001,1,"250.000 filas"],[2501,1000,"2.500.000 celdas"]]){
      const heads=Array.from({length:fields},(_,i)=>"x"+i);
      const dataset={...plain.data,headers:heads,rows:new Array(count).fill(new Array(fields).fill("1"))};
      const tooLarge={...plain,data:dataset};
      assert.throws(()=>v.p.encodeProject(tooLarge),e=>e.message.includes("No se ha descargado")&&e.message.includes(limit));
      assert.throws(()=>v.p.decodeProject(JSON.stringify(tooLarge)),e=>e.message.includes(limit));
    }
    const normalized=v.p.decodeProject(v.p.encodeProject(plain));
    assert.equal(JSON.stringify(normalized.data),JSON.stringify(plain.data));

    for(const engine of ["python","r"]){
      const p=JSON.parse(JSON.stringify(plain));
      p.analyses.result={engine,contract:{sha256:p.data.hash,n:p.data.rows.length,estimator:"pls"},data:{n:240,excluded:0,sourceRows:Array.from({length:240},(_,i)=>i)},results:{engine:engine==="r"?"SEMinR":"PLS-PM local (Python)",version:"test",paths:[{from:"C1",to:"C2",beta:.61}]}};
      p.analyses.nca={ceiling:"ce_fdh",outcome:"C3",conditions:["C1"],effects:[{condition:"C1",d:.2,p_value:.02}],permutations:199};
      p.analyses.extras.cvpat={options:{folds:5},result:{cvpat:[{construct:"Global",benchmark:"LM",p_one:.02}],lectura:["Prueba"]}};
      p.settings["x-kind"]="cvpat";p.extraSettings={};
      const ready=v.p.decodeProject(JSON.stringify(p));
      v.p.openProject(ready);
      assert.equal(v.p.state.result.engine,engine);
      assert.match(d.getElementById("results").textContent,/Trayectorias/);
      assert.match(d.getElementById("nca-results").textContent,/Respaldada/);
      assert.match(d.getElementById("x-results").textContent,/CVPAT/);
      assert.equal(d.getElementById("nca").hidden,false);
      assert.equal(d.getElementById("mod-reps-custom").value,"850");
      assert.equal(d.getElementById("mod-reps-custom").hidden,false);
      assert.equal(d.getElementById("confirmed").checked,false);
      assert.equal(d.getElementById("job-panel").hidden,true);
      assert.deepEqual(JSON.parse(JSON.stringify(v.p.projectSnapshot().analyses.result)),p.analyses.result);
      assert.throws(()=>v.p.decodeProject(JSON.stringify({...p, version:99})),/versión/);
      assert.throws(()=>v.p.decodeProject(JSON.stringify({...p, model:{...p.model,paths:[...p.model.paths,["C3","C1"]]}})),/ciclo/);
      assert.throws(()=>v.p.decodeProject(JSON.stringify({...p, format:"resultado"})),/archivo de proyecto/);
      assert.equal(v.p.state.result.engine,engine);
    }
    const descriptive=d.getElementById("descriptive");
    assert.ok([...descriptive.querySelectorAll(".prelim-legend")].some(el=>el.textContent.includes("Cumple")&&el.textContent.includes("No cumple")));
    assert.match(descriptive.textContent,/d preliminar ≥ 0,10; examinar en NCA/);
    notebook.window.close();
  }
  // Mejoras de interfaz: etiquetas de magnitud con relleno rojo tenue, explicaciones por tabla e incidencias en Auditoría
  {
    const cs=w.api.state.constructs.map(c=>c.id),[A,B,C]=cs;
    const res={engine:"SEMinR",version:"2.6.0",R:"R",
      paths:[{from:A,to:B,beta:.56,t:6.1},{from:A,to:C,beta:.05,t:.6}],r2:[{construct:B,R2:.32},{construct:C,R2:.18}],
      f2:[{from:A,to:B,f2:.40},{from:A,to:C,f2:.03}],
      HTMT:[{construct:A,[A]:1,[B]:.91,[C]:.6},{construct:B,[A]:.91,[B]:1,[C]:.5},{construct:C,[A]:.6,[B]:.5,[C]:1}]};
    w.api.state.result={contract:{source:"x",n:10,missing:"reject",seed:1,bootstrap:0},engine:"r",data:{n:10,initial:10,excluded:0},results:res};
    w.api.renderResults(res,{n:10,missing:0,initial:10,missingByItem:[]});
    const html=doc.getElementById("results").innerHTML;
    assert.match(html,/class="magnitude-tag">pequeño</);assert.match(html,/class="magnitude-tag">débil</);
    assert.match(html,/class="explain"><p><b>Qué es\.<\/b>/);
    assert.match(w.api.explainBlock("HTMT · reflectivos"),/validez discriminante/);
    const it=w.api.collectIssues();
    assert.equal(it.length>=4,true);
    assert.equal(it[0].worst==="bad"||it[0].worst==="warn",true);
    assert.equal(it.some(x=>x.worst==="mag"),true);
    assert.equal(it.filter(x=>/HTMT/.test(x.table)).length,1);assert.match(it.find(x=>/HTMT/.test(x.table)).metrics,/^HTMT = /);
    w.api.tab("audit");
    assert.match(doc.getElementById("issues-results").innerHTML,/puntos de atención/);
    assert.equal(doc.querySelector("#audit .issues").nextElementSibling.className,"methods");
    w.api.tab("estimate");
  }
  console.log("PASS: data, matrices, DAG, R scripts, result cards and NCA charts");
  {
    /* Auditoría 2026-12-12 · 05: el ejemplo TAM no hereda el código de ausentes de un estudio anterior. */
    doc.getElementById("misscode").value="1";
    await w.api.loadDemo();
    assert.equal(doc.getElementById("misscode").value,"");
    doc.getElementById("missing").value="complete";assert.equal(w.api.prepared().n,240);doc.getElementById("missing").value="reject";
    /* 04: las remuestras personalizadas no se corrigen en silencio. */
    const boot=doc.getElementById("boot"),custom=doc.getElementById("boot-custom");
    boot.value="custom";
    for(const bad of ["","50","100001","250.5"]){custom.value=bad;assert.throws(()=>w.api.repsValue("boot"),/entero entre 100 y 100 000/);assert.equal(w.api.contract().bootstrap,null);}
    custom.value="250";assert.equal(w.api.repsValue("boot"),250);assert.equal(w.api.contract().bootstrap,250);
    boot.value="1000";
    /* 06: la solución FIMIX fijada nunca supera el máximo de segmentos. */
    const kind=doc.getElementById("x-kind");
    if(kind&&[...kind.options].some(o=>o.value==="fimix")){
      kind.value="fimix";w.api.renderExtraControls();
      const mx=doc.getElementById("x-kmax"),k=doc.getElementById("x-k");
      mx.value="4";mx.dispatchEvent(new w.Event("change"));
      assert.deepEqual([...k.options].map(o=>o.value),["","2","3","4"]);
      k.value="4";mx.value="3";mx.dispatchEvent(new w.Event("change"));
      assert.equal(k.value,"");assert.deepEqual([...k.options].map(o=>o.value),["","2","3"]);
    }
  }
  console.log("PASS: ejemplo sin código de ausentes heredado, remuestras validadas y K de FIMIX acotado");
  {
    /* Auditoría posterior al PR #43 · 04: el código de valor perdido no es una categoría de grupo. */
    await w.api.loadDemo();
    const gi=String(w.api.state.headers.indexOf("GRUPO"));
    for(let i=0;i<20;i++)w.api.state.rows[i][+gi]="-99";
    doc.getElementById("misscode").value="-99";
    assert.deepEqual([...w.api.groupLevels(gi)],["A","B"]);
    assert.equal(w.api.state.rows.filter(r=>w.api.groupLevel(r,gi)!==null).length,220);
    doc.getElementById("misscode").value="";
    assert.deepEqual([...w.api.groupLevels(gi)],["-99","A","B"]);
    await w.api.loadDemo();
    /* 05: cambiar remuestras, trayectoria o grupos retira el resultado del estado; interacción y multigrupo son independientes. */
    w.api.state.advanced.mod={configuration:{reps:200},result:{},sourceRows:[]};
    w.api.state.advanced.mga={configuration:{reps:999},result:{micom:[]},sourceRows:[]};
    for(const [id,kind,other] of [["mod-reps","mod","mga"],["mga-a","mga","mod"]]){
      const el=doc.getElementById(id);el.dispatchEvent(new w.Event("change"));
      assert.equal(w.api.state.advanced[kind],undefined,"retirado: "+id);
      assert.ok(w.api.state.advanced[other],"intacto: "+other);
      w.api.state.advanced[kind]={configuration:{},result:{micom:[]},sourceRows:[]};
    }
    w.api.state.advanced={};
    /* 06: un registro con campos vacíos no desaparece; la fila original se conserva. */
    const pc=w.api.parseCSV("a,b\n1,2\n,\n3,4\n");
    assert.equal(pc.rows.length,3);assert.deepEqual([...pc.rows[1]],["",""]);
    assert.equal(w.api.parseCSV("a,b\n1,2\n\n3,4\n").rows.length,2);
    assert.deepEqual([...w.api.parseCSV('a,b\n1,"x\ny"\n,\n3,4').rows[0]],["1","x\ny"]);
    /* 07: las opciones de cada análisis se recuerdan al cambiar de análisis. */
    const kind=doc.getElementById("x-kind");
    kind.value="predict";kind.onchange();
    doc.getElementById("x-folds").value="5";
    kind.value="cvpat";kind.onchange();
    kind.value="predict";kind.onchange();
    assert.equal(doc.getElementById("x-folds").value,"5");
    /* 08: la confirmación de MICOM se anula al cambiar de categorías. */
    kind.value="micom";kind.onchange();
    const gv=doc.getElementById("x-gvar");gv.value=gi;gv.onchange();
    const conf=doc.getElementById("x-confirm");conf.checked=true;
    const ga=doc.getElementById("x-ga");ga.value="B";ga.dispatchEvent(new w.Event("change",{bubbles:true}));
    assert.equal(conf.checked,false);assert.match(conf.closest("label").textContent,/«B»/);
    /* 09: el catálogo se recorre con flechas y tiene un único punto de entrada con Tab. */
    kind.value="predict";kind.onchange();
    const items=[...doc.querySelectorAll("#x-catalog .xk")];
    assert.equal(items.filter(b=>b.tabIndex===0).length,1);
    const cur=items.find(b=>b.tabIndex===0);
    cur.dispatchEvent(new w.KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}));
    assert.equal(kind.value,items[(items.indexOf(cur)+1)%items.length].dataset.kind);
    cur.dispatchEvent(new w.KeyboardEvent("keydown",{key:"Home",bubbles:true}));
    assert.equal(kind.value,items[0].dataset.kind);
  }
  console.log("PASS: grupos sin código perdido, resultados avanzados retirados, filas originales, opciones recordadas, confirmación MICOM y catálogo con flechas");
  {
    const doc=w.document;
    /* Estimación: primero qué hace el algoritmo, después cómo elegir la técnica; el programa de cálculo va junto a la técnica. */
    const heads=[...doc.querySelectorAll("#estimate .tech-keys h4")].map(h=>h.textContent);
    assert.deepEqual(heads,["Qué hace el algoritmo PLS-SEM","Claves para decidir la técnica"]);
    assert.equal(doc.getElementById("estimator").closest(".ctl").nextElementSibling.querySelector("select").id,"engine");
    assert.equal(doc.querySelector(".adv-engine"),null);
    await w.api.loadDemo();
    const note=doc.getElementById("engine-note").textContent;
    assert.match(note,/daría las mismas estimaciones/);assert.match(note,/también en el móvil/);
    /* Las frases de resumen nombran los elementos evaluados. */
    const one=w.api.flagSummary("Trayectorias",[{from:"C1",to:"C2",p:.01}],["from","to","p"]);
    assert.match(one[0].text,/^Cumple el criterio «p < 0,05»: .+ → .+\.$/);
    const mix=w.api.flagSummary("Trayectorias",[{from:"C1",to:"C2",p:.01},{from:"C1",to:"C3",p:.2}],["from","to","p"]);
    assert.match(mix[0].text,/^1 de 2 valores cumplen el criterio «p < 0,05»\. No cumple: .+ → .+\.$/);
    /* MICOM paso 2 es un gráfico de puntos, no una tabla dibujada. */
    const svg=w.api.svgMicom({micom:[{construct:"C1",c_corr:.999,c_q05:.998,paso2:true}]});
    assert.match(svg,/<circle/);assert.doesNotMatch(svg,/>Percentil 5<\/text>/);
    /* Confirmaciones previas visibles; sin leyenda duplicada en Linealidad. */
    assert.ok(doc.getElementById("confirmed").closest("label").classList.contains("gate"));
    assert.doesNotMatch(fs.readFileSync(__dirname+"/app.js","utf8").match(/rows,"Linealidad"[^)]*\)/)[0],/^rows,"Linealidad"\)$/);
  }
  console.log("PASS: orden de Estimación, programa de cálculo, resúmenes con nombres, MICOM como gráfico y confirmación visible");
})().catch(e=>{console.error(e);process.exitCode=1;});

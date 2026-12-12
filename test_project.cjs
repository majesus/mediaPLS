// Ida y vuelta de proyectos .mediapls.json con cálculos reales.
// Requisitos: npm install --no-save jsdom; python3 con numpy, pandas y pyyaml.
// El motor local Python (assets/py/bridge.py) se ejecuta de forma nativa en lugar de Pyodide; la interacción y el
// multigrupo (SEMinR en WebR) se sustituyen por resultados con la estructura exacta que devuelve assets/advanced.R.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");

const PY = `import sys
sys.path.insert(0, ${JSON.stringify(path.join(__dirname, "assets", "py"))})
from bridge import dispatch
sys.stdout.write(dispatch(sys.stdin.read()))`;
const EXPOSE = "\nwindow.p={state,projectSnapshot,decodeProject,encodeProject,openProject,loadDemo,tab,buildReport,registryCsv,methodTrace,methodsDocument,renderAdvancedExecution,reportState};";

function session() {
  const dom = new JSDOM(fs.readFileSync(__dirname + "/index.html", "utf8"),
    { runScripts: "outside-only", pretendToBeVisual: true, url: "https://majesus.github.io/mediaPLS/" });
  const w = dom.window;
  const downloads = [];
  // Worker del motor local: mismas entradas y salidas que python-worker.js, con CPython nativo.
  w.Worker = class {
    constructor() { this.listeners = { message: new Set(), error: new Set() }; }
    addEventListener(type, fn) { this.listeners[type]?.add(fn); }
    removeEventListener(type, fn) { this.listeners[type]?.delete(fn); }
    terminate() {}
    postMessage({ id, payload }) {
      setImmediate(() => {
        const run = spawnSync("python3", ["-c", PY], { input: JSON.stringify(payload), encoding: "utf8", maxBuffer: 1 << 30 });
        const data = run.status === 0 ? { id, result: JSON.parse(run.stdout) } : { id, error: run.stderr.trim().split("\n").at(-1) };
        for (const fn of this.listeners.message) fn({ data });
      });
    }
  };
  w.URL.createObjectURL = blob => { downloads.push(blob); return "blob:mediapls/" + downloads.length; };
  w.URL.revokeObjectURL = () => {};
  const names = [];
  w.HTMLAnchorElement.prototype.click = function () { names.push(this.download); };
  w.confirmAnswer = true;
  w.confirm = () => w.confirmAnswer;
  w.eval(fs.readFileSync(__dirname + "/app.js", "utf8") + EXPOSE);
  const d = w.document;
  const $ = id => d.getElementById(id);
  const failed = () => $("status").classList.contains("err") ? $("status").textContent : "";
  const set = (id, value) => { $(id).value = String(value); };
  return { w, d, $, downloads, names, failed, set, close: () => w.close() };
}
const text = el => el.textContent.replace(/\s+/g, " ").trim();
// El estado visible que debe reaparecer idéntico al abrir el proyecto.
function visible(s) {
  const { $, w } = s, out = {};
  for (const id of ["results", "nca-results", "mod-results", "mga-results", "preview-note", "descriptive"]) out[id] = text($(id));
  // Por diseño, el script y los datos de cada ejecución avanzada no se guardan (se avisa en el propio bloque).
  for (const id of ["mod-results", "mga-results"]) out[id] = out[id].replace(/Script RDatos del análisis$/, "");
  for (const kind of Object.keys(w.p.state.extras)) {
    set_kind(s, kind);
    out["x:" + kind] = text($("x-results")).replace(/^Último resultado disponible de este análisis\. Las opciones del formulario no recalculan ese resultado\. ?/, "");
  }
  out.methods = w.p.methodsDocument(w.p.methodTrace());
  out.report = w.p.state.result ? w.p.buildReport() : "";
  out.quarto = w.p.state.result ? w.p.buildReport({ quarto: true }) : "";
  out.registry = w.p.registryCsv({ pls: w.p.state.result?.results, nca: w.p.state.nca, extras: w.p.state.extras, advanced: w.p.state.advanced });
  // Las claves internas numeran las figuras por orden de dibujo; se comparan sin ese número.
  out.figures = [...new Set(Object.keys(w.p.state.figs).map(k => k.replace(/^fig\d+-/, "")))].sort();
  out.downloadsEnabled = ["export", "registry", "report", "report-qmd"].map(id => $(id).disabled);
  return out;
}
function set_kind(s, kind) { s.$("x-kind").value = kind; s.$("x-kind").onchange(); }
async function save(s) {
  const before = s.downloads.length;
  await s.$("save-project-global").onclick();
  assert.equal(s.failed(), "", "guardar no debe fallar");
  assert.equal(s.downloads.length, before + 1, "debe iniciarse una descarga");
  assert.match(s.names.at(-1), /^TAM-sintético\.mediapls\.json$/);
  return await s.downloads.at(-1).text();
}
async function open(s, content, name = "proyecto.mediapls.json") {
  const file = new s.w.File([content], name, { type: "application/json" });
  await s.$("open-project").onchange({ target: { files: [file], value: "" } });
}
const strip = doc => { const { savedAt, ...rest } = JSON.parse(doc); return rest; };

(async () => {
  /* 1 · Sesión con cálculos reales: estimación, NCA, nueve análisis adicionales y avanzados. */
  const a = session(), { $, w, set } = a;
  await new Promise(r => setImmediate(r));
  await w.p.loadDemo();
  set("engine", "python"); set("boot", "200"); set("seed", "731");
  await $("run").onclick();
  assert.equal(a.failed(), "", "estimación");
  assert.equal(w.p.state.result.engine, "python");
  const originalEngine = w.p.methodTrace().find(row=>row.id==="pls");
  assert.match(originalEngine.software,/motor PLS-PM.*Python \d+.*NumPy \d+/);
  set("engine", "r"); // Cambiar el selector no reescribe lo que realmente se ejecutó.
  assert.deepEqual(w.p.methodTrace().find(row=>row.id==="pls"), originalEngine);
  set("engine", "python");
  w.p.tab("nca");
  $("conditions").querySelectorAll("input").forEach(e => { e.checked = true; });
  set("ceiling", "ce_fdh"); set("perms", "199"); $("confirmed").checked = true;
  await $("run-nca").onclick();
  assert.equal(a.failed(), "", "NCA");
  assert.ok(w.p.state.nca?.effects?.length >= 2);
  assert.match(w.p.methodTrace().find(row=>row.id==="nca").software,/mediaPLS.*implementación NCA/);
  assert.ok(!w.p.methodTrace().find(row=>row.id==="nca").references.includes("ncaPkg"));
  w.p.tab("advanced");
  const fast = {
    ipma: {}, predict: { "x-folds": 5, "x-rep": 1 }, cvpat: { "x-folds": 5 }, indirect: { "x-reps": 200 },
    fimix: { "x-kmax": 3, "x-starts": 5 }, bipma: { "x-perms": 200 }, ncarob: { "x-perms": 200 },
    power: { "x-sizes": "30,50,100", "x-effects": "0.3", "x-prep": 100 }, micom: { "x-perms": 100 }
  };
  for (const [kind, options] of Object.entries(fast)) {
    set_kind(a, kind);
    for (const [id, value] of Object.entries(options)) set(id, value);
    if (kind === "ncarob") $("x-rcomplete").checked = false;
    if (kind === "micom") {
      set("x-gvar", w.p.state.headers.indexOf("GRUPO")); $("x-gvar").onchange?.();
      const levels = [...$("x-ga").options].map(o => o.value).filter(Boolean);
      set("x-ga", levels[0]); set("x-gb", levels[1]); $("x-confirm").checked = true;
    }
    await $("run-x").onclick();
    assert.equal(a.failed(), "", "análisis adicional " + kind);
    assert.ok(w.p.state.extras[kind], "resultado de " + kind);
  }
  // Resultado de WebR (jsonlite, na="null"): mismo esquema que assets/advanced.R, con un NA en el IC.
  const lines = [-1, 0, 1].flatMap(m => [-1, 0, 1].map(x => ({ moderator: m, x, y: x * (0.4 + 0.1 * m) })));
  const advanced = {
    mod: { model: {}, sourceRows: [0, 1, 2], configuration: { predictor: "C1", moderator: "C2", outcome: "C3", reps: 200, seed: 731, estimator: "pls" },
      result: { version: "2.4.2", term: "C1*C2", n: 240, reps: 200, usable: 198, seed: 731, beta: 0.0731234567891, ci: [-0.0123456789012, null],
        slopes: [{ moderator: -1, slope: 0.3, lower: 0.1, upper: 0.5 }, { moderator: 0, slope: 0.4, lower: 0.2, upper: 0.6 }, { moderator: 1, slope: 0.5, lower: 0.3, upper: 0.7 }],
        lines, estimator: "pls", admissible: true, warnings: [], bootstrap_method: "bootstrap_model de SEMinR",
        bootstrap: [{ path: "C1 -> C3", beta: 0.21, lower: 0.05, upper: 0.37 }] } },
    mga: { model: {}, sourceRows: [3, 4], configuration: { column: "GRUPO", groupA: "A", groupB: "B", excludedOther: 0, excludedIncomplete: 0, reps: 199, seed: 731, estimator: "pls" },
      result: { version: "2.4.2", reps: 199, seed: 731, n_a: 118, n_b: 122, estimator: "pls", configural: true, compositional: true, full: false, valid: 199,
        micom: [{ construct: "C1", correlation: 0.9991, p_compositional: 0.41, mean_diff: 0.05, p_mean: 0.62, var_diff: -0.08, p_variance: 0.03 }],
        observed_admissible: { a: true, b: true }, observed_warnings: [], mga_valid: 199,
        mga: [{ path: "C2 ~ C1", beta_a: 0.61, beta_b: 0.55, delta: 0.06, p_holm: 0.48 }] } }
  };
  for (const kind of ["mod", "mga"]) {
    w.p.state.advanced[kind] = JSON.parse(JSON.stringify(advanced[kind]));
    w.p.renderAdvancedExecution(kind, w.p.state.advanced[kind], { code: "", data: "" });
  }
  w.p.reportState();
  // Ajustes que no son los predeterminados, para comprobar que se restauran.
  set("mod-reps", "custom"); set("mod-reps-custom", "850"); set("necessity", "degree");
  set("nq1", "Hipótesis teórica de prueba"); set_kind(a, "micom");
  w.p.tab("nca");
  const kinds = Object.keys(w.p.state.extras).sort();
  assert.deepEqual(kinds, Object.keys(fast).sort());

  const first = await save(a);
  const original = visible(a);
  const saved = JSON.parse(first);
  assert.equal(saved.format, "mediaPLS.project");
  assert.equal(saved.stage, "nca");
  assert.equal(saved.data.rows.length, 240);
  assert.ok(!/<svg|<script/i.test(first), "el proyecto no debe contener SVG ni código ejecutable");

  /* 2 · El archivo descargado se abre en una sesión nueva y reproduce todo sin recalcular. */
  const b = session();
  await new Promise(r => setImmediate(r));
  await b.w.p.loadDemo();
  b.set("seed", "1");
  await open(b, first);
  assert.equal(b.failed(), "", "abrir");
  assert.match(b.$("project-status").textContent, /Proyecto abierto: TAM sintético\.csv\. Los resultados guardados no se han recalculado\./);
  assert.equal(b.$("nca").hidden, false, "vuelve a la etapa guardada");
  assert.equal(b.$("seed").value, "731");
  assert.equal(b.$("mod-reps-custom").value, "850");
  assert.equal(b.$("mod-reps-custom").hidden, false);
  assert.equal(b.$("necessity").value, "degree");
  assert.equal(b.$("nq1").value, "Hipótesis teórica de prueba");
  assert.equal(b.$("confirmed").checked, false, "las confirmaciones no se heredan");
  assert.deepEqual(JSON.parse(JSON.stringify(b.w.p.state.result)), saved.analyses.result);
  assert.deepEqual(JSON.parse(JSON.stringify(b.w.p.state.nca)), saved.analyses.nca);
  assert.deepEqual(JSON.parse(JSON.stringify(b.w.p.state.extras)), saved.analyses.extras);
  assert.deepEqual(JSON.parse(JSON.stringify(b.w.p.state.advanced)), saved.analyses.advanced);
  assert.equal(b.w.p.state.advanced.mod.result.ci[1], null, "el NA de R sigue siendo NA");
  assert.equal(b.w.p.state.advanced.mod.result.beta, 0.0731234567891, "sin redondeo");
  const restored = visible(b);
  for (const key of Object.keys(original)) assert.deepEqual(restored[key], original[key], "difiere al reabrir: " + key);
  b.w.p.tab("nca");
  const second = await save(b);
  assert.deepEqual(strip(second), strip(first), "guardar de nuevo produce el mismo proyecto");
  console.log("PASS: ida y vuelta con estimación, NCA, " + kinds.length + " análisis adicionales, interacción y multigrupo; vistas, informe y registro idénticos");

  /* 3 · El proyecto reabierto admite nuevos cálculos con los mismos datos. */
  b.$("confirmed").checked = true;
  await b.$("run-nca").onclick();
  assert.equal(b.failed(), "", "recalcular NCA tras abrir");
  assert.deepEqual(b.w.p.state.nca.effects, saved.analyses.nca.effects, "el NCA recalculado coincide con el guardado");
  b.set("engine", "python");
  await b.$("run").onclick();
  assert.equal(b.failed(), "");
  assert.deepEqual(b.w.p.state.result.results.paths, saved.analyses.result.results.paths, "la estimación recalculada coincide");
  console.log("PASS: los resultados recalculados tras abrir coinciden con los guardados");

  /* 3b · Auditoría 2026-12-12 (hallazgo 03): datos o modelo cambiados sin actualizar la huella. */
  assert.equal(saved.integrity.algorithm, "SHA-256");
  for (const [what, edit] of [
    ["datos", doc => { doc.data.rows[0] = ["99", ...doc.data.rows[0].slice(1)]; }],
    ["trayectoria", doc => { doc.model.paths = doc.model.paths.slice(1); }],
    ["bootstrap", doc => { doc.settings.boot = doc.settings.boot === "0" ? "200" : "0"; }],
  ]) {
    const e = session();
    await new Promise(r => setImmediate(r));
    const doc = JSON.parse(first); edit(doc);
    await open(e, JSON.stringify(doc));
    assert.match(e.failed(), /no coinciden con la huella/, "huella: " + what);
    assert.equal(e.w.p.state.result, null, "resultado retirado: " + what);
    assert.equal(e.w.p.state.nca, null);
    assert.equal(Object.keys(e.w.p.state.extras).length, 0);
    assert.equal(e.$("export").disabled, true);
    if (what === "datos") assert.equal(e.w.p.state.hash, "", "la huella del CSV original ya no describe los datos");
    e.close();
  }
  console.log("PASS: datos, modelo o ajustes cambiados sin huella vigente retiran los resultados guardados");

  /* 4 · Proyecto sin análisis y modelo vacío. */
  const c = session();
  await new Promise(r => setImmediate(r));
  await c.w.p.loadDemo();
  const bare = await save(c);
  assert.equal(JSON.parse(bare).analyses.result, null);
  const empty = JSON.parse(bare);
  empty.model = { constructs: [], paths: [], serial: 0 };
  empty.settings.outcome = ""; empty.conditions = [];
  await open(c, JSON.stringify(empty));
  assert.equal(c.failed(), "", "modelo vacío");
  assert.equal(c.w.p.state.constructs.length, 0);
  assert.equal(c.w.p.state.result, null);
  assert.equal(c.$("export").disabled, true);
  assert.deepEqual(strip(await save(c)).model, empty.model);
  await open(c, bare);
  assert.equal(c.w.p.state.constructs.length, 3);
  console.log("PASS: proyecto sin resultados y proyecto con modelo vacío");

  /* 4b · Código de valor perdido y marca BOM: el tratamiento de los datos se conserva. */
  const coded = JSON.parse(bare);
  coded.data.rows = coded.data.rows.map((r, i) => i % 40 === 0 ? ["-99", ...r.slice(1)] : r);
  coded.settings.misscode = "-99"; coded.settings.missing = "complete";
  await open(c, "\uFEFF" + JSON.stringify(coded));
  assert.equal(c.failed(), "", "abrir con BOM");
  assert.equal(c.$("misscode").value, "-99");
  const codedView = visible(c);
  const d2 = session();
  await new Promise(r => setImmediate(r));
  await d2.w.p.loadDemo();
  await open(d2, await save(c));
  assert.equal(d2.$("missing").value, "complete");
  for (const key of ["preview-note", "descriptive"]) assert.deepEqual(visible(d2)[key], codedView[key], "valor perdido: " + key);
  assert.match(codedView["preview-note"] + codedView.descriptive, /-99|ausente|perdid/i);
  d2.close();
  console.log("PASS: código de valor perdido y BOM");

  /* 4c · Las opciones recordadas de cada análisis adicional viajan con el proyecto. */
  {
    const k = c.$("x-kind");
    k.value = "predict"; k.onchange(); c.$("x-folds").value = "5";
    k.value = "cvpat"; k.onchange();
    const withMem = await save(c);
    assert.equal(JSON.parse(withMem).extraMemory.predict["x-folds"], "5");
    const d3 = session();
    await new Promise(r => setImmediate(r));
    await open(d3, withMem);
    assert.equal(d3.failed(), "", "abrir con memoria de opciones");
    const k3 = d3.$("x-kind"); k3.value = "predict"; k3.onchange();
    assert.equal(d3.$("x-folds").value, "5");
    d3.close();
  }
  console.log("PASS: las opciones de cada análisis adicional se conservan al guardar y abrir");

  /* 5 · Archivos inválidos: aviso claro y la sesión actual intacta. */
  const keep = JSON.stringify(c.w.p.projectSnapshot().data);
  const invalid = [
    ["", /JSON incompleto o no válido/],
    ["{\"format\":", /JSON incompleto o no válido/],
    ["{}", /archivo de proyecto/],
    ["[]", /archivo de proyecto/],
    [JSON.stringify({ results: [] }), /archivo de proyecto/],
    [JSON.stringify({ ...JSON.parse(bare), version: 2 }), /versión/],
    [JSON.stringify({ ...JSON.parse(bare), data: { ...JSON.parse(bare).data, rows: [] } }), /matriz de datos/],
    [JSON.stringify({ ...JSON.parse(bare), stage: "otra" }), /ajustes/],
    [bare.replace('"version":1', '"version":1,"__proto__":{"x":1}'), /JSON incompleto o no válido/],
    [JSON.stringify({ ...saved, analyses: { ...saved.analyses, result: { ...saved.analyses.result, contract: { ...saved.analyses.result.contract, sha256: "otro" } } } }), /no corresponde a los datos/],
    [JSON.stringify({ ...saved, analyses: { ...saved.analyses, result: null } }), /NCA guardado no es válido/]
  ];
  for (const [content, message] of invalid) {
    c.$("alert-dialog").removeAttribute("open");
    await open(c, content, "malo.json");
    assert.match(c.$("status").textContent, message, "mensaje para " + content.slice(0, 40));
    assert.match(c.$("status").textContent, /se conserva|No se ha reemplazado/);
    assert.equal(c.$("alert-dialog").hasAttribute("open"), true, "se muestra el aviso");
    assert.equal(JSON.stringify(c.w.p.projectSnapshot().data), keep, "la sesión no cambia");
  }
  // Cancelar la confirmación tampoco cambia nada.
  c.w.confirmAnswer = false;
  await open(c, first);
  assert.equal(c.w.p.state.result, null);
  c.w.confirmAnswer = true;
  // Sin datos no se puede guardar.
  c.w.p.state.rows = [];
  await c.$("save-project-global").onclick();
  assert.match(c.$("status").textContent, /Cargue datos antes de guardar/);
  console.log("PASS: archivos vacíos, truncados, ajenos, manipulados o incoherentes se rechazan sin tocar la sesión");

  /* 6 · El botón vive en el menú superior, fuera de las etapas, y la sección 01 conserva solo «Abrir proyecto». */
  const nav = a.d.querySelector("nav.tabs");
  assert.equal(a.$("save-project-global").parentElement, nav);
  assert.equal(a.$("save-project-global").hasAttribute("data-tab"), false);
  assert.equal(a.$("save-project"), null);
  assert.ok(a.$("data").contains(a.$("open-project")));
  for (const stage of ["data", "model", "estimate", "nca", "advanced", "audit"]) {
    a.w.p.tab(stage);
    assert.equal(a.$("save-project-global").hidden, false);
    assert.equal(a.$("save-project-global").classList.contains("on"), false);
  }
  console.log("PASS: «Guardar proyecto» accesible desde las seis etapas");
  for (const s of [a, b, c]) s.close();
})().catch(e => { console.error(e); process.exitCode = 1; });

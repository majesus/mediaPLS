// Browser-only adapter for the supplied versioned Python engines.
let py;
async function initialize(){
  if(py)return py;
  const indexURL="https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";
  importScripts(indexURL+"pyodide.js");
  const instance=await loadPyodide({indexURL});
  await instance.loadPackage(["numpy","pandas","pyyaml"]);
  for(const name of ["plspm_fallback.py","nca_fallback.py","extras.py","bridge.py"]){
    const r=await fetch(new URL("assets/py/"+name+"?v=9",self.location.href));
    if(!r.ok)throw Error("No se pudo cargar "+name);
    instance.FS.writeFile(name,await r.text());
  }
  await instance.runPythonAsync("import sys\nsys.path.insert(0, '.')\nfrom bridge import dispatch");
  py=instance;
  return py;
}
self.onmessage=async e=>{
  try{
    const p=await initialize();
    p.globals.set("payload_json",JSON.stringify(e.data.payload));
    p.globals.set("report_progress",phase=>self.postMessage({id:e.data.id,phase}));
    const raw=await p.runPythonAsync("dispatch(payload_json, report_progress)");
    const result=JSON.parse(raw);
    if(result.runtime)result.runtime.pyodide=p.version;
    self.postMessage({id:e.data.id,result});
  }catch(err){
    self.postMessage({id:e.data.id,error:String(err.message||err)});
  }finally{
    py?.globals.delete("report_progress");
  }
};

// mediaPLS: UI and reproducible R orchestration. No numerical SEM reimplementation.
const $=id=>document.getElementById(id);
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const state={headers:[],rows:[],name:"",constructs:[],paths:[],result:null,nca:null,hash:"",serial:0};
let runtime, busy=false;
function status(s,error=false){$("status").textContent=s;$("status").classList.toggle("err",error);for(const n of ["estimate","nca"]){const local=$(n+"-status");if(local&&!$(n).hidden){local.textContent=s;local.hidden=!s;local.classList.toggle("err",error);}}for(const n of ["measure","structure"]){const el=$(n+"-error");el.hidden=!(error&&$(n+"-dialog").open);el.textContent=error?s:"";}}
function openEditor(name){const d=$(name+"-dialog");if(d.open)return;if(name!=="graph")status("");if(typeof d.showModal==="function")d.showModal();else d.setAttribute("open","");}
function closeEditor(name){const d=$(name+"-dialog");if(typeof d.close==="function")d.close();else d.removeAttribute("open");}
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>closeEditor(b.dataset.close));
$("open-measure").onclick=()=>{tab("model","measure");openEditor("measure");};$("open-structure").onclick=()=>{tab("model","structure");openEditor("structure");};$("graph-full").onclick=()=>openEditor("graph");
for(const n of ["measure","structure","graph"]){const d=$(n+"-dialog");d.addEventListener("click",e=>{if(e.target===d)closeEditor(n);});}
function tab(id,editor){document.querySelectorAll(".page").forEach(e=>e.hidden=e.id!==id);document.querySelectorAll("[data-tab]").forEach(b=>{const on=b.dataset.tab===id&&(id!=="model"||b.dataset.editor===(editor||"measure"));b.classList.toggle("on",on);b.setAttribute("aria-current",on?"page":"false");});}
document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{tab(b.dataset.tab,b.dataset.editor);if(b.dataset.editor)openEditor(b.dataset.editor);});
function invalidate(){state.result=null;state.nca=null;$("results").innerHTML="";$("nca-results").innerHTML="";$("export").disabled=true;$("confirmed").checked=false;audit();}
function guard(fn){return async (...args)=>{if(busy)return;try{await fn(...args);}catch(e){status(e.message||String(e),true);}};}
function parseCSV(input,sep=","){let rows=[],row=[],field="",quoted=false;const s=input.replace(/^\uFEFF/,"");for(let i=0;i<s.length;i++){let c=s[i];if(c==='"'){if(quoted&&s[i+1]==='"'){field+='"';i++;}else if(quoted||field==="")quoted=!quoted;else throw Error("Comillas CSV mal delimitadas.");}else if(!quoted&&c===sep){row.push(field);field="";}else if(!quoted&&(c==="\n"||c==="\r")){if(c==="\r"&&s[i+1]==="\n")i++;row.push(field);if(row.some(v=>v!==""))rows.push(row);row=[];field="";}else field+=c;}if(quoted)throw Error("CSV: comillas sin cerrar.");row.push(field);if(row.some(v=>v!==""))rows.push(row);if(rows.length<2)throw Error("El archivo debe tener una cabecera y datos.");const headers=rows.shift().map(x=>x.trim());if(headers.some(x=>!x)||new Set(headers).size!==headers.length)throw Error("Cabeceras vacías o duplicadas.");if(rows.some(r=>r.length!==headers.length))throw Error("Filas con distinto número de campos: revise el separador.");return {headers,rows};}
function numeric(v){let s=String(v).trim();if(!s||/^(NA|NaN|NULL)$/i.test(s))return null;if($("decimal").value===",")s=s.replace(",",".");if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)||!Number.isFinite(Number(s)))return NaN;return Number(s);}
const csvCell=v=>'"'+String(v??"").replaceAll('"','""')+'"';
function csv(headers,rows){return [headers,...rows].map(r=>r.map(csvCell).join(",")).join("\n");}
function download(name,content,type="text/plain"){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function table(headers,rows){return '<div class="datawrap tablewrap"><table class="res"><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';}
async function load(text,name,sep){Object.assign(state,parseCSV(text,sep),{name,constructs:[],paths:[],serial:0});state.hash=globalThis.crypto?.subtle?Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text)))).map(x=>x.toString(16).padStart(2,"0")).join(""):"No disponible";invalidate();render();status(name+" · "+state.rows.length+" filas · "+state.headers.length+" columnas");}
$("file").onchange=guard(async e=>{const f=e.target.files[0];if(f)await load(await f.text(),f.name,$("sep").value);});
$("decimal").onchange=()=>{invalidate();render();};
function addConstruct(name,type,items=[],why=""){const n=name.trim();if(!n||state.constructs.some(c=>c.name===n))throw Error("Introduzca un nombre único.");state.constructs.push({id:"C"+(++state.serial),name:n,type,items,why});}
$("add-construct").onclick=guard(()=>{addConstruct($("construct-name").value,"R");$("construct-name").value="";invalidate();render();});
function demo(){let k=731;const u=()=>((k=(Math.imul(k,1664525)+1013904223)>>>0)/4294967296);const z=()=>Math.sqrt(-2*Math.log(Math.max(u(),1e-12)))*Math.cos(2*Math.PI*u());let rows=[];for(let i=0;i<240;i++){const f=z(),v=.6*f+.8*z(),y=.45*v+.3*f+.8*z();rows.push([f,v,y].flatMap(x=>[1,2,3].map(()=>Math.max(1,Math.min(7,Math.round(4+x+.65*z()))))));}return csv(["FAC1","FAC2","FAC3","UTI1","UTI2","UTI3","INT1","INT2","INT3"],rows);}
$("demo").onclick=guard(async()=>{$("decimal").value=".";$("sep").value=",";await load(demo(),"TAM sintético.csv",",");addConstruct("Facilidad","R",[0,1,2],"Manifestaciones de facilidad percibida.");addConstruct("Utilidad","R",[3,4,5],"Manifestaciones de utilidad percibida.");addConstruct("Intención","R",[6,7,8],"Manifestaciones de intención de uso.");state.paths=[["C1","C2"],["C1","C3"],["C2","C3"]];$("missing").value="reject";invalidate();render();tab("model");});
function render(){const c=state.constructs;const eligible=state.headers.map((h,i)=>state.rows.some(r=>numeric(r[i])!==null)&&state.rows.every(r=>!Number.isNaN(numeric(r[i]))));$("data-summary").innerHTML=state.headers.length?'<div class="dsinfo"><b>'+esc(state.name)+'</b> · '+state.rows.length+' casos · '+state.headers.length+' variables<br><small>Variables numéricas candidatas: '+eligible.filter(Boolean).length+'. La elegibilidad numérica no garantiza validez como indicador.</small></div>':"";$("preview").innerHTML=state.headers.length?'<details><summary>Vista de los datos (10 casos)</summary>'+table(state.headers,state.rows.slice(0,10))+'</details>':"";
 renderMeasureMatrix(c,eligible);
 const old=$("outcome").value;$("outcome").innerHTML=c.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join("");if(c.some(x=>x.id===old))$("outcome").value=old;
 renderPathMatrix();graph();conditions();audit();
 $("measure-count").textContent=c.length+" constructos · "+c.reduce((n,x)=>n+x.items.length,0)+" indicadores asignados";
 $("structure-count").textContent=state.paths.length+" trayectorias especificadas";}
function renderMeasureMatrix(c,eligible){
 const grid=$("grid");
 grid.innerHTML=c.length?table(["Indicador",...c.map(x=>x.name)],state.headers.map((h,i)=>[h,...c.map(()=>eligible[i]?"":"—")])):'<p class="hint">Añada un constructo y cargue los datos.</p>';
 if(!c.length)return;
 grid.querySelectorAll("thead th").forEach((th,j)=>{if(!j)return;const x=c[j-1];const btn=document.createElement("button");btn.type="button";btn.className="matrix-delete";btn.textContent="×";btn.title="Eliminar "+x.name;btn.setAttribute("aria-label",btn.title);btn.onclick=()=>{state.constructs=state.constructs.filter(y=>y!==x);state.paths=state.paths.filter(p=>!p.includes(x.id));invalidate();render();};th.appendChild(btn);});
 grid.querySelectorAll("tbody tr").forEach((tr,i)=>c.forEach((x,j)=>{
  if(!eligible[i])return;
  const cell=tr.cells[j+1],wrap=document.createElement("div");wrap.className="matrix-ticks";
  for(const mode of ["R","F"]){
   const lab=document.createElement("label");lab.className="matrix-tick mode-"+mode.toLowerCase();lab.title=mode==="R"?"Reflectivo":"Formativo";
   const b=document.createElement("input");b.type="checkbox";b.checked=x.items.includes(i)&&x.type===mode;b.disabled=c.some(y=>y!==x&&y.items.includes(i));b.setAttribute("aria-label",state.headers[i]+" → "+x.name+" · "+mode);
   const v=document.createElement("span");v.textContent=mode;lab.append(b,v);wrap.append(lab);
   b.onchange=()=>{if(busy)return;const assigned=x.items.includes(i);
    if(!b.checked){if(assigned&&x.type===mode)x.items=x.items.filter(k=>k!==i);}
    else if(assigned){x.type=mode;}
    else if(x.items.length&&x.type!==mode){b.checked=false;status("El constructo "+x.name+" ya es "+x.type+". Cambie el modo pulsando el otro tick en una celda asignada.",true);return;}
    else{x.type=mode;x.items.push(i);}
    invalidate();render();status("Medida actualizada · "+x.name+" ("+x.type+").");
   };
  }cell.replaceChildren(wrap);
 }));
}
const label=id=>state.constructs.find(c=>c.id===id)?.name||id;
function topo(){const done=[];while(done.length<state.constructs.length){const next=state.constructs.find(c=>!done.includes(c.id)&&state.paths.filter(p=>p[1]===c.id).every(p=>done.includes(p[0])));if(!next)throw Error("El modelo contiene un ciclo.");done.push(next.id);}return done;}

function togglePath(from,to,checked){
 const ix=state.paths.findIndex(p=>p[0]===from&&p[1]===to);
 if(checked&&ix===-1){
  if(from===to)throw Error("No se admiten autorrelaciones.");
  state.paths.push([from,to]);try{topo();}catch(e){state.paths.pop();throw e;}
 }else if(!checked&&ix!==-1)state.paths.splice(ix,1);
 invalidate();render();status("Modelo actualizado · "+state.paths.length+" trayectorias.");
}
function renderPathMatrix(){
 const c=state.constructs;
 $("path-grid").innerHTML=c.length>1?table(["Origen ↓ / Destino →",...c.map(x=>x.name)],c.map(x=>[x.name,...c.map(()=> "")])):'<p class="hint">Añada al menos dos constructos para definir relaciones.</p>';
 $("path-grid").querySelectorAll("tbody tr").forEach((tr,i)=>c.forEach((y,j)=>{
   const x=c[i], cell=tr.cells[j+1];if(i===j){cell.textContent="—";return;}
   const b=document.createElement("input");b.type="checkbox";b.checked=state.paths.some(p=>p[0]===x.id&&p[1]===y.id);b.setAttribute("aria-label",x.name+" → "+y.name);
   b.onchange=()=>{if(busy)return;try{togglePath(x.id,y.id,b.checked);}catch(e){b.checked=!b.checked;status(e.message,true);}};cell.replaceChildren(b);
 }));
}
function graph(vertical=window.matchMedia?.("(max-width: 560px)").matches||false){
 const c=state.constructs, targets=["graph","graph-zoom"];
 $("graph-count").textContent=state.paths.length+" relaciones";
 if(!c.length){targets.forEach(id=>$(id).innerHTML='<p class="hint">Añada constructos para visualizar el modelo.</p>');return;}
 const levels={};for(const id of topo())levels[id]=Math.max(0,...state.paths.filter(p=>p[1]===id).map(p=>levels[p[0]]+1));
 const groups=Array.from({length:Math.max(...Object.values(levels))+1},(_,i)=>c.filter(x=>levels[x.id]===i));
 const longPaths=state.paths.map((p,i)=>({p,i})).filter(({p})=>levels[p[1]]-levels[p[0]]>1);
 const NW=vertical?64:154,NH=vertical?154:64,GAP=Math.max(vertical?68:110,longPaths.length*9+40),pitch=NW+GAP,top=40+longPaths.length*26,spread=vertical?174:100;
 const W=Math.max(vertical?180:350,48+NW+(groups.length-1)*pitch),H=top+Math.max(spread,...groups.map(g=>g.length*spread))+28,coords={};
 const point=(x,y)=>vertical?[y,x]:[x,y],xy=(x,y)=>point(x,y).join(" ");
 const horizontal=x=> (vertical?" V ":" H ")+x, perpendicular=y=>(vertical?" H ":" V ")+y;
 const [viewW,viewH]=point(W,H);
 groups.forEach((g,i)=>g.forEach((x,j)=>coords[x.id]=[24+NW/2+i*pitch,top+(j+.5)*(H-top-28)/g.length]));
 const ports=(id,other,side,i)=>{const arr=state.paths.map((p,k)=>({p,k})).filter(({p})=>p[side===0?0:1]===id).sort((a,b)=>coords[a.p[1-side]][1]-coords[b.p[1-side]][1]||a.k-b.k);return (arr.findIndex(x=>x.k===i)-(arr.length-1)/2)*Math.min(11,44/Math.max(1,arr.length-1));};
 for(const target of targets){
  const arrow="arrow-"+target;
  const lines=state.paths.map(([a,b],i)=>{
    const [xa,ya]=coords[a],[xb,yb]=coords[b],x1=xa+NW/2,y1=ya+ports(a,b,0,i),x2=xb-NW/2,y2=yb+ports(b,a,1,i);
    let d,lx,ly;const lane=longPaths.findIndex(x=>x.i===i);
    if(lane>=0){const y=25+lane*26,offset=12+lane*8;d="M "+xy(x1,y1)+horizontal(x1+offset)+perpendicular(y)+horizontal(x2-offset)+perpendicular(y2)+horizontal(x2);lx=(x1+x2)/2;ly=y-5;}
    else{const mid=(x1+x2)/2;d="M "+xy(x1,y1)+" C "+xy(mid,y1)+", "+xy(mid,y2)+", "+xy(x2,y2);lx=mid;ly=(y1+y2)/2-5;}
    [lx,ly]=point(lx,ly);
    return '<g data-edge="'+a+'-'+b+'"><title>'+esc(label(a)+" → "+label(b))+'</title><path d="'+d+'" fill="none" stroke="#C8102E" stroke-width="2" marker-end="url(#'+arrow+')"/></g>';
  }).join("");
  const nodes=c.map(x=>{const [cx,cy]=point(...coords[x.id]),[nw,nh]=point(NW,NH),name=x.name.length>21?x.name.slice(0,20)+"…":x.name;
   return '<g data-node="'+x.id+'"><title>'+esc(x.name)+'</title><rect x="'+(cx-nw/2)+'" y="'+(cy-nh/2)+'" width="'+nw+'" height="'+nh+'" fill="#F5F0E8" stroke="#1A1A1A" stroke-width="1.5"/><text x="'+cx+'" y="'+(cy-3)+'" font-size="13" font-weight="800" text-anchor="middle">'+esc(name)+'</text><text x="'+cx+'" y="'+(cy+17)+'" font-size="11" fill="#3F4A5A" text-anchor="middle">'+x.type+' · '+x.items.length+' ítems</text></g>';
  }).join("");
  $(target).innerHTML='<svg class="graph" role="img" aria-label="Modelo estructural con '+state.paths.length+' trayectorias" width="'+viewW+'" height="'+viewH+'" viewBox="0 0 '+viewW+' '+viewH+'"><defs><marker id="'+arrow+'" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L7 4L0 8Z" fill="#C8102E"/></marker></defs>'+lines+nodes+'</svg>';
 }
}
window.matchMedia?.("(max-width: 560px)").addEventListener?.("change",()=>graph());
function conditions(){const old=[...$("conditions").querySelectorAll("input:checked")].map(e=>e.value);$("conditions").innerHTML=state.constructs.filter(c=>c.id!==$("outcome").value).map(c=>'<label class="chk"><input type="checkbox" value="'+c.id+'" '+(old.includes(c.id)?"checked":"")+'> '+esc(c.name)+'</label>').join("");}
$("outcome").onchange=()=>{conditions();invalidateNCA();};
function invalidateNCA(){state.nca=null;$("nca-results").innerHTML="";audit();}
for(const id of ["ceiling","perms","necessity","confirmed"])$(id).onchange=invalidateNCA;
$("conditions").onchange=invalidateNCA;
for(const id of ["engine","missing","seed","boot"]){$(id).onchange=invalidate;}
function contract(){return {version:"0.3.0",source:state.name,sha256:state.hash,n:state.rows.length,missing:$("missing").value,seed:+$("seed").value,bootstrap:+$("boot").value,constructs:state.constructs.map(c=>({...c,indicators:c.items.map(i=>state.headers[i])})),paths:state.paths,requestedEngine:$("engine").value,engine:state.result?.engine||null,estimator:"PLS composites Mode A / Mode B",alpha:.05};}
function prepared(){if(!state.rows.length||state.constructs.length<2||!state.paths.length)throw Error("Importe datos y defina al menos dos constructos y una trayectoria.");topo();const c=state.constructs;for(const x of c){if(!x.items.length)throw Error("Asigne indicadores a "+x.name+".");if(!state.paths.some(p=>p.includes(x.id)))throw Error("Constructo aislado: "+x.name);if(x.type==="F"&&x.items.length<2)throw Error("Mode B requiere al menos dos indicadores.");}const indices=[...new Set(c.flatMap(x=>x.items))];let rows=state.rows.map(r=>indices.map(i=>numeric(r[i])));if(rows.some(r=>r.some(Number.isNaN)))throw Error("Indicador no numérico.");const missing=rows.filter(r=>r.includes(null)).length;if(missing&&$("missing").value==="reject")throw Error(missing+" casos incompletos. Defina el tratamiento.");rows=rows.filter(r=>!r.includes(null));if(rows.length<=Math.max(10,indices.length))throw Error("Casos insuficientes para la estimación configurada.");for(let j=0;j<indices.length;j++)if(new Set(rows.map(r=>r[j])).size<2)throw Error("Indicador constante: "+state.headers[indices[j]]);const seed=+$("seed").value;if(!Number.isInteger(seed)||seed<1||seed>2147483647)throw Error("Semilla inválida.");return {data:csv(indices.map(i=>"I"+i),rows),n:rows.length,missing};}
const rstr=s=>JSON.stringify(String(s)); // Only internal identifiers enter formulas.
function makeR(nca=false){const prep=prepared(),cfg=contract();const mm=cfg.constructs.map(c=>'composite("'+c.id+'", c('+c.items.map(i=>'"I'+i+'"').join(",")+'), weights = '+(c.type==="R"?"mode_A":"mode_B")+')').join(",\n  ");const sm=cfg.paths.map(p=>'paths(from="'+p[0]+'", to="'+p[1]+'")').join(",\n  ");let code='library(seminr)\nlibrary(jsonlite)\nset.seed('+cfg.seed+')\nanalysis_data <- read.csv("analysis_data.csv", check.names=FALSE)\nstopifnot(all(complete.cases(analysis_data)))\nmm <- constructs(\n  '+mm+'\n)\nsm <- relationships(\n  '+sm+'\n)\nfit <- estimate_pls(data=analysis_data, measurement_model=mm, structural_model=sm)\ns <- summary(fit)\n';
 const reflective=cfg.constructs.filter(c=>c.type==="R"&&c.items.length>1).map(c=>c.id);const formative=cfg.constructs.filter(c=>c.type==="F").map(c=>c.id);const vec=a=>'c('+a.map(rstr).join(",")+')';code+='ref <- '+vec(reflective)+'\nform <- '+vec(formative)+'\n';
 code+='as_table <- function(x) { if(is.null(x)) return(NULL); x <- as.data.frame(x); data.frame(Termino=rownames(x), x, check.names=FALSE, row.names=NULL) }\nsubrows <- function(x, ix) { if(is.null(x)||!length(ix)) return(NULL); x[intersect(rownames(x),ix),,drop=FALSE] }\nht <- s$validity$htmt\nif (!is.null(ht)) ht <- ht[intersect(rownames(ht),ref),intersect(colnames(ht),ref),drop=FALSE]\n';
 code+='out <- list(version=as.character(packageVersion("seminr")), R=R.version.string, paths=as_table(s$paths), loadings=as_table(s$loadings), reliability=as_table(subrows(s$reliability,ref)), HTMT=as_table(ht), weights=as_table(s$weights), inner_VIF=paste(capture.output(print(s$vif_antecedents)),collapse="\\n"), f2=as_table(s$fSquare), total=as_table(s$total_effects))\n';
 code+='fv <- list()\n'+cfg.constructs.filter(c=>c.type==="F").map(c=>'fv[["'+c.id+'"]] <- sapply('+vec(c.items.map(i=>"I"+i))+', function(k) { others <- setdiff('+vec(c.items.map(i=>"I"+i))+', k); 1/(1-summary(lm(reformulate(others,k),data=analysis_data))$r.squared) })').join("\n")+'\nout$formative_VIF <- fv\n';
 if(cfg.bootstrap)code+='boot <- bootstrap_model(seminr_model=fit,nboot='+cfg.bootstrap+',cores=1,seed='+cfg.seed+')\nbs <- summary(boot,alpha=.05)\nout$boot_paths <- as_table(bs$bootstrapped_paths)\nout$boot_loadings <- as_table(bs$bootstrapped_loadings)\nout$boot_weights <- as_table(bs$bootstrapped_weights)\n';
 code+='out_json <- toJSON(out, dataframe="rows", auto_unbox=TRUE, digits=12, na="null")\nwriteLines(out_json,"results.json")\n';return {code,prep};}
async function getR(packages){if(!runtime){status("Descargando R para el navegador… Puede tardar en el primer uso.");const {WebR,ChannelType}=await import("https://webr.r-wasm.org/v0.5.4/webr.mjs");const w=new WebR({channelType:ChannelType.PostMessage});await w.init();runtime=w;}status("Comprobando paquetes R: "+packages.join(", "));for(const p of packages){if(!(await runtime.evalRBoolean('requireNamespace("'+p+'", quietly=TRUE)'))){await runtime.installPackages([p]);if(!(await runtime.evalRBoolean('requireNamespace("'+p+'", quietly=TRUE)')))throw Error("Paquete no disponible en WebR: "+p+". Descargue el script para ejecutarlo en R de escritorio.");}}return runtime;}
function pretty(v){if(v===null||v===undefined)return "—";if(typeof v==="number")return Number.isFinite(v)?(Math.abs(v)<.001&&v!==0?v.toExponential(2):v.toFixed(3)):"—";return String(v).replace(/\bC\d+\b/g,label).replace(/\bI(\d+)\b/g,(_,i)=>state.headers[+i]||"I"+i);}
function output(title,v,note){if(v==null||v==="NULL"||Array.isArray(v)&&!v.length)return "";let content=Array.isArray(v)&&v.every(r=>typeof r==="object"&&!Array.isArray(r))?table(Object.keys(v[0]).map(pretty),v.map(r=>Object.values(r).map(pretty))):'<pre>'+esc(pretty(typeof v==="object"?JSON.stringify(v,null,2):v))+'</pre>';return '<details open><summary>'+esc(title)+'</summary><p class="hint">'+esc(note)+'</p>'+content+'</details>';}
function renderResults(r,prep){$("results").innerHTML='<div class="result-card"><h3>Modelo estimado con '+esc(r.engine||"SEMinR")+' '+esc(r.version)+'</h3><p>'+prep.n+' casos analizados · '+prep.missing+' casos excluidos · '+esc(r.R)+'</p><p>Los coeficientes representan asociaciones condicionadas por el modelo; no demuestran causalidad. R² describe variación explicada dentro de la muestra.</p></div>'+output("Trayectorias",r.paths,"Revise magnitud y dirección. Sin bootstrap no hay inferencia.")+output("R²",r.r2,"Variación explicada en la muestra.")+output("Cargas externas",r.loadings,"En bloques R, cargas cercanas a 0,708 son una referencia, nunca una regla automática de eliminación.")+output("Fiabilidad y AVE · solo R",r.reliability,"Alfa, fiabilidad compuesta y AVE son diagnósticos reflectivos; AVE ≥ 0,50 como guía. El motor local no calcula rho_A.")+output("HTMT · solo R",r.HTMT,"Umbrales puntuales orientativos 0,85/0,90; no equivalen a una prueba inferencial.")+output("Pesos externos",r.weights,"Los pesos Mode B representan contribuciones relativas; considere validez de contenido.")+output("VIF formativo",r.formative_VIF,"VIF ≥ 5 indica posible colinealidad problemática.")+output("VIF estructural",r.inner_VIF,"Examine colinealidad entre predictores.")+output("Tamaños del efecto f²",r.f2,"Interprete magnitud en contexto.")+output("Efectos totales",r.total,"Incluyen vías indirectas del modelo.")+output("Mediación simple",r.indirect,"Efectos indirectos de dos trayectorias; estimaciones puntuales.")+output("Bootstrap de trayectorias",r.boot_paths,"IC bilateral percentil 95%; un intervalo que contiene cero no permite sostener una asociación distinta de cero.")+output("Bootstrap de cargas",r.boot_loadings,"Revise estabilidad de las cargas.")+output("Bootstrap de pesos",r.boot_weights,"La ausencia de significación no justifica por sí sola eliminar un ítem.");}
function setBusy(on){busy=on;document.querySelectorAll("button,input,select,textarea").forEach(e=>{if(on){e.dataset.wasDisabled=String(e.disabled);e.disabled=true;}else if(e.dataset.wasDisabled!==undefined){e.disabled=e.dataset.wasDisabled==="true";delete e.dataset.wasDisabled;}});document.querySelectorAll("details.ssel").forEach(d=>{d.open=false;d.classList.toggle("dis",on||!!d._sel?.disabled);});}
let pyWorker,pyRequest=0;
function pythonCall(payload){
 if(!pyWorker)pyWorker=new Worker(new URL("python-worker.js?v=1",document.baseURI));
 const w=pyWorker,id=++pyRequest;
 return new Promise((resolve,reject)=>{
  const finish=()=>{clearTimeout(timer);w.removeEventListener("message",onMessage);w.removeEventListener("error",onError);};
  const onMessage=e=>{if(e.data.id!==id)return;finish();if(e.data.error)reject(Error(e.data.error));else resolve(e.data.result);};
  const onError=e=>{finish();w.terminate();pyWorker=null;reject(Error("No se pudo iniciar el motor local: "+e.message));};
  const timer=setTimeout(()=>{finish();w.terminate();pyWorker=null;reject(Error("El motor local superó el tiempo disponible; revise la conexión o reduzca las remuestras."));},240000);
  w.addEventListener("message",onMessage);w.addEventListener("error",onError);w.postMessage({id,payload});
 });
}
$("run").onclick=guard(async()=>{
 const {code,prep}=makeR(),cfg=contract();invalidate();
 const hasF=cfg.constructs.some(c=>c.type==="F");
 const requested=$("engine").value,engine=requested==="auto"?(hasF?"r":"python"):requested;
 if(engine==="python"&&hasF)throw Error("Los bloques formativos requieren SEMinR (R en navegador). Seleccione ese motor.");
 setBusy(true);
 try{
  let result;
  if(engine==="python"){
   status("Cargando motor local PLS-PM. No requiere instalar R; puede tardar la primera vez.");
   result=await pythonCall({action:"estimate",csv:prep.data,contract:cfg});
  }else{
   const r=await getR(["seminr","jsonlite"]);await r.FS.writeFile("analysis_data.csv",new TextEncoder().encode(prep.data));
   status("Estimando el modelo en R…");await r.evalRVoid(code);
   result=JSON.parse(new TextDecoder().decode(await r.FS.readFile("results.json")));result.engine="SEMinR";
  }
  state.result={contract:{...cfg,engine:result.engine},engine,data:{n:prep.n,excluded:prep.missing},results:result};
  renderResults(result,prep);audit();status("Estimación completada · "+result.engine+". Revise las tablas antes de NCA.");
 }finally{setBusy(false);$("export").disabled=!state.result;}
});
$("code").onclick=guard(()=>{const {code,prep}=makeR();download("analysis_data.csv",prep.data,"text/csv");download("mediaPLS.R","# Ejecutar junto a analysis_data.csv\n# Nombres internos: ver especificación JSON\n"+code);status("Script R y datos preparados generados. Descargue también la especificación.");});
$("export").onclick=()=>download("mediaPLS-resultados.json",JSON.stringify({...state.result,nca:state.nca},null,2),"application/json");
$("contract").onclick=()=>download("mediaPLS-modelo.json",JSON.stringify(contract(),null,2),"application/json");
function audit(){$("audit-result").innerHTML=table(["Elemento","Estado"],[["Archivo",state.name||"No cargado"],["SHA-256",state.hash||"—"],["N inicial",state.rows.length],["Constructos",state.constructs.length],["Trayectorias",state.paths.length],["Especificación de medida",state.constructs.length&&state.constructs.every(c=>c.items.length)?"Indicadores asignados":"Pendiente"],["Estimación",state.result?"Disponible":"Pendiente"],["NCA",state.nca?"Disponible":"Pendiente"],["Validación de publicación","Revisión independiente requerida"]]);}
$("run-nca").onclick=guard(async()=>{if(!state.result)throw Error("Estime primero el modelo final.");if(!$("confirmed").checked)throw Error("Confirme la revisión del modelo de medida.");const outcome=$("outcome").value,conds=[...$("conditions").querySelectorAll("input:checked")].map(e=>e.value);if(!conds.length)throw Error("Seleccione al menos una condición.");const ceiling=$("ceiling").value,perms=+$("perms").value,seed=+$("seed").value;const script='library(NCA)\nset.seed('+seed+')\nscores <- as.data.frame(fit$construct_scores)\nres_nca <- NCA::nca_analysis(scores, c('+conds.map(rstr).join(",")+'), '+rstr(outcome)+', ceilings='+rstr(ceiling)+', test.rep='+perms+')\nnca_text <- paste(capture.output(NCA::nca_output(res_nca,plots=FALSE,summaries=TRUE,bottlenecks=TRUE,test=TRUE)), collapse="\\n")\nwriteLines(nca_text,"nca.txt")\n';
 setBusy(true);try{
 if(state.result.engine==="python"){
  if(ceiling!=="ce_fdh")throw Error("CR-FDH requiere NCA en R. Estime el modelo con SEMinR o seleccione CE-FDH.");
  status("NCA local: prueba de permutación CE-FDH…");
  const result=await pythonCall({action:"nca",scores:state.result.results.scores,outcome,conditions:conds,ceiling,perms,seed});
  state.nca={...result,engine:"NCA local (Python)",conditions:conds,outcome,ceiling,permutations:perms,seed,scope:"empírico",hypothesis:$("necessity").value};
  $("nca-results").innerHTML='<div class="dsinfo"><h3>NCA local · CE-FDH</h3><p>No es una ejecución del paquete R NCA. Validación cruzada requerida.</p></div>'+output("Efectos de necesidad",result.effects,"Interprete conjuntamente d, p y la teoría.")+Object.entries(result.bottlenecks).map(([k,v])=>output("Cuellos de botella · "+label(k),v,"NN: no se requiere un nivel mínimo para ese objetivo.")).join("");
  audit();status("NCA local completado.");return;
 }
const r=await getR(["NCA"]);status("NCA: prueba de permutación en R…");await r.evalRVoid(script);const raw=new TextDecoder().decode(await r.FS.readFile("nca.txt"));const version=await r.evalRString('as.character(packageVersion("NCA"))');state.nca={version,conditions:conds,outcome,ceiling,permutations:perms,seed,scope:"empírico (por defecto)",hypothesis:$("necessity").value,raw,script};$("nca-results").innerHTML='<div class="result-card"><h3>Condiciones necesarias · NCA '+esc(version)+'</h3><p>Scores del modelo final. '+esc(ceiling)+' · '+perms+' permutaciones · scope empírico.</p><p>Interprete d junto con el valor p y la teoría. Una condición necesaria no es suficiente; los cuellos de botella no son efectos causales.</p></div>'+output("Resultados y cuellos de botella",raw,"Salida original de NCA. NN significa que no se requiere un nivel mínimo para ese objetivo.")+'<button id="nca-code">Descargar script NCA</button>';$("nca-code").onclick=()=>download("mediaPLS-NCA.R","# Ejecutar después del script de estimación\n"+script);audit();status("NCA completado.");}finally{setBusy(false);}});
render();

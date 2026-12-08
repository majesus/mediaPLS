// mediaPLS: UI and reproducible R orchestration. No numerical SEM reimplementation.
const $=id=>document.getElementById(id);
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const state={headers:[],rows:[],name:"",constructs:[],paths:[],result:null,nca:null,hash:"",serial:0};
let runtime, fittedRuntime, activeJob, busy=false;
function status(s,error=false){$("status").textContent=s;$("status").classList.toggle("err",error);for(const n of ["estimate","nca","advanced"]){const local=$(n+"-status");if(local&&!$(n).hidden){local.textContent=s;local.hidden=!s;local.classList.toggle("err",error);}}for(const n of ["measure","structure"]){const el=$(n+"-error");el.hidden=!(error&&$(n+"-dialog").open);el.textContent=error?s:"";}}
function openEditor(name){const d=$(name+"-dialog");if(d.open)return;if(name!=="graph")status("");if(typeof d.showModal==="function")d.showModal();else d.setAttribute("open","");}
function closeEditor(name){const d=$(name+"-dialog");if(typeof d.close==="function")d.close();else d.removeAttribute("open");}
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>closeEditor(b.dataset.close));
$("open-measure").onclick=()=>{tab("model","measure");openEditor("measure");};$("open-structure").onclick=()=>{tab("model","structure");openEditor("structure");};$("graph-full").onclick=()=>openEditor("graph");
for(const n of ["measure","structure","graph"]){const d=$(n+"-dialog");d.addEventListener("click",e=>{if(e.target===d)closeEditor(n);});}
function tab(id,editor){document.querySelectorAll(".page").forEach(e=>e.hidden=e.id!==id);document.querySelectorAll("[data-tab]").forEach(b=>{const on=b.dataset.tab===id&&(id!=="model"||b.dataset.editor===(editor||"measure"));b.classList.toggle("on",on);b.setAttribute("aria-current",on?"page":"false");});}
document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{tab(b.dataset.tab,b.dataset.editor);if(b.dataset.editor)openEditor(b.dataset.editor);});
function invalidate(){clearAdvanced();state.result=null;state.nca=null;$("results").innerHTML="";$("nca-results").innerHTML="";$("export").disabled=true;$("confirmed").checked=false;audit();}
function guard(fn){return async (...args)=>{if(busy)return;try{await fn(...args);}catch(e){if(e.name==="AbortError")status("Cálculo cancelado. Puede volver a intentarlo con los mismos datos y el mismo modelo.");else status(e.message||String(e),true);}};}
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
 renderPathMatrix();graph();conditions();renderAdvanced();audit();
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
function prepared(selection=state.rows.map((_,i)=>i),groupCodes=null){if(!state.rows.length||state.constructs.length<2||!state.paths.length)throw Error("Importe datos y defina al menos dos constructos y una trayectoria.");topo();const c=state.constructs;for(const x of c){if(!x.items.length)throw Error("Asigne indicadores a "+x.name+".");if(!state.paths.some(p=>p.includes(x.id)))throw Error("Constructo aislado: "+x.name);if(x.type==="F"&&x.items.length<2)throw Error("Mode B requiere al menos dos indicadores.");}const indices=[...new Set(c.flatMap(x=>x.items))];let rows=selection.map(index=>indices.map(i=>numeric(state.rows[index][i])));if(rows.some(r=>r.some(Number.isNaN)))throw Error("Indicador no numérico.");const missingByItem=indices.map((id,j)=>{const count=rows.reduce((n,row)=>n+(row[j]===null),0);return {indicator:"I"+id,missing_count:count,missing_percent:100*count/rows.length};});const missing=rows.filter(r=>r.includes(null)).length;if(missing&&$("missing").value==="reject")throw Error(missing+" casos incompletos. Defina el tratamiento.");const kept=rows.flatMap((r,i)=>r.includes(null)?[]:[i]);rows=kept.map(i=>rows[i]);if(rows.length<=Math.max(10,indices.length))throw Error("Casos insuficientes para la estimación configurada.");for(let j=0;j<indices.length;j++)if(new Set(rows.map(r=>r[j])).size<2)throw Error("Indicador constante: "+state.headers[indices[j]]);const seed=+$("seed").value;if(!Number.isInteger(seed)||seed<1||seed>2147483647)throw Error("Semilla inválida.");const columns=indices.map(i=>"I"+i);const groups=groupCodes?kept.map(i=>groupCodes[i]):null;return {data:groups?csv([...columns,"GROUP"],rows.map((r,i)=>[...r,groups[i]])):csv(columns,rows),n:rows.length,missing,groups,missingByItem,initial:selection.length};}
const rstr=s=>JSON.stringify(String(s)); // Only internal identifiers enter formulas.
function makeR(nca=false){const prep=prepared(),cfg=contract();const mm=cfg.constructs.map(c=>'composite("'+c.id+'", c('+c.items.map(i=>'"I'+i+'"').join(",")+'), weights = '+(c.type==="R"?"mode_A":"mode_B")+')').join(",\n  ");const sm=cfg.paths.map(p=>'paths(from="'+p[0]+'", to="'+p[1]+'")').join(",\n  ");let code='library(seminr)\nlibrary(jsonlite)\nset.seed('+cfg.seed+')\nanalysis_data <- read.csv("analysis_data.csv", check.names=FALSE)\nstopifnot(all(complete.cases(analysis_data)))\nmm <- constructs(\n  '+mm+'\n)\nsm <- relationships(\n  '+sm+'\n)\nfit <- estimate_pls(data=analysis_data, measurement_model=mm, structural_model=sm)\ns <- summary(fit)\n';
 const fitCode=code.slice(0,code.lastIndexOf("s <- summary(fit)"));
 const reflective=cfg.constructs.filter(c=>c.type==="R"&&c.items.length>1).map(c=>c.id);const formative=cfg.constructs.filter(c=>c.type==="F").map(c=>c.id);const vec=a=>'c('+a.map(rstr).join(",")+')';code+='ref <- '+vec(reflective)+'\nform <- '+vec(formative)+'\n';
 code+='as_table <- function(x) { if(is.null(x)) return(NULL); x <- as.data.frame(x); data.frame(Termino=rownames(x), x, check.names=FALSE, row.names=NULL) }\nsubrows <- function(x, ix) { if(is.null(x)||!length(ix)) return(NULL); x[intersect(rownames(x),ix),,drop=FALSE] }\nht <- s$validity$htmt\nif (!is.null(ht)) ht <- ht[intersect(rownames(ht),ref),intersect(colnames(ht),ref),drop=FALSE]\n';
 code+='out <- list(version=as.character(packageVersion("seminr")), R=R.version.string, paths=as_table(s$paths), loadings=as_table(s$loadings), reliability=as_table(subrows(s$reliability,ref)), HTMT=as_table(ht), weights=as_table(s$weights), f2=as_table(s$fSquare), total=as_table(s$total_effects))\n';
 code+='fv <- list()\n'+cfg.constructs.filter(c=>c.type==="F").map(c=>'fv[["'+c.id+'"]] <- sapply('+vec(c.items.map(i=>"I"+i))+', function(k) { others <- setdiff('+vec(c.items.map(i=>"I"+i))+', k); 1/(1-summary(lm(reformulate(others,k),data=analysis_data))$r.squared) })').join("\n")+'\n';
 code+=`out$total_indirect <- as_table(s$total_indirect_effects)
vif_table <- function(blocks, block_key, value_key) {
  if (!length(blocks)) return(NULL)
  rows <- do.call(rbind, lapply(names(blocks), function(block) {
    values <- blocks[[block]]
    ids <- if (is.matrix(values) || is.data.frame(values)) {
      if (nrow(values)==1L) colnames(values) else rownames(values)
    } else names(values)
    if (!length(ids)) return(NULL)
    numbers <- suppressWarnings(as.numeric(unlist(values,use.names=FALSE)))
    result <- data.frame(block=block, item=ids, VIF=numbers,
      estado=ifelse(is.infinite(numbers),"Colinealidad perfecta",NA_character_))
    names(result)[1:2] <- c(block_key,value_key)
    result
  }))
  if (!is.null(rows)) rownames(rows) <- NULL
  rows
}
out$inner_VIF <- vif_table(s$vif_antecedents,"outcome","predictor")
out$formative_VIF <- vif_table(fv,"construct","indicator")
out$cross_loadings <- as_table(s$validity$cross_loadings)
out$fornell_larcker <- if (length(ref) > 1 && !is.null(s$validity$fl_criteria)) {
  fl <- s$validity$fl_criteria
  as_table(fl[intersect(rownames(fl),ref),intersect(colnames(fl),ref),drop=FALSE])
} else NULL
report_tables <- function(x, title=NULL) {
  if (is.null(x)||!length(x)) return(list())
  if (is.matrix(x)||is.data.frame(x)) return(list(list(section=title, rows=as_table(x))))
  if (is.list(x) && any(vapply(x,function(y) is.list(y)||!is.null(dim(y)),logical(1)))) {
    keys <- names(x)
    if(is.null(keys)) keys <- as.character(seq_along(x))
    return(unlist(lapply(seq_along(x),function(i) report_tables(x[[i]],keys[i])),recursive=FALSE))
  }
  values <- unlist(x)
  keys <- names(values)
  if(is.null(keys)) keys <- as.character(seq_along(values))
  list(list(section=title,rows=data.frame(metric=keys,value=unname(values))))
}
out$information_criteria <- report_tables(s$it_criteria)
out$item_descriptives <- as_table(s$descriptives$statistics$items)
out$construct_descriptives <- as_table(s$descriptives$statistics$constructs)
out$item_correlations <- as_table(s$descriptives$correlations$items)
out$construct_correlations <- as_table(s$descriptives$correlations$constructs)
out$missing_data <- s$missing_data$summary
out$iterations <- s$iterations
out$native_summary_fields <- names(s)
out$scores <- s$composite_scores
path_matrix <- s$paths
path_rows <- intersect(rownames(path_matrix), rownames(fit$path_coef))
edges <- as.data.frame(sm)
out$pathHighlights <- data.frame(from=as.character(edges[[1]]), to=as.character(edges[[2]]))
out$pathHighlights$beta <- mapply(function(from,to) {
  if(from %in% path_rows && to %in% colnames(path_matrix)) as.numeric(path_matrix[from,to]) else NA_real_
}, out$pathHighlights$from, out$pathHighlights$to)
r2_row <- grep("^R[ .^²]*2$",rownames(path_matrix),ignore.case=TRUE)
if(length(r2_row)==1) out$r2 <- data.frame(construct=colnames(path_matrix),R2=as.numeric(path_matrix[r2_row,]))
`;
 const diagnosticsCode=code.slice(fitCode.length);
 const bootstrapStart=code.length;
 if(cfg.bootstrap)code+='boot <- bootstrap_model(seminr_model=fit,nboot='+cfg.bootstrap+',cores=1,seed='+cfg.seed+')\nbs <- summary(boot,alpha=.05)\nout$boot_paths <- as_table(bs$bootstrapped_paths)\nout$boot_loadings <- as_table(bs$bootstrapped_loadings)\nout$boot_weights <- as_table(bs$bootstrapped_weights)\nout$boot_total <- as_table(bs$bootstrapped_total_paths)\nout$boot_indirect <- as_table(bs$bootstrapped_total_indirect_paths)\nout$boot_metadata <- bs[intersect(names(bs),c("nboot","nboot_requested","nboot_dropped"))]\nout$native_bootstrap_fields <- names(bs)\nhb <- bs$bootstrapped_HTMT\nif (!is.null(hb) && length(ref)>1) {\n  term <- strsplit(rownames(hb),"[^A-Za-z0-9]+")\n  keep <- vapply(term,function(tokens) sum(unique(tokens) %in% ref)==2,logical(1))\n  out$boot_htmt <- as_table(hb[keep,,drop=FALSE])\n}\n';
 const bootstrapCode=code.slice(bootstrapStart);
 const reportStart=code.length;
 code+='out_json <- toJSON(out, dataframe="rows", auto_unbox=TRUE, digits=12, na="null")\nwriteLines(out_json,"results.json")\n';return {code,prep,fitCode,diagnosticsCode,bootstrapCode,reportCode:code.slice(reportStart)};}
async function readRProgress(r) {
 for await (const event of r.stream()) {
  if(runtime!==r)return;
  if(event.type!=="stdout"&&event.type!=="stderr")continue;
  const match=/^@@mediaPLS:([^|]+)(?:\|(\d+)\|(\d+))?$/.exec(String(event.data).trim());
  if(match)activeJob?.stage(match[1],Number(match[2]),Number(match[3]));
 }
}
async function getR(packages,job) {
 job.backend="r";
 if(!runtime){
  job.stage("Cargando R en el navegador");
  const {WebR,ChannelType}=await job.wait(import("https://webr.r-wasm.org/v0.5.4/webr.mjs"));
  const r=new WebR({channelType:ChannelType.PostMessage});
  runtime=r;
  const initialized=r.init().then(()=>{
   if(job.signal.aborted && runtime!==r)r.close();
  });
  try{await job.wait(initialized);}
  catch(e){if(runtime===r){runtime=null;r.close();}throw e;}
  void readRProgress(r);
 }
 const r=runtime;
 for(const p of packages){
  job.stage("Comprobando paquete "+p);
  const available=()=>job.wait(r.evalRBoolean('requireNamespace("'+p+'", quietly=TRUE)'));
  if(!(await available())){
   job.stage("Instalando paquete "+p);
   await job.wait(r.installPackages([p]));
   if(!(await available()))throw Error("Paquete no disponible en WebR: "+p+". Descargue el script para ejecutarlo en R de escritorio.");
  }
 }
 return r;
}
function pretty(v){if(v===null||v===undefined)return "—";if(typeof v==="number")return Number.isFinite(v)?(Math.abs(v)<.001&&v!==0?v.toExponential(2):v.toFixed(3)):"—";return String(v).replace(/\bC\d+\b/g,label).replace(/\bI(\d+)\b/g,(_,i)=>state.headers[+i]||"I"+i);}
const resultLabels={
  Termino:"Término", construct:"Constructo", indicator:"Indicador", variable:"Variable",
  path:"Trayectoria", from:"Origen", to:"Destino", outcome:"Resultado", predictor:"Predictor",
  condition:"Condición", metric:"Estadístico", value:"Valor", estado:"Nota",
  "No.":"N.º", Missing:"Ausentes", Mean:"Media", Median:"Mediana", Min:"Mínimo",
  Max:"Máximo", "Std.Dev.":"Desv. típica", Kurtosis:"Curtosis", Skewness:"Asimetría",
  beta:"β", R2:"R²", loading:"Carga", weight:"Peso", p_value:"Valor p",
  missing_count:"Ausentes", missing_percent:"Ausentes (%)",
  nboot:"Válidas", nboot_requested:"Solicitadas", nboot_dropped:"Descartadas",
  moderator:"Moderador (DE)", slope:"Pendiente", lower:"Límite inferior", upper:"Límite superior",
  p_holm:"p ajustada (Holm)", beta_a:"β grupo A", beta_b:"β grupo B", delta:"Δβ (A − B)",
  correlation:"Correlación", p_compositional:"p composición", p_mean:"p medias", p_variance:"p varianzas",
  outcome_level_pct:"Nivel objetivo (%)", required_condition_pct:"Mínimo requerido (%)",
  required_condition_actual:"Mínimo requerido (puntuación)", pct_cases_below:"Casos por debajo (%)",
  n_cases_below:"Casos por debajo", effect_size_label:"Magnitud", ceiling_zone:"Área de techo",
  ceiling_technique:"Línea de techo", scope:"Alcance", scope_area:"Área del alcance",
  permutations:"Permutaciones", n_peers:"Puntos de techo", technique:"Técnica"
};
const resultNumber=new Intl.NumberFormat("es-ES",{minimumFractionDigits:3,maximumFractionDigits:3,useGrouping:false});
const countColumns=new Set(["No.","Missing","missing_count","n_peers","permutations","n_cases_below"]);
const resultLabel=key=>Object.hasOwn(resultLabels,key)?resultLabels[key]:pretty(key);
function resultCell(value,key) {
  if(typeof value==="number"&&Number.isFinite(value)) {
    if(countColumns.has(key))return String(value);
    if(value!==0&&Math.abs(value)<.001)return value.toExponential(2).replace(".",",");
    return resultNumber.format(Object.is(value,-0)?0:value);
  }
  return pretty(value);
}
function output(title,value,note,{open=false}={}) {
  const rows=Array.isArray(value)?value.filter(row=>row&&typeof row==="object"&&!Array.isArray(row)):
    value&&typeof value==="object"?Object.entries(value)
      .filter(([,v])=>v===null||typeof v!=="object").map(([metric,v])=>({metric:resultLabel(metric),value:v})):[];
  if(!rows.length)return "";
  const columns=[...new Set(rows.flatMap(row=>Object.keys(row)))]
    .filter(key=>key!=="_row"&&(key!=="estado"||rows.some(row=>row[key])));
  const heads=columns.map(key=>'<th scope="col">'+esc(resultLabel(key))+'</th>').join("");
  const body=rows.map(row=>'<tr>'+columns.map(key=>
    '<td'+(typeof row[key]==="number"?' class="result-number"':'')+'>'+esc(resultCell(row[key],key))+'</td>'
  ).join("")+'</tr>').join("");
  return '<details class="result-section"'+(open?' open':'')+'><summary>'+esc(title)+'</summary>'+
    '<p class="hint">'+esc(note)+'</p><div class="datawrap tablewrap result-table" tabindex="0" role="region" aria-label="'+
    esc(title)+'"><table class="res"><thead><tr>'+heads+'</tr></thead><tbody>'+body+'</tbody></table></div></details>';
}
function resultCard(kicker, value, caption) {
  return '<article class="headline"><div class="kick">'+esc(kicker)+'</div><div class="big">'+esc(value)+'</div><p>'+esc(caption)+'</p></article>';
}
function resultCards(results, prep) {
  const cards = [];
  const strongest = (results.pathHighlights || results.paths || [])
    .filter(row => Number.isFinite(row.beta))
    .reduce((best, row) => !best || Math.abs(row.beta) > Math.abs(best.beta) ? row : best, null);
  if (strongest) {
    cards.push(resultCard("Trayectoria de mayor magnitud", "β = "+pretty(strongest.beta),
      label(strongest.from)+" → "+label(strongest.to)+" · estimación puntual"));
  }
  for (const row of results.r2 || []) {
    if (Number.isFinite(row.R2)) cards.push(resultCard("Variación explicada en la muestra",
      "R² = "+pretty(row.R2), label(row.construct)));
  }
  if (!cards.length) cards.push(resultCard("Muestra analizada", prep.n, "Casos incluidos en la estimación"));
  return '<div class="result-headlines">'+cards.join("")+'</div>';
}
function ncaFigure(title, xLabel, yLabel, xDomain, yDomain, draw, note, percent = false) {
  const [left, right, top, bottom] = [66, 456, 16, 215];
  const sx = v => left+(v-xDomain[0])/(xDomain[1]-xDomain[0])*(right-left);
  const sy = v => bottom-(v-yDomain[0])/(yDomain[1]-yDomain[0])*(bottom-top);
  const ticks = [...Array(5)].map((_, i) => {
    const xv=xDomain[0]+(xDomain[1]-xDomain[0])*i/4, yv=yDomain[0]+(yDomain[1]-yDomain[0])*i/4;
    const format = v => percent ? String(Math.round(v)) : String(Number(v.toPrecision(3)));
    return '<path d="M'+left+' '+sy(yv)+'H'+right+'" stroke="#ddd9d2"/>'+
      '<text x="'+sx(xv)+'" y="235" text-anchor="middle">'+format(xv)+'</text>'+
      '<text x="58" y="'+(sy(yv)+4)+'" text-anchor="end">'+format(yv)+'</text>';
  }).join("");
  return '<figure class="nca-figure"><figcaption>'+esc(title)+'</figcaption><svg viewBox="0 0 472 269" role="img" aria-label="'+esc(title)+'">'+
    '<title>'+esc(title)+'</title>'+ticks+draw(sx,sy)+
    '<path d="M'+left+' '+top+'V'+bottom+'H'+right+'" fill="none" stroke="#1b1b1b"/>'+
    '<text x="261" y="256" text-anchor="middle">'+esc(xLabel)+'</text>'+
    '<text x="15" y="116" transform="rotate(-90 15 116)" text-anchor="middle">'+esc(yLabel)+'</text>'+
    '</svg><p class="hint">'+esc(note)+'</p></figure>';
}
function ncaFigures(result) {
  const figures = [];
  for (const condition of result.conditions) {
    const name=label(condition), target=label(result.outcome);
    const plot=result.plots?.[condition];
    if (plot?.scope?.length===4 && plot.scope.every(Number.isFinite) &&
        plot.scope[1]>plot.scope[0] && plot.scope[3]>plot.scope[2]) {
      const {scope,points,ceiling}=plot;
      const line=(ceiling||[]).filter(pair => pair.every(Number.isFinite));
      figures.push(ncaFigure("Línea de techo · "+name+" → "+target, name,target,scope.slice(0,2),scope.slice(2),
        (sx,sy) => {
          const coords = line.map(([x,y])=>sx(x)+","+sy(y)).join(" ");
          const area = line.length < 2 ? "" : '<polygon points="'+sx(line[0][0])+','+sy(scope[3])+' '+coords+' '+sx(line.at(-1)[0])+','+sy(scope[3])+'" fill="#c8102e" fill-opacity=".12"/>';
          const dots = (points||[]).filter(pair=>pair.every(Number.isFinite)).map(([x,y])=>'<circle cx="'+sx(x)+'" cy="'+sy(y)+'" r="2" fill="#435062" fill-opacity=".56"/>').join("");
          return area+dots+'<polyline points="'+coords+'" fill="none" stroke="#c8102e" stroke-width="2"/>';
        }, "La línea roja delimita la zona de techo. Los puntos representan los casos analizados."));
    }
    const rows=result.bottlenecks?.[condition] || [];
    if (rows.length) {
      figures.push(ncaFigure("Cuellos de botella · "+name, "Nivel objetivo (% del rango)", "Mínimo (% del rango)", [0,100],[0,100],
        (sx,sy) => rows.filter(row=>Number.isFinite(row.outcome_level_pct) && row.outcome_level_pct>=0 && row.outcome_level_pct<=100).map(row=>{
          const value=row.required_condition_pct;
          if (!Number.isFinite(value) || value<0 || value>100) return "";
          const x=sx(row.outcome_level_pct), y=sy(value);
          return '<path d="M'+x+' '+sy(0)+'V'+y+'" stroke="#c8102e" stroke-opacity=".38"/><circle cx="'+x+'" cy="'+y+'" r="4" fill="#c8102e"><title>Objetivo '+row.outcome_level_pct+'%, mínimo '+value+'%</title></circle>';
        }).join(""),
        "Cada punto reproduce un umbral de la tabla. Consulta la tabla para los niveles NN o sin umbral estimable.", true));
    }
  }
  return '<div class="nca-figures">'+figures.join("")+'</div>';
}
function renderNca(result) {
  const cards=(result.effects || []).filter(row=>Number.isFinite(row.d)).map(row=>resultCard(
    label(row.condition)+" → "+label(result.outcome), "d = "+pretty(row.d),
    (Number.isFinite(row.p_value) && row.p_value>0 ? "p de permutación = "+pretty(row.p_value)+" · " : "")+result.ceiling.toUpperCase().replace("_","-")));
  $("nca-results").innerHTML='<div class="result-headlines">'+cards.join("")+'</div>'+
    '<div class="dsinfo"><h3>'+esc(result.engine)+' · '+esc(result.version)+'</h3><p>'+
    esc(result.ceiling.toUpperCase().replace("_","-"))+' · alcance empírico · '+result.permutations+' permutaciones solicitadas.</p></div>'+
    ncaFigures(result)+output("Efectos de necesidad",result.effects,"Tamaño del efecto y prueba de permutación.",{open:true})+
    Object.entries(result.bottlenecks||{}).map(([id,rows])=>output("Cuellos de botella · "+label(id),rows,
      "NN indica que no se requiere un nivel mínimo para ese objetivo. Los porcentajes se refieren al rango observado.")).join("")+
    output("Diagnósticos de NCA",result.diagnostics,"Estadísticos adicionales del paquete NCA por condición.");
}
function renderResults(r, prep) {
  $("results").innerHTML=resultCards(r,prep)+
    '<div class="result-card"><h3>Modelo estimado con '+esc(r.engine||"SEMinR")+' '+esc(r.version)+'</h3>'+
    '<p>'+prep.n+' casos analizados · '+prep.missing+' casos excluidos · '+esc(r.R)+'</p></div>'+
    output("Trayectorias",r.paths,"Coeficientes del modelo dentro de la muestra.",{open:true})+
    output("R²",r.r2,"Variación explicada en la muestra.",{open:true})+
    output("Cargas externas",r.loadings,"Cargas de los indicadores sobre sus constructos.")+
    output("Fiabilidad y AVE · reflectivos",r.reliability,"Diagnósticos de los bloques reflectivos de varios indicadores.")+
    output("HTMT · reflectivos",r.HTMT,"Estimaciones puntuales.")+
    output("Fornell–Larcker · reflectivos",r.fornell_larcker,"Diagonal: raíz cuadrada del AVE. Fuera de la diagonal: correlaciones entre constructos.")+
    output("Cargas cruzadas",r.cross_loadings,"Cargas de los indicadores respecto a los constructos del modelo.")+
    output("Pesos externos",r.weights,"Pesos de los indicadores estimados por el motor seleccionado.")+
    output("VIF formativo",r.formative_VIF,"Revise la colinealidad de los indicadores formativos.")+
    output("VIF estructural",r.inner_VIF,"Colinealidad entre predictores. Un guion indica que el motor no informó un VIF.")+
    output("Tamaños del efecto f²",r.f2,"Interprete la magnitud en contexto y consulte el motor utilizado.")+
    output("Efectos totales",r.total,"Incluyen las vías indirectas del modelo.")+
    output("Efectos indirectos totales",r.total_indirect,"Suma de vías indirectas por par de constructos.")+
    output("Mediación simple",r.indirect,"Estimaciones puntuales de las vías de dos trayectorias.")+
    output("Bootstrap de trayectorias",r.boot_paths,"Intervalos bilaterales al 95 %.")+
    output("Bootstrap de cargas",r.boot_loadings,"Estabilidad de las cargas.")+
    output("Bootstrap de pesos",r.boot_weights,"Estabilidad de los pesos.")+
    output("Bootstrap de HTMT · reflectivos",r.boot_htmt,"Intervalos para pares de constructos reflectivos.")+
    output("Bootstrap de efectos totales",r.boot_total,"Intervalos para efectos totales.")+
    output("Bootstrap de efectos indirectos totales",r.boot_indirect,"Intervalos para efectos indirectos totales.")+
    output("Remuestras",r.boot_metadata,"Recuento informado por SEMinR.")+
    (r.information_criteria||[]).map(block=>output("Criterios de información"+(block.section?" · "+pretty(block.section):""),
      block.rows,"Criterios calculados por SEMinR.")).join("")+
    output("Descriptivos de indicadores",r.item_descriptives,"Estadísticos sobre los casos analizados.")+
    output("Descriptivos de constructos",r.construct_descriptives,"Estadísticos de las puntuaciones de los constructos.")+
    output("Correlaciones entre indicadores",r.item_correlations,"Matriz de correlaciones de los indicadores.")+
    output("Correlaciones entre constructos",r.construct_correlations,"Matriz de correlaciones de las puntuaciones de los constructos.")+
    output("Valores ausentes",prep.missingByItem,"Datos de entrada antes de excluir casos · "+
      (prep.initial??prep.n)+" iniciales · "+prep.missing+" excluidos · sin imputación.");
}
function setBusy(on){busy=on;document.querySelectorAll("button:not(#cancel-job),input,select,textarea").forEach(e=>{if(on){e.dataset.wasDisabled=String(e.disabled);e.disabled=true;}else if(e.dataset.wasDisabled!==undefined){e.disabled=e.dataset.wasDisabled==="true";delete e.dataset.wasDisabled;}});document.querySelectorAll("details.ssel").forEach(d=>{d.open=false;d.classList.toggle("dis",on||!!d._sel?.disabled);});}

function beginCalculation(title, trigger) {
 const controller=new AbortController(), {signal}=controller;
 const meter=$("job-meter"), elapsed=$("job-time"), start=performance.now();
 const updateTime=()=>{
  const seconds=Math.floor((performance.now()-start)/1000);
  elapsed.textContent=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
 };
 const job={
  signal,trigger,controller,
  stage(label,completed,total){
   if(activeJob!==job||signal.aborted)return;
   const counted=Number.isFinite(completed)&&total>0;
   const description=counted?label+" · "+completed+" de "+total+" procesadas":label;
   if(counted){meter.max=total;meter.value=completed;}else meter.removeAttribute("value");
   if($("job-stage").textContent!==description)$("job-stage").textContent=description;
  },
  wait(promise){
   return new Promise((resolve,reject)=>{
    const abort=()=>reject(signal.reason);
    if(signal.aborted)abort();
    else signal.addEventListener("abort",abort,{once:true});
    Promise.resolve(promise).then(
     value=>{signal.removeEventListener("abort",abort);resolve(value);},
     error=>{signal.removeEventListener("abort",abort);reject(error);}
    );
   });
  }
 };
 activeJob=job;
 setBusy(true);
 status("");
 $("job-title").textContent=title;
 $("job-panel").hidden=false;
 job.stage("Preparando el análisis");
 updateTime();
 job.timer=setInterval(updateTime,1000);
 $("cancel-job").focus({preventScroll:true});
 return job;
}
function endCalculation(job) {
 if(activeJob!==job)return;
 const restoreFocus=document.activeElement===$("cancel-job");
 clearInterval(job.timer);
 activeJob=null;
 $("job-panel").hidden=true;
 setBusy(false);
 if(restoreFocus)job.trigger?.focus({preventScroll:true});
}
$("cancel-job").onclick=()=>{
 const job=activeJob;
 if(!job)return;
 job.controller.abort();
 if(job.backend==="r"){
  const r=runtime;
  runtime=fittedRuntime=null;
  r?.close();
 }else if(job.backend==="python"){
  pyWorker?.terminate();
  pyWorker=null;
 }
};
let pyWorker,pyRequest=0;
function pythonCall(payload,job){
 job.backend="python";
 job.stage(pyWorker?"Enviando datos al motor local":"Cargando motor local PLS-PM");
 if(!pyWorker)pyWorker=new Worker(new URL("python-worker.js?v=3",document.baseURI));
 const w=pyWorker,id=++pyRequest;
 return new Promise((resolve,reject)=>{
  const finish=()=>{clearTimeout(timer);w.removeEventListener("message",onMessage);w.removeEventListener("error",onError);job.signal.removeEventListener("abort",onAbort);};
  const onAbort=()=>{finish();reject(job.signal.reason);};
  const onMessage=e=>{if(e.data.id!==id)return;if(e.data.phase){job.stage(e.data.phase);return;}finish();if(e.data.error)reject(Error(e.data.error));else resolve(e.data.result);};
  const onError=e=>{finish();w.terminate();pyWorker=null;reject(Error("No se pudo iniciar el motor local: "+e.message));};
  const timer=setTimeout(()=>{finish();w.terminate();pyWorker=null;reject(Error("El motor local superó el tiempo disponible; revise la conexión o reduzca las remuestras."));},240000);
  job.signal.addEventListener("abort",onAbort,{once:true});
  w.addEventListener("message",onMessage);w.addEventListener("error",onError);w.postMessage({id,payload});
 });
}
$("run").onclick=guard(async()=>{
 const script=makeR(),{prep}=script,cfg=contract();
 const hasF=cfg.constructs.some(c=>c.type==="F");
 const requested=$("engine").value,engine=requested==="auto"?(hasF?"r":"python"):requested;
 if(engine==="python"&&hasF)throw Error("Los bloques formativos requieren SEMinR (R en navegador). Seleccione ese motor.");
 const job=beginCalculation("Estimación PLS-SEM",$("run"));
 try{
  let result;
  if(engine==="python"){
   result=await pythonCall({action:"estimate",csv:prep.data,contract:cfg},job);
  }else{
   const r=await getR(["seminr","jsonlite"],job);
   fittedRuntime=null;
   job.stage("Ajustando el modelo con SEMinR");
   await job.wait(r.FS.writeFile("analysis_data.csv",new TextEncoder().encode(prep.data)));
   await job.wait(r.evalRVoid(script.fitCode));
   job.stage("Calculando diagnósticos del modelo");
   await job.wait(r.evalRVoid(script.diagnosticsCode));
   if(script.bootstrapCode){
    job.stage("Bootstrap · "+cfg.bootstrap+" remuestras");
    const needsSerial=await job.wait(r.evalRBoolean('utils::packageVersion("seminr") < "2.6.0"'));
    if(needsSerial){
     const response=await job.wait(fetch(new URL("assets/bootstrap.R?v=1",document.baseURI),{signal:job.signal}));
     if(!response.ok)throw Error("No se pudo cargar el módulo de bootstrap para WebR.");
     const adapter=await job.wait(response.text());
     const code=script.bootstrapCode.replace("bootstrap_model(seminr_model=", "mediapls_browser_bootstrap(seminr_model=");
     await job.wait(r.evalRVoid(adapter+"\n"+code,{captureStreams:false}));
    }else{
     await job.wait(r.evalRVoid(script.bootstrapCode));
    }
   }
   job.stage("Preparando las tablas");
   await job.wait(r.evalRVoid(script.reportCode));
   result=JSON.parse(new TextDecoder().decode(await job.wait(r.FS.readFile("results.json"))));
   result.engine="SEMinR";
   fittedRuntime=r;
  }
  invalidate();
  state.result={contract:{...cfg,engine:result.engine},engine,
    data:{n:prep.n,initial:prep.initial,excluded:prep.missing,missingByItem:prep.missingByItem},results:result};
  renderResults(result,prep);audit();status("Estimación completada · "+result.engine+". Revise las tablas antes de NCA.");
 }finally{endCalculation(job);$("export").disabled=!state.result;}
});
$("code").onclick=guard(()=>{const {code,prep}=makeR();download("analysis_data.csv",prep.data,"text/csv");download("mediaPLS.R","# Ejecutar junto a analysis_data.csv\n# Nombres internos: ver especificación JSON\n"+code);status("Script R y datos preparados generados. Descargue también la especificación.");});
$("export").onclick=()=>download("mediaPLS-resultados.json",JSON.stringify({...state.result,nca:state.nca},null,2),"application/json");
$("contract").onclick=()=>download("mediaPLS-modelo.json",JSON.stringify(contract(),null,2),"application/json");
function audit(){$("audit-result").innerHTML=table(["Elemento","Estado"],[["Archivo",state.name||"No cargado"],["SHA-256",state.hash||"—"],["N inicial",state.rows.length],["Constructos",state.constructs.length],["Trayectorias",state.paths.length],["Especificación de medida",state.constructs.length&&state.constructs.every(c=>c.items.length)?"Indicadores asignados":"Pendiente"],["Estimación",state.result?"Disponible":"Pendiente"],["NCA",state.nca?"Disponible":"Pendiente"],["Validación de publicación","Revisión independiente requerida"]]);}
function makeNcaR(conditions, outcome, ceiling, perms, seed) {
  return `library(NCA)
library(jsonlite)
set.seed(${seed})
conditions <- c(${conditions.map(rstr).join(",")})
target <- ${rstr(outcome)}
method <- ${rstr(ceiling)}
scores <- as.data.frame(fit$construct_scores)
res_nca <- NCA::nca_analysis(scores, conditions, target, ceilings=method,
  bottleneck.x="percentage.range", bottleneck.y="percentage.range", steps=10, test.rep=${perms})
raw <- paste(capture.output(withCallingHandlers(
  NCA::nca_output(res_nca, plots=FALSE, summaries=TRUE, bottlenecks=TRUE, test=TRUE),
  message=function(msg) {
    cat(conditionMessage(msg),sep="")
    invokeRestart("muffleMessage")
  })), collapse="\\n")
native_table <- res_nca$bottlenecks[[method]]
numeric_value <- function(v) suppressWarnings(as.numeric(as.character(v)))
effect <- function(condition, metric) {
  params <- res_nca$summaries[[condition]]$params
  if(metric %in% rownames(params) && method %in% colnames(params))
    return(numeric_value(params[metric,method]))
  NA_real_
}
effects <- do.call(rbind, lapply(conditions, function(condition)
  data.frame(condition=condition, outcome=target, d=effect(condition,"Effect size"),
    p_value=effect(condition,"p-value"))))
diagnostics <- do.call(rbind,lapply(conditions,function(condition) {
  entry <- res_nca$summaries[[condition]]
  params <- entry$params
  metrics <- setdiff(rownames(params),c("Effect size","p-value"))
  metrics <- metrics[nzchar(trimws(metrics))]
  values <- vapply(metrics,function(metric) effect(condition,metric),numeric(1))
  keep <- is.finite(values)
  data.frame(condition=rep(condition,sum(keep)),metric=metrics[keep],value=unname(values[keep]))
}))
bottlenecks <- setNames(lapply(conditions,function(condition) {
  if(is.null(native_table) || !condition %in% colnames(native_table)) return(NULL)
  values <- as.character(native_table[,condition])
  minimum <- numeric_value(values)
  data.frame(outcome_level_pct=numeric_value(native_table[,1]),
    required_condition_pct=minimum, estado=ifelse(is.finite(minimum),NA_character_,values))
}),conditions)
plots <- setNames(lapply(conditions,function(condition) {
  p <- res_nca$plots[[condition]]
  if(is.null(p$scope.theo)) return(NULL)
  ceiling_line <- p$line_matrices[[method]]
  if(!is.null(dim(ceiling_line))) {
    ceiling_line <- ceiling_line[is.finite(ceiling_line[,1]) & is.finite(ceiling_line[,2]),,drop=FALSE]
    ceiling_line <- ceiling_line[order(ceiling_line[,1],ceiling_line[,2]),,drop=FALSE]
  } else ceiling_line <- matrix(numeric(),ncol=2)
  list(points=cbind(as.numeric(p$x),as.numeric(p$y)),ceiling=ceiling_line,scope=p$scope.theo)
}),conditions)
writeLines(toJSON(list(version=as.character(packageVersion("NCA")), raw=raw, effects=effects, diagnostics=diagnostics,
  bottlenecks=bottlenecks, plots=plots, native_fields=names(res_nca)),
  dataframe="rows", matrix="rowmajor", auto_unbox=TRUE, digits=12, na="null", null="null"),"nca.json")
`;
}
$("run-nca").onclick=guard(async()=>{
  if(!state.result)throw Error("Estime primero el modelo final.");
  if(!$("confirmed").checked)throw Error("Confirme la revisión del modelo de medida.");
  const outcome=$("outcome").value, conditions=[...$("conditions").querySelectorAll("input:checked")].map(e=>e.value);
  if(!conditions.length)throw Error("Seleccione al menos una condición.");
  const ceiling=$("ceiling").value, perms=+$("perms").value, seed=+$("seed").value;
  const common={conditions,outcome,ceiling,permutations:perms,seed,scope:"empírico",hypothesis:$("necessity").value};
  const local=state.result.engine==="python";
  if(local&&ceiling!=="ce_fdh")throw Error("CR-FDH requiere NCA en R. Estime el modelo con SEMinR o seleccione CE-FDH.");
  const job=beginCalculation("Análisis de condiciones necesarias",$("run-nca"));
  try {
    if(local) {
      const result=await pythonCall({action:"nca",scores:state.result.results.scores,outcome,conditions,ceiling,perms,seed},job);
      state.nca={...result,...common,engine:"NCA local (Python)"};
    } else {
      const script=makeNcaR(conditions,outcome,ceiling,perms,seed);
      const r=await getR(["seminr","NCA","jsonlite"],job);
      if(fittedRuntime!==r){
        const {prep,fitCode}=makeR();
        job.stage("Recuperando el ajuste PLS-SEM");
        await job.wait(r.FS.writeFile("analysis_data.csv",new TextEncoder().encode(prep.data)));
        await job.wait(r.evalRVoid(fitCode));
        fittedRuntime=r;
      }
      job.stage("Calculando NCA en R");
      await job.wait(r.evalRVoid(script));
      const result=JSON.parse(new TextDecoder().decode(await job.wait(r.FS.readFile("nca.json"))));
      state.nca={...result,...common,engine:"Paquete NCA (R)",script};
    }
    renderNca(state.nca);
    if(state.nca.raw) {
      const original=document.createElement("button");
      original.className="btn";
      original.textContent="Descargar informe original de R";
      original.onclick=()=>download("mediaPLS-NCA-informe-R.txt",state.nca.raw);
      $("nca-results").append(original);
    }
    if(state.nca.script) {
      const button=document.createElement("button");
      button.className="btn";
      button.textContent="Descargar script NCA";
      button.onclick=()=>download("mediaPLS-NCA.R","# Ejecutar después del script de estimación\n"+state.nca.script);
      $("nca-results").append(button);
    }
    audit();
    status("NCA completado.");
  } finally {endCalculation(job);}
});
function selectAdvanced(id, options, fallback="") {
  const select=$(id), previous=select.value;
  select.replaceChildren(...options.map(([value,name])=>new Option(name,value)));
  if(options.some(([value])=>value===previous))select.value=previous;
  else if(options.some(([value])=>value===fallback))select.value=fallback;
}
function groupLevels(index) {
  if(index==="")return [];
  return [...new Set(state.rows.map(row=>String(row[+index]??"").trim())
    .filter(value=>value&&!/^(NA|NaN|NULL)$/i.test(value)))].sort((a,b)=>a.localeCompare(b,"es",{numeric:true}));
}
function renderGroupLevels() {
  const options=groupLevels($("mga-var").value).map(value=>[value,value]);
  selectAdvanced("mga-a", options);
  selectAdvanced("mga-b", options, options[1]?.[0]);
  if(options.length>1&&$("mga-a").value===$("mga-b").value)
    $("mga-b").value=options.find(([value])=>value!==$("mga-a").value)[0];
}
function renderModerators() {
  const edge=state.paths[+$("mod-path").value]||[];
  selectAdvanced("mod-w",availableModerators(edge).map(c=>[c.id,c.name]));
}
function availableModerators([x,y]) {
  if(!x||!y)return [];
  const downstream=new Set([y]), pending=[y];
  for(let i=0;i<pending.length;i++) {
    for(const [from,to] of state.paths)if(from===pending[i]&&!downstream.has(to)) {
      downstream.add(to);
      pending.push(to);
    }
  }
  return state.constructs.filter(c=>c.id!==x&&!downstream.has(c.id));
}
function renderAdvanced() {
  if(!$("advanced"))return;
  selectAdvanced("mod-path",state.paths.flatMap(([x,y],i)=>
    availableModerators([x,y]).length?[[String(i),label(x)+" → "+label(y)]]:[]));
  renderModerators();
  const indicators=new Set(state.constructs.flatMap(c=>c.items));
  const categories=state.headers.flatMap((name,i)=>{
    if(indicators.has(i))return [];
    const levels=groupLevels(String(i));
    return levels.length>=2&&levels.length<=60?[[String(i),name]]:[];
  });
  selectAdvanced("mga-var",[["","Selecciona una columna de grupos"],...categories]);
  renderGroupLevels();
}
function clearAdvanced() {
  if(!$("advanced"))return;
  for(const id of ["mod-results","mga-results"])$(id).replaceChildren();
  $("mga-confirm").checked=false;
}
function makeModeration(x,w,y,reps) {
  const prep=prepared(),cfg=contract();
  if(new Set([x,w,y]).size!==3||!cfg.constructs.some(c=>c.id===w)||
     !cfg.paths.some(([a,b])=>a===x&&b===y))throw Error("Selecciona una trayectoria y un moderador distinto de sus extremos.");
  const edges=cfg.paths.map(edge=>[...edge]);
  if(!edges.some(([a,b])=>a===w&&b===y)) {
    if(!availableModerators([x,y]).some(c=>c.id===w))throw Error("El efecto del moderador sobre el resultado introduciría un ciclo.");
    edges.push([w,y]);
  }
  edges.push([x+"*"+w,y]);
  const blocks=cfg.constructs.map(c=>"composite("+rstr(c.id)+", c("+
    c.items.map(i=>rstr("I"+i)).join(",")+"), weights="+(c.type==="F"?"mode_B":"mode_A")+")");
  blocks.push("interaction_term(iv="+rstr(x)+", moderator="+rstr(w)+", method=two_stage)");
  const paths=edges.map(([a,b])=>"paths(from="+rstr(a)+", to="+rstr(b)+")");
  const code=`library(seminr)
d <- read.csv("advanced_data.csv", check.names=FALSE)
mm <- constructs(${blocks.join(",\n  ")})
sm <- relationships(${paths.join(",\n  ")})
result <- mediapls_fit_moderation(d,mm,sm,${[x,w,y].map(rstr).join(",")},${reps},${cfg.seed})
`;
  return {code,prep,meta:{predictor:x,moderator:w,outcome:y,paths:edges,method:"two_stage"}};
}
function makeGroups(index,a,b,reps) {
  if(index===""||!a||!b||a===b)throw Error("Selecciona dos categorías distintas.");
  const cfg=contract();
  const selection=[], groupCodes=[];
  state.rows.forEach((row,i)=>{
    const level=String(row[+index]??"").trim();
    if(level===a||level===b){selection.push(i);groupCodes.push(level===a?1:2);}
  });
  const prep=prepared(selection,groupCodes);
  const countA=prep.groups.filter(code=>code===1).length;
  if(Math.min(countA,prep.n-countA)<12)throw Error("Se necesitan al menos 12 casos completos por categoría para ejecutar este módulo.");
  const structural=cfg.paths.map(([from,to])=>to+" ~ "+from).join("\n");
  const measurement=cfg.constructs.map(c=>c.id+" <~ "+c.items.map(i=>"I"+i).join(" + ")).join("\n");
  const modes=cfg.constructs.map(c=>c.id+"="+rstr(c.type==="F"?"modeB":"modeA")).join(",");
  const code=`d <- read.csv("advanced_data.csv", check.names=FALSE)
result <- mediapls_fit_groups(d,${rstr(structural+"\n"+measurement)},${rstr(structural)},list(${modes}),${reps},${cfg.seed})
`;
  return {code,prep,meta:{column:state.headers[+index],groupA:a,groupB:b,
    excludedOther:state.rows.length-selection.length,excludedIncomplete:prep.missing,method:"Chin–Dibbern / Holm"}};
}
function moderationPlot(result,meta) {
  const colors=["#31526c","#252525","#c8102e"],styles=["6 4","","2 4"],levels=[-1,0,1];
  const keys=["−1 DE","Media","+1 DE"];
  const ys=result.lines.map(row=>row.y);
  const lo=Math.min(...ys), hi=Math.max(...ys), pad=Math.max((hi-lo)*.08,.015);
  const graph=ncaFigure("Pendientes simples · "+label(meta.moderator),label(meta.predictor)+" (DE)",label(meta.outcome)+" (DE)",
    [-1,1],[lo-pad,hi+pad],(sx,sy)=>levels.map((level,i)=>{
      const points=result.lines.filter(row=>row.moderator===level).map(row=>sx(row.x)+","+sy(row.y)).join(" ");
      return '<polyline points="'+points+'" fill="none" stroke="'+colors[i]+'" stroke-width="2.6" stroke-dasharray="'+styles[i]+'"/>';
    }).join(""),"Predicciones del modelo con los demás predictores en su media.");
  const legend=keys.map((key,i)=>{
    const x=66+i*128;
    return '<path d="M'+x+' 280h25" stroke="'+colors[i]+'" stroke-width="2.6" stroke-dasharray="'+styles[i]+'"/>'+
      '<text x="'+(x+32)+'" y="284">'+key+'</text>';
  }).join("");
  return '<div class="nca-figures">'+graph.replace('viewBox="0 0 472 269"','viewBox="0 0 472 299" font-family="Arial, sans-serif"')
    .replace("</svg>",legend+"</svg>")+'</div>';
}
async function runAdvanced(kind, request) {
  const job=beginCalculation(kind==="mod"?"Interacción":"Análisis multigrupo",$("run-"+kind));
  try {
    const packageName=kind==="mod"?"seminr":"cSEM";
    const response=await job.wait(fetch(new URL("assets/advanced.R?v=3",document.baseURI),{signal:job.signal}));
    if(!response.ok)throw Error("No se pudo cargar el módulo de análisis avanzado.");
    const module=await job.wait(response.text());
    const code=module+"\n"+request.code;
    const r=await getR([packageName,"jsonlite"],job);
    job.stage("Preparando datos para "+packageName);
    await job.wait(r.FS.writeFile("advanced_data.csv",new TextEncoder().encode(request.prep.data)));
    const progressR='mediapls_progress <- function(stage, done=NULL, total=NULL) { cat(paste0("@@mediaPLS:",stage,if(!is.null(done))paste0("|",done,"|",total)), "\\n", sep=""); flush.console() }';
    await job.wait(r.evalRVoid("local({\n"+module+"\n"+progressR+
      "\n"+request.code+'\nwriteLines(jsonlite::toJSON(result,auto_unbox=TRUE,dataframe="rows",digits=12,na="null"),"advanced.json")\n})',
      {captureStreams:false}));
    job.stage("Preparando gráficos y tablas");
    const result=JSON.parse(new TextDecoder().decode(await job.wait(r.FS.readFile("advanced.json"))));
    const el=$(kind+"-results");
    if(kind==="mod") {
      const interval=result.ci.every(Number.isFinite) ? "IC 95 % ["+result.ci.map(pretty).join("; ")+"]" : "Intervalo insuficiente por remuestras válidas.";
      el.innerHTML='<div class="result-headlines">'+resultCard("Interacción", "β = "+pretty(result.beta),interval)+'</div>'+
        '<p>SEMinR '+esc(result.version)+' · '+result.n+' casos · '+result.usable+' de '+result.reps+' remuestras válidas.</p>'+
        moderationPlot(result,request.meta)+
        output("Pendientes simples",result.slopes,"Niveles del moderador en desviaciones típicas. IC percentiles si hay suficientes remuestras válidas.")+
        output("Coeficientes e intervalos",result.bootstrap,result.bootstrap_method+".");
    } else {
      const summary=result.full?"Invariancia total":result.compositional?"Invariancia parcial":"Comparación bloqueada";
      const note=result.mga?"Contraste bilateral de permutación sobre las diferencias de coeficientes.":
        result.compositional?"Remuestras MGA válidas insuficientes.":"La invariancia composicional no se estableció con el criterio de α = 0,05.";
      el.innerHTML='<div class="result-headlines">'+resultCard("MICOM",summary,note)+'</div>'+
        '<p>cSEM '+esc(result.version)+' · A: '+esc(request.meta.groupA)+' (n = '+result.n_a+') · B: '+esc(request.meta.groupB)+' (n = '+result.n_b+'). '+
        request.meta.excludedOther+' casos fuera de los grupos seleccionados y '+request.meta.excludedIncomplete+' incompletos excluidos.</p>'+
        '<p>'+result.valid+' de '+result.reps+' permutaciones válidas en MICOM.</p>'+
        output("Invariancia de medida (MICOM)",result.micom,"Composición, medias y varianzas. El criterio de paso composicional se evalúa por constructo.")+
        output("Comparación de trayectorias",result.mga,"β por grupo, diferencia y p bilateral ajustada por Holm.");
    }
    const actions=document.createElement("div");
    actions.className="row";
    if(kind==="mod") {
      const button=document.createElement("button");
      button.className="btn";button.textContent="Descargar gráfico SVG";
      button.onclick=()=>{
        const chart=el.querySelector("figure svg");
        download("mediaPLS-pendientes-simples.svg",new XMLSerializer().serializeToString(chart),"image/svg+xml");
      };
      actions.append(button);
    }
    for(const [caption, filename, content] of [
      ["Descargar resultados",kind+"-resultados.json",JSON.stringify({model:contract(),configuration:request.meta,result},null,2)],
      ["Descargar script R",kind+"-mediaPLS.R",code+'\nprint(result)\n'],
      ["Descargar datos del análisis","advanced_data.csv",request.prep.data]
    ]) {
      const button=document.createElement("button");
      button.className="btn";button.textContent=caption;
      button.onclick=()=>download(filename,content);
      actions.append(button);
    }
    el.append(actions);
    status("Análisis completado · "+packageName+".");
  } finally {endCalculation(job);}
}
if($("advanced")) {
$("mod-path").onchange=()=>{renderModerators();$("mod-results").replaceChildren();};
for(const id of ["mod-w","mod-reps"])$(id).onchange=()=>$("mod-results").replaceChildren();
$("mga-var").onchange=()=>{renderGroupLevels();$("mga-confirm").checked=false;$("mga-results").replaceChildren();};
for(const id of ["mga-a","mga-b","mga-reps"])$(id).onchange=()=>{$("mga-confirm").checked=false;$("mga-results").replaceChildren();};
$("run-mod").onclick=guard(async()=>{
  if(!$("mod-path").value)throw Error("El modelo necesita una trayectoria con al menos un moderador admisible.");
  const [x,y]=state.paths[+$("mod-path").value]||[];
  $("mod-results").replaceChildren();
  await runAdvanced("mod",makeModeration(x,$("mod-w").value,y,+$("mod-reps").value));
});
$("run-mga").onclick=guard(async()=>{
  if(!$("mga-confirm").checked)throw Error("Confirma la comparabilidad del instrumento y la codificación.");
  $("mga-results").replaceChildren();
  await runAdvanced("mga",makeGroups($("mga-var").value,$("mga-a").value,$("mga-b").value,+$("mga-reps").value));
});
}
render();

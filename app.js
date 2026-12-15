// mediaPLS: UI and reproducible R orchestration. No numerical SEM reimplementation.
const $=id=>document.getElementById(id);
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const state={headers:[],rows:[],name:"",constructs:[],paths:[],result:null,nca:null,extras:{},advanced:{},figs:{},hash:"",serial:0};
let runtime, fittedRuntime, activeJob, busy=false;
function status(s,error=false){$("status").textContent=s;$("status").classList.toggle("err",error);for(const n of ["estimate","nca","advanced"]){const local=$(n+"-status");if(local&&!$(n).hidden){local.textContent=s;local.hidden=!s;local.classList.toggle("err",error);}}for(const n of ["measure","structure"]){const el=$(n+"-error");el.hidden=!(error&&$(n+"-dialog").open);el.textContent=error?s:"";}}
/* Los editores de medida y estructura viven incrustados en «Configuración del modelo»; al ampliarlos, el mismo
   contenido (un único DOM, sin duplicar identificadores) se traslada a la ventana modal y vuelve al cerrarla. */
function dockEditor(name,inModal){const c=$(name+"-content"),home=$(name+"-home"),modal=$(name+"-modal");if(!c||!home||!modal)return;const target=inModal?modal:home;if(c.parentNode!==target)target.append(c);}
function openEditor(name){const d=$(name+"-dialog");if(d.open)return;if(name!=="graph")status("");dockEditor(name,true);if(typeof d.showModal==="function")d.showModal();else d.setAttribute("open","");}
function closeEditor(name){const d=$(name+"-dialog");if(typeof d.close==="function")d.close();else d.removeAttribute("open");dockEditor(name,false);}
for(const n of ["measure","structure","hoc"])$(n+"-dialog").addEventListener("close",()=>dockEditor(n,false));
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>closeEditor(b.dataset.close));
{const pd=$("preview-dialog");if(pd){pd.onclose=()=>{if(pd.dataset.scroll){delete pd.dataset.scroll;$("descriptive")?.scrollIntoView?.({block:"start"});}};pd.querySelectorAll("[data-close-preview]").forEach(b=>b.onclick=()=>{if(typeof pd.close==="function")pd.close();else pd.removeAttribute("open");});}}
{const gd=$("guide-dialog");if(gd){document.querySelectorAll(".guide-open").forEach(b=>b.onclick=()=>{if(typeof gd.showModal==="function")gd.showModal();else gd.setAttribute("open","");});gd.querySelectorAll("[data-close-guide]").forEach(b=>b.onclick=()=>{if(typeof gd.close==="function")gd.close();else gd.removeAttribute("open");});}}
{const cd=$("credits-dialog"),co=$("credits-open");if(cd&&co){co.onclick=()=>{if(typeof cd.showModal==="function")cd.showModal();else cd.setAttribute("open","");};cd.querySelectorAll("[data-close-credits]").forEach(b=>b.onclick=()=>{if(typeof cd.close==="function")cd.close();else cd.removeAttribute("open");});}}
$("open-measure").onclick=()=>openEditor("measure");$("open-structure").onclick=()=>openEditor("structure");$("open-hoc").onclick=()=>openEditor("hoc");$("graph-full").onclick=()=>openEditor("graph");
for(const n of ["measure","structure","hoc","graph"]){const d=$(n+"-dialog");d.addEventListener("click",e=>{if(e.target===d)closeEditor(n);});}
const stages=[...document.querySelectorAll(".tabs [data-tab]")];
const pipelineButtons=[...document.querySelectorAll(".pipeline-page [data-pipeline]")];
let currentStage=0;
function adjacentStage(direction){
  return stages[currentStage+(direction==="previous"?-1:1)];
}
function tab(id){
  if(id==="estimate")engineNote();
  if(id==="audit"){renderIssues();renderMethodTrace();}
  document.querySelectorAll(".page").forEach(page=>page.hidden=page.id!==id);
  currentStage=stages.findIndex(button=>button.dataset.tab===id);
  stages.forEach((button,index)=>{
    const on=index===currentStage;
    button.classList.toggle("on",on);
    button.setAttribute("aria-current",on?"page":"false");
  });
  pipelineButtons.forEach(button=>{
    const target=adjacentStage(button.dataset.pipeline);
    button.hidden=!target;
    button.querySelector("[data-pipeline-label]").textContent=target?.textContent.replace(/^\d+\s*/,"")||"";
  });
}
function openStage(button,fromPipeline=false){
  const {tab:id}=button.dataset;
  tab(id);
  if(fromPipeline){
    const page=$(id);
    const heading=page.querySelector("h2")||page;
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
    page.scrollIntoView?.({block:"start"});
  }
}
stages.forEach(button=>button.onclick=()=>openStage(button));
pipelineButtons.forEach(button=>button.onclick=()=>{
  const target=adjacentStage(button.dataset.pipeline);
  if(!target||busy)return;
  openStage(target,true);
});
function invalidate(){engineNote();clearAdvanced();state.result=null;state.nca=null;state.extras={};state.advanced={};state.figs={};reportState();$("results").innerHTML="";$("nca-results").innerHTML="";$("export").disabled=true;$("registry").disabled=true;$("confirmed").checked=false;audit();}
function reportState(){
  if(!$("audit").hidden)renderMethodTrace();
  const on=!!state.result,ex=Object.keys(state.extras||{}).length,ad=Object.keys(state.advanced||{}).length;
  document.querySelectorAll(".rep-md,.rep-qmd").forEach(b=>{b.disabled=!on;});
  const txt=on?"El informe incluirá: estimación · NCA "+(state.nca?"(ejecutado)":"(aún no ejecutado)")+" · análisis adicionales "+(ex?"("+ex+" ejecutados)":"(ninguno ejecutado)")+" · avanzados "+(ad?"("+ad+" ejecutados)":"(ninguno ejecutado)")+". Descárguelo al terminar todos los análisis.":
    "Estime el modelo para habilitar el informe; incluirá además el NCA y los análisis adicionales que ejecute.";
  document.querySelectorAll(".rep-scope").forEach(p=>{p.textContent=txt;});
}
/* Aviso modal: toda acción iniciada por la persona que no puede ejecutarse (requisito sin cumplir, paquete ausente, error de R) se muestra en una ventana, no solo en la barra de estado. */
function friendlyError(raw){
  const m=String(raw||"");const pkg=m.match(/there is no package called\s+[‘'"]?([A-Za-z0-9.]+)/i);
  if(pkg)return {title:"Falta una dependencia en el navegador",text:"El paquete de R «"+pkg[1]+"» no está disponible en WebR, de modo que el paquete que lo necesita no puede cargarse. No es un problema de su modelo ni de sus datos. Opciones: ejecutar este análisis con el script R descargable en R de escritorio; para MICOM, usar «Análisis adicionales → MICOM», que se calcula con el motor local.",detail:m};
  if(/Paquete no disponible en WebR/i.test(m))return {title:"Paquete no disponible en el navegador",text:m,detail:""};
  if(/^Error in |Error:|object '|subscript|unused argument|could not find function/.test(m))return {title:"El cálculo en R ha fallado",text:"R devolvió un error al ejecutar el análisis. Descargue el script y los datos para reproducirlo en R de escritorio. El mensaje técnico figura a continuación.",detail:m};
  return {title:"Revise antes de continuar",text:m,detail:""};
}
function showAlert(raw){
  const d=$("alert-dialog");if(!d)return;const f=friendlyError(raw);
  $("alert-heading").textContent=f.title;
  $("alert-body").innerHTML='<p>'+esc(f.text)+'</p>'+(f.detail?'<details><summary>Detalle técnico</summary><pre class="alert-detail">'+esc(f.detail)+'</pre></details>':"");
  if(d.open)return;if(typeof d.showModal==="function")d.showModal();else d.setAttribute("open","");
}
if($("alert-ok"))$("alert-ok").onclick=()=>{const d=$("alert-dialog");if(typeof d.close==="function")d.close();else d.removeAttribute("open");};
function guard(fn){return async (...args)=>{if(busy)return;try{await fn(...args);}catch(e){if(e.name==="AbortError")status("Cálculo cancelado. Puede volver a intentarlo con los mismos datos y el mismo modelo.");else{const msg=e.message||String(e);status(msg,true);showAlert(msg);}}};}
/* Hallazgo 06 (post-PR #43): una línea en blanco no es un registro, pero una línea con separadores y campos vacíos sí lo es y se
   conserva (como valores ausentes), para que «Fila de datos original» siga apuntando al mismo participante del archivo. */
function parseCSV(input,sep=","){let rows=[],row=[],field="",quoted=false;const s=input.replace(/^\uFEFF/,"");for(let i=0;i<s.length;i++){let c=s[i];if(c==='"'){if(quoted&&s[i+1]==='"'){field+='"';i++;}else if(quoted||field==="")quoted=!quoted;else throw Error("Comillas CSV mal delimitadas.");}else if(!quoted&&c===sep){row.push(field);field="";}else if(!quoted&&(c==="\n"||c==="\r")){if(c==="\r"&&s[i+1]==="\n")i++;row.push(field);if(row.length>1||row.some(v=>v!==""))rows.push(row);row=[];field="";}else field+=c;}if(quoted)throw Error("CSV: comillas sin cerrar.");row.push(field);if(row.length>1||row.some(v=>v!==""))rows.push(row);if(rows.length<2)throw Error("El archivo debe tener una cabecera y datos.");const headers=rows.shift().map(x=>x.trim());if(headers.some(x=>!x)||new Set(headers).size!==headers.length)throw Error("Cabeceras vacías o duplicadas.");if(rows.some(r=>r.length!==headers.length))throw Error("Filas con distinto número de campos: revise el separador.");return {headers,rows};}
function missingCode(){const el=$("misscode");const t=el?el.value.trim().replace(",","."):"";return t!==""&&Number.isFinite(Number(t))?Number(t):null;}
function numeric(v){let s=String(v).trim();if(!s||/^(NA|NaN|NULL)$/i.test(s))return null;if($("decimal").value===",")s=s.replace(",",".");const mc=missingCode();if(mc!==null&&Number(s)===mc)return null;if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)||!Number.isFinite(Number(s)))return NaN;return Number(s);}
const csvCell=v=>'"'+String(v??"").replaceAll('"','""')+'"';
function csv(headers,rows){return [headers,...rows].map(r=>r.map(csvCell).join(",")).join("\n");}
function download(name,content,type="text/plain"){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function table(headers,rows){return '<div class="datawrap tablewrap"><table class="res"><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';}
function notify(title,text){const d=$("alert-dialog");if(!d)return;$("alert-heading").textContent=title;$("alert-body").innerHTML='<p>'+esc(text)+'</p>';if(d.open)return;if(typeof d.showModal==="function")d.showModal();else d.setAttribute("open","");}
function suspectMissingCodes(){if(missingCode()!==null)return [];const found=new Map();const cand=[-99,-999,-9999,-9];state.headers.forEach((h,i)=>{const vals=state.rows.map(r=>numeric(r[i])).filter(v=>typeof v==="number"&&Number.isFinite(v));if(!vals.length)return;for(const c of cand){const n=vals.filter(v=>v===c).length;const others=vals.filter(v=>v!==c);if(n&&others.length&&Math.min(...others)>=0){found.set(c,(found.get(c)||0)+n);}}});return [...found.entries()];}
async function load(text,name,sep){Object.assign(state,parseCSV(text,sep),{name,constructs:[],paths:[],serial:0});state.hash=globalThis.crypto?.subtle?Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text)))).map(x=>x.toString(16).padStart(2,"0")).join(""):"No disponible";invalidate();render();status(name+" · "+state.rows.length+" filas · "+state.headers.length+" columnas");const sus=suspectMissingCodes();if(sus.length)notify("Posible código de valor perdido","Hay valores negativos repetidos ("+sus.map(([c,n])=>c+" × "+n).join(", ")+") en columnas cuyo resto de valores no es negativo. Si "+sus[0][0]+" marca un dato perdido, escríbalo en «Código de valor perdido» antes de definir el modelo; de lo contrario se tratará como un valor real y distorsionará la estimación.");}
let pendingCSV=null;
function previewCSV(){
  if(!pendingCSV)return;
  const apply=$("preview-apply"),box=$("preview-data");
  apply.disabled=true;
  try{
    const {headers,rows}=parseCSV(pendingCSV.text,$("preview-sep").value);
    const mc=missingCode(),hit=mc===null?0:rows.filter(r=>r.some(v=>{const s=String(v).trim();return s!==""&&Number($("decimal").value===","?s.replace(",","."):s)===mc;})).length;
    box.innerHTML="<p>"+rows.length+" filas · "+headers.length+" columnas</p>"+(mc===null?"":"<p><b>Código de valor perdido activo: "+esc(String(mc))+"</b> · afecta a "+hit+" de "+rows.length+" filas. Si no corresponde a este archivo, vacíe el campo antes de importar.</p>")+table(headers,rows.slice(0,5));
    if(headers.length<2)box.insertAdjacentHTML("beforeend","<p>Revise el separador. Se necesitan al menos dos columnas para una relación.</p>");
    else apply.disabled=false;
  }catch(e){box.textContent=e.message;}
}
$("file").onchange=guard(async e=>{
  const file=e.target.files[0]; if(!file)return;
  const text=await file.text();
  pendingCSV={text,name:file.name};
  let sep=$("sep").value;
  for(const candidate of new Set([sep,";",",","\t"])){
    try{if(parseCSV(text,candidate).headers.length>1){sep=candidate;break;}}catch{}
  }
  $("preview-sep").value=sep;$("preview-dec").value=$("decimal").value;
  previewCSV();$("csv-preview").showModal();
});
$("preview-sep").onchange=previewCSV;
$("preview-cancel").onclick=()=>$("csv-preview").close();
$("csv-preview").onclose=()=>{pendingCSV=null;$("file").value="";$("file-name").textContent=state.name||"Ningún archivo seleccionado";};
$("preview-apply").onclick=guard(async()=>{
  $("sep").value=$("preview-sep").value;$("decimal").value=$("preview-dec").value;
  await load(pendingCSV.text,pendingCSV.name,$("sep").value);
  $("csv-preview").close();
});
$("decimal").onchange=()=>{invalidate();render();};if($("misscode"))$("misscode").onchange=()=>{invalidate();render();renderGroupLevels();if($("x-kind")?.value==="micom")renderExtraControls();};
function addConstruct(name,type,items=[],why=""){const n=name.trim();if(!n||state.constructs.some(c=>c.name===n))throw Error("Introduzca un nombre único.");state.constructs.push({id:"C"+(++state.serial),name:n,type,items,why});}
$("add-construct").onclick=guard(()=>{addConstruct($("construct-name").value,"R");$("construct-name").value="";invalidate();render();});
function demo(){let k=731;const u=()=>((k=(Math.imul(k,1664525)+1013904223)>>>0)/4294967296);const z=()=>Math.sqrt(-2*Math.log(Math.max(u(),1e-12)))*Math.cos(2*Math.PI*u());let rows=[];for(let i=0;i<240;i++){const f=z(),v=.6*f+.8*z(),y=.45*v+.3*f+.8*z();rows.push([f,v,y].flatMap(x=>[1,2,3].map(()=>Math.max(1,Math.min(7,Math.round(4+x+.65*z()))))));}
 /* GRUPO: agrupación ilustrativa asignada al azar con un generador independiente (no altera los indicadores),
    solo para poder probar MICOM y el análisis multigrupo con el ejemplo. Sin significado sustantivo. */
 let g=20261208;const ug=()=>((g=(Math.imul(g,1664525)+1013904223)>>>0)/4294967296);rows.forEach(r=>r.push(ug()<.5?"A":"B"));
 return csv(["FAC1","FAC2","FAC3","UTI1","UTI2","UTI3","INT1","INT2","INT3","GRUPO"],rows);}
async function loadDemo(){$("decimal").value=".";$("sep").value=",";if($("misscode"))$("misscode").value="";await load(demo(),"TAM sintético.csv",",");addConstruct("Facilidad","R",[0,1,2],"Manifestaciones de facilidad percibida.");addConstruct("Utilidad","R",[3,4,5],"Manifestaciones de utilidad percibida.");addConstruct("Intención","R",[6,7,8],"Manifestaciones de intención de uso.");state.paths=[["C1","C2"],["C1","C3"],["C2","C3"]];$("missing").value="reject";invalidate();render();status("Ejemplo TAM cargado con su modelo (Davis, 1989; datos simulados por mediaPLS). Revise el descriptivo y continúe a Configuración del modelo, o importe su propio CSV.");}
$("demo").onclick=guard(async()=>{await loadDemo();const pd=$("preview-dialog");if(pd&&typeof pd.showModal==="function"){pd.dataset.scroll="1";pd.showModal();}else $("descriptive")?.scrollIntoView?.({block:"start"});});

function render(){const c=state.constructs;const eligible=state.headers.map((h,i)=>state.rows.some(r=>numeric(r[i])!==null)&&state.rows.every(r=>!Number.isNaN(numeric(r[i]))));{const has=state.headers.length>0;$("preview-body").innerHTML=has?table(state.headers,state.rows.slice(0,10)):"";$("preview-note").textContent=has?state.name+" · primeros "+Math.min(10,state.rows.length)+" de "+state.rows.length+" casos.":"";}
 renderMeasureMatrix(c.filter(x=>!isHoc(x)),eligible);renderHoc();renderDescriptive();
 const old=$("outcome").value;$("outcome").innerHTML=c.filter(x=>!hocDimIds().has(x.id)).map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join("");if(c.some(x=>x.id===old)&&($("outcome").dataset.user||!defaultOutcome()))$("outcome").value=old;else if(defaultOutcome())$("outcome").value=defaultOutcome();
 renderPathMatrix();graph();conditions();renderAdvanced();audit();
 $("measure-count").textContent=c.filter(x=>!isHoc(x)).length+" constructos · "+c.reduce((n,x)=>n+x.items.length,0)+" indicadores asignados";
 $("structure-count").textContent=state.paths.length+" trayectorias especificadas";
 $("hoc-count").textContent=state.constructs.some(isHoc)?state.constructs.filter(isHoc).length+" constructo(s) de segundo orden":"Opcional: agrupe constructos de primer orden.";}
function redrawMatrix(input,id,message){
 const before=$(id).querySelector(".datawrap"),name=input.getAttribute("aria-label");
 const top=before.scrollTop,left=before.scrollLeft;
 invalidate();render();
 const after=$(id).querySelector(".datawrap");
 after.scrollTop=top;after.scrollLeft=left;
 [...after.querySelectorAll("input")].find(el=>el.getAttribute("aria-label")===name)?.focus({preventScroll:true});
 $(id==="grid"?"measure-live":"path-live").textContent=message;
 status(message);
}
function renderMeasureMatrix(c,eligible){
 const grid=$("grid");
 grid.innerHTML=c.length?table(["Indicador",...c.map(x=>x.name)],state.headers.map((h,i)=>[h,...c.map(()=>eligible[i]?"":"—")])):'<p class="hint">Añada un constructo y cargue los datos.</p>';
 if(!c.length)return;
 grid.querySelectorAll("thead th").forEach((th,j)=>{if(!j)return;const x=c[j-1];th.append(" · "+x.type);const btn=document.createElement("button");btn.type="button";btn.className="matrix-delete";btn.textContent="×";btn.title="Eliminar "+x.name;btn.setAttribute("aria-label",btn.title);btn.onclick=()=>{const gone=new Set([x.id,...state.constructs.filter(h=>isHoc(h)&&h.dims.includes(x.id)).map(h=>h.id)]);const links=state.paths.filter(p=>p.some(id=>gone.has(id))).map(p=>p.map(label).join(" → "));
 if(!confirm("¿Eliminar "+[...gone].map(label).join(", ")+"? Se retirarán sus indicadores y relaciones "+links.join(", ")+". Los resultados se invalidarán."))return;
 state.constructs=state.constructs.filter(y=>!gone.has(y.id));state.paths=state.paths.filter(q=>!q.some(i=>gone.has(i)));invalidate();render();};th.appendChild(btn);});
 grid.querySelectorAll("tbody tr").forEach((tr,i)=>c.forEach((x,j)=>{
  if(!eligible[i])return;
  const cell=tr.cells[j+1],wrap=document.createElement("div");wrap.className="matrix-ticks";
  for(const mode of ["R","F"]){
   const lab=document.createElement("label");lab.className="matrix-tick mode-"+mode.toLowerCase();lab.title=mode==="R"?"Reflectivo":"Formativo";
   const b=document.createElement("input");b.type="checkbox";b.checked=x.items.includes(i)&&x.type===mode;b.disabled=c.some(y=>y!==x&&y.items.includes(i));b.setAttribute("aria-label",state.headers[i]+" → "+x.name+" · "+mode);
   const v=document.createElement("span");v.textContent=mode;lab.append(b,v);wrap.append(lab);
   b.onchange=()=>{if(busy)return;const assigned=x.items.includes(i);
    if(!b.checked){if(assigned&&x.type===mode)x.items=x.items.filter(k=>k!==i);}
    else if(assigned){
      if(x.items.length>1&&!confirm("Cambiar "+x.name+" a "+(mode==="F"?"formativo (requiere SEMinR)":"reflectivo")+" afecta a "+x.items.map(i=>state.headers[i]).join(", ")+". ¿Aplicar al bloque e invalidar sus resultados?")){b.checked=false;b.focus();return;}
      x.type=mode;}
    else if(x.items.length&&x.type!==mode){b.checked=false;status("El constructo "+x.name+" ya es "+x.type+". Cambie el modo pulsando el otro tick en una celda asignada.",true);return;}
    else{x.type=mode;x.items.push(i);}
    redrawMatrix(b,"grid","Medida actualizada · "+x.name+" ("+x.type+").");
   };
  }cell.replaceChildren(wrap);
 }));
}
const label=id=>state.constructs.find(c=>c.id===id)?.name||id;
/* Constructos de segundo orden (HOC): {type:"H", dims:[ids de primer orden], hmode:"A"|"B"}. Dos etapas disjuntas de SEMinR. */
const isHoc=c=>c.type==="H";
const hocDimIds=()=>new Set(state.constructs.filter(isHoc).flatMap(c=>c.dims||[]));
const hasHoc=()=>state.constructs.some(isHoc);
const cfgPlsc=()=>$("estimator")?.value==="plsc";
const noHoc=what=>{if(hasHoc())throw Error(what+" no admite constructos de segundo orden en esta versión; solo la estimación del modelo y el NCA los incluyen.");};
function renderHoc(){
  const box=$("hoc-block");if(!box)return;
  const taken=hocDimIds(),usable=state.constructs.filter(c=>!isHoc(c)&&c.items.length&&!taken.has(c.id));
  const checked=[...document.querySelectorAll("#hoc-dim-list input:checked")].map(e=>e.value);
  $("hoc-dim-list").innerHTML=usable.length?usable.map(c=>'<label class="chk"><input type="checkbox" value="'+c.id+'" '+(checked.includes(c.id)?"checked":"")+'> '+esc(c.name)+'</label>').join(""):'<span class="hint">Defina antes al menos dos constructos de primer orden con indicadores.</span>';
  $("hoc-list").innerHTML=state.constructs.filter(isHoc).map(c=>'<li><b>'+esc(c.name)+'</b> ← '+c.dims.map(d=>esc(label(d))).join(", ")+' · pesos Modo '+c.hmode+' <button type="button" class="matrix-delete" data-hoc="'+c.id+'" aria-label="Eliminar '+esc(c.name)+'">×</button></li>').join("");
  $("hoc-list").querySelectorAll("button[data-hoc]").forEach(b=>b.onclick=()=>{if(busy)return;const id=b.dataset.hoc;
    const h=state.constructs.find(c=>c.id===id);state.constructs=state.constructs.filter(c=>c.id!==id);state.paths=state.paths.filter(q=>!q.includes(id));for(const q of h?.moved||[])if(q.every(x=>state.constructs.some(c=>c.id===x))&&!state.paths.some(r=>r[0]===q[0]&&r[1]===q[1]))state.paths.push(q);invalidate();render();status("Constructo de segundo orden eliminado; se restauraron las trayectorias de sus dimensiones.");});
}
function addHoc(){
  const name=$("hoc-name").value.trim(),dims=[...document.querySelectorAll("#hoc-dim-list input:checked")].map(e=>e.value);
  if(!name||state.constructs.some(c=>c.name===name))throw Error("Introduzca un nombre único para el constructo de segundo orden.");
  if(dims.length<2)throw Error("Un constructo de segundo orden necesita al menos dos dimensiones.");
  if($("estimator")?.value==="plsc")throw Error("Los constructos de segundo orden no están disponibles con PLSc; seleccione PLS clásico.");
  /* Las trayectorias de las dimensiones pasan al HOC (X → dimensión pasa a X → HOC); se guardan para restaurarlas al eliminar el HOC. */
  const id="C"+(state.serial+1),moved=state.paths.filter(q=>q.some(x=>dims.includes(x))).map(q=>[...q]);
  const before=state.paths.map(q=>[...q]),next=[];
  for(const q of state.paths){const m=q.map(x=>dims.includes(x)?id:x);if(m[0]===m[1])continue;if(!next.some(r=>r[0]===m[0]&&r[1]===m[1]))next.push(m);}
  state.serial++;state.constructs.push({id,name,type:"H",items:[],dims,hmode:$("hoc-mode").value,why:"",moved});state.paths=next;
  try{topo();}catch(e){state.constructs.pop();state.serial--;state.paths=before;throw Error("Al trasladar las trayectorias de las dimensiones al HOC se formaría un ciclo; revise el modelo estructural.");}
  $("hoc-name").value="";invalidate();render();status("Constructo de segundo orden añadido: "+name+(moved.length?" · "+moved.length+" trayectoria(s) de las dimensiones se trasladaron al HOC.":"."));
}
if($("add-hoc"))$("add-hoc").onclick=()=>{if(busy)return;const e=$("hoc-error");try{addHoc();e.hidden=true;e.textContent="";}catch(err){e.textContent=err.message;e.hidden=false;status(err.message,true);}};
function topo(){const done=[];while(done.length<state.constructs.length){const next=state.constructs.find(c=>!done.includes(c.id)&&state.paths.filter(p=>p[1]===c.id).every(p=>done.includes(p[0])));if(!next)throw Error("El modelo contiene un ciclo.");done.push(next.id);}return done;}

function togglePath(from,to,checked,input){
 const ix=state.paths.findIndex(p=>p[0]===from&&p[1]===to);
 if(checked&&ix===-1){
  if(from===to)throw Error("No se admiten autorrelaciones.");
  state.paths.push([from,to]);try{topo();}catch(e){state.paths.pop();throw e;}
 }else if(!checked&&ix!==-1)state.paths.splice(ix,1);
 redrawMatrix(input,"path-grid","Modelo actualizado · "+state.paths.length+" trayectorias.");
}
function renderPathMatrix(){
 const c=state.constructs.filter(x=>!hocDimIds().has(x.id));
 $("path-grid").innerHTML=c.length>1?table(["Origen ↓ / Destino →",...c.map(x=>x.name)],c.map(x=>[x.name,...c.map(()=> "")])):'<p class="hint">Añada al menos dos constructos para definir relaciones.</p>';
 $("path-grid").querySelectorAll("tbody tr").forEach((tr,i)=>c.forEach((y,j)=>{
   const x=c[i], cell=tr.cells[j+1];if(i===j){cell.textContent="—";return;}
   const b=document.createElement("input");b.type="checkbox";b.checked=state.paths.some(p=>p[0]===x.id&&p[1]===y.id);b.setAttribute("aria-label",x.name+" → "+y.name);
   b.onchange=()=>{if(busy)return;try{togglePath(x.id,y.id,b.checked,b);}catch(e){b.checked=!b.checked;status(e.message,true);}};cell.replaceChildren(b);
 }));
}
function modelSvg(vertical,arrow,annot=null){
 const c=state.constructs;
 /* Las dimensiones de un HOC se dibujan a su izquierda con flechas discontinuas dimensión → HOC (formación del compuesto de segundo orden). */
 const virtual=state.constructs.filter(isHoc).flatMap(h=>h.dims.map(d=>[d,h.id])),E=[...state.paths,...virtual];
 const levels={};{const pending=new Set(c.map(x=>x.id));while(pending.size){const id=[...pending].find(i=>E.filter(p=>p[1]===i).every(p=>!pending.has(p[0])));if(!id)throw Error("El modelo contiene un ciclo.");pending.delete(id);levels[id]=Math.max(0,...E.filter(p=>p[1]===id).map(p=>levels[p[0]]+1));}}
 const groups=Array.from({length:Math.max(...Object.values(levels))+1},(_,i)=>c.filter(x=>levels[x.id]===i));
 const longPaths=E.map((p,i)=>({p,i})).filter(({p})=>levels[p[1]]-levels[p[0]]>1);
 const NW=vertical?64:154,NH=vertical?154:(annot?78:64),GAP=Math.max(vertical?68:110,longPaths.length*9+40),pitch=NW+GAP,top=40+longPaths.length*26,spread=vertical?174:(annot?112:100);
 const W=Math.max(vertical?180:350,48+NW+(groups.length-1)*pitch),H=top+Math.max(spread,...groups.map(g=>g.length*spread))+28,coords={};
 const point=(x,y)=>vertical?[y,x]:[x,y],xy=(x,y)=>point(x,y).join(" ");
 const horizontal=x=> (vertical?" V ":" H ")+x, perpendicular=y=>(vertical?" H ":" V ")+y;
 const [viewW,viewH]=point(W,H);
 groups.forEach((g,i)=>g.forEach((x,j)=>coords[x.id]=[24+NW/2+i*pitch,top+(j+.5)*(H-top-28)/g.length]));
 const ports=(id,other,side,i)=>{const arr=E.map((p,k)=>({p,k})).filter(({p})=>p[side===0?0:1]===id).sort((a,b)=>coords[a.p[1-side]][1]-coords[b.p[1-side]][1]||a.k-b.k);return (arr.findIndex(x=>x.k===i)-(arr.length-1)/2)*Math.min(11,44/Math.max(1,arr.length-1));};
 const lines=E.map(([a,b],i)=>{
    const [xa,ya]=coords[a],[xb,yb]=coords[b],x1=xa+NW/2,y1=ya+ports(a,b,0,i),x2=xb-NW/2,y2=yb+ports(b,a,1,i);
    let d,lx,ly;const lane=longPaths.findIndex(x=>x.i===i);
    if(lane>=0){const y=25+lane*26,offset=12+lane*8;d="M "+xy(x1,y1)+horizontal(x1+offset)+perpendicular(y)+horizontal(x2-offset)+perpendicular(y2)+horizontal(x2);lx=(x1+x2)/2;ly=y-5;}
    else{const mid=(x1+x2)/2;d="M "+xy(x1,y1)+" C "+xy(mid,y1)+", "+xy(mid,y2)+", "+xy(x2,y2);lx=mid;ly=(y1+y2)/2-5;}
    [lx,ly]=point(lx,ly);
    const isV=i>=state.paths.length,text=!isV&&annot?.edge?annot.edge(a,b):"";
    return '<g data-edge="'+a+'-'+b+'"'+(isV?' data-hoc="1"':"")+'><title>'+esc(label(a)+" → "+label(b)+(isV?" (forma el constructo de segundo orden)":""))+'</title><path d="'+d+'" fill="none" stroke="'+(isV?"#1A1A1A":"#C8102E")+'" stroke-width="'+(isV?1.6:2)+'"'+(isV?' stroke-dasharray="5 4"':"")+' marker-end="url(#'+(isV?arrow+"-h":arrow)+')"/>'+
      (text?'<text x="'+lx+'" y="'+ly+'" font-size="12" font-weight="700" fill="#1A1A1A" stroke="#fff" stroke-width="3" paint-order="stroke" text-anchor="middle">'+esc(text)+'</text>':"")+'</g>';
 }).join("");
 const nodes=c.map(x=>{const [cx,cy]=point(...coords[x.id]),[nw,nh]=point(NW,NH),name=x.name.length>21?x.name.slice(0,20)+"…":x.name,extra=annot?.node?annot.node(x.id):"";
   return '<g data-node="'+x.id+'"><title>'+esc(x.name)+'</title><rect x="'+(cx-nw/2)+'" y="'+(cy-nh/2)+'" width="'+nw+'" height="'+nh+'" fill="#F5F0E8" stroke="#1A1A1A" stroke-width="1.5"/><text x="'+cx+'" y="'+(cy-(extra?9:3))+'" font-size="13" font-weight="800" text-anchor="middle">'+esc(name)+'</text><text x="'+cx+'" y="'+(cy+(extra?9:17))+'" font-size="11" fill="#3F4A5A" text-anchor="middle">'+(isHoc(x)?'HOC · Modo '+x.hmode:x.type+' · '+x.items.length+' ítems')+'</text>'+
     (extra?'<text x="'+cx+'" y="'+(cy+27)+'" font-size="12" font-weight="700" fill="#C8102E" text-anchor="middle">'+esc(extra)+'</text>':"")+'</g>';
 }).join("");
 return '<svg class="graph" role="img" aria-label="Modelo estructural con '+state.paths.length+' trayectorias" width="'+viewW+'" height="'+viewH+'" viewBox="0 0 '+viewW+' '+viewH+'"><defs><marker id="'+arrow+'" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L7 4L0 8Z" fill="#C8102E"/></marker><marker id="'+arrow+'-h" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L7 4L0 8Z" fill="#1A1A1A"/></marker></defs>'+lines+nodes+'</svg>';
}
function graph(vertical=window.matchMedia?.("(max-width: 560px)").matches||false){
 const c=state.constructs, targets=["graph","graph-zoom"];
 $("graph-count").textContent=state.paths.length+" relaciones";
 if(!c.length){targets.forEach(id=>$(id).innerHTML='<p class="hint">Añada constructos para visualizar el modelo.</p>');return;}
 for(const target of targets){
   const svg=modelSvg(vertical,"arrow-"+target);
   $(target).innerHTML=target==="graph"?chartPreview(svg,"Modelo estructural",false) : svg;
 }
}
window.matchMedia?.("(max-width: 560px)").addEventListener?.("change",()=>graph());
function conditions(){const old=[...$("conditions").querySelectorAll("input:checked")].map(e=>e.value);$("conditions").innerHTML=state.constructs.filter(c=>c.id!==$("outcome").value&&!hocDimIds().has(c.id)).map(c=>'<label class="chk"><input type="checkbox" value="'+c.id+'" '+(old.includes(c.id)?"checked":"")+'> '+esc(c.name)+'</label>').join("");}
$("outcome").onchange=()=>{$("outcome").dataset.user="1";conditions();invalidateNCA();};
/* Resultado por defecto en NCA: el último constructo endógeno final (recibe trayectorias y no emite ninguna), no el primero de la lista. */
function defaultOutcome(){const dims=hocDimIds();return state.constructs.filter(x=>!dims.has(x.id)&&state.paths.some(p=>p[1]===x.id)&&!state.paths.some(p=>p[0]===x.id)).at(-1)?.id||"";}
function invalidateNCA(){state.nca=null;reportState();$("nca-results").innerHTML="";audit();}
for(const id of ["ceiling","perms","necessity","nq1","nq2","nq3","confirmed","nca-scope","nca-scale"])$(id).onchange=invalidateNCA;
function ncaScale(){return $("nca-scope").value==="theoretical"?$("nca-scale").value.split(",").map(Number):null;}
$("nca-scope").addEventListener("change",()=>{const t=$("nca-scope").value==="theoretical";$("nca-scale-field").hidden=!t;$("nca-scope-hint").hidden=!t;});
$("conditions").onchange=invalidateNCA;
for(const id of ["engine","estimator","missing","seed","boot"]){$(id).onchange=invalidate;}
if($("boot-custom"))$("boot-custom").addEventListener("change",invalidate);
/* Indica, con el modelo actual, qué programa se usará y por qué. */
function engineNote(){const el=$("engine-note");if(!el)return;const hasF=state.constructs.some(c=>c.type==="F"),plsc=$("estimator")?.value==="plsc",hoc=hasHoc(),req=$("engine").value,needR=hasF||plsc||hoc;
  /* Un solo mensaje, sin contradicciones: qué programa hará las cuentas, por qué y qué cambiaría el otro. La técnica (clásico o PLSc) se elige arriba; el programa solo es el software. */
  const why=[plsc?"PLS consistente":"",hasF?"constructos formativos":"",hoc?"constructos de segundo orden":""].filter(Boolean);
  const reason=why.length>1?why.slice(0,-1).join(", ")+" y "+why.at(-1):why[0];
  const local="Ambos programas se ejecutan en este navegador, también en el móvil; los datos no salen del dispositivo.";
  let t;
  if(req==="auto")t=needR?"Programa de cálculo: SEMinR (R), necesario para "+reason+". La primera carga tarda unos segundos y requiere más memoria. "+local:
    "Programa de cálculo: el motor local (Python), más ligero y rápido. Con este modelo, SEMinR (R) daría las mismas estimaciones; elíjalo solo si quiere intervalos bootstrap también para cargas, pesos, HTMT y efectos indirectos y totales. "+local;
  else if(req==="python")t=needR?"<b>No aplicable:</b> el motor local (Python) no calcula "+reason+". Elija «Automático» o «SEMinR (R)».":"Programa de cálculo: el motor local (Python), elegido por usted. "+local;
  else t="Programa de cálculo: SEMinR (R), elegido por usted. La primera carga tarda unos segundos y requiere más memoria. "+local;
  el.innerHTML=t;el.classList.toggle("warn",req==="python"&&needR);}
/* Remuestras: desplegable con valores habituales (hasta 10000) y «Otro valor…», que abre un campo numérico (100-100000). */
/* Remuestras personalizadas (auditoría 2026-12-12, hallazgo 04): se exige un entero entre 100 y 100 000 y no se corrige en silencio.
   strict=false solo para describir el estado (contrato, informe) sin interrumpir; el cálculo siempre usa strict. */
function repsValue(id,strict=true){const sel=$(id);if(sel.value!=="custom")return +sel.value;const raw=String($(id+"-custom").value??"").trim(),v=Number(raw);
  const ok=raw!==""&&Number.isInteger(v)&&v>=100&&v<=100000;
  $(id+"-custom").setAttribute("aria-invalid",ok?"false":"true");
  if(ok)return v;
  if(strict)throw Error("Remuestras personalizadas: escriba un número entero entre 100 y 100 000"+(raw?" (valor actual: «"+raw+"»)":" (el campo está vacío)")+". No se corrige automáticamente para no cambiar el cálculo sin aviso.");
  return null;}
document.addEventListener("change",e=>{const t=e.target;if(t?.classList?.contains("reps-sel")){const c=$(t.id+"-custom");if(c){c.hidden=t.value!=="custom";if(!c.hidden)c.focus();}}});
function contract(){return {version:"0.3.0",source:state.name,sha256:state.hash,n:state.rows.length,missing:$("missing").value,seed:+$("seed").value,estimator:$("estimator")?.value||"pls",bootstrap:repsValue("boot",false),constructs:state.constructs.map(c=>({...c,indicators:c.items.map(i=>state.headers[i])})),paths:state.paths,requestedEngine:$("engine").value,engine:state.result?.engine||null,estimator_label:($("estimator")?.value==="plsc"?"PLSc: reflective common factors (Dijkstra-Henseler); formative composites Mode B":"PLS composites Mode A / Mode B"),alpha:.05};}
function prepared(selection=state.rows.map((_,i)=>i),groupCodes=null){if(!state.rows.length||state.constructs.length<2||!state.paths.length)throw Error("Importe datos y defina al menos dos constructos y una trayectoria.");topo();const c=state.constructs;const dimIds=hocDimIds();for(const x of c){if(isHoc(x)){if(!x.dims||x.dims.length<2||x.dims.some(d=>!c.some(y=>y.id===d&&!isHoc(y))))throw Error("El constructo de segundo orden "+x.name+" necesita al menos dos dimensiones de primer orden.");if(cfgPlsc())throw Error("Los constructos de segundo orden no están disponibles con PLSc.");}else if(!x.items.length)throw Error("Asigne indicadores a "+x.name+".");if(dimIds.has(x.id)){if(state.paths.some(p=>p.includes(x.id)))throw Error("La dimensión "+x.name+" no puede tener trayectorias propias; relacione el constructo de segundo orden.");continue;}if(!state.paths.some(p=>p.includes(x.id)))throw Error("Constructo aislado: "+x.name);if(x.type==="F"&&x.items.length<2)throw Error("Mode B requiere al menos dos indicadores.");}const indices=[...new Set(c.flatMap(x=>x.items))];let rows=selection.map(index=>indices.map(i=>numeric(state.rows[index][i])));if(rows.some(r=>r.some(Number.isNaN)))throw Error("Indicador no numérico.");const missingByItem=indices.map((id,j)=>{const count=rows.reduce((n,row)=>n+(row[j]===null),0);return {indicator:"I"+id,missing_count:count,missing_percent:100*count/rows.length};});const missing=rows.filter(r=>r.includes(null)).length;if(missing&&$("missing").value==="reject")throw Error(missing+" casos incompletos. Defina el tratamiento.");const kept=rows.flatMap((r,i)=>r.includes(null)?[]:[i]);rows=kept.map(i=>rows[i]);if(rows.length<=Math.max(10,indices.length))throw Error("Casos insuficientes para la estimación configurada.");for(let j=0;j<indices.length;j++)if(new Set(rows.map(r=>r[j])).size<2)throw Error("Indicador constante: "+state.headers[indices[j]]);const seed=+$("seed").value;if(!Number.isInteger(seed)||seed<1||seed>2147483647)throw Error("Semilla inválida.");const columns=indices.map(i=>"I"+i);const groups=groupCodes?kept.map(i=>groupCodes[i]):null;return {data:groups?csv([...columns,"GROUP"],rows.map((r,i)=>[...r,groups[i]])):csv(columns,rows),n:rows.length,missing,groups,missingByItem,initial:selection.length,sourceRows:kept.map(i=>selection[i]+1)};}
const pTxt=p=>Number.isFinite(p)?(p<.001?"< 0,001":"= "+resultNumber.format(p)):"—";
const rstr=s=>JSON.stringify(String(s)); // Only internal identifiers enter formulas.
/* Estimador: «pls» = compuestos (Modo A para R, Modo B para F); «plsc» = PLS consistente (Dijkstra y Henseler, 2015):
   los bloques R se declaran con reflective() y SEMinR aplica la corrección PLSc a cargas y trayectorias (factores comunes).
   Los bloques F siguen siendo compuestos en Modo B. Validado contra cSEM::csem(.disattenuate = TRUE) en test_R.R. */
function makeR(nca=false){const prep=prepared(),cfg=contract(),plsc=cfg.estimator==="plsc";const items=c=>'c('+c.items.map(i=>'"I'+i+'"').join(",")+')';
 const mm=[...cfg.constructs.filter(c=>!isHoc(c)),...cfg.constructs.filter(isHoc)].map(c=>isHoc(c)?'higher_composite("'+c.id+'", c('+c.dims.map(d=>'"'+d+'"').join(",")+'), weights = '+(c.hmode==="B"?"regression_weights":"correlation_weights")+')':plsc&&c.type==="R"?'reflective("'+c.id+'", '+items(c)+')':'composite("'+c.id+'", '+items(c)+', weights = '+(c.type==="R"?"mode_A":"mode_B")+')').join(",\n  ");const sm=cfg.paths.map(p=>'paths(from="'+p[0]+'", to="'+p[1]+'")').join(",\n  ");let code='library(seminr)\nlibrary(jsonlite)\nset.seed('+cfg.seed+')\nanalysis_data <- read.csv("analysis_data.csv", check.names=FALSE)\nstopifnot(all(complete.cases(analysis_data)))\nmm <- constructs(\n  '+mm+'\n)\nsm <- relationships(\n  '+sm+'\n)\nfit <- '+(plsc?'withCallingHandlers(estimate_pls(data=analysis_data, measurement_model=mm, structural_model=sm), warning=function(w) { plsc_warnings <<- c(plsc_warnings, conditionMessage(w)); invokeRestart("muffleWarning") })':'estimate_pls(data=analysis_data, measurement_model=mm, structural_model=sm)')+'\ns <- summary(fit)\n';if(plsc)code=code.replace("\nfit <- ","\nplsc_warnings <- character()\nfit <- ");
 const fitCode=code.slice(0,code.lastIndexOf("s <- summary(fit)"));
 const reflective=cfg.constructs.filter(c=>c.type==="R"&&c.items.length>1).map(c=>c.id);const formative=cfg.constructs.filter(c=>c.type==="F").map(c=>c.id);const vec=a=>'c('+a.map(rstr).join(",")+')';code+='ref <- '+vec(reflective)+'\nform <- '+vec(formative)+'\n';
 code+='as_table <- function(x) { if(is.null(x)) return(NULL); x <- as.data.frame(x); data.frame(Termino=rownames(x), x, check.names=FALSE, row.names=NULL) }\nsubrows <- function(x, ix) { if(is.null(x)||!length(ix)) return(NULL); x[intersect(rownames(x),ix),,drop=FALSE] }\nht <- s$validity$htmt\nif (!is.null(ht)) ht <- ht[intersect(rownames(ht),ref),intersect(colnames(ht),ref),drop=FALSE]\n';
 code+='out <- list(version=as.character(packageVersion("seminr")), R=R.version.string, paths=as_table(s$paths), loadings=as_table(s$loadings), reliability=as_table(subrows(s$reliability,ref)), HTMT=as_table(ht), weights=as_table(s$weights), f2=as_table(s$fSquare), total=as_table(s$total_effects))\n';
 /* PLSc: admisibilidad de la estimación principal (avisos de SEMinR 2.6.0; con 2.4.2, que no avisa, cargas estandarizadas > 1 y ρA fuera de (0, 1]). */
 if(plsc)code+=PLSC_ADMISSIBILITY_R;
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
const WEBR_VERSION="0.5.4";
// IDBFS utiliza el punto de montaje como nombre de base de datos. El esquema
// separa la biblioteca de otras apps, versiones de WebR y datos de análisis.
const R_CACHE_PATH="/mediaPLS-packages-webr-"+WEBR_VERSION+"-v1";
const rCaches=new WeakMap();
// Inventario de los archivos persistidos por IDBFS en WebR 0.5.4. No
// abre el motor R ni considera instalados los paquetes de la sesión temporal.
function storedRPackages() {
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(R_CACHE_PATH);
  let settled=false,absent=false;
  const done=(value,error)=>{if(settled)return;settled=true;error?reject(error):resolve(value);};
  req.onupgradeneeded=()=>{absent=true;req.transaction.abort();};
  req.onblocked=()=>done(null,Error("La biblioteca está ocupada"));
  req.onerror=()=>absent?done([]):done(null,req.error);
  req.onsuccess=()=>{
   const db=req.result;
   if(settled){db.close();return;}
   if(!db.objectStoreNames.contains("FILE_DATA")){db.close();done(null,Error("Biblioteca incompatible"));return;}
   db.onversionchange=()=>{db.close();done(null,Error("Biblioteca en actualización"));};
   let tx;
   try{tx=db.transaction("FILE_DATA","readonly");}
   catch(e){db.close();done(null,e);return;}
   const records=tx.objectStore("FILE_DATA"), pkgs=[];
   const prefix=R_CACHE_PATH+"/";
   const cursor=records.openKeyCursor(IDBKeyRange.bound(prefix,prefix+"\uffff"));
   tx.oncomplete=()=>{db.close();done(pkgs.sort((a,b)=>a.name.localeCompare(b.name)));};
   tx.onabort=tx.onerror=()=>{db.close();done(null,tx.error||Error("Lectura incompleta"));};
   cursor.onsuccess=()=>{
    const row=cursor.result;
    if(!row)return;
    const match=/^([A-Za-z][A-Za-z0-9.]*)\/DESCRIPTION$/.exec(String(row.key).slice(prefix.length));
    if(match){
     const read=records.get(row.key);
     read.onsuccess=()=>{
      if(!read.result?.contents)return;
      const desc=new TextDecoder().decode(read.result.contents);
      if(/^Package:[ \t]*(.+)$/m.exec(desc)?.[1]?.trim()!==match[1])return;
      pkgs.push({name:match[1],version:/^Version:[ \t]*(.+)$/m.exec(desc)?.[1]?.trim()||""});
     };
    }
    row.continue();
   };
  };
 });
}
let rInventoryRequest=0;
async function refreshRInventory(){
 const inventory=$("r-cache-inventory");
 if(!inventory||clearingRCache)return;
 const request=++rInventoryRequest;
 inventory.textContent="Comprobando los paquetes guardados…";
 try {
  const values=await storedRPackages();
  if(request!==rInventoryRequest)return;
  if(!values.length){inventory.textContent="No hay paquetes guardados en este perfil.";return;}
  inventory.textContent="Guardados ("+values.length+", incluidas las dependencias): "+values.map(x=>x.name+(x.version?" "+x.version:"")).join(", ")+".";
 }catch{
  if(request===rInventoryRequest)inventory.textContent="No se ha podido leer la biblioteca guardada en este navegador.";
 }
}
function lockRCache(signal) {
 // Algunos navegadores pueden lanzar SecurityError ya al leer IndexedDB.
 try{if(!globalThis.indexedDB||!globalThis.navigator?.locks)return Promise.resolve(null);}
 catch{return Promise.resolve(null);}
 return new Promise(resolve=>{
  let release;
  const hold=new Promise(done=>{release=done;});
  // No se espera a otra pestaña: se conserva la instalación temporal.
  const abort=()=>{release();resolve(null);};
  if(signal?.aborted){abort();return;}
  signal?.addEventListener("abort",abort,{once:true});
  Promise.resolve().then(()=>navigator.locks.request(R_CACHE_PATH,{ifAvailable:true},lock=>{
   signal?.removeEventListener("abort",abort);
   if(!lock||signal?.aborted){abort();return;}
   resolve(release);
   return hold;
  })).catch(()=>{signal?.removeEventListener("abort",abort);abort();});
 });
}
function closeR(r) {
 if(!r)return;
 try{r.close();}
 finally{rCaches.get(r)?.release();rCaches.delete(r);}
}
async function prepareRCache(r,job) {
 const release=await lockRCache(job.signal);
 if(!release)return;
 if(job.signal.aborted){release();return;}
 const cache={release,enabled:false};
 rCaches.set(r,cache);
 try{
  job.stage("Abriendo la biblioteca local de R");
  await job.wait(r.FS.mkdir(R_CACHE_PATH));
  await job.wait(r.FS.mount("IDBFS",{},R_CACHE_PATH));
  await job.wait(r.FS.syncfs(true));
  await job.wait(r.evalRVoid('.libPaths(c("'+R_CACHE_PATH+'", .libPaths()))'));
  cache.enabled=true;
 }catch(e){
  if(job.signal.aborted)throw e;
  // Mantener el R original aunque el almacenamiento esté bloqueado.
  job.stage("Biblioteca local no disponible · sesión temporal");
 }
}
async function ensureRPackages(r,packages,job) {
 let dirty=false;
 for(const p of packages){
  job.stage("Comprobando paquete "+p);
  const pkg=JSON.stringify(p);
  const available=()=>job.wait(r.evalRBoolean("requireNamespace("+pkg+", quietly=TRUE)"));
  if(await available())continue;
  const cache=rCaches.get(r);
  if(cache?.enabled){
   try{
    job.stage("Instalando paquete "+p+" en la biblioteca local");
    // Una imagen WORKERFS montada no se guarda en IDBFS. Extraer el mismo
    // binario del repositorio de WebR sí conserva los archivos de biblioteca.
    await job.wait(r.installPackages([p],{mount:false}));
    if(await available()){
     dirty=true;
     continue;
    }
   }catch(e){if(job.signal.aborted)throw e;}
   cache.enabled=false;
   await job.wait(r.evalRVoid('.libPaths(setdiff(.libPaths(), "'+R_CACHE_PATH+'"))'));
  }
  job.stage("Instalando paquete "+p+" para esta sesión");
  await job.wait(r.installPackages([p]));
  if(!(await available()))throw Error("Paquete no disponible en WebR: "+p+". Descargue el script para ejecutarlo en R de escritorio.");
 }
 if(dirty&&rCaches.get(r)?.enabled){
  try{
   job.stage("Guardando la biblioteca local de R");
   await job.wait(r.FS.syncfs(false));
   if($("r-cache-inventory")?.closest("details")?.open)void refreshRInventory();
  }catch(e){
   if(job.signal.aborted)throw e;
   job.stage("Paquetes listos · no se pudieron guardar para otra visita");
  }
 }
 return r;
}
async function getR(packages,job) {
 job.backend="r";
 if(!runtime){
  job.stage("Cargando R en el navegador");
  const {WebR,ChannelType}=await job.wait(import("https://webr.r-wasm.org/v"+WEBR_VERSION+"/webr.mjs"));
  const r=new WebR({channelType:ChannelType.PostMessage});
  runtime=r;
  const initialized=r.init().then(()=>{
   if(job.signal.aborted && runtime!==r)closeR(r);
  });
  try{await job.wait(initialized);await prepareRCache(r,job);}
  catch(e){if(runtime===r){runtime=null;closeR(r);}throw e;}
  void readRProgress(r);
 }
 return ensureRPackages(runtime,packages,job);
}
let clearingRCache=false;
async function clearRCache() {
 if(busy||clearingRCache)return;
 const out=$("r-cache-status");
 clearingRCache=true;
 clearRCacheButton.setAttribute("aria-disabled","true");
 rInventoryRequest++;
 if($("r-cache-inventory"))$("r-cache-inventory").textContent="Actualizando el inventario…";
 out.textContent="Limpiando la biblioteca local de R…";
 try{
  // Si el motor actual conserva el bloqueo, cerrarlo antes de solicitarlo.
  // Los resultados ya calculados se mantienen en el estado JavaScript.
  const r=runtime;
  runtime=fittedRuntime=null;
  closeR(r);
  const release=await lockRCache();
  if(!release){out.textContent="No se pudo limpiar la biblioteca. Si mediaPLS está abierta en otra pestaña, ciérrela y vuelva a intentarlo.";return;}
  try{
   await new Promise((ok,fail)=>{
    const req=indexedDB.deleteDatabase(R_CACHE_PATH);
    // El borrado sigue pendiente: se mantiene el bloqueo de la biblioteca,
    // no el de la app. Otro análisis puede usar un WebR temporal.
    req.onblocked=()=>{out.textContent="Borrado pendiente. Cierre las otras pestañas de mediaPLS para completarlo. Puede seguir analizando y exportando."};
    req.onsuccess=()=>ok();
    req.onerror=()=>fail(req.error);
   });
   out.textContent="Paquetes eliminados. Se descargarán cuando vuelvan a ser necesarios.";
  }finally{release();}
 }catch{out.textContent="No se pudo limpiar la biblioteca. Puede eliminarla desde los ajustes de datos del sitio.";}
 finally{clearingRCache=false;clearRCacheButton.removeAttribute("aria-disabled");void refreshRInventory();}
}
// Una pestaña puede conservar el HTML anterior al despliegue.
const clearRCacheButton=$("clear-r-cache");
if(clearRCacheButton)clearRCacheButton.onclick=clearRCache;
const rInventoryDetails=$("r-cache-inventory")?.closest("details");
rInventoryDetails?.addEventListener("toggle",()=>{if(rInventoryDetails.open)void refreshRInventory();});
function pretty(v){if(v===null||v===undefined)return "—";if(typeof v==="number")return Number.isFinite(v)?(Math.abs(v)<.001&&v!==0?v.toExponential(2):v.toFixed(3)).replace(".",","):"—";return String(v).replace(/\bC\d+\b/g,label).replace(/\bI(\d+)\b/g,(_,i)=>state.headers[+i]||"I"+i);}
const resultLabels={
  Termino:"Término", construct:"Constructo", indicator:"Indicador", variable:"Variable", source_row:"Fila de datos original",
  path:"Trayectoria", from:"Origen", to:"Destino", outcome:"Resultado", predictor:"Predictor",
  condition:"Condición", metric:"Estadístico", value:"Valor", estado:"Nota",
  "No.":"N.º", Missing:"Ausentes", Mean:"Media", Median:"Mediana", Min:"Mínimo",
  Max:"Máximo", "Std.Dev.":"Desv. típica", Kurtosis:"Curtosis", Skewness:"Asimetría",
  beta:"β", R2:"R²", loading:"Carga", weight:"Peso", p_value:"Valor p",
  missing_count:"Ausentes", missing_percent:"Ausentes (%)",
  nboot:"Válidas", nboot_requested:"Solicitadas", nboot_converged:"Ajustes convergentes", nboot_dropped:"Descartadas",
  nboot_minimum:"Mínimo de válidas", valid_boot:"Remuestras válidas",
  moderator:"Moderador (DE)", slope:"Pendiente", lower:"Límite inferior", upper:"Límite superior",
  p_holm:"p ajustada (Holm)", beta_a:"β grupo A", beta_b:"β grupo B", delta:"Δβ (A − B)",
  correlation:"Correlación", dif_media:"Δ media", dif_logvar:"Δ log-varianza", p_compositional:"p composición", p_mean:"p medias", p_variance:"p varianzas",
  outcome_level_pct:"Nivel objetivo (%)", required_condition_pct:"Mínimo requerido (%)",
  required_condition_actual:"Mínimo requerido (puntuación)", pct_cases_below:"Casos por debajo (%)",
  n_cases_below:"Casos por debajo", effect_size_label:"Magnitud", ceiling_zone:"Área de techo",
  ceiling_technique:"Línea de techo", scope:"Alcance", scope_area:"Área del alcance",
  permutations:"Permutaciones", n_peers:"Puntos de techo", technique:"Técnica",
  importance_std:"Importancia (est.)", importance:"Importancia", performance:"Desempeño (0-100)", prioridad:"Prioridad",
  necesidad:"Necesidad (NCA)", nivel_requerido_pct:"Nivel requerido (%)", casos_bajo_pct:"Casos por debajo (%)",
  potencia:"Potencia", d_objetivo:"d objetivo", adecuada:"Adecuada (≥ 0,80)", n:"n",
  veredicto_base:"Necesaria (base)", c2_alcance_teorico:"2 · Alcance teórico", c2_d_teorico:"d con alcance teórico",
  c3_d_alternativo_0_20:"3 · d ≥ 0,20", c4_p_alternativo_0_01:"4 · p < 0,01", c6_nivel_requerido_50_80_90:"6 · Nivel requerido (50/80/90 %)",
  c1_ceiling_alternativo:"1 · CR-FDH (R)", d_cr_fdh:"d con CR-FDH", c5_sin_atipicos:"5 · Sin atípicos (R)", n_atipicos:"Atípicos", d_sin_atipicos:"d sin atípicos", atipicos_estado:"Estado de atípicos", atipicos_error:"Motivo del fallo",
  coherente_con_base:"Coherente con la base",
  Q2_no_positivo:"Indicadores con Q² ≤ 0", evaluable:"Evaluable", c_corr:"c (correlación)", c_perm_media:"c media permutación", c_q05:"Percentil 5", p_composicional:"p composicional", paso2:"Paso 2", paso2_estado:"Estado del paso 2",
  perm_solicitadas:"Permutaciones solicitadas", perm_validas:"Permutaciones válidas", perm_descartadas:"Permutaciones descartadas",
  dif_media:"Δ media", media_ic_inf:"Ref. inf. Δ media", media_ic_sup:"Ref. sup. Δ media", p_media:"p medias",
  dif_logvar:"Δ log-varianza", var_ic_inf:"Ref. inf. Δ var.", var_ic_sup:"Ref. sup. Δ var.", p_varianza:"p varianzas",
  paso3_media:"Paso 3 (medias)", paso3_var:"Paso 3 (varianzas)", resultado:"Resultado", perm_varianza_validas:"Permutaciones con varianzas definidas", perm_varianza_indefinidas:"Permutaciones con varianza nula", paso3_var_estado:"Estado del paso 3 (varianzas)",
  alpha:"α bruto (Python) / α de SEMinR (R)", alpha_std:"α estandarizado", mape_n:"Casos MAPE", mape_zeros:"Ceros omitidos", rhoA:"ρA", rhoC:"ρC (fiabilidad compuesta)", loading_min:"Carga mínima", loading_max:"Carga máxima",
  boot_se:"Error típico (bootstrap)", p_two:"Valor p", "ci2.5":"IC 95 % inf.", "ci97.5":"IC 95 % sup.", evidencia:"Evidencia",
  X:"X (origen)", M:"M (mediador)", Y:"Y (resultado)", indirect:"Efecto indirecto", direct:"Efecto directo", total_effect:"Efecto total",
  significativo:"IC sin el cero", indicadores:"Indicadores", PLS_mejor_que_LM:"Indicadores con PLS mejor que LM", valoracion:"Valoración",
  PLS_RMSE:"RMSE PLS", PLS_MAE:"MAE PLS", Q2_predict:"Q²predict", LM_RMSE:"RMSE LM", LM_MAE:"MAE LM",
  RMSE_difference_PLS_minus_LM:"Δ RMSE (PLS − LM)", MAE_difference_PLS_minus_LM:"Δ MAE (PLS − LM)", MEAN_RMSE:"RMSE de la media",
  PLS_MAPE:"MAPE PLS (%)", LM_MAPE:"MAPE LM (%)", RMSE_in:"RMSE dentro de muestra", MAE_in:"MAE dentro de muestra",
  RMSE_out:"RMSE fuera de muestra", MAE_out:"MAE fuera de muestra", benchmark:"Referencia", loss_PLS:"Pérdida PLS",
  loss_benchmark:"Pérdida de la referencia", diferencia:"Diferencia", p_one:"p unilateral", weight_rescaled:"Peso reescalado",
  magnitud:"Magnitud", veredicto:"Veredicto", f2:"f²", segmento:"Segmento", proporcion_pct:"Proporción (%)", tamano_min_pct:"Segmento menor (% asignados)", asignados:"Personas asignadas", asignados_pct:"Personas asignadas (%)", peso_mezcla_pct:"Peso de la mezcla (%)", inicios:"Inicios", inicios_convergidos:"Inicios convergidos", iteraciones:"Iteraciones del EM", convergencia:"Convergencia",
  medida:"Medida", casos:"Casos", porcentaje:"%", patron:"Patrón", pmin:"Coeficiente mínimo a detectar", n_minimo:"n mínimo",
  n_disponible:"Casos completos", constructo:"Constructo", casos_evaluados:"Casos evaluados", en_linea_recta:"En línea recta",
  casos_completos:"Casos completos", atipicos_p001:"Atípicos (p < 0,001)", prueba:"Prueba", estadistico:"Estadístico", gl:"gl",
  indicador:"Indicador", condicion:"Condición", d_preliminar:"d preliminar", delta_R2:"Δ R²", origen:"Origen", destino:"Destino",
  modo:"Modo de medida", n_indicadores:"N.º de indicadores", media:"Media", dt:"DT", minimo:"Mínimo", maximo:"Máximo",
  asimetria:"Asimetría", curtosis_exceso:"Curtosis (exceso)", pct_en_minimo:"% en el mínimo", pct_en_maximo:"% en el máximo", ausentes:"Ausentes",
  n_a:"n grupo A", n_b:"n grupo B", estimate:"Estimación"
};
const isP=k=>/^p(_|\b)|p_value|^p$|valor p/i.test(k);
const resultNumber=new Intl.NumberFormat("es-ES",{minimumFractionDigits:3,maximumFractionDigits:3,useGrouping:false});
const countColumns=new Set(["Q2_no_positivo","perm_solicitadas","perm_validas","perm_descartadas","K","segmento","n","n_atipicos","source_row","row_index","No.","Missing","missing_count","n_peers","permutations","n_cases_below","nboot","nboot_requested","nboot_converged","nboot_dropped","nboot_minimum","valid_boot",
  "casos","n_minimo","n_disponible","casos_evaluados","en_linea_recta","casos_completos","atipicos_p001","indicadores","n_indicadores","ausentes","PLS_mejor_que_LM","n_a","n_b","gl","reps","valid","usable"]);
const resultLabel=key=>Object.hasOwn(resultLabels,key)?resultLabels[key]:pretty(key);
function resultCell(value,key) {
  if(typeof value==="boolean")return value?"Sí":"No";
  if(key==="f2"&&Number.isFinite(value)&&[.02,.15,.35].some(limit=>value<limit&&limit-value<.0005))return String(value).replace(".",",");
  if(key==="d"&&Number.isFinite(value)){
    if([.1,.2].some(limit=>value!==limit&&Math.abs(value-limit)<.005))return String(value).replace(".",",");
    return value.toFixed(2).replace(".",",");
  }
  if(key==="p_value"&&Number.isFinite(value)&&[.01,.05].some(limit=>value!==limit&&Math.abs(value-limit)<.0005))
    return String(value).replace(".",",");
  /* Valores p: por debajo de 0,001 se informa «< 0,001» (la notación exponencial no aporta y confunde a quien no es estadístico). */
  if(isP(key)&&typeof value==="number"&&Number.isFinite(value)&&value<.001)return "< 0,001";
  if(typeof value==="number"&&Number.isFinite(value)) {
    if(countColumns.has(key))return String(value);
    if(value!==0&&Math.abs(value)<.001)return value.toExponential(2).replace(".",",");
    return resultNumber.format(Object.is(value,-0)?0:value);
  }
  return pretty(value);
}

/* ---- Umbrales críticos y lectura sencilla (estilo mediaESS) ----
   Cada regla devuelve "ok" (cumple), "warn" (revisar) o "bad" (no cumple). Los umbrales son los habituales
   en la literatura PLS-SEM (Hair et al., 2022; Henseler et al., 2015); son orientativos, no pruebas. */
const FLAG_ICON={ok:"✓",warn:"▲",bad:"✕"};
const FLAG_TEXT={ok:"Cumple",warn:"Revisar",bad:"No cumple"};
const num=v=>typeof v==="number"&&Number.isFinite(v);
const RULES=[
  {id:"loading",match:k=>k==="loading",crit:"carga ≥ 0,708",fn:v=>v>=.708?"ok":v>=.4?"warn":"bad",
   plain:"Una carga alta indica que el indicador representa bien a su constructo. Entre 0,40 y 0,70 o por debajo, revise su contenido y la fiabilidad del bloque; no elimine indicadores de forma mecánica."},
  {id:"rel",match:k=>/^(alpha|rhoc|rho_c|rhoa|rho_a|rhoc|rho_c)$/i.test(k)||/^(alpha|rhoC|rhoA)$/.test(k),crit:"fiabilidad entre 0,70 y 0,95",
   fn:v=>v>=.7&&v<=.95?"ok":(v>=.6&&v<.7)||(v>.95&&v<=.97)?"warn":"bad",
   plain:"La fiabilidad indica si los indicadores miden de forma consistente lo mismo; por encima de 0,95 puede haber indicadores redundantes."},
  {id:"ave",match:k=>/^AVE$/i.test(k),crit:"AVE ≥ 0,50",fn:v=>v>=.5?"ok":"bad",
   plain:"Un AVE de 0,50 o más significa que el constructo explica más de la mitad de la varianza de sus indicadores."},
  {id:"vif",match:k=>/^VIF$/i.test(k),crit:"VIF < 3",fn:v=>v<3?"ok":v<5?"warn":"bad",
   plain:"Un VIF alto indica que los predictores se solapan demasiado (colinealidad); por encima de 5 las estimaciones son inestables."},
  {id:"r2",match:k=>k==="R2",crit:"magnitud: débil ≥ 0,25, moderado ≥ 0,50, sustancial ≥ 0,75",fn:()=>null,mag:v=>v>=.75?"sustancial":v>=.5?"moderado":v>=.25?"débil":"inferior a 0,25",
   plain:"R² es la parte de la variación del constructo que explica el modelo. Las referencias 0,25, 0,50 y 0,75 son convenciones que dependen del campo, no criterios de aceptación: se informan como magnitud, sin marca de cumple o no cumple."},
  {id:"f2",match:(k,t)=>k==="f2"||(/^Tamaños del efecto/.test(t)&&k!=="_row"&&k!=="from"&&k!=="to"),crit:"magnitud: pequeño ≥ 0,02, mediano ≥ 0,15, grande ≥ 0,35",fn:()=>null,mag:v=>v<0?"negativo · revisar":v>=.35?"grande":v>=.15?"mediano":v>=.02?"pequeño":"inferior a 0,02",
   plain:"f² mide cuánto aporta cada predictor al R². Las referencias 0,02, 0,15 y 0,35 son convenciones generales de efecto pequeño, mediano y grande, no criterios de aceptación ni pruebas de significación. Un valor negativo no es una magnitud pequeña: revise el cálculo y el modelo."},
  {id:"htmt",match:(k,t)=>/^HTMT/.test(t)&&!/^Bootstrap/.test(t)&&!["_row","construct"].includes(k),crit:"HTMT puntual < 0,85 (0,85–0,90 revisar)",fn:v=>v<.85?"ok":v<.9?"warn":"bad",
   plain:"HTMT compara constructos entre sí. Entre 0,85 y 0,90 es una señal limítrofe, aceptable si los constructos son conceptualmente muy próximos; desde 0,90 no se cumple ninguno de los dos criterios de Henseler et al. (2015). Confirme con el intervalo bootstrap: su límite superior debe quedar por debajo de 1."},
  {id:"t",match:k=>/^t$|^t[ _]stat|^t statistic/i.test(k),crit:"|t| ≥ 1,96",fn:v=>Math.abs(v)>=1.96?"ok":"bad",
   plain:"Un valor t de 1,96 o más equivale a significación al 5 %."},
  {id:"pmicom",match:(k,t)=>/MICOM/.test(t)&&/^p_(compositional|composicional)$/.test(k),crit:"p > 0,05",fn:v=>v>.05?"ok":"bad",
   plain:"En el paso 2 de MICOM interesa que no haya diferencias significativas: p mayor que 0,05 indica que no se detectó falta de invariancia composicional; sin ella no deben compararse las trayectorias."},
  {id:"pmicom3",match:(k,t)=>/MICOM/.test(t)&&/^p_(media|varianza|mean|variance)$/.test(k),crit:"p > 0,05 (paso 3)",fn:v=>v>.05?"ok":"warn",
   plain:"En el paso 3 de MICOM, un p de 0,05 o menos en medias o varianzas indica que no hay invariancia completa; con la invariancia parcial (pasos 1 y 2) todavía pueden compararse las trayectorias, pero los datos no deben agruparse sin más."},
  {id:"p",match:(k,t)=>isP(k)&&!/^p_(compositional|composicional|media|varianza|mean|variance)$/.test(k)&&!/^Comparación de trayectorias/.test(t),crit:"p < 0,05",fn:v=>v<.05?"ok":"bad",
   plain:"Un valor p inferior a 0,05 indica que el efecto es poco compatible con el azar; no mide su importancia práctica."},
  {id:"q2",match:k=>k==="Q2_predict",crit:"Q² > 0",fn:v=>v>0?"ok":"bad",
   plain:"Q²predict mayor que 0 significa que el modelo predice mejor que limitarse a usar la media."},
  {id:"diffpred",match:k=>k==="RMSE_difference_PLS_minus_LM",crit:"Δ RMSE (PLS − LM) < 0",fn:v=>v<0?"ok":"bad",
   plain:"Si la diferencia es negativa, el modelo PLS comete menos error que un modelo lineal sencillo. La valoración usa el RMSE (Shmueli et al., 2019); el MAE se muestra como contexto y conviene preferirlo si los errores de predicción son muy asimétricos."},
  {id:"nca",match:(k,t)=>k==="d"&&/Necessary|NCA|techo|Efecto|efecto/i.test(t+"")||k==="d",crit:"d ≥ 0,10",fn:v=>v>=.1?"ok":"bad",
   plain:"En NCA, un tamaño del efecto d de 0,10 o más indica una condición necesaria no despreciable (hay que confirmarlo con la prueba de permutación)."},
  {id:"en",match:k=>k==="EN",crit:"EN ≥ 0,50",fn:v=>v>=.5?"ok":"bad",plain:"La entropía normalizada mide la separación entre segmentos; con menos de 0,50 los segmentos se solapan."},
  {id:"seg",match:k=>k==="tamano_min_pct"||k==="proporcion_pct"||k==="asignados_pct",crit:"segmento ≥ 5 % de las personas asignadas",fn:v=>v>=5?"ok":"bad",plain:"Un segmento con menos del 5 % de los casos suele ser espurio."},
  {id:"power",match:k=>k==="potencia",crit:"potencia ≥ 0,80",fn:v=>v>=.8?"ok":v>=.6?"warn":"bad",
   plain:"La potencia es la probabilidad de detectar la condición necesaria si existe: 0,80 o más es el estándar; por debajo, un resultado no significativo no permite descartarla."},
  {id:"coh",match:k=>k==="coherente_con_base"||k==="adecuada",crit:"Sí",fn:v=>v===true?"ok":v===false?"bad":null,plain:""},
  {id:"bool",match:k=>k==="significativo"||/^paso2/.test(k),crit:"Sí",fn:v=>v===true?"ok":v===false?"bad":null,plain:""},
  {id:"bool3",match:k=>/^paso3/.test(k),crit:"Sí",fn:v=>v===true?"ok":v===false?"warn":null,plain:""}
];
function textFlag(key,value){
  if(typeof value!=="string")return null;
  if(key==="resultado")return /^Invariancia total/.test(value)?"ok":/parcial/.test(value)?"warn":"bad";
  if(key==="evidencia")return /^Efecto/.test(value)?"ok":/^Evidencia insuficiente/.test(value)?"bad":"warn";
  if(key==="necesidad")return /^Respaldada/.test(value)?"ok":null;
  if(key==="veredicto")return /^Respaldada/.test(value)?"ok":"bad";
  if(key==="valoracion")return /alto/.test(value)?"ok":/medio/.test(value)?"warn":"bad";
  return null;
}
/* Una celda se marca por su columna; los intervalos se marcan por fila (¿excluyen el cero?). */
/* PLSc inadmisible en la estimación principal: mientras se pintan sus tablas (pantalla e informe) no se marca ningún cumplimiento. */
let estimationFlagsOff=false;
const plscInadmissible=r=>r?.admissibility?.inadmissible===true;
function plscAdmissibilityText(a){
  const parts=[];
  if(Array.isArray(a?.loadings_over_1)&&a.loadings_over_1.length)parts.push("cargas estandarizadas mayores que 1 ("+a.loadings_over_1.map(x=>pretty(x.indicator)+" en "+label(x.construct)+" = "+pretty(x.loading)).join("; ")+")");
  if(Array.isArray(a?.rhoA_out)&&a.rhoA_out.length)parts.push("ρA fuera de (0, 1] ("+a.rhoA_out.map(x=>label(x.construct)+" = "+(Number.isFinite(x.rhoA)?pretty(x.rhoA):"no calculable")).join("; ")+")");
  const warns=[].concat(a?.warnings||[]).filter(Boolean);
  if(!parts.length&&warns.length)parts.push("aviso de SEMinR: «"+warns.join(" ")+"»");
  return "La solución PLSc es inadmisible: "+parts.join(" y ")+". Las cargas, la fiabilidad, el HTMT y las trayectorias de esta estimación no son interpretables como estimaciones consistentes del modelo de factores comunes, por lo que no se marca ningún criterio como cumplido. Las cifras se muestran solo para diagnosticar el problema: no las informe. Revise los indicadores del bloque afectado, el tamaño muestral o use PLS-SEM clásico (compuestos).";
}
function cellFlag(key,value,row,title){
  if(estimationFlagsOff)return null;
  if(/^HTMT/.test(title)&&key===(row.construct??row.Termino??row._row))return null;
  const t=textFlag(key,value);
  if(t)return {flag:t,rule:null};
  if(key==="c_corr"&&num(value))return {flag:row.paso2===false?"bad":row.paso2===null?null:"ok",rule:null};
  if(/^(2\.5|97\.5)\s*%|^ci2\.5$|^ci97\.5$|^lower$|^upper$|^media_ic_|^var_ic_/i.test(key)&&num(value)&&!/HTMT/.test(title)){
    const lo=Object.entries(row).find(([k,v])=>/^(2\.5\s*%|ci2\.5|lower|media_ic_inf|var_ic_inf)/i.test(k)&&num(v)),
      hi=Object.entries(row).find(([k,v])=>/^(97\.5\s*%|ci97\.5|upper|media_ic_sup|var_ic_sup)/i.test(k)&&num(v));
    if(lo&&hi){
      if(/^(media_ic|var_ic)/.test(key)){
        /* MICOM, paso 3: el intervalo es la distribución de permutación bajo igualdad (siempre rodea al cero). Se cumple si la
           diferencia observada cae dentro del intervalo; que el intervalo contenga o no el cero no informa de nada. */
        const pre=key.startsWith("media")?"media":"var",obs=row[pre==="media"?"dif_media":"dif_logvar"],a=row[pre+"_ic_inf"],b=row[pre+"_ic_sup"];
        if(!num(obs)||!num(a)||!num(b))return null;
        const pass=row[pre==="media"?"paso3_media":"paso3_var"]??(obs>=a&&obs<=b);
        return {flag:pass?"ok":"warn",rule:{id:"micomci",crit:"p bilateral de permutación ≥ 0,05",plain:"En el paso 3 de MICOM el intervalo describe las diferencias que cabe esperar por azar si los grupos fueran iguales; la decisión utiliza la proporción de diferencias absolutas al menos tan extremas como la observada."}};
      }
      const excl=lo[1]>0||hi[1]<0;
      return {flag:excl?"ok":"bad",rule:{id:"ci",crit:"IC sin el cero",plain:"Un intervalo de confianza que no contiene el cero indica un efecto distinto de cero; si lo contiene, el efecto no es concluyente."}};
    }
  }
  if(/HTMT/.test(title)&&/^(97\.5\s*%|ci97\.5|upper)/i.test(key)&&num(value))
    return {flag:value<1?"ok":"bad",rule:{id:"htmtci",crit:"Límite superior del IC de HTMT < 1",plain:"Si el límite superior del intervalo bootstrap del HTMT llega a 1 o lo supera, no hay evidencia de que los constructos sean distintos. Un intervalo situado entero por encima de 1 tampoco incluye el 1 y no respalda la validez discriminante."}};
  if(!num(value)&&typeof value!=="boolean")return null;
  if(/^Cargas externas/.test(title)&&value!==0&&typeof row.Termino==="string"){
    /* SEMinR devuelve las cargas como matriz indicador × constructo con ceros fuera del bloque: solo se valora la carga del indicador sobre su propio constructo reflectivo. */
    const c=state.constructs.find(x=>x.id===key&&x.type==="R"&&!isHoc(x)&&x.items.includes(+row.Termino.slice(1)));
    if(!c)return null;
    const rl=RULES.find(r=>r.id==="loading");return {flag:rl.fn(value),rule:rl};
  }
  const rule=RULES.find(r=>r.match(key,title));
  if(!rule)return null;
  /* Una sola prueba por fila: si la fila trae un valor p (t de Student con B − 1 g. l. o unilateral), el |t| ≥ 1,96 de la normal no se
     marca, porque ambos criterios pueden discrepar en el límite. El t de HTMT contrasta HTMT = 0, que no interesa. En CVPAT decide el p unilateral. */
  if(rule.id==="t"&&(/HTMT|^CVPAT/.test(title)||Object.keys(row).some(k=>isP(k)&&num(row[k]))))return null;
  if(rule.id==="p"&&/^CVPAT/.test(title)&&key!=="p_one")return null;
  if(rule.id==='f2'&&key!=='f2'&&value===0)return null;
  const flag=rule.fn(value);
  return flag?{flag,rule}:null;
}
function f2Applicable(row,key){
  if(key==="f2")return true;
  if(typeof row.Termino==="string"&&/^C\d+$/.test(row.Termino)&&/^C\d+$/.test(key))
    return state.paths.some(([from,to])=>from===row.Termino&&to===key);
  return row[key]!==0;
}
const shortKey=k=>({alpha:"α",rhoa:"ρA",rho_a:"ρA",rhoc:"ρC",rho_c:"ρC"})[String(k).toLowerCase()]||resultLabel(k);
const SUMMARY_MATRIX=/^(HTMT|Fornell|Cargas cruzadas)/;
function summaryName(row,key,title){
  if(row.predictor!=null&&row.outcome!=null)return label(String(row.predictor))+" → "+label(String(row.outcome));
  const id=issueRowId(row,title);return SUMMARY_MATRIX.test(title)?id+" – "+label(key):id==="—"?resultLabel(key):id;}
function nameList(a,max=6){if(!a.length)return "";const shown=a.slice(0,max),rest=a.length-shown.length;
  if(rest>0)return shown.join(", ")+" y "+rest+" más";return shown.length>1?shown.slice(0,-1).join(", ")+" y "+shown.at(-1):shown[0];}
function flagSummary(title,rows,columns){
  const stats=new Map(),mags=new Map();
  for(const row of rows)for(const key of columns){
    const mr=RULES.find(q=>q.mag&&q.match(key,title)),mv=row[key];
    if(mr&&num(mv)&&(mr.id!=="f2"||f2Applicable(row,key))){const m=mags.get(mr.id)||{rule:mr,c:new Map()};const lab=mr.mag(mv);m.c.set(lab,(m.c.get(lab)||0)+1);m.max=Math.max(m.max??-Infinity,mv);mags.set(mr.id,m);continue;}
    const r=cellFlag(key,row[key],row,title);
    if(!r||!r.rule||r.rule.id==="bool"||r.rule.id==="bool3")continue;
    if((r.rule.id==="ci"||r.rule.id==="micomci"||r.rule.id==="htmtci")&&/^(97\.5\s*%|ci97\.5|upper|media_ic_sup|var_ic_sup)/i.test(key)&&!/HTMT/.test(title))continue;
    const s=stats.get(r.rule.id)||{rule:r.rule,ok:0,warn:0,bad:0,names:{ok:new Map(),warn:new Map(),bad:new Map()}};
    const nm=summaryName(row,key,title);
    if(SUMMARY_MATRIX.test(title)){const pair=nm.split(" – ").sort().join("|");if(s.pairs?.has(pair))continue;(s.pairs||=new Set()).add(pair);}
    s[r.flag]++;const m=s.names[r.flag];if(!m.has(nm))m.set(nm,[]);m.get(nm).push(key);stats.set(r.rule.id,s);
  }
  const f2Text=c=>{ /* Sustantivo explícito, concordancia en número y orden de mayor a menor magnitud. */
    const pl=n=>n===1?0:1,parts=[];
    for(const [lab,sg,pg] of [["grande","efecto grande","efectos grandes"],["mediano","efecto mediano","efectos medianos"],["pequeño","efecto pequeño","efectos pequeños"],["inferior a 0,02","por debajo de 0,02","por debajo de 0,02"],["negativo · revisar","negativo (revise)","negativos (revise)"]]){
      const n=c.get(lab);if(!n)continue;let t=n+" "+(pl(n)?pg:sg);if(parts.length&&lab!=="inferior a 0,02")t=t.replace(/ efectos? /," ");parts.push(t);}
    return parts.length>1?parts.slice(0,-1).join(", ")+" y "+parts[parts.length-1]:parts[0];};
  const magItems=[...mags.values()].map(m=>({text:m.rule.id==="r2"?"R²: "+[...m.c].map(([l,n])=>n+" "+l).join(", ")+".":"f²: "+f2Text(m.c)+".",
    plain:m.rule.plain+(m.rule.id==="f2"&&m.max>1?" Un f² superior a 1 es matemáticamente posible (f² = ΔR²/(1 − R²) no está acotado), pero un valor tan alto puede indicar solapamiento entre constructos: conviene revisar el VIF y el HTMT.":""),worst:"info"}));
  /* Cada frase nombra los elementos evaluados (trayectoria, constructo, indicador o par), no solo cuántos valores cumplen. */
  return [...magItems,...[...stats.values()].map(s=>{
    /* Si un elemento aporta varios valores al mismo criterio (α, ρA y ρC de un constructo), se indican entre paréntesis. */
    const n=s.ok+s.warn+s.bad,crit=" «"+s.rule.crit+"»",L=f=>nameList([...s.names[f]].map(([nm,keys])=>keys.length>1?nm+" ("+keys.map(shortKey).join(", ")+")":nm));
    let text;
    if(n===1)text=(s.ok?"Cumple el criterio"+crit+": ":s.bad?"No cumple el criterio"+crit+": ":"Requiere revisión"+crit+": ")+L(s.ok?"ok":s.bad?"bad":"warn")+".";
    else if(!s.bad&&!s.warn)text=(n===2?"Los dos":"Los "+n)+" valores cumplen el criterio"+crit+": "+L("ok")+".";
    else text=s.ok+" de "+n+" valores cumplen el criterio"+crit+"."+(s.bad?" No cumple"+(s.bad>1?"n":"")+": "+L("bad")+".":"")+(s.warn?" Requiere"+(s.warn>1?"n":"")+" revisión: "+L("warn")+".":"");
    return {text,plain:s.rule.plain,worst:s.bad?"bad":s.warn?"warn":"ok"};
  })];
}
function readingBlock(summary,extra=[],heading="En palabras sencillas"){
  const items=[...summary.map(s=>'<li'+(FLAG_TEXT[s.worst]?' class="rd-'+s.worst+'"':'')+'>'+esc(s.text)+(s.plain?' <small>'+esc(s.plain)+'</small>':'')+'</li>'),
    ...extra.map(t=>'<li>'+esc(t)+'</li>')];
  const worst=summary.some(s=>s.worst==="bad")?"bad":summary.some(s=>s.worst==="warn")?"warn":summary.some(s=>s.worst==="ok")?"ok":"info";
  return items.length?'<details class="reading rd-'+worst+'"><summary>'+esc(heading)+'</summary><ul>'+items.join("")+'</ul></details>':"";
}
/* Marca C / R / NC: cuadrado relleno del mismo color que el relleno tenue de la celda, del tamaño del texto de la tabla. */
const MARK={ok:"C",warn:"R",bad:"NC"};
const mark=flag=>flag?'<i class="mk mk-'+flag+'" title="'+FLAG_TEXT[flag]+'">'+MARK[flag]+'</i>':"";
const worstFlag=flags=>flags.includes("bad")?"bad":flags.includes("warn")?"warn":flags.includes("ok")?"ok":null;
const MARK_HEAD='<th scope="col" class="mk-col" title="Peor marca de la fila">Criterio</th>';
const FLAG_LEGEND='<div class="modhead"><div class="legend-line"><b>Cómo leer las tablas</b><span class="lg">'+mark("ok")+' cumple</span><span class="lg">'+mark("warn")+' revisar</span><span class="lg">'+mark("bad")+' no cumple</span></div>'+
  '<details class="thresholds"><summary>Umbrales y marcadores</summary><p>El relleno tenue de cada celda usa el mismo color que la marca; la columna «Criterio» resume la fila con su peor marca y, en las matrices, la marca acompaña a cada valor. Criterios orientativos, no veredictos. Carga ≥ 0,708 · fiabilidad 0,70–0,95 · AVE ≥ 0,50 · HTMT &lt; 0,85 (0,85–0,90 revisar; confirme con su IC) · VIF &lt; 3 · p &lt; 0,05 · IC sin el cero. El cuadro «En palabras sencillas» usa verde si se cumplen los criterios resumidos, ámbar si requieren revisión, rojo si alguno no se cumple y gris si solo explica o describe. Una magnitud no equivale a cumplir un criterio.</p></details></div>';
/* Explicación breve de cada resultado al abrir su desplegable: qué es, cómo se calcula y para qué sirve. Conceptos y umbrales según Hair et al. (2022) y las fuentes citadas en el glosario. */
const EXPLAIN=[
 [/^Trayectorias$|^Coeficientes del modelo/,"Coeficientes de regresión estandarizados (β) entre constructos.","Cada constructo endógeno se regresa por mínimos cuadrados sobre sus antecedentes, usando las puntuaciones de los compuestos.","Valorar el signo y la magnitud de cada relación hipotetizada, controlando por los demás predictores. Su significación requiere bootstrap."],
 [/^R²$/,"Proporción de la varianza de un constructo endógeno que explican sus antecedentes en la muestra.","1 − SCE/SCT de su ecuación estructural.","Valorar el poder explicativo dentro de la muestra. No mide la predicción de casos nuevos (véase PLSpredict)."],
 [/^Cargas externas/,"Correlación entre un indicador y la puntuación de su constructo.","Correlación entre el indicador estandarizado y el compuesto estimado.","En un bloque reflectivo, su cuadrado es la varianza del indicador compartida con el constructo (fiabilidad del indicador). En un bloque formativo no se evalúa con el umbral 0,708: se examinan los pesos y el VIF."],
 [/^Fiabilidad y AVE/,"Alfa de Cronbach, ρA y ρC miden la consistencia interna del bloque; el AVE, la varianza media de los indicadores que capta el constructo.","El AVE es la media de las cargas al cuadrado; ρC pondera cada indicador por su carga y ρA (Dijkstra y Henseler, 2015) por los pesos del compuesto.","Comprobar que los indicadores miden de forma coherente un mismo constructo (fiabilidad) y que este explica más de la mitad de su varianza (validez convergente)."],
 [/^HTMT/,"Cociente heterorrasgo-monorrasgo: correlación media entre indicadores de constructos distintos, dividida por la media geométrica de las correlaciones medias dentro de cada constructo.","Se calcula con las correlaciones absolutas entre indicadores. El bootstrap aporta un intervalo de confianza.","Evaluar la validez discriminante: un valor próximo a 1 indica que dos constructos apenas se distinguen. Se espera < 0,85 (0,90 como límite laxo) y un intervalo que no incluya el 1 (Henseler et al., 2015)."],
 [/^Fornell–Larcker/,"Compara la raíz cuadrada del AVE de cada constructo con sus correlaciones con los demás.","Se sitúa √AVE en la diagonal de la matriz de correlaciones entre constructos.","Criterio clásico de validez discriminante: un constructo debe compartir más varianza con sus indicadores que con otros constructos. Detecta mal la falta de validez discriminante; úsese junto con el HTMT."],
 [/^Cargas cruzadas/,"Correlación de cada indicador con todos los constructos del modelo.","Correlación entre el indicador y cada puntuación de constructo.","Un indicador debe cargar más sobre su constructo que sobre los demás. Es una comprobación complementaria y poco sensible."],
 [/^Pesos externos|^Bootstrap de pesos/,"Coeficientes con que cada indicador entra en la puntuación de su compuesto.","Modo A: correlación del indicador con la aproximación interna. Modo B: regresión múltiple del constructo sobre sus indicadores.","En bloques formativos, un peso pequeño o no significativo invita a revisar el contenido del indicador; no justifica eliminarlo de forma mecánica."],
 [/^VIF formativo/,"Factor de inflación de la varianza de cada indicador respecto a los demás indicadores del bloque.","1/(1 − R²) al regresar el indicador sobre los restantes del bloque.","Detectar colinealidad entre indicadores formativos, que vuelve inestables los pesos. Referencia: < 3 (preferible) y < 5 (tolerable)."],
 [/^VIF estructural/,"Factor de inflación de la varianza de cada predictor de un constructo endógeno.","1/(1 − R²) al regresar cada predictor sobre los demás de la misma ecuación.","Detectar colinealidad entre predictores, que inestabiliza las trayectorias. Referencia: < 3 (preferible) y < 5 (tolerable)."],
 [/^Tamaños del efecto f²/,"Cambio en R² al omitir un predictor, relativo a la varianza no explicada.","(R² con el predictor − R² sin él) / (1 − R² con el predictor), reestimando el modelo sin la trayectoria.","Valorar cuánto aporta cada predictor, más allá de su significación. Referencias: 0,02 pequeño, 0,15 mediano y 0,35 grande."],
 [/^Efectos totales|^Bootstrap de efectos totales/,"Efecto directo más todos los efectos indirectos entre dos constructos.","Suma del coeficiente directo y de los productos de coeficientes de cada cadena de mediación.","Valorar la influencia global de un constructo sobre otro, incluida la que pasa por mediadores."],
 [/^Efectos indirectos/,"Efecto de un constructo sobre otro a través de uno o más mediadores.","Producto de las trayectorias de la cadena; su incertidumbre se evalúa con bootstrap.","Valorar la mediación. Un indirecto distinto de cero no indica por sí solo mediación completa: hay que mirar también el efecto directo."],
 [/^Bootstrap de /,"Distribución de cada estimación en muestras aleatorias con reemplazo de los datos.","Se reestima el modelo en cada remuestra del mismo tamaño que la original y se toman los percentiles 2,5 y 97,5.","Obtener error típico, valor t e intervalo de confianza sin suponer normalidad. Si el intervalo del 95 % no contiene el cero, el efecto se distingue de cero."],
 [/^Remuestras/,"Recuento de remuestras bootstrap solicitadas y válidas.","Una remuestra es válida si el algoritmo converge y la solución es admisible.","Comprobar que la inferencia descansa en suficientes remuestras (al menos el 90 % de las solicitadas)."],
 [/^Criterios de información/,"AIC y BIC ponderan el ajuste de un modelo y su complejidad.","Combinan la suma de cuadrados de los residuos de cada ecuación con el número de predictores y, el BIC, con ln n.","Comparar modelos alternativos sobre los mismos datos: gana el valor menor. No tienen sentido de forma aislada."],
 [/^Predicción fuera de muestra|^Valoración por constructo|^Ajuste dentro de muestra/,"PLSpredict: capacidad del modelo para predecir casos que no se usaron en la estimación.","Validación cruzada en k pliegues: se estima con los de entrenamiento y se predicen los reservados. RMSE y MAE miden el error; Q²predict lo compara con la media de entrenamiento.","Valorar la validez predictiva. PLS debe superar a un modelo lineal sencillo (LM) en la mayoría de los indicadores (Shmueli et al., 2019)."],
 [/^CVPAT/,"Prueba formal de si el error de predicción del modelo es menor que el de una referencia.","Pérdida cuadrática por caso en validación cruzada y prueba t emparejada de la diferencia frente a la media (IA) y frente al modelo lineal (LM).","Pasar de «predice mejor» a «predice significativamente mejor» (Liengaard et al., 2021). Superar a IA es un mínimo; la prueba relevante es el LM."],
 [/^Índice de mediación moderada|^Efectos indirectos condicionales/,"Mediación moderada: el efecto indirecto cambia con el nivel de un moderador.","El índice es el producto del coeficiente de interacción del tramo moderado por el del otro tramo; el IC se obtiene por bootstrap.","Comprobar si la mediación depende del moderador: si el intervalo del índice excluye el cero, el efecto indirecto difiere entre niveles (Hayes, 2015)."],
 [/^Pendientes simples/,"Pendiente de X sobre Y en niveles bajo, medio y alto del moderador.","b₁ + b₃·M, con M en −1 DE, la media y +1 DE.","Interpretar una interacción: líneas no paralelas indican moderación en la muestra; la conclusión exige el IC del coeficiente de interacción."],
 [/^MICOM|^Invariancia de medida/,"Invariancia de medida de los compuestos entre grupos (Henseler et al., 2016).","Paso 2: correlación entre puntuaciones con los pesos de cada grupo, contrastada por permutación. Paso 3: igualdad de medias y varianzas.","Verificar que los grupos entienden el constructo del mismo modo. Con invariancia parcial (pasos 1 y 2) pueden compararse las trayectorias; con la total, agrupar los datos."],
 [/^Comparación de trayectorias/,"Contraste de la diferencia de una trayectoria entre dos grupos.","Se permutan los casos entre grupos y se compara la diferencia observada con su distribución; p con ajuste de Holm.","Saber si un efecto difiere entre grupos. Que sea significativo en uno y no en otro no demuestra que difieran."],
 [/^Segmentos$|^Trayectorias por segmento/,"FIMIX-PLS: segmentos latentes de casos con relaciones estructurales distintas.","Mezcla finita de regresiones sobre las puntuaciones, ajustada por EM con varios inicios aleatorios.","Explorar heterogeneidad no observada. Es exploratorio: los segmentos son una hipótesis que requiere variables explicativas."],
 [/^IPMA|^BIPMA/,"Mapa de importancia y desempeño de los antecedentes de un constructo objetivo.","Importancia: efecto total no estandarizado; desempeño: media de la puntuación reescalada a 0-100. El BIPMA añade el d de NCA.","Priorizar mejoras: importancia alta con desempeño bajo señala dónde actuar (Ringle y Sarstedt, 2016)."],
 [/^Tamaño del efecto, prueba de permutación/,"NCA: tamaño de la zona vacía (esquina superior izquierda) del diagrama condición–resultado.","d = área vacía / área del alcance, con la línea de techo CE-FDH; p por permutación.","Identificar condiciones necesarias pero no suficientes. Se considera respaldada con d ≥ 0,10 y p < 0,05, y exige un argumento teórico (Dul, 2016)."],
 [/^Sensibilidad de los umbrales|^Comprobaciones de robustez/,"Comprobaciones de si el veredicto de necesidad se mantiene al cambiar umbrales, alcance, techo o casos atípicos.","Se repite el NCA con cada alternativa y se compara con el veredicto base.","Evitar conclusiones frágiles: una necesidad que solo aparece con una configuración no es sólida."],
 [/^Cuellos de botella/,"Nivel mínimo de la condición exigido para cada nivel del resultado.","Se lee sobre la línea de techo, en porcentaje del alcance.","Traducir la necesidad en umbrales concretos. Solo se interpretan para condiciones con necesidad respaldada."],
 [/^Potencia por tamaño/,"Probabilidad de detectar una condición necesaria de un tamaño dado.","Simulación de muestras con zona vacía conocida y prueba de permutación en cada una.","Planificar el tamaño muestral antes de recoger datos."]
];
/* Nota bajo el título de cada tabla: dato específico de cómo leerla. El concepto (qué es, cómo se calcula, para qué sirve) va en el bloque EXPLAIN. */
const SECTION_NOTE=[
 [/^Trayectorias$/,"Una fila por trayectoria; su significación se valora con el bootstrap."],
 [/^R²$/,"Una fila por constructo endógeno."],
 [/^Cargas externas/,"Se valora la carga de cada indicador sobre su propio constructo reflectivo; los ceros fuera de su bloque son estructurales."],
 [/^Fiabilidad y AVE/,"Una fila por bloque reflectivo de varios indicadores; un constructo de un solo indicador no tiene fiabilidad estimable."],
 [/^HTMT · reflectivos$|^HTMT \(reflectivos\)$/,"Matriz simétrica: cada celda compara dos constructos y la diagonal vale 1 por definición. Es una estimación puntual: confírmela con su intervalo bootstrap."],
 [/^Cargas cruzadas/,"Cada indicador debe cargar más en su propio constructo que en los demás."],
 [/^Pesos externos/,"Un peso por indicador; en bloques formativos, valore su significación con el bootstrap."],
 [/^VIF formativo/,"Un VIF por indicador de cada bloque formativo."],
 [/^VIF estructural/,"Una fila por predictor de cada constructo endógeno; un guion indica que el motor no informó un VIF."],
 [/^Tamaños del efecto f²/,"Una fila por trayectoria; la etiqueta indica la magnitud según las referencias convencionales."],
 [/^Efectos totales/,"Directo más indirectos, por par de constructos."],
 [/^Bootstrap de /,"Intervalos percentil bilaterales al 95 %."]
];
function sectionNote(title,note){const n=SECTION_NOTE.find(x=>x[0].test(title));return n?n[1]:note;}
function explainBlock(title){
  const e=EXPLAIN.find(x=>x[0].test(title));if(!e)return "";
  return '<div class="explain"><p><b>Qué es.</b> '+esc(e[1])+'</p><p><b>Cómo se calcula.</b> '+esc(e[2])+'</p><p><b>Para qué sirve.</b> '+esc(e[3])+'</p></div>';
}
function output(title,value,note,{open=false,extra=[],readingItems=[],center=false}={}) {
  const rows=Array.isArray(value)?value.filter(row=>row&&typeof row==="object"&&!Array.isArray(row)):
    value&&typeof value==="object"?Object.entries(value)
      .filter(([,v])=>v===null||typeof v!=="object").map(([metric,v])=>({metric:resultLabel(metric),value:v,_key:metric})):[];
  if(!rows.length)return "";
  const columns=[...new Set(rows.flatMap(row=>Object.keys(row)))]
    .filter(key=>key!=="_row"&&key!=="_key"&&(key!=="estado"||rows.some(row=>row[key])));
  /* Etiquetas de magnitud (con relleno rojo tenue): f², R² y d de NCA (Dul, 2016). */
  const magOf=(key,row)=>{
    if(estimationFlagsOff||!num(row[key]))return null;
    if(title==="Tamaños del efecto f²"){const r=RULES.find(q=>q.id==="f2");return r.match(key,title)&&f2Applicable(row,key)?r.mag(row[key]):null;}
    if(title==="R²"){const r=RULES.find(q=>q.id==="r2");return r.match(key,title)?r.mag(row[key]):null;}
    if(/^Tamaño del efecto, prueba de permutación/.test(title)&&key==="d"){const v=row[key];return v>=.5?"muy grande":v>=.3?"grande":v>=.1?"mediano":"pequeño";}
    return null;
  };
  const magRule=title==="Tamaños del efecto f²"&&RULES.find(r=>r.id==="f2");
  const numeric=key=>rows.some(row=>typeof row[key]==="number")&&rows.every(row=>row[key]==null||typeof row[key]==="number");
  const heads=columns.map(key=>'<th scope="col"'+(center||numeric(key)?' class="result-number"':'')+'>'+esc(resultLabel(key))+'</th>').join("");
  const matrix=/^HTMT/.test(title);
  const flags=rows.map(row=>columns.map(key=>cellFlag(key,row[key],row,title)?.flag||null));
  const markCol=!matrix&&flags.some(r=>r.some(Boolean));
  const body=rows.map((row,i)=>'<tr>'+columns.map((key,j)=>{
    const f=flags[i][j],cls=(center||numeric(key)?"result-number":"")+(f?" fl fl-"+f:"");
    const isF2=magRule&&magRule.match(key,title);
    const magnitude=isF2&&!estimationFlagsOff&&f2Applicable(row,key)&&!num(row[key])?"No estimable":magOf(key,row);
    const displayKey=isF2?"f2":key==="value"&&row._key?row._key:key;
    return '<td'+(cls?' class="'+cls.trim()+'"':'')+(f?' title="'+FLAG_TEXT[f]+'"':'')+'>'+esc(resultCell(row[key],displayKey))+(matrix&&f?' '+mark(f):'')+(magnitude?' <span class="magnitude-tag">'+esc(magnitude)+'</span>':'')+'</td>';
  }).join("")+(markCol?'<td class="mk-col">'+mark(worstFlag(flags[i]))+'</td>':'')+'</tr>').join("");
  const reading=readingBlock([...(estimationFlagsOff?[]:flagSummary(title,rows,columns)),...readingItems],extra);
  return '<details class="result-section"'+(open?' open':'')+'><summary>'+esc(title)+'</summary>'+
    explainBlock(title)+'<p class="hint">'+esc(sectionNote(title,note))+'</p><div class="datawrap tablewrap result-table" tabindex="0" role="region" aria-label="'+
    esc(title)+'"><table class="res"><thead><tr>'+heads+(markCol?MARK_HEAD:'')+'</tr></thead><tbody>'+body+'</tbody></table></div>'+reading+'</details>';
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
let figSerial=0;
/* Figura cartesiana común (NCA, pendientes simples, IPMA): mismo tamaño de tarjeta que las demás figuras y botón
   «Descargar SVG» alineado al pie. opts.legend añade una leyenda dentro del SVG (opts.extraH píxeles más de alto). */
function ncaFigure(title, xLabel, yLabel, xDomain, yDomain, draw, note, percent = false, opts = {}) {
  const [left, right, top, bottom] = [66, 456, 16, 215];
  const sx = v => left+(v-xDomain[0])/(xDomain[1]-xDomain[0])*(right-left);
  const sy = v => bottom-(v-yDomain[0])/(yDomain[1]-yDomain[0])*(bottom-top);
  const ticks = [...Array(5)].map((_, i) => {
    const xv=xDomain[0]+(xDomain[1]-xDomain[0])*i/4, yv=yDomain[0]+(yDomain[1]-yDomain[0])*i/4;
    const format = v => percent ? String(Math.round(v)) : String(Number(v.toPrecision(3))).replace(".",",").replace("-","−");
    return '<path d="M'+left+' '+sy(yv)+'H'+right+'" stroke="#ddd9d2"/>'+
      '<text x="'+sx(xv)+'" y="235" text-anchor="middle" font-size="11">'+format(xv)+'</text>'+
      '<text x="58" y="'+(sy(yv)+4)+'" text-anchor="end" font-size="11">'+format(yv)+'</text>';
  }).join("");
  const svg='<svg viewBox="0 0 472 '+(269+(opts.extraH||0))+'" role="img" aria-label="'+esc(title)+'" font-family="Inter, Arial, sans-serif" font-size="13">'+
    '<title>'+esc(title)+'</title>'+ticks+draw(sx,sy)+
    '<path d="M'+left+' '+top+'V'+bottom+'H'+right+'" fill="none" stroke="#1b1b1b"/>'+
    '<text x="261" y="256" text-anchor="middle">'+esc(xLabel)+'</text>'+
    '<text x="15" y="116" transform="rotate(-90 15 116)" text-anchor="middle">'+esc(yLabel)+'</text>'+(opts.legend||"")+
    '</svg>';
  const key="fig"+(++figSerial)+"-"+String(title).normalize("NFD").replace(/[^\w]+/g,"-").replace(/^-|-$/g,"").toLowerCase().slice(0,48);
  state.figs[key]=svg;
  return '<figure class="nca-figure"><figcaption>'+esc(title)+'</figcaption>'+chartPreview(svg,title)+'<p class="hint">'+esc(note)+'</p>'+
    '<div class="fig-actions"><button type="button" class="btn sm fig-dl" data-fig="'+key+'">Descargar SVG</button></div></figure>';
}
function ncaFigureEntries(result) {
  const figures = [];
  for (const condition of result.conditions) {
    const name=label(condition), target=label(result.outcome);
    const plot=result.plots?.[condition];
    if (plot?.scope?.length===4 && plot.scope.every(Number.isFinite) &&
        plot.scope[1]>plot.scope[0] && plot.scope[3]>plot.scope[2]) {
      const {scope,points,ceiling}=plot;
      const line=(ceiling||[]).filter(pair => pair.every(Number.isFinite));
      const title="Línea de techo · "+name+" → "+target;
      figures.push({title,html:ncaFigure(title, name,target,scope.slice(0,2),scope.slice(2),
        (sx,sy) => {
          const coords = line.map(([x,y])=>sx(x)+","+sy(y)).join(" ");
          const area = line.length < 2 ? "" : '<polygon points="'+sx(line[0][0])+','+sy(scope[3])+' '+coords+' '+sx(line.at(-1)[0])+','+sy(scope[3])+'" fill="#c8102e" fill-opacity=".12"/>';
          const dots = (points||[]).filter(pair=>pair.every(Number.isFinite)).map(([x,y])=>'<circle cx="'+sx(x)+'" cy="'+sy(y)+'" r="2" fill="#435062" fill-opacity=".56"/>').join("");
          return area+dots+'<polyline points="'+coords+'" fill="none" stroke="#c8102e" stroke-width="2"/>';
        }, "La línea roja delimita la zona de techo. Los puntos representan los casos analizados.")});
    }
    const rows=result.bottlenecks?.[condition] || [];
    if (rows.length && (result.effects||[]).some(row=>row.condition===condition&&ncaSupported(row))) {
      const title="Cuellos de botella · "+name;
      figures.push({title,html:ncaFigure(title, "Nivel objetivo (% del rango)", "Mínimo (% del rango)", [0,100],[0,100],
        (sx,sy) => rows.filter(row=>Number.isFinite(row.outcome_level_pct) && row.outcome_level_pct>=0 && row.outcome_level_pct<=100).map(row=>{
          const value=row.required_condition_pct;
          if (!Number.isFinite(value) || value<0 || value>100) return "";
          const x=sx(row.outcome_level_pct), y=sy(value);
          return '<path d="M'+x+' '+sy(0)+'V'+y+'" stroke="#c8102e" stroke-opacity=".38"/><circle cx="'+x+'" cy="'+y+'" r="4" fill="#c8102e"><title>Objetivo '+row.outcome_level_pct+'%, mínimo '+value+'%</title></circle>';
        }).join(""),
        "Cada punto reproduce un umbral de la tabla. Consulta la tabla para los niveles NN o sin umbral estimable.", true)});
    }
  }
  return figures;
}
function ncaFigures(result) {
  const all=ncaFigureEntries(result),block=(head,tail,list)=>list.length?'<div class="modhead fig-head"><div class="legend-line"><b>'+head+'</b><span class="legend-tail">'+tail+'</span></div></div><div class="nca-figures">'+list.map(x=>x.html).join("")+'</div>':"";
  return block("Líneas de techo","una figura por condición: condición en el eje X y resultado en el eje Y",all.filter(x=>/^Línea de techo/.test(x.title)))+
    block("Cuellos de botella","nivel mínimo de la condición exigido para cada nivel del resultado; solo condiciones con necesidad respaldada",all.filter(x=>/^Cuellos de botella/.test(x.title)));
}
/* Tres estados de los cuellos de botella (NCA 5.1.0): NN, mínimo estimable y NA (nivel sin soporte en los datos). */
const NCA_NN_NA="NN indica que no se requiere un nivel mínimo para ese objetivo. NA indica que ningún caso observado alcanza ese nivel del resultado: el mínimo no puede estimarse y no equivale a NN; esas filas no tienen recuento de casos.";
const NCA_MAGNITUDE={small:"pequeño",medium:"medio",large:"grande","very large":"muy grande"};
/* Criterio cuantitativo de necesidad (Dul, 2016): d ≥ 0,10 y p < 0,05 en la prueba de permutación. El criterio teórico se valora aparte. */
const ncaSupported=row=>Number.isFinite(row.d)&&row.d>=.1&&Number.isFinite(row.p_value)&&row.p_value<.05;
/* Magnitud de d según Dul (2016): 0 ≤ d < 0,1 pequeño; 0,1 ≤ d < 0,3 medio; 0,3 ≤ d < 0,5 grande; d ≥ 0,5 muy grande.
   Se calcula aquí para que el motor local y el paquete NCA de R muestren lo mismo (R no devuelve la etiqueta). */
const ncaMagnitude=d=>!Number.isFinite(d)?"—":d<.1?"pequeño":d<.3?"medio":d<.5?"grande":"muy grande";
const NCA_SCOPE={empirical:"empírico",theoretical:"teórico"};
/* Una sola tabla de efecto (d, magnitud, p y veredicto) y una de sensibilidad sin repetir d ni p. */
function ncaTables(result) {
  const effects=(result.effects||[]).map(({effect_size_label,d,p_value,...row})=>{
    const out={condition:row.condition,outcome:row.outcome??result.outcome,d,magnitud:ncaMagnitude(d),p_value,
      veredicto:!Number.isFinite(d)?"—":ncaSupported({d,p_value})?"Respaldada (falta el criterio teórico)":"No respaldada"};
    for(const [k,v] of Object.entries(row))if(!(k in out))out[k]=k==="scope"?(NCA_SCOPE[v]||v):v;
    return out;});
  const verdicts=effects;
  const sens=(result.effects||[]).filter(row=>Number.isFinite(row.d)).map(row=>{
    const yes=b=>b?"Sí":"No",p=row.p_value;
    return {condition:label(row.condition),"d ≥ 0,10 y p < 0,05 (base)":yes(row.d>=.1&&p<.05),"d ≥ 0,10 y p < 0,01":yes(row.d>=.1&&p<.01),"d ≥ 0,20 y p < 0,05":yes(row.d>=.2&&p<.05)};
  });
  const shown=(result.effects||[]).filter(ncaSupported).map(row=>row.condition);
  const omitted=(result.effects||[]).filter(row=>!ncaSupported(row)).map(row=>label(row.condition));
  return {effects,verdicts,sens,shown,omitted};
}
function ncaScopeText(r){return r.scale?"alcance teórico (puntuaciones 0–100; escala de los indicadores "+r.scale[0]+" a "+r.scale[1]+")":"alcance empírico";}
function renderNca(result) {
  const {effects,sens,shown,omitted}=ncaTables(result);
  const technique=result.ceiling.toUpperCase().replace("_","-");
  const cards=(result.effects || []).filter(row=>Number.isFinite(row.d)).map(row=>resultCard(
    label(row.condition)+" → "+label(result.outcome), "d = "+resultCell(row.d,"d"),
    (Number.isFinite(row.p_value) ? "p de permutación = "+resultCell(row.p_value,"p_value")+" · " : "")+technique+" · "+(ncaSupported(row)?"necesidad cuantitativa respaldada":"necesidad cuantitativa no respaldada")));
  $("nca-results").innerHTML='<div class="result-headlines">'+cards.join("")+'</div>'+
    '<details class="reading reading-main rd-'+(shown.length&&["nq1","nq2","nq3"].every(id=>$(id)?.value.trim())?"info":"warn")+'"><summary>En palabras sencillas</summary><ul>'+
    '<li>NCA no pregunta cuánto aumenta el resultado, sino si un nivel bajo de la condición lo impide: una condición necesaria es un requisito, no una garantía.</li>'+
    '<li>Para hablar de necesidad hacen falta dos cosas: un tamaño del efecto d de al menos 0,10 y una prueba de permutación con p &lt; 0,05. '+
    (shown.length?'Cumplen ambas: '+shown.map(id=>esc(label(id))).join(", ")+'.':'Ninguna condición cumple ambas.')+
    ' Falta además el argumento teórico, que ninguna cifra sustituye.</li>'+
    (["nq1","nq2","nq3"].every(id=>$(id)&&$(id).value.trim())?'<li>Las tres preguntas teóricas están cumplimentadas; la app no evalúa su calidad: revíselas usted.</li>':
      '<li>Faltan por responder las tres preguntas teóricas (por qué habilita, por qué su ausencia impide y por qué no se compensa). Sin ellas no puede afirmarse una condición necesaria.</li>')+
    '</ul></details>'+FLAG_LEGEND+
    '<div class="dsinfo"><h3>'+esc(result.engine)+' · '+esc(result.version)+'</h3><p>'+
    esc(technique)+' · '+esc(ncaScopeText(result))+' · '+esc(result.permutations)+' permutaciones solicitadas · semilla '+esc(result.seed??$("seed").value)+'. Los umbrales d y p se fijan antes de ver los resultados y no deben ajustarse después.'+(state.result?.contract?.estimator==="plsc"?' '+PLSC_SCORES_NOTE:'')+'</p></div>'+
    ncaFigures(result)+output("Tamaño del efecto, prueba de permutación y veredicto",effects,"Necesidad en tipo (cuantitativa): d ≥ 0,10 y p < 0,05 en la prueba de permutación. d mide el tamaño de la zona vacía bajo el techo, no un efecto promedio como el de PLS; no es una conclusión completa sin argumento teórico.",{open:true})+
    output("Sensibilidad de los umbrales",sens,"¿Cambia el veredicto con umbrales más exigentes? Para la lista completa de comprobaciones (otra línea de techo, alcance teórico, atípicos) use Avanzados › Robustez NCA.")+
    Object.entries(result.bottlenecks||{}).filter(([id])=>shown.includes(id)).map(([id,rows])=>output("Cuellos de botella · "+label(id),rows,
      NCA_NN_NA+" Los porcentajes se refieren al "+(result.scale?"rango teórico (0–100)":"rango observado")+".",{center:true})).join("")+
    (omitted.length?'<p class="hint">No se muestran cuellos de botella de '+esc(omitted.join(", "))+': solo se interpretan para condiciones con necesidad respaldada.</p>':"")+
    output("Diagnósticos de NCA",result.diagnostics,"Estadísticos adicionales del paquete NCA por condición.");
}
/* Resumen en lenguaje claro de la estimación (para periodistas y no especialistas): calidad de la medida, sentido y solidez
   de cada relación, R² en palabras y cautelas de comunicación. Solo usa resultados calculados; no añade umbrales nuevos. */
const BETA_PLAIN="β se expresa en desviaciones típicas: β = 0,30 significa que, si el origen sube una desviación típica y los demás predictores no cambian, el destino sube en promedio 0,30 desviaciones típicas. No es un porcentaje ni una probabilidad.";
function plainSummaryItems(r){
  if(plscInadmissible(r))return [{worst:"bad",text:plscAdmissibilityText(r.admissibility),plain:"PLSc corrige la atenuación por error de medida; si la corrección da valores imposibles (cargas mayores que 1 o fiabilidad fuera de su rango), el modelo de factores comunes no se sostiene con estos datos."}];
  const items=[],any=(rows,title)=>{let bad=false,warn=false;for(const row of rows||[])for(const k of Object.keys(row)){const f=cellFlag(k,row[k],row,title)?.flag;if(f==="bad")bad=true;else if(f==="warn")warn=true;}return {bad,warn};};
  const parts=[any(r.loadings,"Cargas externas"),any(r.reliability,"Fiabilidad y AVE · reflectivos"),any(r.HTMT,"HTMT · reflectivos"),any(r.boot_htmt,"Bootstrap de HTMT · reflectivos")];
  const bad=parts.some(x=>x.bad),warn=parts.some(x=>x.warn),hasRefl=(r.reliability||[]).length>0;
  const pairs=(r.HTMT||[]).some(row=>Object.keys(row).some(k=>!["construct","Termino","_row"].includes(k)&&k!==(row.construct??row.Termino??row._row)&&num(row[k])));
  if(hasRefl&&!pairs)items.push({worst:"info",text:(r.reliability||[]).length<2?"HTMT no aplicable. Se necesitan dos constructos con varios indicadores.":"HTMT no estimable. Revise las correlaciones entre indicadores.",plain:""});
  if(hasRefl)items.push({worst:bad?"bad":warn?"warn":"ok",text:bad?"Calidad de la medida: algunos valores no cumplen los criterios orientativos (cargas, fiabilidad, AVE o HTMT, en rojo). Resuélvalo antes de interpretar las relaciones entre constructos.":
    warn?"Calidad de la medida: algunos valores conviene revisarlos (en ámbar), aunque ninguno incumple los criterios orientativos.":"Los valores evaluados cumplen los criterios orientativos de medida."+(pairs&&!r.boot_htmt?.length?" HTMT puntual, sin intervalo bootstrap.":""),
    plain:"Si la medida falla, las relaciones entre constructos descansan en puntuaciones poco fiables y su lectura pierde sentido."});
  for(const p of pathRows(r)){
    if((r.r2||[]).some(x=>x.construct===p.to&&1-x.R2<=32*Number.EPSILON)){
      items.push({worst:"warn",text:label(p.to)+" · Ajuste perfecto. Revise columnas duplicadas y relaciones deterministas. No se interpreta f² ni la significación de esta ecuación.",plain:""});continue;
    }
    const sig=pathSig(r,p.from,p.to),sign=p.beta>0?"positiva":p.beta<0?"negativa":"nula";
    items.push({worst:sig===false?"bad":"info",text:label(p.from)+" → "+label(p.to)+": relación "+sign+" (β = "+f2(p.beta)+")"+
      (sig===true?"; el intervalo bootstrap al 95 % no incluye el cero, así que la relación es distinta de cero en este análisis.":
       sig===false?"; el intervalo bootstrap al 95 % incluye el cero: los datos no permiten afirmar que la relación exista.":
       r.boot_metadata?.nboot<r.boot_metadata?.nboot_minimum?
       "; remuestras insuficientes ("+r.boot_metadata.nboot+" válidas de "+r.boot_metadata.nboot_requested+", mínimo "+r.boot_metadata.nboot_minimum+"). Revise la variabilidad de los indicadores.":
       "; sin bootstrap no puede valorarse si es distinta de cero."),plain:""});
  }
  if(pathRows(r).length)items.push({worst:"info",text:BETA_PLAIN,plain:""});
  for(const x of r.r2||[])if(Number.isFinite(x.R2))items.push({worst:"info",text:label(x.construct)+": el modelo reproduce en torno al "+Math.round(100*x.R2)+" % de la variación de sus puntuaciones en esta muestra (R² = "+f2(x.R2)+", magnitud "+RULES.find(q=>q.id==="r2").mag(x.R2)+").",
    plain:"R² describe la muestra analizada y suele ser optimista con casos nuevos (compruébelo con PLSpredict); no es el porcentaje de personas ni la probabilidad de acertar."});
  items.push({worst:"info",text:"Al comunicarlo: son asociaciones estimadas en esta muestra. Sin un diseño que lo sostenga (experimento, datos longitudinales, teoría sólida) no prueban que una variable cause la otra; «estadísticamente distinto de cero» no significa «importante», y los resultados no se extienden a una población distinta de la muestreada.",plain:""});
  return items;
}
function bootstrapNote(meta) {
  if(!meta?.nboot_minimum)return "Recuento informado por SEMinR.";
  return "Se requieren al menos 100 remuestras válidas y el 90 % de las solicitadas. "+
    (meta.nboot<meta.nboot_minimum?"Las remuestras válidas son insuficientes para informar intervalos o significación.":"Las remuestras válidas cumplen el mínimo.");
}
function renderResults(r, prep) {
  state.figs={};
  estimationFlagsOff=plscInadmissible(r);
  try {
  $("results").innerHTML=(estimationFlagsOff?'<div class="dsinfo err plsc-inadmissible" role="alert"><h3>Solución PLSc inadmisible</h3><p>'+esc(plscAdmissibilityText(r.admissibility))+'</p></div>':'')+
    resultCards(r,prep)+readingBlock(plainSummaryItems(r),[],"Resumen en lenguaje claro")+resultFigures(r)+(estimationFlagsOff?"":FLAG_LEGEND)+
    '<div class="result-card"><h3>Modelo estimado con '+esc(r.engine||"SEMinR")+' '+esc(r.version)+(r.estimator?' · '+esc(r.estimator):'')+'</h3>'+
    '<p>'+prep.n+' casos analizados · '+prep.missing+' casos excluidos · '+esc(r.R)+'</p></div>'+
    output("Trayectorias",r.paths,"Coeficientes del modelo dentro de la muestra (β estandarizados). Su significación se valora con el bootstrap.",{open:true,extra:[BETA_PLAIN]})+
    output("R²",r.r2,"Variación explicada en la muestra.",{open:true})+
    linearityHtml(r)+
    output("Cargas externas",r.loadings,"Cargas de los indicadores sobre sus constructos.")+
    output("Fiabilidad y AVE · reflectivos",r.reliability,"Diagnósticos de los bloques reflectivos de varios indicadores.")+
    output("HTMT · reflectivos",r.HTMT,"Estimaciones puntuales.")+
    output("Fornell–Larcker · reflectivos",r.fornell_larcker,"Diagonal: raíz cuadrada del AVE. Fuera de la diagonal: correlaciones entre constructos. Solo informativo: este criterio detecta mal la falta de validez discriminante; el criterio recomendado es HTMT (Henseler et al., 2015).")+
    output("Cargas cruzadas",r.cross_loadings,"Cargas de los indicadores respecto a los constructos del modelo.")+
    output("Pesos externos",r.weights,"Aportación relativa de cada indicador a su compuesto.",{extra:["El peso no tiene un umbral general de importancia. Su signo expresa la dirección de la aportación; su magnitud se interpreta dentro del mismo bloque. En bloques formativos, valore conjuntamente el intervalo bootstrap de los pesos, las cargas, el VIF y la teoría."]})+
    output("VIF formativo",r.formative_VIF,"Revise la colinealidad de los indicadores formativos.")+
    output("VIF estructural",r.inner_VIF,"Colinealidad entre predictores. Un guion indica que el motor no informó un VIF.")+
    output("Tamaños del efecto f²",r.f2,"Interprete la magnitud en contexto y consulte el motor utilizado.")+
    output("Efectos totales",r.total,"Incluyen las vías indirectas del modelo.")+
    output("Efectos indirectos totales",r.total_indirect,"Suma de vías indirectas por par de constructos.")+
    output("Efectos indirectos (estimación puntual)",r.indirect,"Cadenas X → M → Y de dos trayectorias, sin intervalos. Para valorar la mediación con intervalos bootstrap use Avanzados › Efectos indirectos específicos.")+
    output("Bootstrap de trayectorias",r.boot_paths,"Intervalos bilaterales al 95 %.")+
    output("Bootstrap de cargas",r.boot_loadings,"Estabilidad de las cargas.")+
    output("Bootstrap de pesos",r.boot_weights,"El intervalo informa si el peso se distingue de cero; no mide su importancia.",{extra:["Que el intervalo incluya cero no justifica eliminar un indicador, especialmente si es formativo y cubre una dimensión necesaria."]})+
    output("Bootstrap de HTMT · reflectivos",r.boot_htmt,"Intervalos para pares de constructos reflectivos.")+
    output("Bootstrap de efectos totales",r.boot_total,"Intervalos para efectos totales.")+
    output("Bootstrap de efectos indirectos totales",r.boot_indirect,"Intervalos para efectos indirectos totales.")+
    output("Remuestras",r.boot_metadata,bootstrapNote(r.boot_metadata),{open:r.boot_metadata?.nboot<r.boot_metadata?.nboot_minimum})+
    (r.information_criteria||[]).map(block=>output("Criterios de información"+(typeof block.section==="string"&&block.section?" · "+pretty(block.section):""),
      block.rows,"Criterios calculados por SEMinR.")).join("")+
    output("Correlaciones entre constructos",r.construct_correlations,"Matriz de correlaciones de las puntuaciones de los constructos.");
    if(!estimationFlagsOff){
      const links=document.createElement("div");
      links.className="case-actions";
      for(const [text,stage] of [["Interpretar y exportar","estimate"],["Evaluar predicción","advanced"],["Explorar condiciones necesarias (opcional)","nca"]]){
        const btn=document.createElement("button");
        btn.type="button";btn.className="btn nav";btn.textContent=text;
        btn.onclick=()=>{
          if(busy)return;
          if(stage==="estimate"){$("export").focus();return;}
          if(stage==="advanced"){$("x-kind").value="predict";$("x-kind").onchange();}
          openStage(stages.find(b=>b.dataset.tab===stage),true);
        };
        links.appendChild(btn);
      }
      $("results").appendChild(links);
    }
  } finally { estimationFlagsOff=false; }
  /* Los descriptivos, las correlaciones entre indicadores y los ausentes por indicador ya figuran en Datos › Descriptivo y
     Diagnóstico previo (calculados igual con cualquier motor); no se repiten aquí. Siguen en el JSON exportado. */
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
  closeR(r);
 }else if(job.backend==="python"){
  pyWorker?.terminate();
  pyWorker=null;
 }
};
let pyWorker,pyRequest=0;
function pythonCall(payload,job){
 job.backend="python";
 job.stage(pyWorker?"Enviando datos al motor local":"Cargando motor local PLS-PM");
 if(!pyWorker)pyWorker=new Worker(new URL("python-worker.js?v=9",document.baseURI));
 const w=pyWorker,id=++pyRequest;
 return new Promise((resolve,reject)=>{
  const finish=()=>{clearTimeout(timer);w.removeEventListener("message",onMessage);w.removeEventListener("error",onError);job.signal.removeEventListener("abort",onAbort);};
  const onAbort=()=>{finish();reject(job.signal.reason);};
  const onMessage=e=>{if(e.data.id!==id)return;if(e.data.phase){job.stage(e.data.phase);return;}finish();if(e.data.error)reject(Error(e.data.error));else resolve(e.data.result);};
  const onError=e=>{finish();w.terminate();pyWorker=null;reject(Error("No se pudo iniciar el motor local: "+e.message));};
  const timer=setTimeout(()=>{finish();w.terminate();pyWorker=null;reject(Error("El motor local superó el tiempo disponible; revise la conexión o reduzca las remuestras."));},240000+100*(+(payload.contract?.bootstrap||payload.options?.reps||0)));
  job.signal.addEventListener("abort",onAbort,{once:true});
  w.addEventListener("message",onMessage);w.addEventListener("error",onError);w.postMessage({id,payload});
 });
}
$("run").onclick=guard(async()=>{
 repsValue("boot");
 const script=makeR(),{prep}=script,cfg=contract();
 const hasF=cfg.constructs.some(c=>c.type==="F"),hasH=cfg.constructs.some(isHoc);
 const requested=$("engine").value,engine=requested==="auto"?(hasF||hasH||cfg.estimator==="plsc"?"r":"python"):requested;
 if(hasH&&engine==="python")throw Error("Los constructos de segundo orden requieren SEMinR (R en navegador). Elija «Automático» o «SEMinR (R)» en Programa de cálculo.");
 if(hasH&&cfg.estimator==="plsc")throw Error("Los constructos de segundo orden no están disponibles con PLSc.");
 if(engine==="python"&&hasF)throw Error("Los bloques formativos requieren SEMinR (R en navegador). Seleccione ese motor.");
 if(engine==="python"&&cfg.estimator==="plsc")throw Error("PLSc requiere SEMinR (R en navegador). Elija «Automático» o «SEMinR (R)» en Programa de cálculo.");
 const job=beginCalculation("Estimación PLS-SEM",$("run"));
 try{
  let result, serialBootstrap=false;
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
     serialBootstrap=true;
     const response=await job.wait(fetch(new URL("assets/bootstrap.R?v=2",document.baseURI),{signal:job.signal}));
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
   result.engine="SEMinR";result.runtime={webr:WEBR_VERSION,R:result.R,bootstrap:cfg.bootstrap?(serialBootstrap?"mediaPLS (adaptador secuencial con reestimación en SEMinR)":"seminr::bootstrap_model"):null};if(cfg.estimator==="plsc")result.estimator="PLSc (Dijkstra y Henseler, 2015)";
   fittedRuntime=r;
  }
  $("confirmed").checked=false;
  invalidateNCA();
  state.result={contract:{...cfg,engine:result.engine},engine,
    data:{n:prep.n,initial:prep.initial,excluded:prep.missing,missingByItem:prep.missingByItem,sourceRows:prep.sourceRows},results:result};
  renderResults(result,prep);audit();status("Estimación completada · "+result.engine+(result.estimator?" · PLSc":"")+". Revise las tablas antes de NCA.");
 }finally{endCalculation(job);$("export").disabled=!state.result;$("registry").disabled=!state.result;reportState();}
});
$("code").onclick=guard(()=>{const {code,prep}=makeR();download("analysis_data.csv",prep.data,"text/csv");download("mediaPLS.R","# Ejecutar junto a analysis_data.csv\n# Nombres internos: ver especificación JSON\n"+code);status("Script R y datos preparados generados. Descargue también la especificación.");});
const reportMd=guard(()=>{download("mediaPLS-informe.md",buildReport(),"text/markdown");status("Informe .md generado con los resultados calculados. Revise los pasajes [COMPLETAR] antes de publicar.");});
document.addEventListener("click",e=>{if(e.target?.closest?.(".rep-md"))reportMd();});
const reportQmd=guard(()=>{download("mediaPLS-informe.qmd",buildReport({quarto:true}),"text/markdown");status("Informe .qmd generado. Renderícelo con Quarto o Pandoc; para PDF y Word con figuras SVG necesita rsvg-convert.");});
document.addEventListener("click",e=>{if(e.target?.closest?.(".rep-qmd"))reportQmd();});
const RESULTS_FILE="mediaPLS-resultados.json";
$("registry").onclick=()=>download("result_registry.csv",registryCsv({pls:state.result?.results,nca:state.nca,
  ...Object.fromEntries(Object.entries({...state.extras,...state.advanced}).map(([kind,run])=>[kind,run.result]))}),"text/csv");
$("export").onclick=()=>download(RESULTS_FILE,JSON.stringify({...state.result,nca:state.nca,
  extras:state.extras,advanced:state.advanced,provenance:methodTrace()},null,2),"application/json");
$("contract").onclick=()=>download("mediaPLS-modelo.json",JSON.stringify(contract(),null,2),"application/json");
function audit(){$("audit-result").innerHTML=table(["Elemento","Estado"],[["Archivo",state.name||"No cargado"],["SHA-256",state.hash||"—"],["N inicial",state.rows.length],["Constructos",state.constructs.length],["Trayectorias",state.paths.length],["Especificación de medida",state.constructs.length&&state.constructs.every(c=>c.items.length||isHoc(c))?"Indicadores asignados":"Pendiente"],["Estimación",state.result?"Disponible":"Pendiente"],["NCA",state.nca?"Disponible":"Pendiente"],["Validación de publicación","Revisión independiente requerida"]]);}
const NCA_SCORES_FILE="mediaPLS-NCA-puntuaciones.csv";
function ncaScoresCsv(scores, columns) {
  const values=columns.map(id=>scores?.[id]);
  const n=values[0]?.length;
  if(!n||values.some(col=>!Array.isArray(col)||col.length!==n||col.some(x=>!Number.isFinite(x))))
    throw Error("Faltan puntuaciones válidas del modelo estimado para calcular NCA.");
  return csv(columns,values[0].map((_,row)=>values.map(col=>col[row])));
}
/* Puntuaciones 0-100 (Ringle y Sarstedt, 2016) desde un ajuste de SEMinR: pesos externos no estandarizados reescalados a suma 1
   e indicadores reescalados con el rango declarado de la escala. Alcance teórico de NCA = rectángulo 0-100. */
const SCORES100_R=`mediapls_scores100 <- function(fit, lo, hi) {
  mm <- fit$mmMatrix; raw <- fit$rawdata; w <- fit$outer_weights
  out <- lapply(setNames(nm = fit$constructs), function(cn) {
    items <- mm[mm[, "construct"] == cn, "measurement"]
    rw <- w[items, cn] / vapply(items, function(i) sd(raw[[i]]), numeric(1))
    if (length(items) > 1 && any(rw < 0)) stop("El constructo ", cn, " tiene pesos negativos: su puntuación 0-100 no es interpretable.")
    wn <- rw / sum(rw)
    as.numeric(((as.matrix(raw[, items, drop = FALSE]) - lo) / (hi - lo) * 100) %*% wn)
  })
  as.data.frame(out, check.names = FALSE)
}
`;
function makeNcaR(conditions, outcome, ceiling, perms, seed, fromCsv=false, scale=null) {
  const theoretical=Array.isArray(scale);
  return `library(NCA)
library(jsonlite)
set.seed(${seed})
conditions <- c(${conditions.map(rstr).join(",")})
target <- ${rstr(outcome)}
method <- ${rstr(ceiling)}
${theoretical&&!fromCsv?SCORES100_R:""}scores <- ${fromCsv ? "read.csv("+rstr(NCA_SCORES_FILE)+", check.names=FALSE)" : theoretical?"mediapls_scores100(fit, "+scale[0]+", "+scale[1]+")":"as.data.frame(fit$construct_scores)"}
res_nca <- NCA::nca_analysis(scores, conditions, target, ceilings=method,${theoretical?"\n  scope=c(0, 100, 0, 100),":""}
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
writeLines(toJSON(list(version=as.character(packageVersion("NCA")), R=R.version.string,
  seminr_version=${fromCsv?"NULL":'as.character(utils::packageVersion("seminr"))'}, raw=raw, effects=effects, diagnostics=diagnostics,
  bottlenecks=bottlenecks, plots=plots, native_fields=names(res_nca)),
  dataframe="rows", matrix="rowmajor", auto_unbox=TRUE, digits=12, na="null", null="null"),"nca.json")
`;
}
function appendNcaDownloads(script, scoresCsv) {
  const add=(caption,filename,content,type)=>{
    let row=$("nca-results").querySelector(".dl-row");
    if(!row){row=document.createElement("div");row.className="dl-row";row.setAttribute("role","group");row.setAttribute("aria-label","Descargas");row.innerHTML='<span class="dl-label">Descargas</span>';$("nca-results").append(row);}
    const button=document.createElement("button");
    button.type="button";button.className="btn sm";
    button.textContent=caption;
    button.onclick=()=>download(filename,content,type);
    row.append(button);
  };
  if(scoresCsv)add("Descargar puntuaciones para R",NCA_SCORES_FILE,scoresCsv,"text/csv");
  const help=scoresCsv?"# Ejecutar junto a "+NCA_SCORES_FILE+"\n":"# Ejecutar después del script de estimación\n";
  add("Descargar script NCA","mediaPLS-NCA.R",help+script);
}
$("run-nca").onclick=guard(async()=>{
  if(!state.result)throw Error("Estime primero el modelo final.");
  if(!$("confirmed").checked)throw Error("Confirme la revisión del modelo de medida.");
  const outcome=$("outcome").value, conditions=[...$("conditions").querySelectorAll("input:checked")].map(e=>e.value);
  if(!conditions.length)throw Error("Seleccione al menos una condición.");
  const ceiling=$("ceiling").value, perms=+$("perms").value, seed=+$("seed").value;
  const scale=ncaScale();
  if(scale&&hasHoc())throw Error("El alcance teórico (puntuaciones 0-100) no está disponible con constructos de segundo orden; use el alcance empírico.");
  const common={conditions,outcome,ceiling,permutations:perms,seed,scope:scale?"teórico":"empírico",scale,hypothesis:$("necessity").value,theory:["nq1","nq2","nq3"].map(id=>$(id).value.trim())};
  const local=state.result.engine==="python";
  const usePython=local&&ceiling==="ce_fdh";
  const prep0=scale&&local?prepared():null;
  const script=usePython?null:makeNcaR(conditions,outcome,ceiling,perms,seed,local,scale);
  let scoresCsv=null, scoresRuntime=null;
  const job=beginCalculation("Análisis de condiciones necesarias",$("run-nca"));
  try {
    if(local&&!usePython){
      if(scale){
        job.stage("Reescalando las puntuaciones de 0 a 100");
        const sc=await pythonCall({action:"scores100",csv:prep0.data,contract:contract(),options:{scale_min:scale[0],scale_max:scale[1]}},job);
        if(sc.negative_weights?.some(id=>id===outcome||conditions.includes(id)))throw Error("Alcance teórico no aplicable: algún constructo tiene pesos negativos y su puntuación 0-100 no es interpretable.");
        scoresRuntime=sc.runtime??null;
        scoresCsv=ncaScoresCsv(sc.scores,[...conditions,outcome]);
      } else scoresCsv=ncaScoresCsv(state.result.results.scores,[...conditions,outcome]);
    }
    if(usePython) {
      const result=await pythonCall(scale?{action:"nca",csv:prep0.data,contract:contract(),scale,outcome,conditions,ceiling,perms,seed}:{action:"nca",scores:state.result.results.scores,outcome,conditions,ceiling,perms,seed},job);
      state.nca={...result,...common,engine:"NCA local (Python)"};
    } else {
      const r=await getR(local?["NCA","jsonlite"]:["seminr","NCA","jsonlite"],job);
      if(scoresCsv){
        job.stage("Preparando las puntuaciones del modelo estimado");
        await job.wait(r.FS.writeFile(NCA_SCORES_FILE,new TextEncoder().encode(scoresCsv)));
      } else if(fittedRuntime!==r){
        const {prep,fitCode}=makeR();
        job.stage("Recuperando el ajuste PLS-SEM");
        await job.wait(r.FS.writeFile("analysis_data.csv",new TextEncoder().encode(prep.data)));
        await job.wait(r.evalRVoid(fitCode));
        fittedRuntime=r;
      }
      job.stage("Calculando NCA en R");
      await job.wait(r.evalRVoid('Sys.setenv("max.cores"="1")\n'+script));
      const result=JSON.parse(new TextDecoder().decode(await job.wait(r.FS.readFile("nca.json"))));
      state.nca={...result,...common,engine:"Paquete NCA (R)",script,
        runtime:{webr:WEBR_VERSION,R:result.R,seminr:result.seminr_version,scoreRuntime:scoresRuntime}};
    }
    renderNca(state.nca);reportState();
    if(state.nca.raw) {
      const row=document.createElement("div");row.className="dl-row";row.setAttribute("role","group");row.setAttribute("aria-label","Descargas");row.innerHTML='<span class="dl-label">Descargas</span>';
      const original=document.createElement("button");
      original.type="button";original.className="btn sm";
      original.textContent="Informe original de R";
      original.onclick=()=>download("mediaPLS-NCA-informe-R.txt",state.nca.raw);
      row.append(original);$("nca-results").append(row);
    }
    if(script)appendNcaDownloads(script,scoresCsv);
    audit();
    status("NCA completado.");
  } catch(error) {
    if(scoresCsv){
      const backup=document.createElement("div");
      backup.className="hint";
      backup.textContent="Puede ejecutar CR-FDH en R de escritorio con estas mismas puntuaciones.";
      $("nca-results").replaceChildren(backup);
      appendNcaDownloads(script,scoresCsv);
    }
    throw error;
  } finally {endCalculation(job);}
});
function selectAdvanced(id, options, fallback="") {
  const select=$(id), previous=select.value;
  select.replaceChildren(...options.map(([value,name])=>new Option(name,value)));
  if(options.some(([value])=>value===previous))select.value=previous;
  else if(options.some(([value])=>value===fallback))select.value=fallback;
}
/* Categoría de grupo de una fila, o null si falta (auditoría post-PR #43, hallazgo 04): vacío, NA/NaN/NULL o el código de valor
   perdido declarado (también se aplica a la variable de agrupación). Una sola regla para la lista y para la selección efectiva. */
function groupLevel(row,index){
  const v=String(row[+index]??"").trim();
  if(!v||/^(NA|NaN|NULL)$/i.test(v))return null;
  const mc=missingCode();
  if(mc!==null){const s=$("decimal").value===","?v.replace(",","."):v;if(s!==""&&Number(s)===mc)return null;}
  return v;
}
function groupLevels(index) {
  if(index==="")return [];
  return [...new Set(state.rows.map(row=>groupLevel(row,index)).filter(v=>v!==null))].sort((a,b)=>a.localeCompare(b,"es",{numeric:true}));
}
function groupMissingNote(index){
  if(index==="")return "";
  const n=state.rows.filter(row=>groupLevel(row,index)===null).length;
  return n?n+" registro"+(n===1?"":"s")+" sin grupo (vacío, NA o código de valor perdido) quedan fuera de la comparación.":"";
}
function renderGroupLevels() {
  const options=groupLevels($("mga-var").value).map(value=>[value,value]);
  selectAdvanced("mga-a", options);
  selectAdvanced("mga-b", options, options[1]?.[0]);
  if(options.length>1&&$("mga-a").value===$("mga-b").value)
    $("mga-b").value=options.find(([value])=>value!==$("mga-a").value)[0];
  setGroupNote("mga-group-note","mga-b",$("mga-var").value);
}
function setGroupNote(id,after,index){
  let el=$(id);const anchor=$(after)?.closest(".ctl");
  if(!el&&anchor){el=document.createElement("p");el.id=id;el.className="hint";anchor.after(el);}
  if(el){const t=groupMissingNote(index);el.textContent=t;el.hidden=!t;}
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
  renderExtraControls();
}
function clearAdvanced() {
  if(!$("advanced"))return;
  for(const id of ["mod-results","mga-results","x-results"])$(id).replaceChildren();
  $("mga-confirm").checked=false;
}
function makeModeration(x,w,y,reps) {
  noHoc("El análisis de interacción");
  const prep=prepared(),cfg=contract();
  if(new Set([x,w,y]).size!==3||!cfg.constructs.some(c=>c.id===w)||
     !cfg.paths.some(([a,b])=>a===x&&b===y))throw Error("Selecciona una trayectoria y un moderador distinto de sus extremos.");
  const edges=cfg.paths.map(edge=>[...edge]);
  if(!edges.some(([a,b])=>a===w&&b===y)) {
    if(!availableModerators([x,y]).some(c=>c.id===w))throw Error("El efecto del moderador sobre el resultado introduciría un ciclo.");
    edges.push([w,y]);
  }
  edges.push([x+"*"+w,y]);
  const plsc=cfg.estimator==="plsc";
  const blocks=cfg.constructs.map(c=>(plsc&&c.type==="R"?"reflective(":"composite(")+rstr(c.id)+", c("+
    c.items.map(i=>rstr("I"+i)).join(",")+")"+(plsc&&c.type==="R"?"":", weights="+(c.type==="F"?"mode_B":"mode_A"))+")");
  blocks.push("interaction_term(iv="+rstr(x)+", moderator="+rstr(w)+", method=two_stage)");
  const paths=edges.map(([a,b])=>"paths(from="+rstr(a)+", to="+rstr(b)+")");
  const code=`library(seminr)
d <- read.csv("advanced_data.csv", check.names=FALSE)
mm <- constructs(${blocks.join(",\n  ")})
sm <- relationships(${paths.join(",\n  ")})
result <- mediapls_fit_moderation(d,mm,sm,${[x,w,y].map(rstr).join(",")},${reps},${cfg.seed}${plsc?",plsc=TRUE":""})
`;
  return {code,prep,meta:{predictor:x,moderator:w,outcome:y,paths:edges,method:"two_stage",estimator:cfg.estimator,seed:cfg.seed,reps}};
}
function makeGroups(index,a,b,reps) {
  noHoc("El análisis multigrupo");
  if(index===""||!a||!b||a===b)throw Error("Selecciona dos categorías distintas.");
  const cfg=contract();
  const selection=[], groupCodes=[];
  state.rows.forEach((row,i)=>{
    const level=groupLevel(row,index);
    if(level!==null&&(level===a||level===b)){selection.push(i);groupCodes.push(level===a?1:2);}
  });
  const prep=prepared(selection,groupCodes);
  const countA=prep.groups.filter(code=>code===1).length;
  if(Math.min(countA,prep.n-countA)<12)throw Error("Se necesitan al menos 12 casos completos por categoría para ejecutar este módulo.");
  const plsc=cfg.estimator==="plsc";
  const edges=cfg.paths.map(([from,to])=>"c("+rstr(from)+","+rstr(to)+")").join(",");
  const blocks=cfg.constructs.map(c=>(plsc&&c.type==="R"?"reflective(":"composite(")+rstr(c.id)+", c("+
    c.items.map(i=>rstr("I"+i)).join(",")+")"+(plsc&&c.type==="R"?"":", weights="+(c.type==="F"?"mode_B":"mode_A"))+")");
  const paths=cfg.paths.map(([a,b])=>"paths(from="+rstr(a)+", to="+rstr(b)+")");
  const code=`library(seminr)
d <- read.csv("advanced_data.csv", check.names=FALSE)
mm <- constructs(${blocks.join(",\n  ")})
sm <- relationships(${paths.join(",\n  ")})
result <- mediapls_fit_groups(d,mm,sm,list(${edges}),${reps},${cfg.seed}${plsc?",plsc=TRUE":""})
`;
  return {code,prep,meta:{column:state.headers[+index],groupA:a,groupB:b,
    excludedOther:state.rows.length-selection.length,excludedIncomplete:prep.missing,method:"Chin–Dibbern / Holm",estimator:cfg.estimator,seed:cfg.seed,reps}};
}
function moderationPlot(result,meta) {
  const colors=["#31526c","#252525","#c8102e"],styles=["6 4","","2 4"],levels=[-1,0,1];
  const keys=["−1 DE","Media","+1 DE"];
  const ys=result.lines.map(row=>row.y);
  const lo=Math.min(...ys), hi=Math.max(...ys), pad=Math.max((hi-lo)*.08,.015);
  const legend=keys.map((key,i)=>{
    const x=66+i*128;
    return '<path d="M'+x+' 280h25" stroke="'+colors[i]+'" stroke-width="2.6" stroke-dasharray="'+styles[i]+'"/>'+
      '<text x="'+(x+32)+'" y="284">'+key+'</text>';
  }).join("");
  const graph=ncaFigure("Pendientes simples · "+label(meta.moderator),label(meta.predictor)+" (DE)",label(meta.outcome)+" (DE)",
    [-1,1],[lo-pad,hi+pad],(sx,sy)=>levels.map((level,i)=>{
      const points=result.lines.filter(row=>row.moderator===level).map(row=>sx(row.x)+","+sy(row.y)).join(" ");
      return '<polyline points="'+points+'" fill="none" stroke="'+colors[i]+'" stroke-width="2.6" stroke-dasharray="'+styles[i]+'"/>';
    }).join(""),"Predicciones del modelo con los demás predictores en su media. Líneas paralelas indican ausencia de moderación.",false,{legend,extraH:30});
  return '<div class="nca-figures">'+graph+'</div>';
}
const figBlock=html=>html?figHead("Figura")+'<div class="nca-figures">'+html+'</div>':"";
const figHead=(head,tail="")=>'<div class="modhead fig-head"><div class="legend-line"><b>'+head+'</b>'+(tail?'<span class="legend-tail">'+tail+'</span>':'')+'</div></div>';
function plscItems(result,kind){
  if(result.estimator!=="plsc")return [];
  const bad=result.admissible===false;
  const items=[];
  if(bad)items.push({worst:"bad",text:"La solución PLSc es inadmisible (ρA fuera de (0, 1] o cargas estandarizadas > 1): las estimaciones no son interpretables como estimaciones consistentes del modelo de factores comunes. Revise indicadores y tamaño muestral antes de interpretar.",plain:"Es frecuente con pocas observaciones o indicadores poco correlacionados."});
  items.push({worst:"ok",text:kind==="mod"?"Estimación PLSc: los bloques reflectivos se corrigen por atenuación (Dijkstra y Henseler, 2015). El término de interacción de la segunda etapa se trata como compuesto (ρA = 1), de modo que subsiste un sesgo residual (Becker et al., 2018); las remuestras con solución inadmisible se descartan.":
    "Estimación PLSc en SEMinR para comparar trayectorias: los constructos reflectivos se corrigen por atenuación y los formativos no. MICOM se evalúa sobre los pesos de los compuestos, que son los mismos en PLS y PLSc (Henseler et al., 2016).",plain:""});
  if(result.estimator==="plsc"&&Number.isFinite(result.mga_valid))items.push({worst:"warn",text:"Con PLSc se descartan las permutaciones con solución inadmisible ("+result.mga_valid+" de "+result.reps+" válidas en la comparación de trayectorias). Se exige al menos el 80 % de remuestras válidas (criterio propio, sin umbral publicado); el valor p se calcula solo con las válidas.",plain:""});
  return items;
}
function moderationReading(result,meta){
  const [x,w,y]=[label(meta.predictor),label(meta.moderator),label(meta.outcome)];
  const ok=result.ci.every(Number.isFinite),excl=ok&&(result.ci[0]>0||result.ci[1]<0);
  const sl=result.slopes||[],at=v=>sl.find(r=>r.moderator===v);
  const items=[...plscItems(result,"mod"),
    {worst:!ok?"warn":excl?"ok":"bad",text:!ok?"No hay remuestras válidas suficientes para un intervalo: la interacción no puede valorarse.":
      excl?"La interacción es distinta de cero (su IC 95 % no incluye el cero): el efecto de "+x+" sobre "+y+" cambia según "+w+".":
      "La interacción no es concluyente (su IC 95 % incluye el cero): no hay evidencia de que "+w+" modifique el efecto de "+x+" sobre "+y+".",
     plain:"El término de interacción es la diferencia de pendiente por cada desviación típica del moderador (enfoque en dos etapas)."}];
  if(at(-1)&&at(1))items.push({worst:"ok",text:"Con "+w+" bajo (−1 DE), la pendiente de "+x+" es "+pretty(at(-1).slope)+"; en la media, "+pretty(at(0)?.slope)+"; con "+w+" alto (+1 DE), "+pretty(at(1).slope)+".",
    plain:"Si las tres líneas de la figura son casi paralelas, la moderación es irrelevante en la práctica aunque sea significativa."});
  return readingBlock(items);
}
function trajectoryReading(mga){
  const valid=mga.filter(r=>num(r.p_holm));
  const significant=valid.filter(r=>r.p_holm<.05);
  return [{worst:"info",text:!valid.length?"No hay contrastes estimables para concluir si las trayectorias difieren.":
    significant.length?significant.length+" de "+valid.length+" trayectorias contrastadas difieren entre grupos tras ajustar por Holm: "+significant.map(r=>r.path).join(", ")+"."
    :"No se detectaron diferencias tras ajustar por Holm en las "+valid.length+" trayectorias contrastadas.",
    plain:"Una diferencia no significativa no demuestra igualdad. Compare los coeficientes de ambos grupos para entender la dirección y magnitud de la diferencia."}];
}
function groupsReading(result,meta,mga){
  const items=[...plscItems(result,"mga"),{worst:result.compositional?"ok":"bad",text:result.compositional?"La invariancia composicional (paso 2 de MICOM) se cumple: los compuestos se forman igual en "+meta.groupA+" y "+meta.groupB+", así que comparar trayectorias es legítimo.":
    "La invariancia composicional no se cumple: los compuestos no se forman igual en ambos grupos y comparar trayectorias no es legítimo.",plain:"MICOM (Henseler et al., 2016) comprueba antes de comparar que el instrumento mide lo mismo en ambos grupos."},
    {worst:result.full?"ok":"warn",text:result.full?"No se detectaron diferencias de medias ni varianzas: se establece invariancia total.":result.compositional?"Se establece invariancia parcial, no total. Las trayectorias pueden compararse si los ajustes son válidos; no agrupe las muestras sin justificación.":"Sin invariancia composicional no puede establecerse invariancia parcial ni total.",plain:""}];
  if(result.mga_blocked)items.push({worst:"bad",text:result.mga_blocked+" Ninguna diferencia entre grupos puede contrastarse con un ajuste observado inadmisible o no estimable, aunque MICOM se cumpla.",plain:"MICOM solo comprueba que los compuestos se forman igual; no hace admisible la estimación de cada grupo."});
  if(mga.length)items.push(...trajectoryReading(mga));
  if(/^GRUPO$/.test(meta.column)&&/sintético/.test(state.name))items.push({worst:"warn",text:"GRUPO es una agrupación ilustrativa asignada al azar en el ejemplo TAM: sus resultados solo sirven para probar el módulo, no para interpretar. Con grupos aleatorios, cualquier diferencia «significativa» es un falso positivo (error de tipo I, esperable en torno al 5 % de los contrastes).",plain:""});
  return readingBlock(items);
}
function svgGroups(rows,meta){
  const vals=rows.flatMap(r=>[r.beta_a,r.beta_b]).filter(Number.isFinite);if(!vals.length)return "";
  const lo=Math.min(0,...vals),hi=Math.max(...vals),pad=(hi-lo)*.12||.05;
  return dumbbell("β por grupo · A: "+meta.groupA+" frente a B: "+meta.groupB,rows.map(r=>({name:r.path,a:r.beta_a,b:r.beta_b,flag:r.p_holm<.05?"bad":"ok"})),[lo-pad,hi+pad],f2,
    "Círculo relleno: grupo A (rojo si la diferencia es significativa) · círculo vacío: grupo B");
}
function renderAdvancedExecution(kind,execution,artifacts){
  const {result,configuration:meta}=execution;
    const el=$(kind+"-results");
    if(kind==="mod") {
      const interval=result.ci.every(Number.isFinite) ? "IC 95 % ["+result.ci.map(pretty).join("; ")+"]" : "Intervalo insuficiente por remuestras válidas.";
      el.innerHTML='<div class="result-headlines">'+resultCard("Interacción", "β = "+pretty(result.beta),interval)+'</div>'+
        moderationReading(result,meta)+
        '<p class="hint">SEMinR '+esc(result.version)+' · '+esc(result.n)+' casos · '+esc(result.usable)+' de '+esc(result.reps)+' remuestras válidas.</p>'+
        '<div class="adv-split"><div class="adv-fig">'+figHead("Figura")+moderationPlot(result,meta)+'</div><div class="adv-tabs">'+FLAG_LEGEND+
        output("Pendientes simples",result.slopes.map(r=>({...r,moderator:(r.moderator>0?"+":"")+r.moderator+" DE"})),"Pendiente de "+label(meta.predictor)+" sobre "+label(meta.outcome)+" con el moderador en −1, 0 y +1 desviaciones típicas. IC percentiles si hay suficientes remuestras válidas.",{open:true})+
        output("Coeficientes e intervalos",result.bootstrap,result.bootstrap_method+".")+'</div></div>';
    } else {
      const summary=result.mga_blocked?"Comparación bloqueada":result.full?"Invariancia total":result.compositional?"Invariancia parcial":"Comparación bloqueada";
      const note=result.mga_blocked?result.mga_blocked+" MICOM se conserva como diagnóstico separado.":result.mga?"Contraste bilateral de permutación sobre las diferencias de coeficientes.":
        result.compositional?"Remuestras MGA válidas insuficientes.":"La invariancia composicional no se estableció con el criterio de α = 0,05.";
      const mga=(result.mga||[]).map(r=>({...r,path:String(r.path).split("~").map(x=>label(x.trim())).reverse().join(" → ")}));
      el.innerHTML='<div class="result-headlines">'+resultCard("MICOM",summary,note)+'</div>'+
        groupsReading(result,meta,mga)+
        '<p class="hint">SEMinR '+esc(result.version)+' · A: '+esc(meta.groupA)+' (n = '+esc(result.n_a)+') · B: '+esc(meta.groupB)+' (n = '+esc(result.n_b)+'). '+
        esc(meta.excludedOther)+' casos fuera de los grupos seleccionados y '+esc(meta.excludedIncomplete)+' incompletos excluidos. '+esc(result.valid)+' de '+esc(result.reps)+' permutaciones válidas en MICOM.</p>'+smallGroupNote(result)+
        '<div class="adv-split"><div class="adv-fig">'+(mga.length?figHead("Figura")+'<div class="nca-figures">'+figureHtml("mga","Trayectorias por grupo",svgGroups(mga,meta),"β estandarizado en cada grupo. La diferencia se contrasta por permutación con ajuste de Holm.")+'</div>':"")+'</div><div class="adv-tabs">'+FLAG_LEGEND+
        output("Invariancia de medida (MICOM)",(result.micom||[]).map(r=>({...r,construct:label(r.construct)})),"Paso 2 (composicional): p > 0,05 indica que no se detectó diferencia en los pesos. Paso 3: medias y varianzas iguales (p > 0,05) para la invariancia total.",{open:true})+
        output("Comparación de trayectorias",mga,"β por grupo, diferencia y p bilateral ajustada por Holm. Aquí p < 0,05 señala una diferencia entre grupos; no es un criterio de calidad, por eso no lleva marca.",{open:true,readingItems:trajectoryReading(mga)})+'</div></div>';
    }
    const actions=document.createElement("div");
    actions.className="dl-row analysis-downloads";actions.setAttribute("role","group");actions.setAttribute("aria-label","Descargas");
    actions.innerHTML='<p class="download-scope">Del análisis completo mostrado en este bloque. El proyecto conserva los resultados. El script y los datos del cálculo se descargan por separado cuando se ejecuta.</p><span class="dl-label">Descargas</span>';
    for(const [caption, filename, content] of [
      ["Resultados JSON",kind+"-resultados.json",()=>JSON.stringify({...execution,provenance:methodTrace().find(row=>row.id===kind)},null,2)],
      ["Script R",kind+"-mediaPLS.R",artifacts?.code],
      ["Datos del análisis","advanced_data.csv",artifacts?.data]
    ]) {
      if(content===undefined)continue;
      const button=document.createElement("button");
      button.type="button";button.className="btn sm";button.textContent=caption;
      button.onclick=()=>download(filename,typeof content==="function"?content():content);
      actions.append(button);
    }
    el.append(actions);
}
async function runAdvanced(kind, request) {
  const job=beginCalculation(kind==="mod"?"Interacción":"Análisis multigrupo",$("run-"+kind));
  try {
    const packageName="seminr";
    const response=await job.wait(fetch(new URL("assets/advanced.R?v=10",document.baseURI),{signal:job.signal}));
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
    result.runtime={webr:WEBR_VERSION,R:result.R};
    const execution={model:contract(),configuration:request.meta,sourceRows:request.prep.sourceRows,result};
    renderAdvancedExecution(kind,execution,{code:code+'\nprint(result)\n',data:request.prep.data});
    state.advanced[kind]=execution;reportState();
    status("Análisis completado · "+packageName+".");
  } finally {endCalculation(job);}
}
if($("advanced")) {
/* Auditoría post-PR #43, hallazgo 05: cambiar una opción retira el resultado de la vista y también del estado (proyecto, JSON,
   registro e informe). Interacción y multigrupo son independientes: editar uno no toca el otro. */
const retireAdvanced=kind=>{$(kind+"-results").replaceChildren();if(state.advanced[kind]){delete state.advanced[kind];reportState();}};
$("mod-path").onchange=()=>{renderModerators();retireAdvanced("mod");};
for(const id of ["mod-w","mod-reps","mod-reps-custom"])if($(id))$(id).onchange=()=>retireAdvanced("mod");
$("mga-var").onchange=()=>{renderGroupLevels();$("mga-confirm").checked=false;retireAdvanced("mga");};
for(const id of ["mga-a","mga-b"])$(id).onchange=()=>{$("mga-confirm").checked=false;retireAdvanced("mga");};
for(const id of ["mga-reps","mga-reps-custom"])if($(id))$(id).onchange=()=>retireAdvanced("mga");
$("run-mod").onclick=guard(async()=>{
  if(!$("mod-path").value)throw Error("El modelo necesita una trayectoria con al menos un moderador admisible.");
  const [x,y]=state.paths[+$("mod-path").value]||[];
  $("mod-results").replaceChildren();
  await runAdvanced("mod",makeModeration(x,$("mod-w").value,y,repsValue("mod-reps")));
});
$("run-mga").onclick=guard(async()=>{
  if(!$("mga-confirm").checked)throw Error("Confirma la comparabilidad del instrumento y la codificación.");
  $("mga-results").replaceChildren();
  await runAdvanced("mga",makeGroups($("mga-var").value,$("mga-a").value,$("mga-b").value,+$("mga-reps").value));
});
}
/* ---- Análisis adicionales (motor local PLS-PM): IPMA, PLSpredict, CVPAT, indirectos, mediación moderada, FIMIX, MICOM ---- */
/* Registro de resultados trazable: cada cifra mostrada puede rastrearse a una fila (result_id, analysis, object, metric, value_raw, value_reported, source_file). */
function registryCsv(sections, sourceFile=RESULTS_FILE) {
  const out=[["result_id","analysis","object","metric","value_raw","value_reported","source_file"]];
  let id=0;
  for(const [analysis,value] of Object.entries(sections)) {
    const walk=(name,v)=>{
      if(Array.isArray(v)&&v.length&&v.every(r=>r&&typeof r==="object"&&!Array.isArray(r))) {
        v.forEach((row,i)=>{
          const object=["construct","condition","indicator","from","to","path","effect","benchmark","segmento","source_row","outcome","predictor"].filter(k=>row[k]!==undefined).map(k=>pretty(row[k])).join(" ")||String(i+1);
          for(const [metric,val] of Object.entries(row))
            if(typeof val==="number"&&Number.isFinite(val))out.push(["R"+String(++id).padStart(5,"0"),analysis,name+" · "+object,metric,String(val),resultCell(val,metric),sourceFile]);
        });
      } else if(v&&typeof v==="object"&&!Array.isArray(v)) {
        for(const [k,x] of Object.entries(v))if(typeof x==="object")walk(name+"."+k,x);
      }
    };
    if(value)for(const [name,v] of Object.entries(value))walk(name,v);
  }
  return out.map(r=>r.map(csvCell).join(",")).join("\n");
}

const XKINDS={
  ipma:"IPMA · Mapa de importancia y desempeño",
  predict:"PLSpredict · Predicción fuera de muestra",
  cvpat:"CVPAT · Capacidad predictiva con contraste",
  indirect:"Efectos indirectos específicos",
  modmed:"Mediación moderada",
  fimix:"FIMIX-PLS · Segmentación por mezcla finita",
  micom:"MICOM · Invariancia de medida",
  bipma:"BIPMA · Importancia, desempeño y necesidad (IPMA + NCA)",
  ncarob:"Robustez NCA · Comprobaciones de la lista SCoRe (ítem 36)",
  power:"Potencia estadística NCA · Simulación"
};
const XINTRO={
  ipma:"Cruza la importancia de cada constructo para un resultado con su desempeño medio. Los de importancia alta y desempeño bajo son la prioridad de gestión.",
  predict:"Comprueba cuánto acierta el modelo con casos que no se usaron para estimarlo (validación cruzada k-fold) y lo compara con un modelo lineal sencillo.",
  cvpat:"Contrasta formalmente si el modelo predice mejor que dos referencias sencillas (la media de los indicadores y un modelo lineal).",
  indirect:"Desglosa cada cadena de mediación con su estimación, error típico, t, p e intervalo de confianza bootstrap, en lugar de un único efecto indirecto total.",
  modmed:"Comprueba si un efecto indirecto cambia según el nivel de un moderador (índice de Hayes, 2015) y lo muestra con el moderador bajo, medio y alto.",
  fimix:"Busca subgrupos ocultos con relaciones distintas entre constructos. Es exploratorio: sugiere segmentos, no los confirma.",
  micom:"Antes de comparar dos grupos hay que comprobar que el instrumento mide lo mismo en ambos: paso 1 configural, paso 2 composicional y paso 3 igualdad de medias y varianzas (Henseler et al., 2016). Es la comprobación rápida con el motor local; el bloque «Análisis multigrupo» repite MICOM con SEMinR y, si se cumple, compara las trayectorias.",
  bipma:"Une el IPMA con el análisis de condiciones necesarias (Richter et al., 2020): además de importancia y desempeño, indica si el constructo es necesario y qué nivel mínimo exige para alcanzar un resultado alto.",
  ncarob:"Comprueba si la conclusión de necesidad se mantiene al cambiar los umbrales, el nivel del resultado, la línea de techo y los casos atípicos. Una conclusión que solo se sostiene con una configuración es frágil.",
  power:"Estima, por simulación, la probabilidad de detectar una condición necesaria con un tamaño de muestra y un efecto dados. No usa sus datos: sirve para planificar la muestra."
};
/* FIMIX: la solución fijada nunca supera el máximo de segmentos (auditoría 2026-12-12, hallazgo 06). */
function fimixKLimit(){const mx=$("x-kmax"),k=$("x-k");if(!mx||!k)return;
  const apply=()=>{const max=+mx.value,cur=k.value,opts=[["","Automática (menor BIC)"],...Array.from({length:Math.max(0,max-1)},(_,i)=>[String(i+2),String(i+2)])];
    const keep=!cur||+cur<=max;xOptions("x-k",opts,keep?cur:"");
    if(!keep)status("La solución fijada (K = "+cur+") superaba el nuevo máximo ("+max+"); se ha vuelto a la elección automática. Elija de nuevo si lo desea.");};
  apply();mx.addEventListener("change",apply);}
function xOptions(id,list,fallback=""){selectAdvanced(id,list,fallback);}
function xSel(id,caption,html,cls=""){return '<div class="ctl"><label class="select-caption" for="'+id+'">'+caption+'</label><select id="'+id+'"'+(cls?' class="'+cls+'"':'')+'>'+(html||"")+'</select></div>';}
function xOpts(values){return values.map(([v,t,sel])=>'<option value="'+v+'"'+(sel?" selected":"")+'>'+t+'</option>').join("");}
const SCALE_SEL=xSel("x-scale","Escala declarada de los indicadores",xOpts([["","No declarada (mínimo y máximo observados)",1],["1,5","1 a 5"],["1,7","1 a 7"],["1,10","1 a 10"],["0,100","0 a 100"]]));
function xScale(){const v=$("x-scale")?.value;return v?v.split(",").map(Number):null;}
function smallGroupNote(r){const m=Math.min(r.n_a,r.n_b);return m<30?'<p class="hint"><b>Aviso:</b> el grupo más pequeño tiene '+m+' casos (menos de 30). El contraste se calcula, pero la permutación y la estimación por grupo son poco estables con tan pocos casos; interprete los resultados con cautela.</p>':"";}
/* Hallazgo 07 (post-PR #43): las opciones de cada análisis se recuerdan al cambiar de análisis y se guardan en el proyecto.
   La confirmación de comparabilidad nunca se recuerda: debe renovarse. */
const xMemory={};
function xRemember(){const c=$("x-controls"),k=c?.dataset.kind;if(!k)return;
  xMemory[k]=Object.fromEntries([...c.querySelectorAll("select[id],input[id]")].filter(e=>e.id!=="x-confirm"&&PROJECT_EXTRA_FIELDS.includes(e.id)).map(e=>[e.id,e.type==="checkbox"?e.checked:e.value]));}
function xRestore(kind){
  const m=xMemory[kind];if(!m)return;
  const put=id=>{if(id in m)setProjectInput(id,m[id]);};
  put("x-kmax");$("x-kmax")?.dispatchEvent(new Event("change"));
  put("x-gvar");if(kind==="micom")$("x-gvar")?.onchange?.();
  for(const id of Object.keys(m))if(!["x-kmax","x-gvar"].includes(id))put(id);
  if(kind==="micom")$("x-ga")?.dispatchEvent(new Event("change"));
  for(const s of $("x-controls").querySelectorAll(".reps-sel")){const cu=$(s.id+"-custom");if(cu)cu.hidden=s.value!=="custom";}
}
function renderExtraControls() {
  if(!$("x-kind"))return;
  const kind=$("x-kind").value;if(!kind)return;
  xRemember();
  const c=$("x-controls"),names=state.constructs.map(k=>[k.id,k.name]);
  const reps=xSel("x-reps","Remuestras bootstrap",xOpts([[200,"200 · Prueba"],[1000,"1000 · Preliminar",1],[5000,"5000"],[10000,"10000"],["custom","Otro valor…"]]),'reps-sel')+'<input type="number" class="reps-custom" id="x-reps-custom" min="100" max="100000" step="1" value="20000" aria-label="Remuestras personalizadas" hidden>';
  const folds=xSel("x-folds","Pliegues (k)",xOpts([[5,"5"],[10,"10",1]]));
  const html={
    ipma:xSel("x-target","Constructo objetivo")+SCALE_SEL,
    predict:folds+xSel("x-rep","Repeticiones",xOpts([[1,"1",1],[5,"5"],[10,"10"]])),
    cvpat:folds,
    indirect:reps,
    modmed:xSel("x-x","X (predictor)")+xSel("x-m","M (mediador)")+xSel("x-y","Y (resultado)")+xSel("x-w","Moderador")+
      xSel("x-stage","Etapa moderada",xOpts([["first","Primera etapa (X → M)",1],["second","Segunda etapa (M → Y)"]]))+reps,
    fimix:xSel("x-kmax","Máximo de segmentos",xOpts([[3,"3"],[4,"4",1],[5,"5"]]))+xSel("x-k","Solución mostrada",xOpts([["","Automática (menor BIC)",1],[2,"2"],[3,"3"],[4,"4"]]))+
      xSel("x-starts","Inicios aleatorios",xOpts([[5,"5"],[10,"10",1],[20,"20"]])),
    bipma:xSel("x-target","Constructo objetivo")+SCALE_SEL+xSel("x-level","Nivel objetivo del resultado",xOpts([[50,"50 % del rango"],[70,"70 %"],[80,"80 %",1],[90,"90 %"]]))+
      xSel("x-perms","Permutaciones",xOpts([[200,"200 · Prueba"],[1000,"1000 · Preliminar",1],[10000,"10 000"]])),
    ncarob:xSel("x-target","Resultado")+xSel("x-perms","Permutaciones",xOpts([[200,"200 · Prueba"],[1000,"1000 · Preliminar",1],[10000,"10 000"]]))+
      xSel("x-scale","Escala declarada de los indicadores",xOpts([["","No declarada (alcance empírico)",1],["1,5","1 a 5"],["1,7","1 a 7"],["1,10","1 a 10"],["0,100","0 a 100"]]))+
      '<label class="chk"><input type="checkbox" id="x-rcomplete" checked>Completar con el paquete NCA de R el techo alternativo y la revisión de casos atípicos. El NCA local (Python) no instala ese paquete; R solo lo descarga si no puede reutilizarlo. Las permutaciones se calculan de nuevo.</label>',
    power:xSel("x-sizes","Tamaños de muestra",xOpts([["30,50,100","30 · 50 · 100"],["50,100,200,300","50 · 100 · 200 · 300",1],["100,200,500","100 · 200 · 500"]]))+
      xSel("x-effects","Tamaño del efecto objetivo (d)",xOpts([["0.1,0.2,0.3","0,10 · 0,20 · 0,30"],["0.2,0.3,0.5","0,20 · 0,30 · 0,50",1],["0.3","0,30"]]))+
      xSel("x-prep","Réplicas de simulación",xOpts([[100,"100 · Prueba"],[200,"200",1],[500,"500"]])),
    micom:xSel("x-gvar","Variable de agrupación")+xSel("x-ga","Grupo A")+xSel("x-gb","Grupo B")+
      xSel("x-perms","Permutaciones",xOpts([[100,"100 · Prueba"],[500,"500 · Preliminar",1],[1000,"1000"]]))+
      '<label class="chk gate"><input type="checkbox" id="x-confirm">Confirmo que ambos grupos usan el mismo instrumento y una codificación comparable (paso configural).</label>'
  }[kind];
  c.innerHTML=html;
  $("x-intro").textContent=XINTRO[kind]+(kind!=="power"&&cfgPlsc()?" Este módulo usa compuestos PLS locales sin corrección PLSc.":"");
  if(kind==="ipma"||kind==="bipma"||kind==="ncarob")xOptions("x-target",names,names.at(-1)?.[0]);
  if(kind==="fimix")fimixKLimit();
  if(["modmed"].includes(kind)){
    for(const [id,i] of [["x-x",0],["x-m",1],["x-y",2],["x-w",3]])xOptions(id,names,names[Math.min(i,names.length-1)]?.[0]);
  }
  if(kind==="micom"){
    const indicators=new Set(state.constructs.flatMap(k=>k.items));
    const cats=state.headers.flatMap((name,i)=>{if(indicators.has(i))return [];const l=groupLevels(String(i));return l.length>=2&&l.length<=60?[[String(i),name]]:[];});
    xOptions("x-gvar",[["","Selecciona una columna de grupos"],...cats]);
    /* Hallazgo 08: la confirmación de comparabilidad se refiere a dos categorías concretas; cambiar variable o categorías la anula. */
    const confirmText=()=>{const c=$("x-confirm");if(!c)return;c.checked=false;const lab=c.closest("label"),ga=$("x-ga").value,gb=$("x-gb").value;
      if(lab)lab.lastChild.textContent="Confirmo que los grupos «"+(ga||"A")+"» y «"+(gb||"B")+"» usan el mismo instrumento y una codificación comparable (paso configural).";};
    const fill=()=>{const o=groupLevels($("x-gvar").value).map(v=>[v,v]);xOptions("x-ga",o);xOptions("x-gb",o,o[1]?.[0]);setGroupNote("x-group-note","x-gb",$("x-gvar").value);confirmText();};
    for(const id of ["x-ga","x-gb"])$(id).addEventListener("change",confirmText);
    fill();$("x-gvar").onchange=fill;
  }
  c.dataset.kind=kind;
  xRestore(kind);
  $("x-results").replaceChildren();
}
/* Configuración efectiva junto a cada resultado del catálogo. */
const XOPT_LABELS={folds:"pliegues",repetitions:"repeticiones",reps:"remuestras bootstrap",kmax:"máximo de segmentos",k:"K fijado",starts:"inicios aleatorios",
  perms:"permutaciones",target:"objetivo",outcome:"resultado",level:"nivel objetivo (%)",scale_min:"escala mín.",scale_max:"escala máx.",x:"X",m:"M",y:"Y",w:"moderador",
  stage:"etapa",sizes:"tamaños",effects:"efectos",rep:"réplicas",test_rep:"permutaciones por prueba",slope:"pendiente",p:"umbral p",seed:"semilla"};
function xConfigLine(options){
  const parts=Object.entries(options||{}).filter(([,v])=>v!==null&&v!==undefined&&v!==""&&typeof v!=="object"||Array.isArray(v)).map(([k,v])=>(XOPT_LABELS[k]||k)+": "+(["target","outcome","x","m","y","w"].includes(k)?label(v):Array.isArray(v)?v.join(", "):v));
  return parts.length?"Calculado con "+parts.join(" · ")+".":"";
}
function xPrepare(kind) {
  const need=kind==="modmed"?4:kind==="ipma"||kind==="predict"||kind==="cvpat"||kind==="indirect"||kind==="fimix"?2:2;
  if(state.constructs.length<need)throw Error("Defina al menos "+need+" constructos y sus trayectorias.");
  noHoc("El motor local de los análisis adicionales");
  if(state.constructs.some(c=>c.type==="F"))throw Error("El motor local solo admite bloques reflectivos (Mode A).");
  return prepared();
}
function xRequest(kind) {
  const num=id=>+$(id).value;
  if(kind==="ipma"){const sc=xScale();return {prep:xPrepare(kind),options:{target:$("x-target").value,scale_min:sc?sc[0]:null,scale_max:sc?sc[1]:null}};}
  if(kind==="predict")return {prep:xPrepare(kind),options:{folds:num("x-folds"),repetitions:num("x-rep")}};
  if(kind==="cvpat")return {prep:xPrepare(kind),options:{folds:num("x-folds")}};
  if(kind==="indirect")return {prep:xPrepare(kind),options:{reps:repsValue("x-reps")}};
  if(kind==="modmed") {
    const o={x:$("x-x").value,m:$("x-m").value,y:$("x-y").value,w:$("x-w").value,stage:$("x-stage").value,reps:repsValue("x-reps")};
    if(new Set([o.x,o.m,o.y,o.w]).size!==4)throw Error("X, M, Y y el moderador deben ser cuatro constructos distintos.");
    if(!state.paths.some(([a,b])=>a===o.x&&b===o.m)||!state.paths.some(([a,b])=>a===o.m&&b===o.y))
      throw Error("El modelo debe incluir las trayectorias X → M y M → Y.");
    return {prep:xPrepare(kind),options:o};
  }
  if(kind==="bipma"){const sc=xScale();return {prep:xPrepare(kind),options:{target:$("x-target").value,level:num("x-level"),perms:num("x-perms"),scale_min:sc?sc[0]:null,scale_max:sc?sc[1]:null}};}
  if(kind==="ncarob") {
    const sc=$("x-scale").value?$("x-scale").value.split(",").map(Number):null;
    return {prep:xPrepare(kind),options:{outcome:$("x-target").value,perms:num("x-perms"),scale_min:sc?sc[0]:null,scale_max:sc?sc[1]:null},rComplete:$("x-rcomplete").checked};
  }
  if(kind==="power") {
    const rep=num("x-prep");
    return {prep:null,options:{sizes:$("x-sizes").value.split(",").map(Number),effects:$("x-effects").value.split(",").map(Number),slope:1,p:.05,rep,test_rep:rep,seed:20260712}};
  }
  if(kind==="fimix"){const kmax=num("x-kmax"),k=$("x-k").value?num("x-k"):null;if(k!==null&&k>kmax)throw Error("La solución fijada (K = "+k+") supera el máximo de segmentos ("+kmax+"). Elija K ≤ "+kmax+".");return {prep:xPrepare(kind),options:{kmax,k,starts:num("x-starts")}};}
  if(kind==="micom") {
    const index=$("x-gvar").value,a=$("x-ga").value,b=$("x-gb").value;
    if(index===""||!a||!b||a===b)throw Error("Selecciona dos categorías distintas.");
    if(!$("x-confirm").checked)throw Error("Confirma la comparabilidad del instrumento y la codificación.");
    const selection=[],codes=[];
    state.rows.forEach((row,i)=>{const l=groupLevel(row,index);if(l!==null&&(l===a||l===b)){selection.push(i);codes.push(l===a?"A":"B");}});
    const prep=prepared(selection,codes);
    const countA=prep.groups.filter(g=>g==="A").length;
    /* Mismo criterio que el análisis multigrupo (decisión de la auditoría estadística): mínimo duro de 12 casos por grupo y aviso por debajo de 30. */
    if(Math.min(countA,prep.n-countA)<12)throw Error("MICOM necesita al menos 12 casos completos por grupo.");
    return {prep,options:{perms:num("x-perms")},meta:{groupA:a,groupB:b}};
  }
  throw Error("Análisis desconocido.");
}
function ipmaPlot(result, indicators=false) {
  const rows=(indicators?result.indicators:result.ipma).filter(row=>Number.isFinite(row.importance)&&Number.isFinite(row.performance));
  const mi=indicators?result.mean_importance_indicators:result.mean_importance, mp=indicators?result.mean_performance_indicators:result.mean_performance;
  const name=r=>indicators?pretty(r.indicator):label(r.construct);
  if(!rows.length)return "";
  const xs=rows.map(r=>r.importance),pad=Math.max((Math.max(...xs)-Math.min(...xs))*.15,.02);
  const xd=[Math.min(...xs,0)-pad*.2,Math.max(...xs)+pad],yd=[0,100];
  return '<div class="nca-figures">'+ncaFigure((indicators?"Mapa de importancia y desempeño de indicadores · ":"Mapa de importancia y desempeño · ")+label(result.target),"Importancia (efecto total, escala 0-100)","Desempeño (0-100)",xd,yd,(sx,sy)=>
    (Number.isFinite(mi)&&Number.isFinite(mp)?'<path d="M'+sx(mi)+' 16V215" stroke="#c8102e" stroke-dasharray="4 4"/><path d="M66 '+sy(mp)+'H456" stroke="#c8102e" stroke-dasharray="4 4"/>':'')+
    (()=>{const placed=[];return rows.map(r=>{const x=sx(r.importance),y=sy(r.performance);
      /* Etiquetas sin solaparse: si otra etiqueta queda a menos de 70 × 16 px, se alterna arriba/abajo y a izquierda. */
      const near=placed.filter(p=>Math.abs(p.x-x)<70&&Math.abs(p.y-y)<16).length;
      const ly=near%2?y+17:y-8-near*8,anchor=x>300?"end":"start",lx=anchor==="end"?x-8:x+8;placed.push({x,y});
      const inv=!(r.importance>0);
      return '<circle cx="'+x+'" cy="'+y+'" r="5" fill="'+(inv?"none":r.prioridad==="Prioridad de mejora"?"#c8102e":"#1b1b1b")+'"'+(inv?' stroke="#3F4A5A" stroke-width="1.5"':'')+'/><text x="'+lx+'" y="'+ly+'" text-anchor="'+anchor+'" font-size="12">'+esc(name(r))+'</text>';}).join("");})(),
    "Las líneas discontinuas marcan las medias de los antecedentes con importancia positiva. Abajo a la derecha: importancia alta y desempeño bajo (prioridad de mejora). Círculo hueco: relación inversa o nula, sin recomendación.")+'</div>';
}
function renderExtra(kind,result,request) {
  const lect=result.lectura||[];
  const reading=readingBlock([],lect.map(pretty));
  const note=result.nota?'<p class="hint">'+esc(result.nota)+'</p>':"";
  let head="",body="";
  const L=t=>t;
  if(kind==="ipma") {
    const first=[...result.ipma].sort((a,b)=>b.importance-a.importance)[0];
    head=resultCard("IPMA · "+label(result.target),"Desempeño "+pretty(result.performance_target),"Media del constructo objetivo en escala 0-100");
    body=figHead("Figura")+ipmaPlot(result)+output("IPMA por constructo",result.ipma.map(r=>({...r,construct:label(r.construct)})),"Importancia = efecto total no estandarizado sobre el objetivo; desempeño = media 0-100.",{open:true});
    if(result.indicators?.length)body+=figHead("Figura · indicadores")+ipmaPlot(result,true)+output("IPMA por indicador",result.indicators.map(r=>({...r,construct:label(r.construct),indicator:pretty(r.indicator)})),"Importancia = peso externo no estandarizado reescalado (suma 1 en el bloque) × efecto total no estandarizado del constructo; desempeño = media del indicador reescalada a 0-100 (Ringle y Sarstedt, 2016). Las líneas de referencia son las medias de los indicadores mostrados.");
  } else if(kind==="predict") {
    /* Dos referentes por separado: el modelo lineal (RMSE) en la cifra y la media de entrenamiento (Q²predict) en el texto; un Q² ≤ 0 nunca queda oculto. */
    const q2mix=result.constructs.filter(c=>(c.Q2_no_positivo??(/Q² ≤ 0/.test(c.valoracion)?1:0))>0);
    head=resultCard("PLSpredict · "+result.folds+" pliegues",result.constructs.map(c=>c.valoracion.split(" · ")[0].replace("Poder predictivo ","")+(c.valoracion.includes(" · ")?" (evidencia mixta)":"")).join(" / "),
      "Valoración por constructo endógeno frente al modelo lineal"+(q2mix.length?". Evidencia mixta: "+q2mix.map(c=>label(c.construct)+" ("+(c.Q2_no_positivo??"algún")+" de "+c.indicadores+" indicadores no superan a la media, Q²predict ≤ 0)").join("; "):". Todos los indicadores superan a la media (Q²predict > 0)"));
    body=figBlock(figureHtml("plspredict","PLSpredict · RMSE por indicador",svgPredict(result),"PLS frente al modelo lineal; menor es mejor."))+output("Valoración por constructo",result.constructs.map(r=>({...r,construct:label(r.construct)})),"Número de indicadores en que PLS tiene menor RMSE que el modelo lineal.",{open:true})+
      output("Predicción fuera de muestra (indicadores)",result.metrics.map(r=>({...r,indicator:pretty(r.indicator)})),"Error de la predicción media por persona. MAPE omite ceros y solo es interpretable en escalas de razón.",{open:true})+
      (result.pooled?.length?output("Errores agregados",result.pooled,"Todas las predicciones fuera de muestra.")+output("Errores por repetición",result.by_rep,"Métricas separadas por partición."):"")+
      output("Ajuste dentro de muestra (contexto)",result.insample.map(r=>({...r,indicator:pretty(r.indicator)})),"Error dentro de muestra frente al error fuera de muestra: una gran diferencia indica sobreajuste.");
  } else if(kind==="cvpat") {
    const g=result.cvpat.filter(r=>r.construct==="Global"&&!/muestral/.test(r.benchmark));
    head=g.map(r=>r.evaluable===false?resultCard("CVPAT global · "+r.benchmark.replace(/ \(.*/,""),"No evaluable","Las diferencias de pérdida no varían entre casos: la t no está definida"):
      resultCard("CVPAT global · "+r.benchmark.replace(/ \(.*/,""),"p "+pTxt(r.p_one),r.p_one<.05?"El modelo predice significativamente mejor":"Sin ventaja predictiva demostrada")).join("");
    body=output("CVPAT",result.cvpat.map(r=>({...r,construct:label(r.construct)})),"Diferencia de pérdida media (PLS − referencia); negativa favorece al modelo.",{open:true});
  } else if(kind==="indirect") {
    const eff=result.effects.map(r=>({...r,from:label(r.from),to:label(r.to),path:r.path.split(" → ").map(label).join(" → ")}));
    head=resultCard("Cadenas de mediación",String(result.effects.filter(r=>r.path!=="Total indirecto").length),result.effects.filter(r=>r.significativo).length+" con intervalo bootstrap sin el cero");
    body=output("Efectos indirectos específicos",eff.map(({from,to,...r})=>r),"Percentiles bootstrap al 95 % (bilateral); t y p con "+(result.n_boot_valid-1)+" g. l.",{open:true});
  } else if(kind==="modmed") {
    const idx=result.index[0];
    head=resultCard("Índice de mediación moderada","IMM = "+pretty(idx.estimate),"IC 95 % ["+pretty(idx["ci2.5"])+"; "+pretty(idx["ci97.5"])+"]");
    body=output("Índice de mediación moderada",result.index,"Índice de Hayes (2015): producto del coeficiente de interacción y del otro tramo.",{open:true})+
      output("Efectos indirectos condicionales",result.conditional,"Moderador en −1, 0 y +1 desviaciones típicas.",{open:true})+
      output("Coeficientes del modelo",result.coefficients,"Coeficientes del índice y de los efectos condicionales.")+
      output("Ecuaciones estimadas",result.equations,"Predictores de cada ecuación, incluidos los antecedentes del grafo.");
  } else if(kind==="fimix") {
    const segRows=result.segments.map(s=>({segmento:s.segmento,asignados:s.n,asignados_pct:s.asignados_pct??(s.n/result.segments.reduce((t,x)=>t+x.n,0)*100),peso_mezcla_pct:s.peso_mezcla_pct??s.proporcion_pct}));
    head=resultCard("FIMIX-PLS","K = "+result.selected_k+(result.requested_k?" (fijada)":" (menor BIC)"),result.segments.map(s=>"S"+s.segmento+": "+s.n+" personas").join(" · "));
    body=figBlock(figureHtml("fimix","FIMIX-PLS · segmentos",svgSegments(result),"Personas asignadas a cada segmento (su segmento más probable) sobre el total; en rojo, menos del 5 %. El peso de la mezcla figura en la tabla."))+output("Criterios de información",result.criteria,"Menor es mejor en AIC, BIC y similares; EN ≥ 0,50 indica segmentos separados.",{open:true})+
      output("Segmentos",segRows,"Personas asignadas: cada persona cuenta en su segmento más probable (mismo denominador que el gráfico). Peso de la mezcla: proporción estimada por el modelo, que conserva la incertidumbre de pertenencia; puede ordenar los segmentos de otro modo.",{open:true})+
      output("Trayectorias por segmento",result.paths.map(r=>({...r,from:label(r.from),to:label(r.to)})),"Coeficientes de regresión sobre las puntuaciones de PLS-PM en cada segmento.");
  } else if(kind==="bipma") {
    const necc=result.bipma.filter(r=>r.necesidad==="Respaldada").map(r=>label(r.construct));
    head=resultCard("BIPMA · "+label(result.target),necc.length?necc.length+" necesaria(s)":"Ninguna necesaria",necc.length?"Condiciones con d ≥ 0,10 y p < 0,05: "+necc.join(", "):"Sin necesidad cuantitativa respaldada");
    body=figHead("Figura")+ipmaPlot({...result,ipma:result.bipma})+output("BIPMA por constructo",result.bipma.map(r=>({...r,construct:label(r.construct)})),"Importancia y desempeño (IPMA) junto con la necesidad (NCA, CE-FDH): d, p, nivel mínimo requerido para el nivel objetivo y % de casos por debajo de ese nivel.",{open:true});
  } else if(kind==="ncarob") {
    const rows=result.robustness,exec=result.executed_local+(result.r_executed?(result.r_checks??2):0);
    head=resultCard("Robustez NCA · "+label(result.outcome),exec+" de "+result.required+" comprobaciones",rows.every(r=>r.coherente_con_base)?"La conclusión no cambia en ninguna comprobación ejecutada":"La conclusión cambia en alguna comprobación: es frágil");
    body=output("Comprobaciones de robustez",rows.map(r=>({...r,construct:label(r.construct)})),"Cada columna es una comprobación de SCoRe 36: umbral de d, umbral de p, niveles del resultado, alcance teórico, ceiling alternativo y casos atípicos. «coherente_con_base» indica si el veredicto coincide con el de partida.",{open:true});
  } else if(kind==="power") {
    const best=result.power.filter(r=>r.adecuada).sort((a,b)=>a.n-b.n)[0];
    head=resultCard("Potencia NCA",best?"n ≥ "+best.n:"Insuficiente",best?"Primera combinación con potencia ≥ 0,80: n = "+best.n+", d = "+pretty(best.d_objetivo):"Ninguna combinación alcanza 0,80");
    body=output("Potencia por tamaño de muestra y efecto",result.power,"Proporción de réplicas simuladas en las que la prueba de permutación detecta la condición necesaria (p < 0,05).",{open:true});
  } else if(kind==="micom") {
    /* paso2 === null: no evaluable (permutaciones válidas insuficientes); nunca se lee como superado. */
    const unk=result.micom.some(r=>r.paso2===null),total=!unk&&result.micom.every(r=>r.resultado==="Invariancia total"),part=!unk&&result.micom.every(r=>r.paso2===true);
    head=resultCard("MICOM",unk?"No evaluable":total?"Invariancia total":part?"Invariancia parcial":"No establecida",
      "A: "+request.meta.groupA+" (n = "+result.n_a+") · B: "+request.meta.groupB+" (n = "+result.n_b+")");
    body=smallGroupNote(result)+figBlock(figureHtml("micom","MICOM · paso 2",svgMicom(result),"Correlación composicional observada frente al percentil 5 de la permutación."))+output("MICOM · pasos 2 y 3",result.micom.map(r=>({...r,construct:label(r.construct)})),"Paso 2: correlación composicional frente al percentil 5 de la permutación. Paso 3: diferencias de media y log-varianza frente al IC 95 % de la permutación.",{open:true});
  }
  const engine='<p class="hint">Motor local de mediaPLS (Python): no es una ejecución de SEMinR ni de cSEM. Verifique con R antes de publicar.</p>';
  $("x-results").innerHTML='<div class="result-headlines">'+head+'</div>'+reading+note+engine+body.replace(/(<details class="result-section")/,FLAG_LEGEND+"$1")+
    '<div class="dl-row analysis-downloads" role="group" aria-label="Descargas de este análisis"><p class="download-scope">Incluye los resultados de todas las tablas de este análisis, no solo la última.</p><span class="dl-label">Descargas</span><button type="button" class="btn sm" id="x-download">Resultados JSON</button><button type="button" class="btn sm" id="x-registry">Registro CSV</button></div>';
  const file="mediaPLS-"+kind+".json";
  $("x-download").onclick=()=>download(file,JSON.stringify({provenance:methodTrace().find(row=>row.id===kind),model:result.plsc_ignored?{...contract(),estimator:"pls",estimator_label:"PLS composites Mode A (local engine; PLSc selected in the estimation step was not applied)"}:contract(),analysis:kind,options:request.options,result},null,2),"application/json");
  $("x-registry").onclick=()=>download("result_registry_"+kind+".csv",registryCsv({[kind]:result},file),"text/csv");
}
/* Comprobaciones 1 (ceiling alternativo) y 5 (sin atípicos) del ítem 36 de SCoRe: requieren el paquete NCA de R.
   Si R no está disponible, el análisis se entrega con las comprobaciones locales y se advierte de lo que falta. */
async function completeRobustnessWithR(result,request,job) {
  result.r_executed=false;
  if(!request.rComplete||!result.scores_csv)return;
  try {
    const response=await job.wait(fetch(new URL("assets/robustness.R?v=3",document.baseURI),{signal:job.signal}));
    if(!response.ok)throw Error("No se pudo cargar assets/robustness.R");
    const module=await job.wait(response.text());
    const r=await getR(["NCA","jsonlite"],job);
    job.stage("Preparando las puntuaciones para robustez en R");
    await job.wait(r.FS.writeFile("rob_scores.csv",new TextEncoder().encode(result.scores_csv)));
    const conds=result.robustness.map(x=>x.construct);
    const progressR='progress <- function(stage, done, total) { cat(paste0("@@mediaPLS:",stage,"|",done,"|",total,"\\n")); flush.console() }';
    await job.wait(r.evalRVoid("local({\n"+module+"\n"+progressR+"\nd <- read.csv('rob_scores.csv')\nres <- mediapls_nca_robustness(d, "+JSON.stringify(result.outcome)+", c("+conds.map(c=>JSON.stringify(c)).join(",")+"), "+result.permutations+", "+result.seed+", progress=progress)\nwriteLines(jsonlite::toJSON(res,auto_unbox=TRUE,digits=12,na='null'),'rob.json')\n})",{captureStreams:false}));
    job.stage("Preparando tablas de robustez");
    const rr=JSON.parse(new TextDecoder().decode(await job.wait(r.FS.readFile("rob.json"))));
    mergeRobustness(result,rr);
    result.r_runtime={webr:WEBR_VERSION,R:rr.R};
  } catch(e) {
    if(job.signal?.aborted)throw e;
    result.r_error=String(e.message||e);
    result.lectura=[...(result.lectura||[]),"No se pudo ejecutar R en el navegador ("+result.r_error+"): el ceiling alternativo y los casos atípicos quedan sin comprobar. Ejecute assets/robustness.R en R de escritorio antes de declarar la robustez completa."];
  }
}
function mergeRobustness(result,rr) {
  const by=new Map((Array.isArray(rr.rows)?rr.rows:[rr.rows]).map(x=>[x.construct,x]));
  for(const row of result.robustness) {
    const x=by.get(row.construct);if(!x)continue;
    row.c1_ceiling_alternativo=x.c1_ceiling_alternativo;row.d_cr_fdh=x.d_cr_fdh;
    row.c5_sin_atipicos=x.c5_sin_atipicos;row.n_atipicos=x.n_atipicos;row.d_sin_atipicos=x.d_sin_atipicos;
    /* Atípicos con tres estados (sin atípicos, con exclusión, fallo): un fallo de la detección no cuenta como comprobación ejecutada. */
    row.atipicos_estado=x.atipicos_estado??(x.c5_sin_atipicos==null?"No evaluable (fallo de la detección)":"Ejecutado");
    if(x.atipicos_error)row.atipicos_error=x.atipicos_error;
    const c5ok=typeof x.c5_sin_atipicos==="boolean";
    row.coherente_con_base=row.coherente_con_base&&x.c1_ceiling_alternativo===row.veredicto_base&&(!c5ok||x.c5_sin_atipicos===row.veredicto_base);
  }
  const failed=result.robustness.filter(r=>/^No evaluable/.test(r.atipicos_estado||""));
  result.r_executed=true;result.r_version=rr.version;result.r_checks=failed.length?1:2;
  const missing=(result.scale_declared?0:1)+(failed.length?1:0);
  result.lectura=(result.lectura||[]).map(t=>/^Se ejecutaron/.test(t)?"Se ejecutaron "+(result.executed_local+result.r_checks)+" de las 6 comprobaciones ("+(failed.length?"1 de R con NCA "+rr.version+": el ceiling alternativo":"las 2 de R con NCA "+rr.version)+"; faltan "+missing+").":t);
  if(failed.length)result.lectura.push("La detección de atípicos falló en "+failed.map(r=>label(r.construct)+(r.atipicos_error?" ("+r.atipicos_error+")":"")).join(", ")+": la comprobación sin atípicos no se ha evaluado y no equivale a «0 atípicos». Repítala en R de escritorio antes de declarar la robustez.");
}
window.__mediaplsMergeRobustness=mergeRobustness;
async function runExtra() {
  const kind=$("x-kind").value,request=xRequest(kind);
  const job=beginCalculation(XKINDS[kind].split(" · ")[0],$("run-x"));
  try {
    const payload=request.prep?{action:kind,csv:request.prep.data,contract:contract(),options:request.options}:{action:kind,options:request.options};
    const result=await pythonCall(payload,job);
    result.executionSeed=request.prep?payload.contract.seed:request.options.seed;
    if(cfgPlsc()&&kind!=="power"){
      /* El motor local solo estima compuestos (Modo A): se declara en el resultado, en el contrato exportado y en el informe. */
      result.plsc_ignored=true;
      result.nota=(result.nota?result.nota+" ":"")+"Aviso: la estimación principal usa PLSc, pero este análisis se calculó con compuestos PLS (Modo A) del motor local; sus cargas y trayectorias no están corregidas por la fiabilidad y pueden diferir de las de la estimación principal.";
    }
    if(kind==="ncarob")await completeRobustnessWithR(result,request,job);
    if(kind==="predict")for(const row of result.predictions)row.source_row=request.prep.sourceRows[row.row_index];
    renderExtra(kind,result,request);
    {const t=xConfigLine(request.options);if(t){const p=document.createElement("p");p.className="hint x-config";p.textContent=t;$("x-results").prepend(p);}}
    state.extras[kind]={result,options:request.options,meta:request.meta};
    status("Análisis completado · "+XKINDS[kind].split(" · ")[0]+" (motor local PLS-PM).");
    window.__lastExtra={kind,result};
    reportState();
  } finally {endCalculation(job);}
}
if($("x-kind")) {
  $("x-kind").replaceChildren(...Object.entries(XKINDS).map(([v,t])=>new Option(t,v)));
  /* Catálogo visible: los diez análisis a la vista (antes quedaban ocultos en un desplegable), agrupados por propósito. */
  const XGROUPS=[["Predicción",["predict","cvpat"]],["Mediación y moderación",["indirect","modmed"]],["Heterogeneidad",["fimix","micom"]],["Gestión",["ipma","bipma"]],["NCA",["ncarob","power"]]];
  $("x-catalog").innerHTML=XGROUPS.map(([g,ks])=>'<div class="xg"><span class="xg-name">'+g+'</span>'+ks.map(k=>{const [name,...rest]=XKINDS[k].split(" · ");
    return '<button type="button" class="xk" role="radio" aria-checked="false" data-kind="'+k+'"><b>'+esc(name)+'</b><span>'+esc(rest.join(" · "))+'</span></button>';}).join("")+'</div>').join("");
  /* Hallazgo 09 (post-PR #43): patrón de grupo de radio (WAI-ARIA APG). Un solo punto de entrada con Tab (la opción marcada);
     flechas, Inicio y Fin recorren las opciones y la selección sigue al foco. */
  const syncCatalog=()=>$("x-catalog").querySelectorAll(".xk").forEach(b=>{const on=b.dataset.kind===$("x-kind").value;b.classList.toggle("on",on);b.setAttribute("aria-checked",String(on));b.tabIndex=on?0:-1;});
  $("x-catalog").addEventListener("keydown",e=>{
    const items=[...$("x-catalog").querySelectorAll(".xk")],i=items.indexOf(e.target.closest(".xk"));if(i<0)return;
    const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];
    const j=step?(i+step+items.length)%items.length:e.key==="Home"?0:e.key==="End"?items.length-1:-1;
    if(j<0)return;
    e.preventDefault();
    if(busy)return;
    items[j].focus();$("x-kind").value=items[j].dataset.kind;$("x-kind").dispatchEvent(new Event("change",{bubbles:true}));
  });
  $("x-catalog").addEventListener("click",e=>{const b=e.target.closest(".xk");if(!b||busy)return;$("x-kind").value=b.dataset.kind;$("x-kind").dispatchEvent(new Event("change",{bubbles:true}));});
  $("x-kind").onchange=()=>{renderExtraControls();syncCatalog();showRecordedExtra();};
  syncCatalog();
  $("run-x").onclick=guard(runExtra);
  /* Cambiar una opción deja el resultado anterior fuera de vigencia: se retira de la vista y del informe. */
  $("x-controls").addEventListener("change",()=>{$("x-results").replaceChildren();const k=$("x-kind")?.value;if(k&&state.extras?.[k]){delete state.extras[k];reportState();}});
}

/* ------------------------------------------------------------------------------------------------
   Figuras de resultados e informe .md. Todo se construye con las estimaciones calculadas en esta
   sesión: no hay ejemplos ni datos de muestra. Las figuras son SVG autónomos (descargables).
   ------------------------------------------------------------------------------------------------ */
const CONSTRUCT_PAL=["#C8102E","#1A1A1A","#2F6B4F","#D69E2E","#3F4A5A","#8A4B6B","#2C7A9B","#9A6B3F"];
const COL={ok:"#2F6B4F",warn:"#B7791F",bad:"#C8102E",ink:"#1A1A1A",mute:"#3F4A5A",grid:"#ddd9d2"};
const f2=v=>Number.isFinite(v)?v.toFixed(2).replace(".",","):"—";
const f3=v=>Number.isFinite(v)?v.toFixed(3).replace(".",","):"—";
function svgDoc(w,h,inner,title){
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" role="img" aria-label="'+esc(title)+'" font-family="Inter, Arial, sans-serif" font-size="12">'+
    '<title>'+esc(title)+'</title><rect width="100%" height="100%" fill="#fff"/>'+inner+'</svg>';
}
function standalone(svg){
  return svg.replace(/^<svg([^>]*)>/,(m,attrs)=>{
    let a=attrs.replace(/ class="[^"]*"/,"");
    if(!/xmlns=/.test(a))a=' xmlns="http://www.w3.org/2000/svg"'+a;
    const vb=/viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(a);
    if(vb&&!/ width=/.test(a))a+=' width="720" height="'+Math.round(720*vb[2]/vb[1])+'"';
    if(!/font-family=/.test(a))a+=' font-family="Inter, Arial, sans-serif" font-size="12"';
    return '<svg'+a+'><rect width="100%" height="100%" fill="#fff"/>';
  });
}
function pathRows(r){return (r.pathHighlights||r.paths||[]).filter(p=>p.from&&p.to&&Number.isFinite(p.beta));}
function r2Map(r){const m={};for(const x of r.r2||[])if(Number.isFinite(x.R2))m[x.construct]=x.R2;return m;}
function pathSig(r,from,to){
  const py=(r.paths||[]).find(p=>p.from===from&&p.to===to&&"evidencia" in p);
  if(py)return /^Efecto/.test(py.evidencia||"");
  const row=(r.boot_paths||[]).find(x=>(x.from===from&&x.to===to)||String(x.Termino||x._row||"").replace(/\s/g,"")===from+"->"+to);
  if(row){const lo=Object.entries(row).find(([k])=>/^(?:ci)?2\.5/.test(k)),hi=Object.entries(row).find(([k])=>/^(?:ci)?97\.5/.test(k));
    if(lo&&hi&&Number.isFinite(lo[1])&&Number.isFinite(hi[1]))return lo[1]>0||hi[1]<0;}
  return null;
}
function structuralSvg(r){
  const r2=r2Map(r),paths=pathRows(r),beta=Object.fromEntries(paths.map(p=>[p.from+">"+p.to,p.beta]));
  return standalone(modelSvg(false,"arrow-informe",{
    edge:(a,b)=>{const v=beta[a+">"+b];if(!Number.isFinite(v))return "";const s=pathSig(r,a,b);return "β = "+f2(v)+(s===true?" *":"");},
    node:id=>r2[id]!==undefined?"R² = "+f2(r2[id]):""
  }));
}
function loadingRows(r){
  const L=r.loadings||[];
  if(L.length&&"loading" in L[0])return L.filter(x=>Number.isFinite(x.loading)).map(x=>({construct:x.construct,indicator:x.indicator,loading:x.loading}));
  const out=[];
  for(const c of state.constructs.filter(isHoc))for(const d of c.dims){
    const row=L.find(x=>(x.Termino||x._row)===d),v=row?row[c.id]:undefined;
    if(Number.isFinite(v)&&v!==0)out.push({construct:c.id,indicator:label(d),loading:v});
  }
  for(const c of state.constructs){
    if(c.type==="F"||isHoc(c))continue;
    for(const i of c.items){
      const row=L.find(x=>(x.Termino||x._row)==="I"+i),v=row?row[c.id]:undefined;
      if(Number.isFinite(v)&&v!==0)out.push({construct:c.id,indicator:"I"+i,loading:v});
    }
  }
  return out;
}
function svgLoadings(r){
  const rows=loadingRows(r);if(!rows.length)return "";
  const left=190,bar=300,rh=20;let y=44,inner="";
  const groups=[...new Set(rows.map(x=>x.construct))];
  const x0=left,x1=left+bar,tx=v=>x0+v*bar;
  const body=groups.map(g=>{
    const cc=CONSTRUCT_PAL[groups.indexOf(g)%CONSTRUCT_PAL.length];
    let s='<rect x="12" y="'+(y-10)+'" width="10" height="10" fill="'+cc+'"/><text x="28" y="'+y+'" font-weight="800">'+esc(label(g))+'</text>';y+=rh*.8;
    for(const x of rows.filter(q=>q.construct===g)){
      const low=x.loading<.708;
      s+='<text x="'+(left-8)+'" y="'+(y+13)+'" text-anchor="end">'+esc(pretty(x.indicator))+'</text>'+
         '<rect x="'+x0+'" y="'+(y+3)+'" width="'+Math.max(0,Math.min(1,x.loading))*bar+'" height="'+(rh-8)+'" fill="'+cc+'" fill-opacity="'+(low?.45:.9)+'"/>'+
         '<text x="'+(tx(Math.max(0,Math.min(1,x.loading)))+6)+'" y="'+(y+13)+'"'+(low?' font-weight="800" fill="'+COL.bad+'"':'')+'>'+f3(x.loading)+(low?' · &lt; 0,708':'')+'</text>';
      y+=rh;
    }
    return s+(y+=8,"");
  }).join("");
  const h=y+34;
  inner='<text x="12" y="20" font-weight="800">Cargas externas</text><path d="M'+tx(.708)+' 28V'+(h-30)+'" stroke="'+COL.ink+'" stroke-dasharray="4 4"/>'+
    '<text x="'+tx(.708)+'" y="26" text-anchor="middle" font-size="10">0,708</text>'+body+
    [0,.25,.5,.75,1].map(v=>'<text x="'+tx(v)+'" y="'+(h-14)+'" text-anchor="middle" font-size="10" fill="'+COL.mute+'">'+f2(v)+'</text>').join("")+
    '<path d="M'+x0+' 28V'+(h-30)+'H'+x1+'" fill="none" stroke="'+COL.ink+'"/>';
  return svgDoc(left+bar+60,h,inner,"Cargas externas de los indicadores");
}
function matrixRows(rows){
  const key=["construct","Termino","_row"].find(k=>rows.length&&k in rows[0]);
  const ids=rows.map(x=>String(x[key]));
  return {ids,get:(a,b)=>{const row=rows[ids.indexOf(a)];const v=row?row[b]:undefined;return Number.isFinite(v)?v:null;}};
}
function svgHtmt(r){
  if(!(r.HTMT||[]).length)return "";
  const {ids,get}=matrixRows(r.HTMT);if(ids.length<2)return "";
  const cell=64,left=140,top=44,n=ids.length-1;let inner='<text x="12" y="20" font-weight="800">HTMT entre constructos (estimación puntual)</text>';
  ids.slice(0,-1).forEach((id,j)=>{inner+='<text x="'+(left+j*cell+cell/2)+'" y="'+(top-8)+'" text-anchor="middle" font-size="11">'+esc(label(id).slice(0,10))+'</text>';});
  ids.slice(1).forEach((a,ri)=>{
    inner+='<text x="'+(left-8)+'" y="'+(top+ri*cell+cell/2+4)+'" text-anchor="end">'+esc(label(a).slice(0,18))+'</text>';
    ids.slice(0,ri+1).forEach((b,j)=>{
      const v=get(a,b)??get(b,a);if(v===null)return;
      const flag=v<.85?"ok":v<.9?"warn":"bad";
      const cx=left+j*cell+cell/2,cy=top+ri*cell+cell/2,tag=MARK[flag];
      inner+='<rect x="'+(left+j*cell+2)+'" y="'+(top+ri*cell+2)+'" width="'+(cell-4)+'" height="'+(cell-4)+'" fill="'+COL[flag]+'" fill-opacity=".16" stroke="'+COL[flag]+'"/>'+
        '<text x="'+cx+'" y="'+(cy+1)+'" text-anchor="middle" font-weight="700">'+f2(v)+'</text>'+
        '<rect x="'+(cx-(tag.length>1?10:7))+'" y="'+(cy+8)+'" width="'+(tag.length>1?20:14)+'" height="13" fill="'+COL[flag]+'"/><text x="'+cx+'" y="'+(cy+18)+'" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff">'+tag+'</text>';
    });
  });
  const h=top+n*cell+52;
  inner+='<text x="12" y="'+(h-34)+'" font-size="10" fill="'+COL.mute+'">C (verde): HTMT &lt; 0,85 · R (ámbar): 0,85–0,90 · NC (rojo): ≥ 0,90</text><text x="12" y="'+(h-21)+'" font-size="10" fill="'+COL.mute+'">Mismos tres colores que las tablas.</text><text x="12" y="'+(h-8)+'" font-size="10" fill="'+COL.mute+'">Confirme con el IC bootstrap: límite superior &lt; 1.</text>';
  return svgDoc(Math.max(left+n*cell+30,400),Math.max(h,100),inner,"HTMT entre constructos");
}
function dumbbell(title,rows,domain,fmt,legend){
  const left=180,w=300,rh=24,top=44,h=top+rows.length*rh+44;
  const sx=v=>left+(v-domain[0])/(domain[1]-domain[0])*w;
  let inner='<text x="12" y="20" font-weight="800">'+esc(title)+'</text>';
  [0,.25,.5,.75,1].forEach(t=>{const v=domain[0]+(domain[1]-domain[0])*t;inner+='<path d="M'+sx(v)+' '+(top-8)+'V'+(h-34)+'" stroke="'+COL.grid+'"/><text x="'+sx(v)+'" y="'+(h-20)+'" text-anchor="middle" font-size="10" fill="'+COL.mute+'">'+fmt(v)+'</text>';});
  rows.forEach((row,i)=>{
    const y=top+i*rh+rh/2;
    if(row.note){inner+='<text x="'+(left-8)+'" y="'+(y+4)+'" text-anchor="end">'+esc(row.name)+'</text><text x="'+left+'" y="'+(y+4)+'" font-weight="700" fill="'+COL.mute+'">'+esc(row.note)+'</text>';return;}
    inner+='<text x="'+(left-8)+'" y="'+(y+4)+'" text-anchor="end">'+esc(row.name)+'</text>'+
      '<path d="M'+sx(row.a)+' '+y+'H'+sx(row.b)+'" stroke="'+COL.mute+'" stroke-width="2"/>'+
      '<circle cx="'+sx(row.b)+'" cy="'+y+'" r="5" fill="#fff" stroke="'+COL.ink+'" stroke-width="1.6"/>'+
      '<circle cx="'+sx(row.a)+'" cy="'+y+'" r="5.5" fill="'+COL[row.flag]+'"/>';
  });
  inner+='<text x="12" y="'+(h-4)+'" font-size="10" fill="'+COL.mute+'">'+esc(legend)+'</text>';
  return svgDoc(left+w+40,h,inner,title);
}
function svgPredict(res){
  const m=(res.metrics||[]).filter(x=>Number.isFinite(x.PLS_RMSE)&&Number.isFinite(x.LM_RMSE));if(!m.length)return "";
  const all=m.flatMap(x=>[x.PLS_RMSE,x.LM_RMSE]),pad=(Math.max(...all)-Math.min(...all))*.15||.05;
  return dumbbell("PLSpredict · RMSE fuera de muestra por indicador",m.map(x=>({name:pretty(x.indicator),a:x.PLS_RMSE,b:x.LM_RMSE,flag:x.PLS_RMSE<x.LM_RMSE?"ok":"bad"})),
    [Math.min(...all)-pad,Math.max(...all)+pad],f2,"Círculo relleno: PLS (verde si es menor que el modelo lineal) · círculo vacío: modelo lineal (LM)");
}
function svgMicom(res){
  /* Gráfico, no tabla: la tabla «MICOM · pasos 2 y 3» ya da los valores. Cada fila sitúa la correlación composicional observada (punto)
     frente al percentil 5 de la permutación (círculo vacío); se supera si el punto no queda a la izquierda del círculo. */
  const m=(res.micom||[]).filter(x=>Number.isFinite(x.c_corr));if(!m.length)return "";
  const all=m.flatMap(x=>[x.c_corr,x.c_q05]).filter(Number.isFinite),lo=Math.min(...all),pad=Math.max((1-lo)*.25,.002);
  const f=v=>v.toFixed(3).replace(".",",");
  return dumbbell("MICOM · paso 2: correlación composicional",m.map(x=>({name:label(x.construct),a:x.c_corr,b:x.c_q05,
    note:x.paso2===null||x.paso2===undefined||!Number.isFinite(x.c_q05)?"No evaluable":"",flag:x.paso2===false?"bad":"ok"})),[Math.max(0,lo-pad),1],f,
    "Punto: c observada (verde si supera, rojo si no) · círculo vacío: percentil 5 de la permutación");
}
function svgSegments(res){
  const seg=res.segments||[];if(!seg.length)return "";
  const total=seg.reduce((a,s)=>a+s.n,0),left=120,w=300,rh=26,h=44+seg.length*rh+14;
  let inner='<text x="12" y="20" font-weight="800">FIMIX-PLS · personas asignadas por segmento (K = '+esc(String(res.selected_k))+')</text>';
  seg.forEach((s,i)=>{const y=40+i*rh,p=s.n/total;
    inner+='<text x="'+(left-8)+'" y="'+(y+14)+'" text-anchor="end">Segmento '+esc(String(s.segmento))+'</text><rect x="'+left+'" y="'+(y+3)+'" width="'+p*w+'" height="'+(rh-10)+'" fill="'+(p<.05?COL.bad:COL.mute)+'"/><text x="'+(left+p*w+6)+'" y="'+(y+14)+'">'+esc(s.n)+' ('+f2(p*100)+' %)</text>';});
  return svgDoc(left+w+130,h,inner,"Tamaño de los segmentos FIMIX-PLS");
}
function extractSvgs(html){return String(html||"").match(/<svg[\s\S]*?<\/svg>/g)||[];}
function figureHtml(key,title,svg,note){
  if(!svg)return "";
  state.figs[key]=svg;
  return '<figure class="nca-figure"><figcaption>'+esc(title)+'</figcaption>'+chartPreview(svg.replace(/^<svg /,'<svg class="rfig" '),title)+
    '<p class="hint">'+esc(note)+'</p><div class="fig-actions"><button type="button" class="btn sm fig-dl" data-fig="'+esc(key)+'">Descargar SVG</button></div></figure>';
}
function resultFigures(r){
  const parts=[figureHtml("diagrama-estructural","Modelo estructural estimado",structuralSvg(r),"β estandarizados sobre las flechas (* con intervalo bootstrap sin el cero, si hubo bootstrap) y R² en los constructos endógenos."),
    figureHtml("cargas","Cargas externas",svgLoadings(r),"Un color por constructo. Línea discontinua en 0,708; las cargas por debajo se atenúan y se rotulan en rojo."),
    figureHtml("htmt","HTMT",svgHtmt(r),"Estimación puntual; el criterio se confirma con el intervalo bootstrap.")].join("");
  return parts?figHead("Figuras","modelo estimado, cargas externas y HTMT")+'<div class="nca-figures">'+parts+'</div>':"";
}
// Usar un botón nativo para permitir también Enter y Espacio. No se toca el SVG de descarga.
function chartPreview(svg,title,withHint=true){
  if(!$("chart-dialog"))return svg; // caché con HTML anterior
  return '<button type="button" class="btn chart-preview" aria-haspopup="dialog" aria-label="'+
    esc("Ampliar gráfico: "+title)+'" data-chart-title="'+esc(title)+'">'+svg+
    (withHint?'<span class="chart-preview-hint" aria-hidden="true">Ampliar ↗</span>':"")+'</button>';
}
{
  const dialog=$("chart-dialog");
  if(dialog){
    const close=$("chart-close"),image=$("chart-image");
    let source=null;
    const dismiss=()=>{
      if(typeof dialog.close==="function")dialog.close();
      else{dialog.removeAttribute("open");reset();}
    };
    const reset=()=>{
      image.removeAttribute("src");
      if(source?.isConnected)source.focus({preventScroll:true});
      source=null;
    };
    close.addEventListener("click",dismiss);
    dialog.addEventListener("close",reset);
    dialog.addEventListener("click",e=>{
      const r=dialog.getBoundingClientRect();
      if(e.target===dialog&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom))dismiss();
    });
    dialog.addEventListener("keydown",e=>{
      if(e.key==="Escape"&&typeof dialog.showModal!=="function"){e.preventDefault();dismiss();}
    });
    document.addEventListener("click",e=>{
      const b=e.target?.closest?.(".chart-preview");
      const svg=b?.querySelector("svg");
      if(!svg||dialog.open)return;
      source=b;
      const title=b.dataset.chartTitle;
      $("chart-heading").textContent=title;
      image.alt=svg.getAttribute("aria-label")||title;
      // Documento SVG aislado: mantiene los marcadores y evita IDs duplicados.
      image.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(standalone(svg.outerHTML));
      if(typeof dialog.showModal==="function")dialog.showModal();
      else dialog.setAttribute("open","");
      $("chart-scroll").scrollTo?.(0,0);
      close.focus({preventScroll:true});
    });
  }
}
document.addEventListener("click",e=>{
  const b=e.target?.closest?.(".fig-dl");
  const svg=b&&(state.figs[b.dataset.fig]||descFigs[b.dataset.fig]);if(svg)download("mediaPLS-"+b.dataset.fig+".svg",standalone(svg),"image/svg+xml");
});

/* ---------------------------------- Informe Markdown ---------------------------------- */
const MD=s=>String(s).replace(/\|/g,"\\|").replace(/\r?\n/g," ");
/* opts.own: tablas de diagnóstico con sus propias marcas (row._f); no se les aplican las reglas genéricas (RULES), cuyo sentido
   no corresponde (p. ej. en Mardia o RESET un p grande es lo deseable y «Resultado» no es el veredicto de MICOM). */
function mdTable(n,title,value,note,opts={}){
  const rows=Array.isArray(value)?value.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):
    value&&typeof value==="object"?Object.entries(value).filter(([,v])=>v===null||typeof v!=="object").map(([metric,v])=>({metric:resultLabel(metric),value:v,_key:metric})):[];
  if(!rows.length)return null;
  const cols=[...new Set(rows.flatMap(x=>Object.keys(x)))].filter(k=>k!=="_row"&&k!=="_key"&&k!=="_f"&&(k!=="estado"||rows.some(x=>x[k])));
  const lines=["**Tabla "+n+".** "+MD(title)+". "+MD(note||""),"",
    "| "+cols.map(k=>MD(resultLabel(k))).join(" | ")+" |","|"+cols.map(k=>typeof rows[0][k]==="number"?"---:":"---").join("|")+"|"];
  for(const row of rows)lines.push("| "+cols.map(k=>{const fl=opts.own?(row._f?.[k]?{flag:row._f[k]}:null):cellFlag(k,row[k],row,title);return MD(resultCell(row[k],k==="value"&&row._key?row._key:k))+(fl&&FLAG_ICON[fl.flag]?" "+FLAG_ICON[fl.flag]:"");}).join(" | ")+" |");
  const sum=opts.own?[]:flagSummary(title,rows,cols);
  if(sum.length){lines.push("");for(const s of sum)lines.push("- "+(FLAG_ICON[s.worst]?FLAG_ICON[s.worst]+" ":"")+s.text);}
  return lines.join("\n");
}
function mdImage(alt,svg){
  const doc=standalone(svg);
  return "!["+MD(alt)+"](data:image/svg+xml;base64,"+btoa(unescape(encodeURIComponent(doc)))+")";
}
function mermaidModel(r){
  const r2=r2Map(r),beta=Object.fromEntries(pathRows(r).map(p=>[p.from+">"+p.to,p]));
  const nm=c=>String(c.name).replace(/["\n]/g,"'");
  const lines=["flowchart LR",...state.constructs.map(c=>'  '+c.id+'["'+nm(c)+(r2[c.id]!==undefined?'<br/>R² = '+f2(r2[c.id]):"")+'"]'),
    ...state.paths.map(([a,b])=>{const p=beta[a+">"+b];return '  '+a+' -->'+(p?'|"β = '+f2(p.beta)+(pathSig(r,a,b)===true?" *":"")+'"|':"")+' '+b;})];
  return lines.join("\n");
}
const PLSC_ADMISSIBILITY_R=`mediapls_admissibility <- function(fit, s, ref, warns) {
  L <- as.matrix(fit$outer_loadings)
  idx <- which(is.finite(L) & L != 0 & abs(L) > 1 + 1e-8, arr.ind=TRUE)
  over <- if (nrow(idx)) data.frame(indicator=rownames(L)[idx[,1]], construct=colnames(L)[idx[,2]], loading=L[idx]) else NULL
  rel <- subrows(s$reliability, ref)
  ra <- if (!is.null(rel) && "rhoA" %in% colnames(rel)) stats::setNames(as.numeric(rel[, "rhoA"]), rownames(rel)) else numeric()
  bad <- ra[!is.finite(ra) | ra <= 0 | ra > 1]
  rho <- if (length(bad)) data.frame(construct=names(bad), rhoA=unname(bad)) else NULL
  list(inadmissible=any(grepl("inadmissible", warns, ignore.case=TRUE)) || !is.null(over) || !is.null(rho),
    warnings=I(unique(warns)), loadings_over_1=over, rhoA_out=rho)
}
out$admissibility <- mediapls_admissibility(fit, s, ref, plsc_warnings)
`;
const PLS_SECTIONS=[
  ["Trayectorias","paths","Coeficientes del modelo estructural dentro de la muestra."],
  ["R²","r2","Variación explicada en la muestra."],
  ["Cargas externas","loadings","Cargas de los indicadores sobre sus constructos."],
  ["Fiabilidad y AVE (reflectivos)","reliability","Diagnósticos de los bloques reflectivos de varios indicadores."],
  ["HTMT (reflectivos)","HTMT","Estimaciones puntuales."],
  ["Fornell–Larcker (reflectivos)","fornell_larcker","Diagonal: raíz cuadrada del AVE; fuera de la diagonal, correlaciones entre constructos. Solo informativo (Henseler et al., 2015)."],
  ["Cargas cruzadas","cross_loadings","Cargas de los indicadores respecto a los constructos del modelo."],
  ["Pesos externos","weights","Pesos de los indicadores."],
  ["VIF formativo","formative_VIF","Colinealidad de los indicadores formativos."],
  ["VIF estructural","inner_VIF","Colinealidad entre predictores."],
  ["Tamaños del efecto f²","f2","Contribución de cada predictor al R²."],
  ["Efectos totales","total","Incluyen las vías indirectas."],
  ["Efectos indirectos totales","total_indirect","Suma de vías indirectas por par de constructos."],
  ["Efectos indirectos (estimación puntual)","indirect","Cadenas X → M → Y de dos trayectorias, sin intervalos."],
  ["Bootstrap de trayectorias","boot_paths","Intervalos bilaterales al 95 %."],
  ["Bootstrap de cargas","boot_loadings","Estabilidad de las cargas."],
  ["Bootstrap de pesos","boot_weights","Estabilidad de los pesos."],
  ["Bootstrap de HTMT","boot_htmt","Intervalos para pares de constructos reflectivos."],
  ["Bootstrap de efectos totales","boot_total","Intervalos para efectos totales."],
  ["Bootstrap de efectos indirectos totales","boot_indirect","Intervalos para efectos indirectos totales."],
  ["Correlaciones entre constructos","construct_correlations","Matriz de correlaciones de las puntuaciones de los constructos."]
];
const REFS={
  software: "Sánchez Franco, M. J. *mediaPLS: laboratorio web de PLS-SEM y NCA* [software]. Consulte la ficha [CITATION.cff](https://github.com/majesus/mediaPLS/blob/main/CITATION.cff).",
  seminrPkg: "Paquete de R *seminr*. [Cita oficial en CRAN](https://cran.r-project.org/web/packages/seminr/citation.html). https://doi.org/10.32614/CRAN.package.seminr",
  ncaPkg: "Paquete de R *NCA*. [Cita oficial en CRAN](https://cran.r-project.org/web/packages/NCA/citation.html). https://doi.org/10.32614/CRAN.package.NCA",
  numpy: "Harris, C. R., et al. (2020). Array programming with NumPy. *Nature, 585*, 357–362. https://doi.org/10.1038/s41586-020-2649-2",
  reset: "Ramsey, J. B. (1969). Tests for specification errors in classical linear least-squares regression analysis. *JRSS B, 31*(2), 350–371. https://doi.org/10.1111/j.2517-6161.1969.tb00796.x",
  score: "Dul, J. *SCoRe checklist*, ítem 36. https://jandul.github.io/NCA/score-checklist/",
  chin: "Chin, W. W., y Dibbern, J. (2010). An introduction to a permutation based procedure for multi-group PLS analysis. En *Handbook of Partial Least Squares* (pp. 171–193). https://doi.org/10.1007/978-3-540-32827-8_8",
  hair2022:"Hair, J. F., Hult, G. T. M., Ringle, C. M., y Sarstedt, M. (2022). *A primer on partial least squares structural equation modeling (PLS-SEM)* (3.ª ed.). Sage.",
  htmt:"Henseler, J., Ringle, C. M., y Sarstedt, M. (2015). A new criterion for assessing discriminant validity in variance-based structural equation modeling. *Journal of the Academy of Marketing Science, 43*(1), 115–135.",
  fl:"Fornell, C., y Larcker, D. F. (1981). Evaluating structural equation models with unobservable variables and measurement error. *Journal of Marketing Research, 18*(1), 39–50.",
  predict:"Shmueli, G., Sarstedt, M., Hair, J. F., Cheah, J.-H., Ting, H., Vaithilingam, S., y Ringle, C. M. (2019). Predictive model assessment in PLS-SEM: Guidelines for using PLSpredict. *European Journal of Marketing, 53*(11), 2322–2347.",
  cvpat:"Liengaard, B. D., Sharma, P. N., Hult, G. T. M., Jensen, M. B., Sarstedt, M., Hair, J. F., y Ringle, C. M. (2021). Prediction: Coveted, yet forsaken? Introducing a cross-validated predictive ability test in partial least squares path modeling. *Decision Sciences, 52*(2), 362–392.",
  micom:"Henseler, J., Ringle, C. M., y Sarstedt, M. (2016). Testing measurement invariance of composites using partial least squares. *International Marketing Review, 33*(3), 405–431.",
  hayes:"Hayes, A. F. (2015). An index and test of linear moderated mediation. *Multivariate Behavioral Research, 50*(1), 1–22.",
  twostage:"Henseler, J., y Chin, W. W. (2010). A comparison of approaches for the analysis of interaction effects between latent variables using partial least squares path modeling. *Structural Equation Modeling, 17*(1), 82–109.",
  ipma:"Ringle, C. M., y Sarstedt, M. (2016). Gain more insight from your PLS-SEM results: The importance-performance map analysis. *Industrial Management & Data Systems, 116*(9), 1865–1886.",
  bipma:"Richter, N. F., Schubring, S., Hauff, S., Ringle, C. M., y Sarstedt, M. (2020). When predictors of outcomes are necessary: Guidelines for the combined use of PLS-SEM and NCA. *Industrial Management & Data Systems, 120*(12), 2243–2267.",
  nca:"Dul, J. (2016). Necessary Condition Analysis (NCA): Logic and methodology of “necessary but not sufficient” causality. *Organizational Research Methods, 19*(1), 10–52.",
  becker18:"Becker, J.-M., Ringle, C. M., y Sarstedt, M. (2018). Estimating moderating effects in PLS-SEM and PLSc-SEM: Interaction term generation*data treatment. *Journal of Applied Structural Equation Modeling, 2*(2), 1–21. https://doi.org/10.47263/jasem.2(2)01",
  plsc:"Dijkstra, T. K., y Henseler, J. (2015). Consistent partial least squares path modeling. *MIS Quarterly, 39*(2), 297–316. https://doi.org/10.25300/MISQ/2015/39.2.02",
  davis:"Davis, F. D. (1989). Perceived usefulness, perceived ease of use, and user acceptance of information technology. *MIS Quarterly, 13*(3), 319–340. https://doi.org/10.2307/249008",
  fimix:"Becker, J.-M., Rai, A., Ringle, C. M., y Völckner, F. (2013). Discovering unobserved heterogeneity in structural equation models to avert validity threats. *MIS Quarterly, 37*(3), 665–694."
};
const XREFS={ipma:["ipma"],bipma:["bipma","nca"],predict:["predict"],cvpat:["cvpat"],indirect:["hair2022"],modmed:["hayes","twostage"],fimix:["fimix"],micom:["micom"],ncarob:["nca","score"],power:["nca"]};

const CVPAT_TESTS="Prueba t emparejada de pérdidas: contraste unilateral de menor pérdida de PLS frente a dos referencias: la media de entrenamiento de cada indicador endógeno (IA) y el modelo lineal de antecedentes directos (LM). Como comprobación adicional de mediaPLS, se usa el valor p bilateral para alertar de mayor pérdida frente a LM cuando la diferencia PLS − LM es positiva.";
const METHOD_ORIGIN={
  predict:"Validación cruzada de antecedentes directos frente a regresión lineal (PLSpredict)",
  cvpat:"Validación cruzada (CVPAT). "+CVPAT_TESTS,
  indirect:"Producto de coeficientes por cadena; intervalos percentil bootstrap",
  modmed:"Índice de Hayes con interacción en dos etapas; bootstrap",
  fimix:"Mezcla finita por EM sobre puntuaciones PLS-PM (exploratorio)",
  ipma:"Efectos totales y desempeño 0–100 (IPMA)",
  bipma:"IPMA y NCA–CE-FDH sobre puntuaciones reescaladas (BIPMA)",
  micom:"MICOM: permutaciones de composición, medias y varianzas; no compara trayectorias",
  ncarob:"Sensibilidad de NCA–CE-FDH (SCoRe, ítem 36)",
  power:"Simulación NCA–CE-FDH; no utiliza los datos del proyecto"
};
const rEnv=m=>m&&(m.R||m.webr)?" ("+[m.R,m.webr&&"WebR "+m.webr].filter(Boolean).join("; ")+")":"";
const ver=v=>v?" "+v:" (versión no registrada)";
const lang=m=>m?.python?" ("+["Python "+m.python,m.pyodide&&"Pyodide "+m.pyodide,m.numpy&&"NumPy "+m.numpy,m.pandas&&"pandas "+m.pandas].filter(Boolean).join("; ")+")":" (entorno no registrado)";
const pkg=(name,version,m)=>name+ver(version)+rEnv(m);
const own=(name,m,version)=>"mediaPLS · "+name+(version?ver(version):"")+lang(m);
const amount=(n,name)=>Number.isFinite(n)&&n>0?n+" "+name:"";
const LINEARITY_TRACE=new WeakMap();
function methodTrace(){
  const rows=[];
  const add=(id,name,method,software,refs=[])=>rows.push({id,name,method:method.filter(Boolean).join(" · "),software,references:[...new Set(["software",...refs])]});
  const run=state.result, n=state.nca;
  if(state.rows.length){
    const prelim=!!$("descriptive").querySelector('[aria-label="NCA preliminar"]');
    add("data","Datos: descriptivos y diagnóstico inicial",["Estadísticos descriptivos de los indicadores y reglas de cribado",prelim?"NCA preliminar CE-FDH sobre medias de indicadores (sin inferencia)":""],"mediaPLS · JavaScript",prelim?["nca"]:[]);
  }
  if(run){
    const r=run.results,c=run.contract,py=run.engine==="python",m=r.runtime;
    add("pls","Estimación PLS-SEM",[
      c.estimator==="plsc"?"PLSc: corrección por atenuación":py?"PLS-PM con ponderación interna por trayectorias, Modo A":"PLS-PM: compuestos de Modo A y, si están especificados, Modo B",
      amount(run.data?.n,"casos"),c.bootstrap?amount(c.bootstrap,"remuestras solicitadas"):"Sin bootstrap",
      c.bootstrap?amount(r.boot_metadata?.nboot,"remuestras válidas"):"",Number.isFinite(c.seed)?"semilla "+c.seed:"",
      m?.bootstrap?"remuestreo: "+m.bootstrap:""
    ],py?own("motor PLS-PM",m,r.version):pkg("Paquete seminr (R)",r.version,m??{R:r.R}),
      [py?"numpy":"seminrPkg","hair2022","htmt",...(c.estimator==="plsc"?["plsc"]:[]),...(r.fornell_larcker?["fl"]:[])]);
    if(!LINEARITY_TRACE.has(r))LINEARITY_TRACE.set(r,!!linearityReport(r)?.rows?.length);
    if(LINEARITY_TRACE.get(r))add("linearity","Linealidad de trayectorias",["Mínimos cuadrados sobre puntuaciones del PLS-SEM; RESET de Ramsey y término cuadrático"],"mediaPLS · JavaScript (sobre las puntuaciones de la estimación anterior)",["reset"]);
  }
  if(n){
    const nr=n.engine==="Paquete NCA (R)", m=n.runtime, fromR=nr&&m?.seminr;
    const scores=fromR?pkg("seminr (puntuaciones)",m.seminr):
      nr&&m?.scoreRuntime?own("reescalado de puntuaciones PLS-PM",m.scoreRuntime,m.scoreRuntime.pls):
      n.scale&&!nr?"puntuaciones PLS-PM reescaladas en el motor local":
      run?"puntuaciones del modelo PLS-SEM":"origen de puntuaciones no registrado";
    add("nca","Condiciones necesarias (NCA)",[String(n.ceiling||"").toUpperCase().replace("_","-"),n.scope,amount(n.permutations,"permutaciones solicitadas"),Number.isFinite(n.seed)?"semilla "+n.seed:""],
      (nr?pkg("Paquete NCA (R)",n.version,m??{R:n.R}):own("implementación NCA",m,n.version))+"; "+scores,
      ["nca",...(nr?["ncaPkg"]:["numpy"]),...(fromR?["seminrPkg"]:[]),...(m?.scoreRuntime?["numpy"]:[])]);
  }
  for(const kind of ["mod","mga"]){
    const a=state.advanced[kind];if(!a)continue;const r=a.result;
    const compare=kind==="mga"&&Array.isArray(r.mga)&&r.mga.length>0;
    add(kind,kind==="mod"?"Interacción":"Multigrupo",[
      kind==="mod"?"Interacción en dos etapas":compare?"MICOM y permutación de diferencias de trayectorias (Chin–Dibbern); Holm":"MICOM; sin comparación interpretable de trayectorias",
      r.estimator==="plsc"?(kind==="mod"?"PLSc, término de interacción como compuesto":"PLSc para trayectorias; MICOM sobre compuestos"):"PLS",
      amount(r.reps,kind==="mod"?"remuestras solicitadas":"permutaciones solicitadas"),Number.isFinite(r.seed)?"semilla "+r.seed:"",
      kind==="mod"?r.bootstrap_method:""
    ],pkg("Paquete seminr (R)",r.version,r.runtime)+(kind==="mga"?"; permutación y ajuste orquestados por mediaPLS":""),[
      "seminrPkg",...(kind==="mod"?["twostage"]:["micom"]),...(compare?["chin"]:[]),
      ...(r.estimator==="plsc"?["plsc",...(kind==="mod"?["becker18"]:[])]:[])
    ]);
  }
  for(const [kind,x] of Object.entries(state.extras)){
    if(!Object.hasOwn(METHOD_ORIGIN,kind))continue;
    const r=x.result,o=x.options,m=r.runtime;
    const extended=kind==="ncarob"&&r.r_executed===true;
    const setup=kind==="power"?[amount(o.rep,"réplicas"),amount(o.test_rep,"permutaciones por réplica")]:
      [amount(o.folds,"pliegues"),amount(o.repetitions,"repeticiones"),amount(o.reps,"remuestras solicitadas"),amount(o.perms,"permutaciones solicitadas")];
    add(kind,XKINDS[kind].split(" · ")[0],[METHOD_ORIGIN[kind],...setup,
      Number.isFinite(r.executionSeed)?"semilla "+r.executionSeed:"",
      r.plsc_ignored?"Se reestimó en Modo A, sin PLSc":"",
      kind==="ncarob"?(extended?(r.r_checks===2?"R: techo CR-FDH y análisis sin atípicos":"R: techo CR-FDH; comprobación de atípicos parcial/no evaluable"):"Solo comprobaciones locales de NCA"):""
    ],own(kind==="power"?"simulación de NCA (extras.py)":"implementación Python propia (extras.py)",m)+(kind!=="power"&&m?.pls?"; PLS-PM "+m.pls:"")+
      (extended?"; "+pkg("paquete NCA (R)",r.r_version,r.r_runtime):""),
      ["numpy",...(XREFS[kind]||[]),...(extended?["ncaPkg"]:[])]);
  }
  return rows;
}
const METHOD_NOTICE="Resultados conservados, no un historial. No se atribuye el cálculo a paquetes usados solo como referencia de validación. Los proyectos antiguos pueden no registrar todas las versiones.";
const METHOD_SHORT={software:"mediaPLS",seminrPkg:"cita de seminr",ncaPkg:"cita de NCA",numpy:"Harris et al. (2020)",reset:"Ramsey (1969)",score:"Dul · SCoRe",chin:"Chin y Dibbern (2010)",hair2022:"Hair et al. (2022)",htmt:"Henseler et al. (2015)",fl:"Fornell y Larcker (1981)",predict:"Shmueli et al. (2019)",cvpat:"Liengaard et al. (2021)",micom:"Henseler et al. (2016)",hayes:"Hayes (2015)",twostage:"Henseler y Chin (2010)",ipma:"Ringle y Sarstedt (2016)",bipma:"Richter et al. (2020)",nca:"Dul (2016)",becker18:"Becker et al. (2018)",plsc:"Dijkstra y Henseler (2015)",fimix:"Becker et al. (2013)"};
function methodRefKeys(rows){return [...new Set(rows.flatMap(r=>r.references))];}
function methodValues(r){return [r.name,r.method,r.software,r.references.map(k=>METHOD_SHORT[k]).join("; ")];}
const safeMethodMd=x=>MD(x).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/[\[\]`]/g,"\\$&");
function traceMarkdown(rows,compact=false){
  if(!rows.length)return ["Todavía no hay resultados para documentar."];
  const heads=compact?["Resultado","Software que lo calculó","Citas"]:["Resultado","Algoritmo y configuración","Software que lo calculó","Citas"];
  return ["| "+heads.join(" | ")+" |","| "+heads.map(()=>"---").join(" | ")+" |",
    ...rows.map(r=>"| "+methodValues(r).filter((_,i)=>!compact||i!==1).map(safeMethodMd).join(" | ")+" |"),"",METHOD_NOTICE];
}
function methodsDocument(rows){
  return ["# mediaPLS · Trazabilidad y citas","","## Métodos: software y algoritmos","",...traceMarkdown(rows),"",
    "## Referencias","","Cite el método, el software realmente empleado y las versiones registradas arriba.","",
    ...methodRefKeys(rows).map(k=>"- "+REFS[k]),""].join("\n");
}
/* ---- Incidencias: todo lo que el usuario debe revisar (R, NC y magnitudes bajas), reunido de los análisis ejecutados ---- */
const ISSUE_ADVICE={
  loading:"Revise el contenido y la redacción del indicador y la fiabilidad del bloque; no lo elimine de forma mecánica.",
  rel:"Compruebe la consistencia interna del bloque; por encima de 0,95 puede haber indicadores redundantes.",
  ave:"El constructo explica menos de la mitad de la varianza de sus indicadores: revise la validez convergente.",
  vif:"Hay colinealidad entre predictores o indicadores: las estimaciones pueden ser inestables.",
  htmt:"Señal limítrofe de validez discriminante: confirme con el intervalo bootstrap del HTMT.",
  htmtci:"El intervalo incluye el 1: no hay evidencia de que los dos constructos sean distintos.",
  t:"Efecto no distinguible de cero con estos datos; no lo presente como apoyado.",
  p:"Efecto no distinguible de cero con estos datos; no lo presente como apoyado.",
  ci:"El intervalo contiene el cero: el efecto no es concluyente.",
  pmicom:"Falta invariancia composicional: no compare trayectorias entre grupos sin resolverlo.",
  pmicom3:"No hay invariancia completa: puede compararse con invariancia parcial, pero no agrupar los datos sin más.",
  q2:"El modelo no predice mejor que la media de entrenamiento.",
  diffpred:"PLS no mejora al modelo lineal en este indicador.",
  nca:"Efecto de necesidad pequeño (d < 0,10): no suele considerarse una condición necesaria relevante.",
  en:"Segmentos poco separados: la solución FIMIX es poco fiable.",
  seg:"Segmento muy pequeño: probablemente espurio.",
  power:"Potencia insuficiente: un resultado no significativo no permite descartar la necesidad.",
  coh:"La conclusión cambia con esta comprobación de robustez.",
  bool:"No se cumple esta comprobación.",bool3:"No se cumple esta comprobación.",
  mag_r2:"Poder explicativo bajo en la muestra; valórelo según la disciplina y el objetivo del modelo.",
  mag_f2:"Contribución pequeña del predictor al R².",
  mag_d:"Zona vacía pequeña en el diagrama de NCA."
};
function issueRowId(row,title){
  const parts=[];
  if(row.from!==undefined&&row.to!==undefined)parts.push(label(row.from)+" → "+label(row.to));
  else for(const k of ["path","construct","indicator","Termino","_row","outcome","predictor","condition","benchmark","segmento","K"])
    if(row[k]!==undefined&&row[k]!==null&&typeof row[k]!=="object"){parts.push(k==="construct"||k==="Termino"||k==="_row"||k==="outcome"||k==="predictor"?label(String(row[k])):k==="indicator"?pretty(String(row[k])):String(row[k]));if(parts.length>=2)break;}
  return parts.join(" · ")||"—";
}
function collectIssues(){
  const tables=[];
  const r=state.result?.results;
  if(r){
    const off=plscInadmissible(r);
    if(!off)for(const [t,k] of PLS_SECTIONS)tables.push(["Estimación",t,r[k]]);
  }
  for(const [k,x] of Object.entries(state.extras||{}))for(const [t,v] of extraTables(k,x.result))tables.push([XKINDS[k].split(" · ")[0],t,v]);
  if(state.nca?.effects)tables.push(["NCA","Tamaño del efecto, prueba de permutación y veredicto",state.nca.effects]);
  const items=[],seenPairs=new Set();
  for(const [origin,title,value] of tables){
    const rows=Array.isArray(value)?value.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[];
    if(!rows.length)continue;
    const cols=[...new Set(rows.flatMap(x=>Object.keys(x)))].filter(k=>!["_row","_key","_f","estado"].includes(k));
    const matrixTitle=/^(HTMT|Fornell|Cargas externas|Cargas cruzadas)/.test(title);
    for(const row of rows){
      const found=new Map();
      for(const key of cols){
        const v=row[key];if(v===null||v===undefined)continue;
        const fl=cellFlag(key,v,row,title);
        const idx=rule=>rule?rule.id:"txt_"+key;
        if(fl&&(fl.flag==="warn"||fl.flag==="bad")){
          const id=idx(fl.rule);if(id==="ci"&&found.has("ci"))continue;
          const prev=found.get(id);if(prev&&prev.flag==="bad")continue;
          found.set(id,{flag:fl.flag,key,value:v,rule:fl.rule,id});
        } else if(num(v)){
          const small=title==="R²"&&key==="R2"&&v<.25?["mag_r2","R²","débil o inferior a 0,25"]:
            title==="Tamaños del efecto f²"&&RULES.find(q=>q.id==="f2").match(key,title)&&f2Applicable(row,key)&&v<.15?["mag_f2","f²",v<.02?"inferior a 0,02":"pequeño"]:
            /^Tamaño del efecto, prueba de permutación/.test(title)&&key==="d"&&v<.1?["mag_d","d","pequeño"]:null;
          if(small)found.set(small[0],{flag:"mag",key,value:v,rule:{id:small[0],crit:"magnitud "+small[2]},id:small[0]});
        }
      }
      if(!found.size)continue;
      const list=[...found.values()];
      const worst=list.some(x=>x.flag==="bad")?"bad":list.some(x=>x.flag==="warn")?"warn":"mag";
      const isMat=matrixTitle&&list.every(x=>x.key!=="loading"&&x.key!=="value"&&!x.rule?.id?.startsWith("mag_"));
      const matName=/^HTMT/.test(title)?"HTMT":/^Cargas externas/.test(title)?"Carga":"Valor";
      if(isMat&&/^HTMT|^Fornell/.test(title)){const pair=[String(row.construct??row.Termino??row._row),list[0].key].sort().join("|");if(seenPairs.has(title+pair))continue;seenPairs.add(title+pair);}
      const metrics=list.map(x=>(isMat?matName:resultLabel(x.key))+" = "+(typeof x.value==="string"?x.value:resultCell(x.value,x.key==="value"&&row._key?row._key:x.key))).join("; ");
      const where=isMat?issueRowId(row,title)+" × "+label(list[0].key):issueRowId(row,title);
      const w=list.find(x=>x.flag===worst);
      items.push({origin,table:title.replace(/ ·.*$| \(.*$/,""),where,metrics,worst,crit:[...new Set(list.map(x=>x.rule?.crit).filter(Boolean))].join(" · ")||"—",
        advice:ISSUE_ADVICE[w.id]||w.rule?.plain||"Revise este valor en su tabla."});
    }
  }
  const order={bad:0,warn:1,mag:2};
  return items.sort((a,b)=>order[a.worst]-order[b.worst]);
}
function renderIssues(){
  const dest=$("issues-results");if(!dest)return;
  if(!state.result){dest.innerHTML='<p class="hint">Aún no hay resultados que revisar. Estime el modelo para ver aquí las incidencias.</p>';return;}
  const it=collectIssues();
  if(!it.length){dest.innerHTML='<p class="hint">Ningún valor de los análisis ejecutados queda marcado como «revisar» o «no cumple», ni con magnitud baja. Esto no certifica la validez del modelo: revise también las hipótesis, el diseño y la potencia.</p>';return;}
  const n={bad:0,warn:0,mag:0};it.forEach(x=>n[x.worst]++);
  /* Una lista por tema (análisis · tabla), ordenada por gravedad: etiqueta de ancho fijo, elemento, valor y criterio en una línea;
     la recomendación se da una vez por tema, no repetida en cada fila. */
  const TAG={bad:["is-bad","No cumple"],warn:["is-warn","Revisar"],mag:["is-mag","Magnitud baja"]},order={bad:0,warn:1,mag:2};
  const groups=new Map();
  for(const x of it){const k=x.origin+" · "+x.table;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);}
  const sorted=[...groups].sort((a,b)=>Math.min(...a[1].map(x=>order[x.worst]))-Math.min(...b[1].map(x=>order[x.worst])));
  const plural=(k,s,p)=>k+" "+(k===1?s:p);
  dest.innerHTML='<p class="hint"><b>'+plural(it.length,"punto de atención","puntos de atención")+'</b>: '+n.bad+' no cumple'+(n.bad===1?'':'n')+', '+n.warn+' por revisar y '+n.mag+' de magnitud baja. Se agrupan por análisis y se ordenan de mayor a menor gravedad; los criterios son orientativos, no veredictos.</p>'+
    sorted.map(([theme,list])=>{const advice=[...new Set(list.map(x=>x.advice))];
      return '<section class="issue-group"><h4>'+esc(theme)+'</h4><ul class="issue-list">'+
        list.map(x=>'<li class="'+TAG[x.worst][0]+'"><span class="issue-tag">'+TAG[x.worst][1]+'</span><span class="issue-text"><b>'+esc(x.where)+'</b>: '+esc(x.metrics)+(x.crit&&x.crit!=="—"?' <span class="issue-crit">(criterio: '+esc(x.crit)+')</span>':'')+'</span></li>').join("")+
        '</ul><p class="issue-advice"><b>Qué revisar.</b> '+advice.map(esc).join(" ")+'</p></section>';}).join("");
}
function renderMethodTrace(){
  const dest=$("methods-results"); if(!dest)return;
  const rows=methodTrace();
  dest.innerHTML=rows.length?'<dl class="method-list">'+rows.map(r=>"<div><dt>"+esc(r.name)+"</dt><dd><strong>"+esc(r.software)+"</strong><br>"+esc(r.method)+(r.references.length?' <span class="method-cites">('+r.references.map(k=>'<a href="#method-ref-'+k+'">'+esc(String(METHOD_SHORT[k]).replace(/ \((\d{4}[a-z]?)\)$/,", $1"))+'</a>').join("; ")+')</span>':'')+"</dd></div>").join("")+"</dl>":
    '<p class="hint">Aún no hay resultados. El registro se completará a medida que ejecute los análisis.</p>';
  $("methods-download").disabled=!rows.length;
  $("methods-refs").hidden=!rows.length;
  $("methods-refs-list").innerHTML=[...methodRefKeys(rows)].sort((a,b)=>String(REFS[a]).replace(/^\W+/,"").localeCompare(String(REFS[b]).replace(/^\W+/,""),"es")).map(k=>'<li id="method-ref-'+k+'">'+esc(REFS[k]).replaceAll("*","").replace(/\[([^\]]+)\]\((https:\/\/[^ )]+)\)|(https:\/\/[^ <]+)/g,(_,label,url,bare)=>'<a href="'+(url||bare)+'" target="_blank" rel="noopener noreferrer">'+(label||bare)+'</a>')+"</li>").join("");
}

$("methods-download").onclick=()=>download("mediaPLS-metodos.md",methodsDocument(methodTrace()),"text/markdown");


function xMethod(kind,res,o,meta){
  const L=id=>label(id);
  const plscNote=res&&res.plsc_ignored?" Con PLSc seleccionado en la estimación, este análisis se calculó con compuestos PLS (Modo A) del motor local, sin la corrección de PLSc.":"";
  const scale=o.scale_min==null?"mínimo y máximo observados de cada indicador":"rango teórico declarado de "+o.scale_min+" a "+o.scale_max;
  return {
    ipma:"Mapa de importancia y desempeño (IPMA; Ringle y Sarstedt, 2016) para "+L(o.target)+": importancia = efecto total no estandarizado sobre el constructo objetivo; desempeño = media de las puntuaciones reescaladas a 0–100 con el "+scale+".",
    bipma:"BIPMA (Richter et al., 2020) para "+L(o.target)+": importancia y desempeño del IPMA ("+scale+") junto con la necesidad de NCA (CE-FDH sobre puntuaciones 0–100, alcance empírico, prueba de permutación con "+o.perms+" permutaciones, nivel objetivo del resultado = "+o.level+" % de su rango). Se considera respaldada la necesidad cuantitativa con d ≥ 0,10 y p < 0,05; falta siempre el argumento teórico.",
    predict:"PLSpredict (Shmueli et al., 2019): validación cruzada con "+o.folds+" pliegues y "+o.repetitions+" repetición(es), esquema de antecedentes directos; el modelo lineal de referencia usa los indicadores de los antecedentes directos; se informan RMSE, MAE, MAPE y Q²predict.",
    cvpat:"CVPAT (Liengaard et al., 2021): validación cruzada con "+o.folds+" pliegues; pérdida cuadrática media por caso, con el mismo peso para cada indicador endógeno en el cálculo global. "+CVPAT_TESTS,
    indirect:"Efectos indirectos específicos con intervalos percentil bootstrap al 95 % ("+o.reps+" remuestras); se informan el efecto indirecto, el directo y el total de cada cadena de mediación.",
    modmed:"Mediación moderada (Hayes, 2015) con interacción en dos etapas (Henseler y Chin, 2010): X = "+L(o.x)+", M = "+L(o.m)+", Y = "+L(o.y)+", moderador = "+L(o.w)+" en la "+(o.stage==="first"?"primera":"segunda")+" etapa; "+o.reps+" remuestras bootstrap solicitadas, "+res.n_boot_valid+" válidas. Las dos ecuaciones conservan los antecedentes del grafo e incluyen el efecto principal del moderador en el tramo moderado. Los efectos condicionales se evalúan en −1, 0 y +1 desviaciones típicas.",
    fimix:"FIMIX-PLS exploratorio (implementación propia sobre las puntuaciones del PLS-PM; cf. Becker et al., 2013): hasta "+o.kmax+" segmentos, "+o.starts+" inicios aleatorios, selección por criterios de información"+(o.k?" (solución fijada en K = "+o.k+")":" (menor BIC)")+". Los segmentos son una hipótesis a confirmar, no una conclusión.",
    micom:"MICOM (Henseler et al., 2016) entre los grupos "+(meta?.groupA||"A")+" (n = "+res.n_a+") y "+(meta?.groupB||"B")+" (n = "+res.n_b+"): paso 1 (configural) confirmado por la persona usuaria, paso 2 (composicional) y paso 3 (medias y varianzas) por permutación con "+o.perms+" permutaciones.",
    ncarob:"Robustez de NCA (ítem 36 de SCoRe) para el resultado "+L(o.outcome)+": umbral de d alternativo (0,20), umbral de p alternativo (0,01), niveles del resultado al 50, 80 y 90 %"+(o.scale_min!==null&&o.scale_min!==undefined?", alcance teórico "+o.scale_min+"–"+o.scale_max:"")+(res.r_executed?(res.r_checks===1?", ceiling alternativo (CR-FDH) con NCA "+res.r_version+" en R (la detección de atípicos falló y esa comprobación no se evaluó)":", ceiling alternativo (CR-FDH) y exclusión de atípicos con NCA "+res.r_version+" en R"):"")+"; "+o.perms+" permutaciones.",
    power:"Potencia de NCA por simulación (inspirada en NCA::nca_power; esquina 1, X e Y uniformes, línea de techo con pendiente "+o.slope+"): "+o.rep+" réplicas y "+o.test_rep+" permutaciones por prueba, semilla "+o.seed+". No usa los datos de la persona usuaria."
  }[kind]+plscNote;
}
function extraTables(kind,res){
  const lab=rows=>rows.map(r=>({...r,construct:r.construct!==undefined?label(r.construct):undefined})).map(r=>{if(r.construct===undefined)delete r.construct;return r;});
  return {
    ipma:[["IPMA por constructo",lab(res.ipma||[]),"Importancia = efecto total no estandarizado; desempeño = media 0–100."],...(res.indicators?.length?[["IPMA por indicador",lab(res.indicators).map(r=>({...r,indicator:pretty(r.indicator)})),"Importancia = peso reescalado × efecto total del constructo; desempeño = media del indicador reescalada a 0–100 (Ringle y Sarstedt, 2016)."]]:[])],
    bipma:[["BIPMA por constructo",lab(res.bipma||[]),"IPMA junto con la necesidad (NCA, CE-FDH)."]],
    predict:[["Valoración PLSpredict por constructo",lab(res.constructs||[]),"Indicadores en que PLS tiene menor RMSE que el modelo lineal."],
      ["Predicción fuera de muestra (indicadores)",(res.metrics||[]).map(r=>({...r,indicator:pretty(r.indicator)})),"RMSE, MAE y MAPE de PLS y del modelo lineal."],
      ["Errores agregados",res.pooled||[],"Todas las predicciones fuera de muestra."],
      ["Errores por repetición",res.by_rep||[],"Métricas por repetición."],
      ["Pliegues de PLSpredict",res.fold_log||[],"Convergencia por pliegue."],
      ["Ajuste dentro de muestra (contexto)",(res.insample||[]).map(r=>({...r,indicator:pretty(r.indicator)})),"Error dentro de muestra frente al error fuera de muestra."]],
    cvpat:[["Pliegues de CVPAT",res.fold_log||[],"Convergencia por pliegue."],["CVPAT",lab(res.cvpat||[]),"Diferencia de pérdida media (PLS − referencia); negativa favorece al modelo."]],
    indirect:[["Efectos indirectos específicos",(res.effects||[]).map(({from,to,...r})=>({...r,path:String(r.path).split(" → ").map(label).join(" → ")})),"Percentiles bootstrap al 95 %."]],
    modmed:[["Índice de mediación moderada",res.index||[],"Índice de Hayes (2015)."],["Efectos indirectos condicionales",res.conditional||[],"Moderador en −1, 0 y +1 DE."],["Coeficientes del modelo",res.coefficients||[],"Coeficientes del índice y de los efectos condicionales."],["Ecuaciones estimadas",res.equations||[],"Predictores de cada ecuación."]],
    fimix:[["Criterios de información FIMIX-PLS",res.criteria||[],"Menor es mejor en AIC y BIC; EN ≥ 0,50 indica segmentos separados."],["Segmentos",(res.segments||[]).map(s=>({segmento:s.segmento,asignados:s.n,asignados_pct:s.asignados_pct,peso_mezcla_pct:s.peso_mezcla_pct??s.proporcion_pct})),"Personas asignadas: cada persona en su segmento más probable (mismo denominador que la figura). Peso de la mezcla: proporción estimada por el modelo."],
      ["Trayectorias por segmento",(res.paths||[]).map(r=>({...r,from:label(r.from),to:label(r.to)})),"Coeficientes por segmento."]],
    micom:[["MICOM, pasos 2 y 3",lab(res.micom||[]),"Paso 2 frente al percentil 5; paso 3 con p bilateral de permutación."]],
    ncarob:[["Robustez de NCA",lab(res.robustness||[]),"Comprobaciones del ítem 36 de SCoRe."]],
    power:[["Potencia de NCA",res.power||[],"Proporción de réplicas con p < 0,05."]]
  }[kind]||[];
}
function extraFigure(kind,res){
  if(kind==="predict")return ["PLSpredict: RMSE de PLS y del modelo lineal",svgPredict(res)];
  if(kind==="micom")return ["MICOM: correlación composicional",svgMicom(res)];
  if(kind==="fimix")return ["FIMIX-PLS: tamaño de los segmentos",svgSegments(res)];
  if(kind==="ipma"||kind==="bipma")return ["Mapa de importancia y desempeño",standalone(ipmaPlot(kind==="bipma"?{...res,ipma:res.bipma}:res).match(/<svg[\s\S]*?<\/svg>/)?.[0]||"")];
  return null;
}
function buildReport(opts={}){
  if(!state.result)throw Error("Estime el modelo antes de generar el informe.");
  const R=state.result,r=R.results,cfg=R.contract,d=R.data||{},today=new Date().toISOString().slice(0,10);
  let tn=0,fn=0;const refs=new Set(["hair2022",...(/^TAM sintético/.test(state.name)?["davis"]:[]),...((state.result?.contract?.estimator)==="plsc"?["plsc"]:[])]),out=[];
  const T=(title,value,note,o)=>{const t=mdTable(tn+1,title,value,note,o);if(t){tn++;out.push(t,"");}};
  const F=(title,svg)=>{if(svg){fn++;out.push(mdImage("Figura "+fn+". "+title,svg),"","*Figura "+fn+".* "+MD(title)+".","");}};
  const missingText=[...($("missing")?.options||[])].find(o=>o.value===cfg.missing)?.textContent||cfg.missing;
  const reflective=state.constructs.filter(c=>c.type==="R").length,hoc=state.constructs.filter(isHoc),formative=state.constructs.length-reflective-hoc.length;
  const local=/local/i.test(r.engine||R.engine||"")||/Python/i.test(r.R||"");
  const cfgRows=state.constructs.map(c=>isHoc(c)?{construct:c.name,modo:"HOC · dos etapas, pesos Modo "+c.hmode,indicadores:"Dimensiones: "+c.dims.map(label).join(", "),n_indicadores:c.dims.length}:{construct:c.name,modo:c.type==="R"?"A (reflectivo)":"B (formativo)",indicadores:c.items.map(i=>state.headers[i]).join(", "),n_indicadores:c.items.length});
  if(opts.quarto)out.push('---','title: "Informe de resultados PLS-SEM"','lang: es','format:','  pdf: default','  docx: default','  html: default','---','');
  out.push("# Informe de resultados PLS-SEM","",
    "> Borrador generado por mediaPLS el "+today+". Contiene únicamente los resultados calculados en esta sesión. Los pasajes marcados como **[COMPLETAR]** requieren decisión de la persona autora y no deben publicarse sin revisión. Los criterios marcados (✓ cumple · ▲ revisar · ✕ no cumple) son orientativos, no veredictos.","",
    "## Resumen en lenguaje claro","",...plainSummaryItems(r).map(x=>"- "+MD(x.text)),"",
    "## 1. Métodos","","### 1.1 Datos","",
    "Se analizó el archivo «"+MD(cfg.source||state.name)+"» (SHA-256 "+MD(cfg.sha256||"no disponible")+"), con "+(d.initial??cfg.n)+" casos iniciales; la estimación usó "+(d.n??cfg.n)+" casos completos y se excluyeron "+(d.excluded??0)+" (tratamiento de ausentes: "+MD(missingText)+")."+(/^TAM sintético/.test(cfg.source||state.name)?" Son datos **simulados** por mediaPLS con semilla fija a partir del modelo de aceptación de tecnología (Davis, 1989); no son respuestas reales y solo sirven para ilustrar el procedimiento. La columna GRUPO es una agrupación aleatoria ilustrativa.":"")+" **[COMPLETAR: procedencia de los datos, población, procedimiento de muestreo y justificación del tamaño muestral, p. ej. potencia o regla de los 10 veces/ γ mínimo.]**","",
    "### 1.2 Modelo","",
    "El modelo incluye "+state.constructs.length+" constructos ("+reflective+" reflectivos en Modo A y "+formative+" formativos en Modo B"+(hoc.length?" y "+hoc.length+" de segundo orden estimados en dos etapas disjuntas con pesos "+hoc.map(h=>"Modo "+h.hmode).join("/")+" (SEMinR; Sarstedt et al., 2019)":"")+") y "+state.paths.length+" trayectorias estructurales. **[COMPLETAR: fundamentación teórica de cada constructo y de cada hipótesis.]**","");
  T("Especificación del modelo de medida",cfgRows,"Constructos, modo de medida e indicadores.");
  T("Trayectorias especificadas",state.paths.map(([a,b])=>({origen:label(a),destino:label(b)})),"Relaciones del modelo estructural.");
  T("Estadísticos descriptivos de los indicadores",descReport(),"Calculados sobre todos los casos cargados antes de la estimación; asimetría y curtosis (exceso) con momentos muestrales.");
  for(const d of diagReport())T(d.t,d.rows,d.note,{own:true});
  out.push("### 1.3 Estimación y remuestreo","",
    "La estimación se realizó con "+MD(r.engine||R.engine||"el motor seleccionado")+(r.version?" "+MD(r.version):"")+" ("+MD(r.R||"")+")"+(cfg.estimator==="plsc"?", con PLS consistente (PLSc; Dijkstra y Henseler, 2015): los constructos reflectivos se trataron como factores comunes y sus cargas y trayectorias se corrigieron por la fiabilidad (ρA)"+(formative?"; los formativos se estimaron como compuestos en Modo B":"")+". ":", con puntuaciones de composición "+(formative?"en Modo A y Modo B":"en Modo A")+" (PLS-SEM clásico, sin corrección PLSc). ")+
    (cfg.bootstrap>0?"Se solicitaron "+cfg.bootstrap+" remuestras bootstrap, con semilla "+cfg.seed+". Se informan intervalos percentil bilaterales al 95 % cuando son estimables."+
      (R.engine==="r"?(r.runtime?.bootstrap?" Implementación del remuestreo: "+MD(r.runtime.bootstrap)+".":" El proyecto no registró qué implementación de remuestreo se usó."):""):
      " No se ejecutó bootstrap: las tablas no incluyen inferencia (intervalos ni valores p).")+
    (local?" **Esta estimación procede del motor local de mediaPLS (Python), no de SEMinR ni de cSEM; verifíquela con R nativo antes de publicar.** Una validación con un conjunto sintético se documenta en docs/validacion-r-nativo.md y no equivale a validez general.":""),"",
    "### 1.4 Criterios de evaluación","",
    "Cargas ≥ 0,708; fiabilidad compuesta entre 0,70 y 0,95; AVE ≥ 0,50; HTMT < 0,85 (puntual, a confirmar con su intervalo bootstrap, cuyo límite superior debe quedar por debajo de 1; Henseler et al., 2015); "+(r.fornell_larcker?"criterio de Fornell y Larcker (1981), solo informativo porque detecta mal la falta de validez discriminante (Henseler et al., 2015); ":"")+"VIF < 3; R² de 0,25, 0,50 y 0,75 como referencia débil, moderada y sustancial; f² de 0,02, 0,15 y 0,35; significación con intervalos que no contienen el cero o p < 0,05 (Hair et al., 2022). Son umbrales de referencia, no pruebas.","");
  refs.add("htmt");if(r.fornell_larcker)refs.add("fl");
  const xs=Object.entries(state.extras);
  const {mod,mga}=state.advanced;
  const hasAdvanced=!!(xs.length||mod||mga);
  if(hasAdvanced){
    out.push("### 1.5 Análisis adicionales","");
    for(const [k,x] of xs){out.push("- **"+XKINDS[k].split(" · ")[0]+".** "+xMethod(k,x.result,x.options,x.meta));(XREFS[k]||[]).forEach(q=>refs.add(q));}
    if(mod){
      const {configuration:c,result:r}=mod;
      out.push("- **Interacción.** SEMinR "+r.version+", dos etapas. "+MD(label(c.moderator))+" modera la trayectoria "+MD(label(c.predictor))+" → "+MD(label(c.outcome))+". Se usaron "+r.n+" casos y "+r.usable+" de "+r.reps+" remuestras válidas (semilla "+r.seed+"). "+r.bootstrap_method+"."+(r.estimator==="plsc"?" Estimación PLSc (Dijkstra y Henseler, 2015) con el término de interacción tratado como compuesto (Becker et al., 2018)"+(r.admissible===false?"; la solución resultó inadmisible y no debe interpretarse":"")+".":""));
      refs.add("twostage");if(r.estimator==="plsc"){refs.add("plsc");refs.add("becker18");}
    }
    if(mga){
      const {configuration:c,result:r}=mga;
      out.push("- **Multigrupo.** SEMinR "+r.version+" (permutación propia validada contra cSEM), con MICOM y confirmación configural. "+(r.estimator==="plsc"?"Trayectorias comparadas con PLSc (Dijkstra y Henseler, 2015); MICOM sobre los pesos de los compuestos. ":"")+"Grupos "+MD(c.groupA)+" (n = "+r.n_a+") y "+MD(c.groupB)+" (n = "+r.n_b+") según "+MD(c.column)+". MICOM usó "+r.valid+" de "+r.reps+" permutaciones válidas (semilla "+r.seed+"). "+(r.mga?"Se aplicó el contraste Chin–Dibbern con ajuste de Holm.":"La comparación de trayectorias no produjo un resultado interpretable."));
      refs.add("micom");if(r.estimator==="plsc")refs.add("plsc");
    }
    out.push("");
  }
  if(state.nca){const n=state.nca;out.push("### "+(hasAdvanced?"1.6":"1.5")+" Análisis de condiciones necesarias (NCA)","",
    "Se aplicó NCA ("+MD(n.engine)+" "+MD(n.version)+")"+(cfg.estimator==="plsc"?" sobre las puntuaciones compuestas del modelo (PLSc no produce puntuaciones de factor)":"")+" con la línea de techo "+MD(String(n.ceiling).toUpperCase().replace("_","-"))+", "+ncaScopeText(n)+" y prueba de permutación con "+n.permutations+" permutaciones; resultado: "+label(n.outcome)+". Se consideró respaldada la necesidad cuantitativa con d ≥ 0,10 y p < 0,05; los umbrales se fijaron antes del análisis. La necesidad exige además un argumento teórico, que ninguna cifra sustituye (Dul, 2016).","");refs.add("nca");}
  const trace=methodTrace();
  methodRefKeys(trace).forEach(k=>refs.add(k));
  out.push("### Trazabilidad de los resultados","",...traceMarkdown(trace,true),"");
  out.push("### Reproducibilidad","","Semilla "+cfg.seed+"; el contrato del modelo y el registro de resultados (CSV) pueden descargarse desde la aplicación y permiten rastrear cada cifra hasta su fila.","",
    "## 2. Diagrama estructural","");
  F("Modelo estructural estimado. β estandarizados sobre las flechas (* con intervalo bootstrap sin el cero) y R² en los constructos endógenos",structuralSvg(r));
  if(opts.quarto)out.push('::: {.content-visible when-format="html"}',"","```{mermaid}",mermaidModel(r),"```",":::","","## 3. Resultados de la estimación","");
  else out.push("<details><summary>Versión editable (Mermaid)</summary>","","```mermaid",mermaidModel(r),"```","","</details>","","## 3. Resultados de la estimación","");
  F("Cargas externas",svgLoadings(r));F("HTMT entre constructos",svgHtmt(r));
  estimationFlagsOff=plscInadmissible(r);
  try { if(estimationFlagsOff)out.push("> **Solución PLSc inadmisible.** "+MD(plscAdmissibilityText(r.admissibility)),"");
    for(const [title,key,note] of PLS_SECTIONS)T(title,r[key],note); } finally { estimationFlagsOff=false; }
  {const lin=linearityReport(r);if(lin){T("Linealidad de las trayectorias (RESET y término cuadrático)",lin.rows,"Puntuaciones del modelo estimado y mínimos cuadrados; RESET de Ramsey (1969) con potencias 2 y 3; p < 0,05 (marcado como revisar) es un criterio orientativo sin corrección por múltiples pruebas. NCA no asume linealidad.",{own:true});
    for(const d of lin.data)d.from.forEach((f,j)=>{const svg=linearitySvg(d,j);if(svg)F("Dispersograma "+label(f)+" → "+label(d.to),svg);});}}
  T("Remuestras bootstrap",r.boot_metadata,bootstrapNote(r.boot_metadata));
  for(const block of r.information_criteria||[])T("Criterios de información"+(typeof block.section==="string"&&block.section?" · "+pretty(block.section):""),block.rows,"Criterios calculados por SEMinR.");
  if(hasAdvanced){
    out.push("## 4. Análisis adicionales","");
    for(const [k,x] of xs){
      out.push("### "+XKINDS[k].split(" · ")[0],"");
      const fig=extraFigure(k,x.result);if(fig)F(fig[0],fig[1]);
      for(const [t,v,n] of extraTables(k,x.result))T(t,v,n);
      if((x.result.lectura||[]).length)out.push("**En palabras sencillas**","",...x.result.lectura.map(t=>"- "+MD(pretty(t))),"");
      if(x.result.nota)out.push("*"+MD(x.result.nota)+"*","");
    }
    if(mod){
      out.push("### Interacción","");
      F("Pendientes simples · "+label(mod.configuration.moderator),extractSvgs(moderationPlot(mod.result,mod.configuration))[0]);
      T("Interacción estimada",[{beta:mod.result.beta,lower:mod.result.ci[0],upper:mod.result.ci[1]}],"Intervalo percentil al 95 % si hubo remuestras válidas suficientes.");
      T("Pendientes simples",mod.result.slopes,"Moderador en −1, 0 y +1 desviaciones típicas.");
      T("Coeficientes e intervalos",mod.result.bootstrap,mod.result.bootstrap_method);
    }
    if(mga){
      const r=mga.result;
      out.push("### Análisis multigrupo", "", (r.full?"Invariancia total.":r.compositional?"Invariancia parcial.":"Invariancia composicional no establecida.")+(r.mga_blocked?" "+r.mga_blocked:""), "");
      T("Invariancia de medida (MICOM)",r.micom,"Composición, medias y varianzas.");
      T("Comparación de trayectorias",r.mga,"Diferencia entre grupos y p ajustada por Holm.");
    }
  }
  if(state.nca){const n=state.nca,t=ncaTables(n);
    out.push("## "+(hasAdvanced?"5":"4")+". Condiciones necesarias (NCA)","");
    for(const figure of ncaFigureEntries(n))F(figure.title,extractSvgs(figure.html)[0]);
    T("Tamaño del efecto, prueba de permutación y veredicto",t.effects,"Necesidad en tipo: d ≥ 0,10 y p < 0,05. d no es un efecto promedio como el de PLS; no es una conclusión completa sin argumento teórico.");
    T("Sensibilidad de los umbrales",t.sens,"Veredicto con umbrales alternativos fijados antes del análisis.");
    for(const [id,rows] of Object.entries(n.bottlenecks||{}).filter(([id])=>t.shown.includes(id)))T("Cuellos de botella · "+label(id),rows,NCA_NN_NA);
    if(t.omitted.length)out.push("No se muestran cuellos de botella de "+t.omitted.join(", ")+": solo se interpretan con necesidad respaldada.","");
    out.push("**Preguntas teóricas de NCA** (por qué la condición habilita, por qué su ausencia impide el resultado y por qué no se compensa).","");
    ["nq1","nq2","nq3"].forEach((id,i)=>out.push((i+1)+". "+($(id)&&$(id).value.trim()?MD($(id).value.trim()):"**[COMPLETAR]**")));out.push("");}
  out.push("## Limitaciones y declaración de integridad","",
    "- Los resultados son estimaciones puntuales de una muestra; las conclusiones causales requieren diseño y teoría que esta aplicación no puede aportar.",
    "- Los umbrales son referencias orientativas y no constituyen veredictos.",
    "- "+(local?"El motor local no es una ejecución de SEMinR/cSEM; repita el análisis con R nativo antes de publicar. ":"")+"IPMA, BIPMA, CVPAT y FIMIX se contrastaron con seminrExtras sobre un conjunto sintético (docs/validacion-r-nativo.md); el índice de mediación moderada no tiene función equivalente en SEMinR, cSEM ni seminrExtras.",
    "- Cite el software con el `CITATION.cff` de mediaPLS y, además, cada paquete y método empleado (autoría y licencias en `NOTICE.md`; en R, `citation(\"seminr\")`, `citation(\"NCA\")`, `citation(\"cSEM\")`).",
    "- Este informe es un borrador técnico: no sustituye la revisión metodológica independiente ni el juicio de la persona autora.","",
    "## Referencias","",...[...refs].map(k=>"- "+REFS[k]),"","*Compruebe cada referencia antes de publicar.*","");
  return out.join("\n");
}

/* ---------------------------------- Descriptivo (previo a la estimación) ---------------------------------- */
const descFigs={};
const dnum=(v,d=2)=>Number.isFinite(v)?v.toFixed(d).replace(".",","):"—";
function describeColumn(i){
  const v=[];let miss=0;
  for(const r of state.rows){const x=numeric(r[i]);if(x===null||Number.isNaN(x))miss++;else v.push(x);}
  const n=v.length;if(!n)return null;
  const mean=v.reduce((a,b)=>a+b,0)/n,m2=v.reduce((a,b)=>a+(b-mean)**2,0)/n;
  const m3=v.reduce((a,b)=>a+(b-mean)**3,0)/n,m4=v.reduce((a,b)=>a+(b-mean)**4,0)/n;
  const min=Math.min(...v),max=Math.max(...v);
  return {values:v,n,miss,mean,sd:n>1?Math.sqrt(m2*n/(n-1)):NaN,min,max,
    skew:m2>0?m3/m2**1.5:NaN,kurt:m2>0?m4/m2**2-3:NaN,
    pmin:100*v.filter(x=>x===min).length/n,pmax:100*v.filter(x=>x===max).length/n,distinct:new Set(v).size};
}
function descTargets(){
  const assigned=state.constructs.filter(c=>c.items.length);
  if(assigned.length)return {assigned:true,groups:assigned.map((c,k)=>({id:c.id,name:c.name,type:c.type,color:CONSTRUCT_PAL[k%CONSTRUCT_PAL.length],items:c.items}))};
  const cols=state.headers.map((h,i)=>i).filter(i=>state.rows.some(r=>numeric(r[i])!==null)&&state.rows.every(r=>!Number.isNaN(numeric(r[i])))).slice(0,30);
  return {assigned:false,groups:cols.length?[{id:"_",name:"Variables numéricas",color:CONSTRUCT_PAL[1],items:cols}]:[]};
}
function descFlag(key,x){
  if(key==="miss")return x.miss>0?"warn":"ok";
  if(key==="sd")return x.sd===0||!Number.isFinite(x.sd)?"bad":"ok";
  if(key==="skew")return !Number.isFinite(x.skew)?null:Math.abs(x.skew)>2?"bad":Math.abs(x.skew)>1?"warn":"ok";
  if(key==="kurt")return !Number.isFinite(x.kurt)?null:Math.abs(x.kurt)>7?"bad":Math.abs(x.kurt)>3?"warn":"ok";
  if(key==="pmin"||key==="pmax")return x[key]>30?"bad":x[key]>15?"warn":"ok";
  return null;
}
const DESC_COLS=[["name","Indicador"],["group","Constructo"],["n","n"],["miss","Ausentes"],["mean","Media"],["sd","DT"],["min","Mín."],["max","Máx."],["skew","Asimetría"],["kurt","Curtosis"],["pmin","% en mín."],["pmax","% en máx."]];
function descRows(){
  const t=descTargets(),rows=[];
  for(const g of t.groups)for(const i of g.items){const x=describeColumn(i);if(x)rows.push({i,header:state.headers[i],group:g,x});}
  return {t,rows};
}
function descCell(key,r){
  const x=r.x;
  switch(key){case"name":return esc(r.header);case"group":return r.group.id==="_"?"—":esc(r.group.name);
    case"n":return String(x.n);case"miss":return String(x.miss);case"mean":return dnum(x.mean);case"sd":return dnum(x.sd);
    case"min":return dnum(x.min,x.min%1?2:0);case"max":return dnum(x.max,x.max%1?2:0);
    case"skew":return dnum(x.skew);case"kurt":return dnum(x.kurt);case"pmin":case"pmax":return dnum(x[key],1);}
}
function descTable(rows){
  const head=DESC_COLS.map(([k,t])=>'<th scope="col"'+(k==="name"||k==="group"?'':' class="result-number"')+'>'+esc(t)+'</th>').join("");
  const body=rows.map(r=>'<tr>'+DESC_COLS.map(([k])=>{const f=descFlag(k,r.x);
    return '<td'+(k==="name"||k==="group"?'':' class="result-number'+(f&&f!=="ok"?" fl fl-"+f:"")+'"')+'>'+descCell(k,r)+'</td>';}).join("")+
    '<td class="mk-col">'+mark(worstFlag(DESC_COLS.map(([k])=>descFlag(k,r.x))))+'</td></tr>').join("");
  return '<div class="datawrap tablewrap result-table" tabindex="0" role="region" aria-label="Estadísticos descriptivos"><table class="res"><thead><tr>'+head+MARK_HEAD+'</tr></thead><tbody>'+body+'</tbody></table></div>';
}
function descSummary(rows){
  const cnt=k=>rows.filter(r=>{const f=descFlag(k,r.x);return f&&f!=="ok";}),out=[];
  const add=(k,text,plain)=>{const l=cnt(k);out.push({text:l.length?l.length+" de "+rows.length+" indicadores requieren atención ("+text+"): "+l.slice(0,6).map(r=>r.header).join(", ")+(l.length>6?"…":"")+".":"Ningún indicador presenta problemas ("+text+").",
    plain,worst:l.some(r=>descFlag(k,r.x)==="bad")?"bad":l.length?"warn":"ok"});};
  add("miss","valores ausentes","Los ausentes reducen la muestra o obligan a elegir un tratamiento; decídalo en la estimación.");
  add("sd","varianza nula","Un indicador sin variación no aporta información y rompe la estimación.");
  add("skew","|asimetría| > 1 revisar, > 2 no cumple","Una distribución muy sesgada concentra las respuestas en un lado; PLS-SEM no exige normalidad, pero los valores extremos pueden influir en cargas y pesos.");
  add("kurt","|curtosis| > 3 revisar, > 7 no cumple","Una curtosis alta indica colas pesadas: pocos casos extremos.");
  const ext=rows.filter(r=>["pmin","pmax"].some(k=>{const f=descFlag(k,r.x);return f&&f!=="ok";}));
  out.push({text:ext.length?ext.length+" de "+rows.length+" indicadores acumulan más del 15 % de respuestas en un extremo ("+ext.slice(0,6).map(r=>r.header).join(", ")+(ext.length>6?"…":"")+").":"Ningún indicador acumula más del 15 % en un extremo.",
    plain:"Un efecto suelo o techo limita la variación observable y, en NCA, el espacio vacío cerca de ese borde puede ser un artefacto de la escala.",
    worst:ext.some(r=>["pmin","pmax"].some(k=>descFlag(k,r.x)==="bad"))?"bad":ext.length?"warn":"ok"});
  return out;
}
function histSvg(g,rows){
  const colW=176,cellH=104,cols=2,top=30,rowsN=Math.ceil(rows.length/cols),W=cols*colW+16,H=top+rowsN*cellH+8;
  let inner='<rect x="12" y="10" width="10" height="10" fill="'+g.color+'"/><text x="28" y="19" font-weight="800">'+esc(g.name)+'</text>';
  rows.forEach((r,k)=>{
    const x0=12+(k%cols)*colW,y0=top+Math.floor(k/cols)*cellH,x=r.x,w=colW-24,h=52;
    let bins;
    if(x.distinct<=12){const keys=[...new Set(x.values)].sort((a,b)=>a-b);bins=keys.map(v=>({lab:v,c:x.values.filter(q=>q===v).length}));}
    else{const nb=10,st=(x.max-x.min)/nb;bins=Array.from({length:nb},(_,b)=>({lab:x.min+b*st,c:0}));for(const v of x.values)bins[Math.min(nb-1,Math.floor((v-x.min)/st))].c++;}
    /* Densidad kernel gaussiana solo para indicadores continuos (> 12 valores): en escalas discretas (Likert) una
       curva suavizada inventaría valores intermedios inexistentes. Ancho de banda de Silverman (1986), declarado. */
    let kde=null;
    if(x.distinct>12){const v=[...x.values].sort((a,b)=>a-b),n=v.length,q=f=>v[Math.min(n-1,Math.floor(f*(n-1)))],iqr=q(.75)-q(.25);
      const hb=.9*Math.min(x.sd,iqr>0?iqr/1.34:x.sd)*Math.pow(n,-.2);
      if(hb>0){const st=(x.max-x.min)/10;kde={h:hb,pts:Array.from({length:61},(_,t)=>{const u=x.min+(x.max-x.min)*t/60;let d=0;for(const a of v)d+=Math.exp(-.5*((u-a)/hb)**2);return [u,d/(n*hb*Math.sqrt(2*Math.PI))*n*st];})};}}
    const mx=Math.max(...bins.map(b=>b.c),...(kde?kde.pts.map(p=>p[1]):[])),bw=w/bins.length;
    inner+='<text x="'+x0+'" y="'+(y0+10)+'" font-size="11" font-weight="700">'+esc(String(r.header).slice(0,24))+'</text>'+
      bins.map((b,q)=>'<rect x="'+(x0+q*bw+1)+'" y="'+(y0+16+h-b.c/mx*h)+'" width="'+Math.max(1,bw-2)+'" height="'+(b.c/mx*h)+'" fill="'+g.color+'" fill-opacity=".88"/>').join("")+
      (kde?'<path d="M'+kde.pts.map(([u,c])=>(x0+(u-x.min)/(x.max-x.min)*w).toFixed(1)+' '+(y0+16+h-c/mx*h).toFixed(1)).join("L")+'" fill="none" stroke="'+COL.ink+'" stroke-width="1.4"/>'+
        '<text x="'+(x0+w)+'" y="'+(y0+10)+'" font-size="8.5" text-anchor="end" fill="'+COL.mute+'">KDE · h = '+dnum(kde.h)+'</text>':'')+
      '<path d="M'+x0+' '+(y0+16+h)+'H'+(x0+w)+'" stroke="'+COL.ink+'"/>'+
      '<text x="'+x0+'" y="'+(y0+16+h+12)+'" font-size="9" fill="'+COL.mute+'">'+dnum(x.min,x.min%1?1:0)+'</text>'+
      '<text x="'+(x0+w)+'" y="'+(y0+16+h+12)+'" font-size="9" text-anchor="end" fill="'+COL.mute+'">'+dnum(x.max,x.max%1?1:0)+'</text>'+
      '<text x="'+(x0+w/2)+'" y="'+(y0+16+h+12)+'" font-size="9" text-anchor="middle" fill="'+COL.mute+'">media '+dnum(x.mean)+'</text>';
  });
  return svgDoc(W,H,inner,"Distribución de los indicadores de "+g.name);
}
function descCorr(rows){
  const out=[];
  for(const g of descTargets().groups){if(g.id==="_")continue;const rs=rows.filter(r=>r.group.id===g.id);
    for(let a=0;a<rs.length;a++)for(let b=a+1;b<rs.length;b++){
      const pairs=[];state.rows.forEach(row=>{const u=numeric(row[rs[a].i]),v=numeric(row[rs[b].i]);if(u!==null&&v!==null&&!Number.isNaN(u)&&!Number.isNaN(v))pairs.push([u,v]);});
      const n=pairs.length;if(n<3)continue;
      const mu=pairs.reduce((s,p)=>s+p[0],0)/n,mv=pairs.reduce((s,p)=>s+p[1],0)/n;
      const sxy=pairs.reduce((s,p)=>s+(p[0]-mu)*(p[1]-mv),0),sxx=pairs.reduce((s,p)=>s+(p[0]-mu)**2,0),syy=pairs.reduce((s,p)=>s+(p[1]-mv)**2,0);
      out.push({constructo:g.name,indicador_a:rs[a].header,indicador_b:rs[b].header,r:sxx>0&&syy>0?sxy/Math.sqrt(sxx*syy):NaN,n});}}
  return out;
}
function renderDescriptive(){
  const el=$("descriptive");if(!el)return;
  for(const k of Object.keys(descFigs))delete descFigs[k];
  if(!state.headers.length||!state.rows.length){el.innerHTML="";return;}
  const {t,rows}=descRows();
  if(!rows.length){el.innerHTML="";return;}
  const figs=t.groups.map(g=>{const rs=rows.filter(r=>r.group.id===g.id);if(!rs.length)return "";
    const key="desc-"+String(g.id).replace(/\W/g,"");const svg=histSvg(g,rs);descFigs[key]=svg;
    return '<figure class="nca-figure">'+chartPreview(svg.replace(/^<svg /,'<svg class="rfig" '),"Distribución de los indicadores de "+g.name)+
      '<div class="fig-actions"><button type="button" class="btn sm fig-dl" data-fig="'+key+'">Descargar SVG</button></div></figure>';}).join("");
  const corr=descCorr(rows).map(r=>({...r,flag:Math.abs(r.r)>=.9?"warn":"ok"}));
  const corrTable=corr.length?'<details class="result-section"><summary>Correlaciones entre indicadores del mismo constructo</summary><p class="hint">Correlación de Pearson con los casos que tienen ambos valores. Un valor ≥ 0,90 sugiere indicadores casi redundantes (criterio orientativo).</p>'+DATA_FLAG_LEGEND+
    '<div class="datawrap tablewrap result-table" tabindex="0"><table class="res"><thead><tr><th>Constructo</th><th>Indicador</th><th>Indicador</th><th class="result-number">r</th><th class="result-number">n</th>'+MARK_HEAD+'</tr></thead><tbody>'+
    corr.map(r=>'<tr><td>'+esc(r.constructo)+'</td><td>'+esc(r.indicador_a)+'</td><td>'+esc(r.indicador_b)+'</td><td class="result-number'+(r.flag==="warn"?" fl fl-warn":"")+'">'+dnum(r.r)+'</td><td class="result-number">'+r.n+'</td><td class="mk-col">'+mark(r.flag)+'</td></tr>').join("")+'</tbody></table></div></details>':"";
  el.innerHTML='<div class="panel d desc-panel"><div class="overline">Descriptivo · antes de estimar</div><h2>Distribución de los indicadores</h2>'+
    '<p class="hint">Estadísticos calculados solo con los datos cargados'+(t.assigned?', agrupados por constructo con un color por constructo.':'. Asigne indicadores en Configuración del modelo para agruparlos por constructo.')+' Asimetría y curtosis (exceso) con momentos muestrales; los avisos son orientativos, no veredictos.</p>'+
    DATA_FLAG_LEGEND+descTable(rows)+readingBlock(descSummary(rows))+
    '<div class="modhead"><div class="legend-line"><b>Histogramas</b><span class="legend-tail">una barra por valor en indicadores discretos (p. ej., Likert); con más de doce valores, diez intervalos y densidad kernel gaussiana con ancho de banda de Silverman (h)</span></div></div><div class="nca-figures">'+figs+'</div>'+corrTable+diagnosticsHtml()+'</div>';
}
function descReport(){
  const {rows}=descRows();return rows.map(r=>({indicador:r.header,constructo:r.group.id==="_"?"":r.group.name,n:r.x.n,ausentes:r.x.miss,media:r.x.mean,dt:r.x.sd,minimo:r.x.min,maximo:r.x.max,asimetria:r.x.skew,curtosis_exceso:r.x.kurt,pct_en_minimo:r.x.pmin,pct_en_maximo:r.x.pmax}));
}

/* ---------------------------------- Diagnósticos previos a la estimación ---------------------------------- */
function lgammaFn(z){
  const c=[0.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];
  if(z<.5)return Math.log(Math.PI/Math.sin(Math.PI*z))-lgammaFn(1-z);
  z-=1;let x=c[0];for(let i=1;i<9;i++)x+=c[i]/(z+i);const t=z+7.5;
  return .5*Math.log(2*Math.PI)+(z+.5)*Math.log(t)-t+Math.log(x);
}
function gammaQ(a,x){
  if(x<=0)return 1;
  if(x<a+1){let sum=1/a,term=sum;for(let n=1;n<500;n++){term*=x/(a+n);sum+=term;if(Math.abs(term)<Math.abs(sum)*1e-14)break;}
    return 1-sum*Math.exp(-x+a*Math.log(x)-lgammaFn(a));}
  let b=x+1-a,c=1e300,d=1/b,h=d;
  for(let i=1;i<500;i++){const an=-i*(i-a);b+=2;d=an*d+b;if(Math.abs(d)<1e-300)d=1e-300;c=b+an/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<1e-14)break;}
  return Math.exp(-x+a*Math.log(x)-lgammaFn(a))*h;
}
const chi2Sf=(x,k)=>gammaQ(k/2,x/2);
const normSf2=z=>gammaQ(.5,z*z/2);                 /* P(|Z| > |z|) */
function invertMatrix(M){
  const n=M.length,A=M.map((r,i)=>[...r,...Array.from({length:n},(_,j)=>i===j?1:0)]);
  for(let c=0;c<n;c++){
    let p=c;for(let r=c+1;r<n;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;
    if(Math.abs(A[p][c])<1e-12)return null;
    [A[c],A[p]]=[A[p],A[c]];const pv=A[c][c];for(let j=0;j<2*n;j++)A[c][j]/=pv;
    for(let r=0;r<n;r++)if(r!==c){const f=A[r][c];if(f)for(let j=0;j<2*n;j++)A[r][j]-=f*A[c][j];}
  }
  return A.map(r=>r.slice(n));
}
function completeCases(items){
  const rows=[],idx=[];
  state.rows.forEach((r,k)=>{const v=items.map(i=>numeric(r[i]));if(v.every(x=>x!==null&&!Number.isNaN(x))){rows.push(v);idx.push(k);}});
  return {rows,idx};
}
function covMatrix(X,ddof){
  const n=X.length,p=X[0].length,mu=Array.from({length:p},(_,j)=>X.reduce((s,r)=>s+r[j],0)/n);
  const S=Array.from({length:p},()=>Array(p).fill(0));
  for(const r of X)for(let a=0;a<p;a++)for(let b=a;b<p;b++)S[a][b]+=(r[a]-mu[a])*(r[b]-mu[b]);
  for(let a=0;a<p;a++)for(let b=a;b<p;b++){S[a][b]/=n-ddof;S[b][a]=S[a][b];}
  return {mu,S};
}
function mahalanobisD2(X){
  const {mu,S}=covMatrix(X,1),Si=invertMatrix(S);if(!Si)return null;
  return X.map(r=>{const z=r.map((v,j)=>v-mu[j]);let d=0;for(let a=0;a<z.length;a++)for(let b=0;b<z.length;b++)d+=z[a]*Si[a][b]*z[b];return d;});
}
function mardiaTest(X){
  const n=X.length,p=X[0].length,{mu,S}=covMatrix(X,0),Si=invertMatrix(S);if(!Si||n<p+2)return null;
  const Z=X.map(r=>r.map((v,j)=>v-mu[j])),W=Z.map(z=>Si.map(row=>row.reduce((s,v,b)=>s+v*z[b],0)));
  let b2=0;for(let i=0;i<n;i++){let m=0;for(let a=0;a<p;a++)m+=W[i][a]*Z[i][a];b2+=m*m;}
  b2/=n;
  let b1=null;
  if(n<=3000){b1=0;for(let i=0;i<n;i++)for(let j=0;j<n;j++){let m=0;for(let a=0;a<p;a++)m+=W[i][a]*Z[j][a];b1+=m*m*m;}b1/=n*n;}
  const df=p*(p+1)*(p+2)/6,zk=(b2-p*(p+2))/Math.sqrt(8*p*(p+2)/n);
  return {n,p,b1,b2,skewStat:b1===null?null:n*b1/6,df,skewP:b1===null?null:chi2Sf(n*b1/6,df),kurtZ:zk,kurtP:normSf2(zk)};
}
function vifBlock(items){
  const {rows}=completeCases(items);if(rows.length<items.length+2||items.length<2)return null;
  const {S}=covMatrix(rows,1),sd=S.map((r,i)=>Math.sqrt(r[i]));
  const R=S.map((r,i)=>r.map((v,j)=>v/(sd[i]*sd[j]))),Ri=invertMatrix(R);
  return Ri?Ri.map((r,i)=>r[i]):null;
}
const DATA_FLAG_LEGEND='<div class="legend-line prelim-legend" aria-label="Leyenda de la columna Criterio">'+
  '<span class="lg">'+mark("ok")+' <b>Cumple</b></span><span class="lg">'+mark("warn")+' <b>Revisar</b></span>'+
  '<span class="lg">'+mark("bad")+' <b>No cumple</b></span><span class="legend-tail">Criterios orientativos de esta tabla.</span></div>';
const FILL={ok:"ok",warn:"warn",bad:"bad"};
function fillTable(cols,rows,label,{legend=true}={}){
  const head=cols.map(([k,t,num])=>'<th scope="col"'+(num?' class="result-number"':'')+'>'+esc(t)+'</th>').join("");
  const markCol=rows.some(r=>r._f&&Object.values(r._f).some(Boolean));
  const body=rows.map(r=>'<tr>'+cols.map(([k,,num])=>{const f=r._f?.[k];return '<td'+(num||f?' class="'+(num?'result-number':'')+(f&&f!=="ok"?' fl fl-'+f:'')+'"':'')+'>'+esc(r[k])+'</td>';}).join("")+
    (markCol?'<td class="mk-col">'+mark(worstFlag(Object.values(r._f||{})))+'</td>':'')+'</tr>').join("");
  return (markCol&&legend&&label!=="NCA preliminar"?DATA_FLAG_LEGEND:"")+'<div class="datawrap tablewrap result-table" tabindex="0" role="region" aria-label="'+esc(label)+'"><table class="res"><thead><tr>'+head+(markCol?MARK_HEAD:'')+'</tr></thead><tbody>'+body+'</tbody></table></div>';
}
function diagSection(title,note,tables,summary){
  return '<details class="result-section"><summary>'+esc(title)+'</summary><p class="hint">'+note+'</p>'+tables+readingBlock(summary)+'</details>';
}
const pct1=v=>dnum(v,1)+" %";
const pval=p=>p===null||!Number.isFinite(p)?"—":p<.001?"< 0,001":dnum(p,3);
function diagTargets(){
  const t=descTargets();return t.assigned?t.groups:[];
}
function diagMissing(groups){
  const items=[...new Set(groups.flatMap(g=>g.items))];if(!items.length)return null;
  const N=state.rows.length,per=state.rows.map(r=>items.filter(i=>{const v=numeric(r[i]);return v===null||Number.isNaN(v);}));
  const complete=per.filter(m=>!m.length).length,over15=per.filter(m=>m.length/items.length>.15).length;
  const pat=new Map();per.forEach(m=>{if(m.length){const k=m.map(i=>state.headers[i]).join(", ");pat.set(k,(pat.get(k)||0)+1);}});
  const patterns=[...pat.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([k,v])=>({patron:"Ausentes: "+k,casos:v,porcentaje:pct1(100*v/N)}));
  const rows=[{medida:"Casos completos en los indicadores del modelo",casos:complete,porcentaje:pct1(100*complete/N),_f:{porcentaje:complete===N?"ok":complete/N<.9?"bad":"warn"}},
    {medida:"Casos con más del 15 % de indicadores ausentes",casos:over15,porcentaje:pct1(100*over15/N),_f:{porcentaje:over15?"warn":"ok"}}];
  return {N,rows,patterns,complete,over15,items:items.length};
}
function sampleSizeRows(n){
  return [.10,.15,.20,.25,.30].map(p=>{const need=Math.ceil((2.486/p)**2);return {pmin:dnum(p,2),n_minimo:need,n_disponible:n,veredicto:n>=need?"Suficiente":"Insuficiente",_f:{veredicto:n>=need?"ok":"bad"}};});
}
/* Línea recta: el criterio (5 % revisar, 10 % no cumple; orientativo propio) se aplica al conjunto de indicadores del modelo.
   Por constructo se informa sin marca: en bloques de tres ítems muy fiables, dar el mismo valor a los tres es una respuesta
   coherente y frecuente, no un indicio de desatención (el ejemplo TAM supera el 15 % sin respuestas descuidadas). */
function diagStraight(groups){
  const rows=[],pct=X=>{const s=X.filter(r=>r.every(v=>v===r[0])).length;return [s,100*s/X.length];};
  for(const g of groups){if(g.items.length<3)continue;const {rows:X}=completeCases(g.items);if(!X.length)continue;
    const [s,p]=pct(X);rows.push({constructo:g.name,indicadores:g.items.length,casos_evaluados:X.length,en_linea_recta:s,porcentaje:pct1(p)});}
  const all=[...new Set(groups.flatMap(g=>g.items))];
  if(groups.length>1&&all.length>=4){const {rows:X}=completeCases(all);if(X.length){const [s,p]=pct(X);
    rows.push({constructo:"Todos los indicadores del modelo",indicadores:all.length,casos_evaluados:X.length,en_linea_recta:s,porcentaje:pct1(p),_f:{porcentaje:p>10?"bad":p>5?"warn":"ok"},_global:true});}}
  return rows;
}
function diagMultivariate(groups){
  const items=[...new Set(groups.flatMap(g=>g.items))];
  if(items.length<2)return {note:"Se necesitan al menos dos indicadores asignados."};
  const {rows:X,idx}=completeCases(items);
  if(X.length<items.length+5)return {note:"Pocos casos completos para el cálculo multivariante."};
  const d2=mahalanobisD2(X);if(!d2)return {note:"La matriz de covarianza es singular (indicadores linealmente dependientes o sin varianza); no se calculó Mahalanobis."};
  const p=items.length,pv=d2.map(d=>chi2Sf(d,p)),flag=[];pv.forEach((q,k)=>{if(q<.001)flag.push(k);});
  const top=[...d2.keys()].sort((a,b)=>d2[b]-d2[a]).slice(0,5).map(k=>({fila_en_el_archivo:idx[k]+2,D2:dnum(d2[k]),p:pval(pv[k]),_f:{p:pv[k]<.001?"warn":"ok"}}));
  const m=mardiaTest(X);
  return {items:p,n:X.length,flagged:flag.length,pct:100*flag.length/X.length,top,mardia:m};
}
function ceFdh(x,y){
  const pts=x.map((v,i)=>[v,y[i]]).sort((a,b)=>a[0]-b[0]),xs=[...new Set(pts.map(q=>q[0]))];
  const xmin=xs[0],xmax=xs[xs.length-1],ymin=Math.min(...y),ymax=Math.max(...y);
  if(xmax===xmin||ymax===ymin)return null;
  let cur=-Infinity,steps=[],area=0;
  xs.forEach((v,k)=>{for(const q of pts)if(q[0]===v&&q[1]>cur)cur=q[1];steps.push([v,cur]);
    if(k<xs.length-1)area+=(xs[k+1]-v)*(ymax-cur);});
  return {d:area/((xmax-xmin)*(ymax-ymin)),area,steps,xmin,xmax,ymin,ymax};
}
function diagNca(groups){
  const out=[],byId=Object.fromEntries(groups.map(g=>[g.id,g]));
  for(const [a,b] of state.paths){const A=byId[a],B=byId[b];if(!A||!B)continue;
    const {rows}=completeCases([...A.items,...B.items]);if(rows.length<10)continue;
    const x=rows.map(r=>r.slice(0,A.items.length).reduce((s,v)=>s+v,0)/A.items.length),y=rows.map(r=>r.slice(A.items.length).reduce((s,v)=>s+v,0)/B.items.length);
    const c=ceFdh(x,y);if(c)out.push({A,B,x,y,c,n:rows.length});}
  return out;
}
function ncaPairSvg(q){
  const W=340,H=250,l=44,t=26,w=W-l-14,h=H-t-40,{c}=q;
  const sx=v=>l+(v-c.xmin)/(c.xmax-c.xmin)*w,sy=v=>t+h-(v-c.ymin)/(c.ymax-c.ymin)*h;
  let zone="M"+sx(c.xmin)+" "+sy(c.ymax);
  c.steps.forEach(([v,m],k)=>{zone+="H"+sx(v)+"V"+sy(m);});
  zone="M"+sx(c.xmin)+" "+sy(c.ymax)+c.steps.map(([v,m],k)=>"H"+sx(v)+"V"+sy(m)).join("")+"H"+sx(c.xmax)+"V"+sy(c.ymax)+"Z";
  let line="M"+sx(c.steps[0][0])+" "+sy(c.steps[0][1])+c.steps.slice(1).map(([v,m])=>"H"+sx(v)+"V"+sy(m)).join("");
  const dots=q.x.map((v,i)=>'<circle cx="'+sx(v)+'" cy="'+sy(q.y[i])+'" r="2.6" fill="'+q.A.color+'" fill-opacity=".35"/>').join("");
  const inner='<text x="12" y="16" font-weight="800">'+esc(q.A.name)+' → '+esc(q.B.name)+'</text>'+
    '<path d="'+zone+'" fill="'+COL.bad+'" fill-opacity=".10"/>'+dots+'<path d="'+line+'" fill="none" stroke="'+COL.bad+'" stroke-width="1.6"/>'+
    '<path d="M'+l+' '+t+'V'+(t+h)+'H'+(l+w)+'" fill="none" stroke="'+COL.ink+'"/>'+
    '<text x="'+(l+w/2)+'" y="'+(H-8)+'" text-anchor="middle" font-size="10" fill="'+COL.mute+'">Condición: media de «'+esc(q.A.name)+'» ('+dnum(c.xmin)+' a '+dnum(c.xmax)+')</text>'+
    '<text x="12" y="'+(t+h/2)+'" font-size="10" fill="'+COL.mute+'" transform="rotate(-90 12 '+(t+h/2)+')" text-anchor="middle">Resultado ('+dnum(c.ymin)+' a '+dnum(c.ymax)+')</text>'+
    '<text x="'+(l+w)+'" y="16" text-anchor="end" font-size="10" fill="'+COL.mute+'">d prelim. = '+dnum(c.d,3)+'</text>';
  return svgDoc(W,H,inner,"Espacio vacío preliminar "+q.A.name+" → "+q.B.name);
}
function diagnosticsHtml(){
  const groups=diagTargets();
  if(!groups.length)return '<div class="modhead"><div class="legend-line"><b>Diagnóstico previo</b><span class="legend-tail">Asigne indicadores en Configuración del modelo para activarlo.</span></div></div>';
  const parts=[];
  const mi=diagMissing(groups);
  if(mi){
    const ss=sampleSizeRows(mi.complete);
    const sumM=[{text:mi.complete===mi.N?"Todos los casos están completos en los indicadores del modelo.":mi.complete+" de "+mi.N+" casos están completos; "+mi.over15+" superan el 15 % de ausentes.",
      plain:"El patrón y la cantidad de ausentes condicionan cómo tratarlos. Con estos datos no puede establecerse el mecanismo (completamente al azar, al azar o no al azar); la prueba de Little no se incluye.",worst:mi.complete===mi.N?"ok":mi.over15||mi.complete/mi.N<.9?"bad":"warn"},
      {text:ss.every(r=>r._f.veredicto==="ok")?"Los "+mi.complete+" casos completos bastan para detectar coeficientes de 0,10 o más.":"Los "+mi.complete+" casos completos no bastan para los coeficientes mínimos marcados en rojo.",
        plain:"Método de la raíz cuadrada inversa: n ≥ (2,486 / |p mínimo|)², con 5 % de significación y 80 % de potencia. Es una guía para el coeficiente más pequeño que desea detectar.",worst:ss.some(r=>r._f.veredicto==="bad")?(ss[2]._f.veredicto==="bad"?"bad":"warn"):"ok"}];
    parts.push(diagSection("Datos ausentes y tamaño muestral",
      "Indicadores del modelo. Casos con más del 15 % de ausentes: convención habitual (p. ej., Hair et al., 2022). Tamaño mínimo: método de la raíz cuadrada inversa (Kock y Hadaya, 2018), con 5 % de significación y 80 % de potencia.",
      fillTable([["medida","Medida"],["casos","Casos",1],["porcentaje","%",1]],mi.rows,"Casos completos")+
      (mi.patterns.length?fillTable([["patron","Patrón de ausentes más frecuente"],["casos","Casos",1],["porcentaje","%",1]],mi.patterns,"Patrones de ausentes"):"")+
      fillTable([["pmin","Coeficiente mínimo a detectar",1],["n_minimo","n mínimo",1],["n_disponible","Casos completos",1],["veredicto","Veredicto"]],ss,"Tamaño muestral mínimo"),sumM));
  }
  const st=diagStraight(groups);
  if(st.length){const g=st.find(r=>r._global),f=g?g._f.porcentaje:null;
    parts.push(diagSection("Respuestas en línea recta (straightlining)","Casos que dan el mismo valor a todos los indicadores. El criterio orientativo propio (más del 5 % revisar, más del 10 % no cumple; no existe un umbral canónico) se aplica al conjunto de indicadores del modelo. Por constructo se informa sin marca: en un bloque de pocos ítems muy fiables, responder igual a todos es coherente. En un bloque con ítems invertidos, la línea recta sí es especialmente sospechosa.",
      fillTable([["constructo","Constructo"],["indicadores","Indicadores",1],["casos_evaluados","Casos evaluados",1],["en_linea_recta","En línea recta",1],["porcentaje","%",1]],st,"Straightlining"),
      [{text:g?g.en_linea_recta+" de "+g.casos_evaluados+" casos ("+g.porcentaje+") dan el mismo valor a todos los indicadores del modelo"+(f==="ok"?"; queda dentro del umbral orientativo (como máximo el 5 %).":f==="warn"?"; supera el umbral orientativo del 5 %: revise esos casos.":"; supera el 10 %: revise esos casos antes de estimar."):"Con un solo constructo no se evalúa el criterio global; la tabla por constructo es descriptiva.",plain:"Una respuesta uniforme a todo el cuestionario puede indicar falta de atención y suele inflar las correlaciones entre indicadores.",worst:g?f:"ok"}]));}
  const mv=diagMultivariate(groups);
  if(mv.note)parts.push(diagSection("Valores atípicos y normalidad multivariante","",'<p class="hint">'+esc(mv.note)+'</p>',[]));
  else{const m=mv.mardia;
    const rowsM=m?[{prueba:"Asimetría multivariante de Mardia",estadistico:m.skewStat===null?"no calculada (n > 3000)":dnum(m.skewStat,2)+" (gl = "+m.df+")",p:pval(m.skewP),_f:{p:m.skewP!==null&&m.skewP<.05?"warn":"ok"}},
      {prueba:"Curtosis multivariante de Mardia",estadistico:"z = "+dnum(m.kurtZ,2),p:pval(m.kurtP),_f:{p:m.kurtP<.05?"warn":"ok"}}]:[];
    parts.push(diagSection("Valores atípicos y normalidad multivariante",
      "Sobre los "+mv.n+" casos completos y los "+mv.items+" indicadores del modelo. Atípicos: distancia de Mahalanobis (D²) con p < 0,001 frente a χ² con "+mv.items+" gl (Tabachnick y Fidell). Normalidad: pruebas de Mardia (1970); el marcado indica rechazo con p < 0,05. PLS-SEM no exige normalidad; esta información justifica el uso de bootstrap no paramétrico y no sustituye la revisión de cada caso.",
      '<p class="hint">Cinco casos con mayor distancia (la fila es la del archivo, contando la cabecera como fila 1).</p>'+
      fillTable([["fila_en_el_archivo","Fila",1],["D2","D²",1],["p","p",1]],mv.top,"Mahalanobis")+
      (rowsM.length?fillTable([["prueba","Prueba"],["estadistico","Estadístico",1],["p","p",1]],rowsM,"Mardia"):""),
      [{text:mv.flagged+" de "+mv.n+" casos ("+pct1(mv.pct)+") son atípicos multivariantes (p < 0,001)"+(mv.pct>5?"; supera el 5 % orientativo: revise esos casos.":mv.flagged?"; no supera el 5 % orientativo, pero conviene revisar esos casos.":"."),plain:"Un atípico no es un error: puede ser un caso legítimo pero distinto. Revíselo antes de excluirlo y documente la decisión.",worst:mv.pct>5?"bad":mv.flagged?"warn":"ok"},
       ...(m?[{text:(m.skewP!==null&&m.skewP<.05)||m.kurtP<.05?"Se rechaza la normalidad multivariante (p < 0,05).":"No se rechaza la normalidad multivariante.",plain:"Con muestras grandes el rechazo es casi automático; en PLS-SEM es una descripción, no un requisito.",worst:(m.skewP!==null&&m.skewP<.05)||m.kurtP<.05?"warn":"ok"}]:[])]));}
  const vrows=[];
  for(const g of groups){const v=vifBlock(g.items);if(v)g.items.forEach((i,k)=>vrows.push({constructo:g.name,medida:g.type==="F"?"Formativa":"Reflectiva",indicador:state.headers[i],VIF:dnum(v[k],2),_f:{VIF:vifDiagFlag(v[k],g.type)}}));}
  if(vrows.length){const form=vrows.filter(r=>r.medida==="Formativa"),refl=vrows.filter(r=>r.medida!=="Formativa");
    const fBad=form.filter(r=>r._f.VIF!=="ok").length,rRed=refl.filter(r=>r._f.VIF!=="ok").length;
    parts.push(diagSection("Colinealidad entre indicadores del mismo constructo","VIF calculado con los casos completos de cada bloque. En bloques formativos se aplican los umbrales habituales (Hair et al., 2022): VIF ≥ 3 revisar y VIF ≥ 5 no cumple, porque la colinealidad distorsiona sus pesos. En bloques reflectivos la correlación alta entre indicadores es lo esperable: solo se señala (revisar) un VIF ≥ 5 como posible redundancia de contenido, nunca como incumplimiento.",
    fillTable([["constructo","Constructo"],["medida","Medida"],["indicador","Indicador"],["VIF","VIF",1]],vrows,"VIF"),
    [{text:(form.length?(fBad?fBad+" de "+form.length+" indicadores formativos superan VIF = 3. ":"Ningún indicador formativo supera VIF = 3. "):"")+(refl.length?(rRed?rRed+" de "+refl.length+" indicadores reflectivos tienen VIF ≥ 5 (posible redundancia).":"Ningún indicador reflectivo llega a VIF = 5."):""),plain:"Un VIF alto significa que el indicador se explica casi por completo por los demás de su bloque: en un bloque formativo impide separar la aportación de cada indicador; en uno reflectivo sugiere ítems casi repetidos.",worst:vrows.some(r=>r._f.VIF==="bad")?"bad":vrows.some(r=>r._f.VIF==="warn")?"warn":"ok"}]));}
  const nc=diagNca(groups);
  if(nc.length){const rows=nc.map(q=>({condicion:q.A.name,resultado:q.B.name,n:q.n,d_preliminar:dnum(q.c.d,3),_f:{d_preliminar:q.c.d>=.1?"warn":"ok"}}));
    parts.push(diagSection("NCA preliminar: espacio vacío por relación","Para cada trayectoria del modelo, media de los indicadores de cada constructo y techo CE-FDH. Son puntuaciones preliminares, no las del modelo estimado: el análisis NCA definitivo usa estas últimas. Un espacio vacío con d ≥ 0,10 (relleno ámbar) merece examinarse en NCA; no demuestra necesidad.",
      ('<div class="legend-line prelim-legend" aria-label="Leyenda de esta tabla"><span class="lg">'+mark("warn")+' <b>Revisar</b>: d preliminar ≥ 0,10; examinar en NCA.</span><span class="lg">'+mark("ok")+' d preliminar &lt; 0,10; no alcanza la referencia orientativa.</span></div>')+
      fillTable([["condicion","Condición"],["resultado","Resultado"],["n","Casos",1],["d_preliminar","d preliminar",1]],rows,"NCA preliminar")+
      '<div class="nca-figures">'+nc.map((q,k)=>{const key="desc-nca"+k,svg=ncaPairSvg(q);descFigs[key]=svg;return '<figure class="nca-figure">'+chartPreview(svg.replace(/^<svg /,'<svg class="rfig" '),"NCA preliminar · "+q.A.name+" → "+q.B.name)+'<div class="fig-actions"><button type="button" class="btn sm fig-dl" data-fig="'+key+'">Descargar SVG</button></div></figure>';}).join("")+'</div>',
      [{text:rows.filter(r=>r._f.d_preliminar!=="ok").length+" de "+rows.length+" relaciones muestran un espacio vacío con d ≥ 0,10.",plain:"El techo se calcula con medias de indicadores, sin ponderar. Es una pista, no un resultado NCA.",worst:rows.some(r=>r._f.d_preliminar==="warn")?"warn":"info"}]));}
  return '<div class="modhead"><div class="legend-line"><b>Diagnóstico previo</b><span class="legend-tail">calculado con los datos cargados; umbrales orientativos declarados en cada bloque</span></div></div>'+parts.join("");
}
function vifDiagFlag(v,type){return type==="F"?(v>=5?"bad":v>=3?"warn":"ok"):(v>=5?"warn":"ok");}
function diagReport(){
  const groups=diagTargets(),out=[];if(!groups.length)return out;
  const mi=diagMissing(groups);
  if(mi){out.push({t:"Casos completos y ausentes por caso",rows:mi.rows,note:"Indicadores del modelo; se marcan casos con más del 15 % de ausentes (convención habitual)."});
    if(mi.patterns.length)out.push({t:"Patrones de ausentes más frecuentes",rows:mi.patterns,note:"El mecanismo de ausencia no puede establecerse solo con estos datos."});
    out.push({t:"Tamaño muestral mínimo (raíz cuadrada inversa)",rows:sampleSizeRows(mi.complete),note:"n ≥ (2,486 / |p mínimo|)², 5 % de significación y 80 % de potencia (Kock y Hadaya, 2018)."});}
  const st=diagStraight(groups);if(st.length)out.push({t:"Respuestas en línea recta",rows:st.map(({_global,...r})=>r),note:"Criterio orientativo propio sobre el conjunto de indicadores del modelo: más del 5 % revisar, más del 10 % no cumple; por constructo, sin marca."});
  const mv=diagMultivariate(groups);
  if(!mv.note){out.push({t:"Atípicos multivariantes (Mahalanobis)",rows:[{casos_completos:mv.n,indicadores:mv.items,atipicos_p001:mv.flagged,porcentaje:mv.pct}],note:"D² frente a χ² con "+mv.items+" gl; atípico si p < 0,001 (Tabachnick y Fidell)."});
    if(mv.mardia){const m=mv.mardia;out.push({t:"Normalidad multivariante (Mardia)",rows:[{prueba:"Asimetría",estadistico:m.skewStat,gl:m.df,p:m.skewP},{prueba:"Curtosis (z)",estadistico:m.kurtZ,gl:null,p:m.kurtP}],note:"Informativa: PLS-SEM no exige normalidad."});}}
  const v=[];for(const g of groups){const x=vifBlock(g.items);if(x)g.items.forEach((i,k)=>v.push({constructo:g.name,medida:g.type==="F"?"Formativa":"Reflectiva",indicador:state.headers[i],VIF:x[k],_f:{VIF:vifDiagFlag(x[k],g.type)}}));}
  if(v.length)out.push({t:"VIF entre indicadores del mismo constructo",rows:v,note:"Bloques formativos: VIF ≥ 3 revisar y ≥ 5 no cumple (Hair et al., 2022). Bloques reflectivos: VIF ≥ 5 se señala como posible redundancia, no como incumplimiento."});
  const nc=diagNca(groups);if(nc.length)out.push({t:"NCA preliminar: espacio vacío CE-FDH por relación",rows:nc.map(q=>({condicion:q.A.name,resultado:q.B.name,n:q.n,d_preliminar:q.c.d,_f:{d_preliminar:q.c.d>=.1?"warn":"ok"}})),note:"Medias de indicadores, no puntuaciones del modelo; d ≥ 0,10 se marca para examinar en NCA (no demuestra necesidad). El NCA definitivo se informa en su sección."});
  return out;
}

/* ---------------------------------- Linealidad de las trayectorias (posterior a la estimación) ---------------------------------- */
function betaCf(a,b,x){
  let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap;if(Math.abs(d)<1e-300)d=1e-300;d=1/d;let h=d;
  for(let m=1;m<=300;m++){const m2=2*m;let aa=m*(b-m)*x/((qam+m2)*(a+m2));d=1+aa*d;if(Math.abs(d)<1e-300)d=1e-300;c=1+aa/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;h*=d*c;
    aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));d=1+aa*d;if(Math.abs(d)<1e-300)d=1e-300;c=1+aa/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<1e-14)break;}
  return h;
}
function betaI(x,a,b){
  if(x<=0)return 0;if(x>=1)return 1;
  const bt=Math.exp(lgammaFn(a+b)-lgammaFn(a)-lgammaFn(b)+a*Math.log(x)+b*Math.log(1-x));
  return x<(a+1)/(a+b+2)?bt*betaCf(a,b,x)/a:1-bt*betaCf(b,a,1-x)/b;
}
const tSf2=(t,df)=>betaI(df/(df+t*t),df/2,.5);
const fSf=(F,d1,d2)=>betaI(d2/(d2+d1*F),d2/2,d1/2);
function olsFit(X,y){
  const n=y.length,k=X[0].length,XtX=Array.from({length:k},()=>Array(k).fill(0)),Xty=Array(k).fill(0);
  for(let i=0;i<n;i++)for(let a=0;a<k;a++){Xty[a]+=X[i][a]*y[i];for(let b=0;b<k;b++)XtX[a][b]+=X[i][a]*X[i][b];}
  const inv=invertMatrix(XtX);if(!inv)return null;
  const beta=inv.map(r=>r.reduce((s,v,b)=>s+v*Xty[b],0)),fit=X.map(r=>r.reduce((s,v,b)=>s+v*beta[b],0));
  const rss=y.reduce((s,v,i)=>s+(v-fit[i])**2,0),my=y.reduce((a,b)=>a+b,0)/n,tss=y.reduce((s,v)=>s+(v-my)**2,0),df=n-k;
  return {beta,fit,rss,tss,r2:tss>0?1-rss/tss:NaN,df,se:inv.map((r,i)=>Math.sqrt(Math.max(0,rss/df*r[i])))};
}
function scoreColumn(r,id){
  const s=r?.scores;if(!s)return null;
  if(Array.isArray(s))return s.map(x=>Number(x?.[id]));
  const c=s[id];return Array.isArray(c)?c.map(Number):null;
}
function resetTest(Xs,y){
  const n=y.length,X0=Xs.map(r=>[1,...r]),m0=olsFit(X0,y);if(!m0)return null;
  const mu=m0.fit.reduce((a,b)=>a+b,0)/n,sd=Math.sqrt(m0.fit.reduce((s,v)=>s+(v-mu)**2,0)/n);if(!(sd>0))return null;
  const z=m0.fit.map(v=>(v-mu)/sd),X1=X0.map((r,i)=>[...r,z[i]**2,z[i]**3]),m1=olsFit(X1,y);if(!m1)return null;
  const d1=2,d2=n-X1[0].length,F=((m0.rss-m1.rss)/d1)/(m1.rss/d2);
  return {F,d1,d2,p:fSf(F,d1,d2),r2base:m0.r2,r2aug:m1.r2};
}
function quadraticTest(Xs,y,j){
  const n=y.length,mu=Xs.reduce((s,r)=>s+r[j],0)/n,X0=Xs.map(r=>[1,...r]),X1=Xs.map(r=>[1,...r,(r[j]-mu)**2]);
  const m0=olsFit(X0,y),m1=olsFit(X1,y);if(!m0||!m1)return null;
  const k=X1[0].length-1,b=m1.beta[k],t=b/m1.se[k];
  return {b,t,df:m1.df,p:tSf2(t,m1.df),dR2:m1.r2-m0.r2};
}
function localLinear(x,y,span=.5,points=30){
  const n=x.length,m=Math.max(4,Math.ceil(span*n)),lo=Math.min(...x),hi=Math.max(...x),out=[];
  for(let g=0;g<points;g++){
    const x0=lo+(hi-lo)*g/(points-1),dist=x.map(v=>Math.abs(v-x0)),h=[...dist].sort((a,b)=>a-b)[m-1]||1e-9;
    let sw=0,sx=0,sy=0,sxx=0,sxy=0;
    for(let i=0;i<n;i++){const u=dist[i]/h;if(u>=1)continue;const w=(1-u**3)**3;sw+=w;sx+=w*x[i];sy+=w*y[i];sxx+=w*x[i]*x[i];sxy+=w*x[i]*y[i];}
    const den=sw*sxx-sx*sx;out.push([x0,Math.abs(den)>1e-12?(sxx*sy-sx*sxy+x0*(sw*sxy-sx*sy))/den:sy/sw]);
  }
  return out;
}
function linearityData(r){
  const paths=(r.paths||r.pathHighlights||[]).filter(p=>p.from&&p.to),targets=[...new Set(paths.map(p=>p.to))],out=[];
  for(const t of targets){
    const from=[...new Set(paths.filter(p=>p.to===t).map(p=>p.from))],cols=from.map(f=>scoreColumn(r,f)),y=scoreColumn(r,t);
    if(!y||cols.some(c=>!c))continue;
    const keep=y.map((v,i)=>Number.isFinite(v)&&cols.every(c=>Number.isFinite(c[i])));
    const yy=y.filter((_,i)=>keep[i]),Xs=yy.map((_,k)=>{const idx=keep.map((q,i)=>q?i:-1).filter(i=>i>=0)[k];return cols.map(c=>c[idx]);});
    if(yy.length<from.length+10)continue;
    out.push({to:t,from,y:yy,Xs,n:yy.length,reset:resetTest(Xs,yy),quad:from.map((f,j)=>({from:f,...(quadraticTest(Xs,yy,j)||{})}))});
  }
  return out;
}
function linearityRows(data){
  const rows=[];
  for(const d of data){
    if(d.reset)rows.push({resultado:label(d.to),prueba:"RESET (potencias 2 y 3 del valor ajustado)",estadistico:"F = "+dnum(d.reset.F,2),gl:d.reset.d1+" y "+d.reset.d2,p:pval(d.reset.p),delta_R2:dnum(d.reset.r2aug-d.reset.r2base,3),_f:{p:d.reset.p<.05?"warn":"ok"}});
    for(const q of d.quad)if(Number.isFinite(q.p))rows.push({resultado:label(d.to),prueba:"Término cuadrático de «"+label(q.from)+"»",estadistico:"t = "+dnum(q.t,2)+" (b² = "+dnum(q.b,3)+")",gl:String(q.df),p:pval(q.p),delta_R2:dnum(q.dR2,3),_f:{p:q.p<.05?"warn":"ok"}});
  }
  return rows;
}
function linearitySvg(d,j){
  const W=340,H=260,l=40,t=26,w=W-l-14,h=H-t-38,x=d.Xs.map(r=>r[j]),y=d.y,lo=Math.min(...x),hi=Math.max(...x),ylo=Math.min(...y),yhi=Math.max(...y);
  if(!(hi>lo&&yhi>ylo))return "";
  const sx=v=>l+(v-lo)/(hi-lo)*w,sy=v=>t+h-(v-ylo)/(yhi-ylo)*h,m=olsFit(x.map(v=>[1,v]),y),sm=localLinear(x,y);
  const q=d.quad[j],line=[lo,hi].map(v=>[v,m.beta[0]+m.beta[1]*v]);
  const dots=x.map((v,i)=>'<circle cx="'+sx(v)+'" cy="'+sy(y[i])+'" r="2.4" fill="'+COL.mute+'" fill-opacity=".35"/>').join("");
  const inner='<text x="12" y="16" font-weight="800">'+esc(label(d.from[j]))+' → '+esc(label(d.to))+'</text>'+
    '<text x="'+(l+w)+'" y="16" text-anchor="end" font-size="10" fill="'+COL.mute+'">término cuadrático p = '+pval(q?.p)+'</text>'+dots+
    '<path d="M'+sx(line[0][0])+' '+sy(line[0][1])+'L'+sx(line[1][0])+' '+sy(line[1][1])+'" stroke="'+COL.ink+'" stroke-width="1.4" stroke-dasharray="5 4" fill="none"/>'+
    '<path d="'+sm.map((p,i)=>(i?"L":"M")+sx(p[0])+" "+sy(p[1])).join("")+'" stroke="'+COL.bad+'" stroke-width="2" fill="none"/>'+
    '<path d="M'+l+' '+t+'V'+(t+h)+'H'+(l+w)+'" fill="none" stroke="'+COL.ink+'"/>'+
    '<text x="'+(l+w/2)+'" y="'+(H-20)+'" text-anchor="middle" font-size="10" fill="'+COL.mute+'">Puntuación de «'+esc(label(d.from[j]))+'»</text>'+
    '<text x="'+l+'" y="'+(H-6)+'" font-size="9.5" fill="'+COL.mute+'">Discontinua: ajuste lineal · Roja: suavizado local (span 0,5)</text>';
  return svgDoc(W,H,inner,"Linealidad "+label(d.from[j])+" → "+label(d.to));
}
const PLSC_SCORES_NOTE="Con PLSc, las puntuaciones de los constructos son compuestos: PLSc corrige cargas y trayectorias, pero no produce puntuaciones de factor; este análisis usa esos compuestos.";
function linearityHtml(r){
  const data=linearityData(r);
  if(!data.length)return "";
  const rows=linearityRows(data),bad=rows.filter(x=>x._f.p!=="ok").length;
  const figs=data.flatMap(d=>d.from.map((f,j)=>{const svg=linearitySvg(d,j);if(!svg)return "";const key="lin-"+d.to+"-"+f;state.figs[key]=svg;
    return '<figure class="nca-figure">'+chartPreview(svg.replace(/^<svg /,'<svg class="rfig" '),"Linealidad · "+label(f)+" → "+label(d.to))+'<div class="fig-actions"><button type="button" class="btn sm fig-dl" data-fig="'+esc(key)+'">Descargar SVG</button></div></figure>';})).join("");
  return '<details class="result-section"><summary>Linealidad de las trayectorias</summary><p class="hint">Puntuaciones de los constructos del modelo estimado y mínimos cuadrados (enfoque en dos etapas, como en Henseler y Chin, 2010). RESET de Ramsey (1969): añade las potencias 2 y 3 del valor ajustado. Término cuadrático: se añade X² (X centrada) al modelo de cada resultado. Marcado con p &lt; 0,05, criterio orientativo: se realizan varias pruebas sin corrección. La no linealidad es una señal para examinar el dispersograma, no una prueba de que el modelo lineal sea inválido; NCA no asume linealidad.'+(state.result?.contract?.estimator==="plsc"||r.estimator?' '+PLSC_SCORES_NOTE:'')+'</p>'+
    fillTable([["resultado","Resultado"],["prueba","Prueba"],["estadistico","Estadístico",1],["gl","gl",1],["p","p",1],["delta_R2","Δ R²",1]],rows,"Linealidad",{legend:false})+
    '<div class="nca-figures">'+figs+'</div>'+
    readingBlock([{text:bad?bad+" de "+rows.length+" pruebas sugieren curvilinealidad (p < 0,05).":"Ninguna prueba sugiere curvilinealidad (p < 0,05).",plain:"Si una relación es curva, el coeficiente lineal resume mal el efecto: puede haber un efecto que se debilita o se invierte en niveles altos. Examine el dispersograma antes de modelar un término cuadrático.",worst:bad?"warn":"ok"}])+'</details>';
}
function linearityReport(r){
  const data=linearityData(r);return data.length?{rows:linearityRows(data),data}:null;
}

/* Formato local versionado. Nunca serializa motores, código ejecutable ni HTML/SVG. */
const PROJECT_FORMAT="mediaPLS.project",PROJECT_VERSION=1,PROJECT_LIMIT=50*1024*1024;
const PROJECT_FIELDS=["sep","decimal","misscode","estimator","missing","seed","engine","boot","boot-custom",
  "outcome","ceiling","perms","necessity","nq1","nq2","nq3","nca-scope","nca-scale","mod-path","mod-w","mod-reps",
  "mod-reps-custom","mga-var","mga-a","mga-b","mga-reps","x-kind"];
const PROJECT_EXTRA_FIELDS=["x-target","x-scale","x-folds","x-rep","x-reps","x-reps-custom","x-x","x-m","x-y","x-w",
  "x-stage","x-kmax","x-k","x-starts","x-level","x-perms","x-sizes","x-effects","x-prep","x-gvar","x-ga","x-gb","x-rcomplete"];
const projectInputs=ids=>Object.fromEntries(ids.filter(id=>$(id)).map(id=>[id,$(id).type==="checkbox"?$(id).checked:$(id).value]));
function projectSnapshot(){
  let nca=null;
  if(state.nca){const {script,...data}=state.nca;nca=data;}
  const data={headers:state.headers,rows:state.rows,name:state.name,hash:state.hash},
    model={constructs:state.constructs,paths:state.paths,serial:state.serial},settings=projectInputs(PROJECT_FIELDS);
  return {format:PROJECT_FORMAT,version:PROJECT_VERSION,savedAt:new Date().toISOString(),
    data,model,settings,extraSettings:projectInputs(PROJECT_EXTRA_FIELDS),extraMemory:(xRemember(),JSON.parse(JSON.stringify(xMemory))),integrity:projectIntegrity(data,model,settings),
    conditions:[...$("conditions").querySelectorAll("input:checked")].map(e=>e.value),
    stage:stages[currentStage]?.dataset.tab||"data",
    analyses:{result:state.result,nca,advanced:state.advanced,extras:state.extras}};
}
/* Huella de contenido del proyecto (auditoría 2026-12-12, hallazgo 03). SHA-256 síncrono sobre una representación estable
   (JSON de arrays en orden fijo). «data»: cabeceras y filas en su orden. «session»: datos, modelo y ajustes que determinan el
   cálculo. Detecta cambios accidentales o manuales del archivo; no acredita autoría. La huella del archivo CSV original
   (state.hash) sigue identificando la fuente. */
function sha256Text(text){
  const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const bytes=new TextEncoder().encode(text),len=bytes.length,total=((len+9+63)>>6)<<6,m=new Uint8Array(total);
  m.set(bytes);m[len]=0x80;const bits=len*8;const dv=new DataView(m.buffer);dv.setUint32(total-8,Math.floor(bits/2**32));dv.setUint32(total-4,bits>>>0);
  let h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];const w=new Uint32Array(64),r=(x,n)=>(x>>>n)|(x<<(32-n));
  for(let o=0;o<total;o+=64){
    for(let i=0;i<16;i++)w[i]=dv.getUint32(o+i*4);
    for(let i=16;i<64;i++){const s0=r(w[i-15],7)^r(w[i-15],18)^(w[i-15]>>>3),s1=r(w[i-2],17)^r(w[i-2],19)^(w[i-2]>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)>>>0;}
    let [A,B,C,D,E,F,G,H]=h;
    for(let i=0;i<64;i++){const t1=(H+(r(E,6)^r(E,11)^r(E,25))+((E&F)^(~E&G))+K[i]+w[i])>>>0,t2=((r(A,2)^r(A,13)^r(A,22))+((A&B)^(A&C)^(B&C)))>>>0;
      H=G;G=F;F=E;E=(D+t1)>>>0;D=C;C=B;B=A;A=(t1+t2)>>>0;}
    h=h.map((v,i)=>(v+[A,B,C,D,E,F,G,H][i])>>>0);
  }
  return h.map(v=>v.toString(16).padStart(8,"0")).join("");
}
const PROJECT_CALC_FIELDS=["sep","decimal","misscode","estimator","missing","seed","engine","boot","boot-custom"];
function projectIntegrity(data,model,settings){
  const d=sha256Text(JSON.stringify([data.headers,data.rows]));
  const s=sha256Text(JSON.stringify([d,model.constructs.map(c=>[c.id,c.name,c.type,c.items,c.dims||null,c.hmode||null]),model.paths,PROJECT_CALC_FIELDS.map(k=>settings[k]??null)]));
  return {algorithm:"SHA-256",data:d,session:s};
}
const projectObject=v=>!!v&&typeof v==="object"&&!Array.isArray(v);
const projectString=v=>typeof v==="string";
function projectCheck(ok,what){if(!ok)throw Error("Proyecto no válido: "+what+". No se ha reemplazado la sesión.");}
function validateProject(doc){
  projectCheck(projectObject(doc)&&doc.format===PROJECT_FORMAT,"elija un archivo de proyecto .mediapls.json, no una exportación de resultados");
  projectCheck(doc.version===PROJECT_VERSION,"la versión del formato no es compatible");
  const {data,model,settings,extraSettings,analyses}=doc;
  projectCheck([data,model,settings,extraSettings,analyses].every(projectObject),"faltan los datos o la configuración");
  const {headers,rows,name,hash}=data;
  projectCheck(Array.isArray(headers)&&Array.isArray(rows),"la matriz de datos está dañada");
  projectCheck(headers.length<=1000,"el máximo es de 1.000 columnas");
  projectCheck(rows.length<=250000,"el máximo es de 250.000 filas");
  projectCheck(rows.length*headers.length<=2500000,"el máximo es de 2.500.000 celdas");
  projectCheck(headers.length>0&&headers.every(h=>projectString(h)&&h.trim())&&new Set(headers).size===headers.length&&
    rows.length>0&&rows.every(r=>Array.isArray(r)&&r.length===headers.length&&r.every(projectString))&&
    projectString(name)&&projectString(hash),"la matriz de datos está dañada");
  const {constructs,paths,serial}=model;
  projectCheck(Array.isArray(constructs)&&constructs.length<=100&&Array.isArray(paths)&&Number.isSafeInteger(serial)&&serial>=0,"el modelo no tiene una estructura válida");
  const ids=new Map();
  for(const c of constructs){
    projectCheck(projectObject(c)&&projectString(c.id)&&/^C[1-9]\d{0,8}$/.test(c.id)&&!ids.has(c.id)&&+c.id.slice(1)<=serial&&
      projectString(c.name)&&c.name.trim()&&["R","F","H"].includes(c.type)&&projectString(c.why)&&Array.isArray(c.items)&&
      c.items.every(i=>Number.isSafeInteger(i)&&i>=0&&i<headers.length)&&new Set(c.items).size===c.items.length,"hay un constructo o indicador inválido");
    ids.set(c.id,c);
  }
  projectCheck(new Set(constructs.map(c=>c.name)).size===constructs.length,"hay nombres de constructo duplicados");
  const validEdge=p=>Array.isArray(p)&&p.length===2&&p[0]!==p[1]&&p.every(id=>ids.has(id));
  const dimOwners=new Set();
  for(const c of constructs.filter(c=>c.type==="H")){
    projectCheck(c.items.length===0&&Array.isArray(c.dims)&&c.dims.length>=2&&["A","B"].includes(c.hmode)&&Array.isArray(c.moved)&&
      c.moved.every(p=>Array.isArray(p)&&p.length===2&&p.every(id=>projectString(id)&&/^C[1-9]\d{0,8}$/.test(id))),"un constructo de segundo orden no es válido");
    for(const id of c.dims){projectCheck(ids.has(id)&&ids.get(id).type!=="H"&&!dimOwners.has(id),"las dimensiones de segundo orden no son válidas");dimOwners.add(id);}
  }
  projectCheck(paths.length<=10000&&paths.every(p=>validEdge(p)&&!p.some(id=>dimOwners.has(id)))&&
    new Set(paths.map(p=>p.join(":"))).size===paths.length,"hay trayectorias inválidas o duplicadas");
  const done=new Set();
  while(done.size<ids.size){
    const c=constructs.find(c=>!done.has(c.id)&&paths.every(([a,b])=>b!==c.id||done.has(a)));
    projectCheck(c,"el modelo contiene un ciclo");done.add(c.id);
  }
  projectCheck(PROJECT_FIELDS.every(id=>projectString(settings[id]))&&Object.entries(extraSettings).every(([k,v])=>PROJECT_EXTRA_FIELDS.includes(k)&&
    (k==="x-rcomplete"?typeof v==="boolean":projectString(v)))&&stages.some(b=>b.dataset.tab===doc.stage)&&
    Array.isArray(doc.conditions)&&doc.conditions.every(id=>ids.has(id)),"los ajustes de la sesión no son válidos");
  for(const id of ["sep","decimal","estimator","missing","engine","boot","ceiling","perms","nca-scope","nca-scale","mod-reps","mga-reps","x-kind"])
    projectCheck([...$(id).options].some(o=>o.value===settings[id]),"opción incompatible en "+id);
  const {result,nca,advanced,extras}=analyses;
  projectCheck(result===null||(projectObject(result)&&projectObject(result.contract)&&projectObject(result.data)&&projectObject(result.results)&&
    ["python","r"].includes(result.engine)&&Number.isInteger(result.data.n)&&Number.isInteger(result.data.excluded)&&
    result.contract.sha256===hash&&result.contract.n===rows.length&&Array.isArray(result.data.sourceRows)),"el resultado principal no corresponde a los datos del proyecto");
  projectCheck(nca===null||(result!==null&&projectObject(nca)&&["ce_fdh","cr_fdh"].includes(nca.ceiling)&&ids.has(nca.outcome)&&
    Array.isArray(nca.conditions)&&nca.conditions.every(id=>ids.has(id))&&Array.isArray(nca.effects)&&Number.isInteger(nca.permutations)),"el NCA guardado no es válido");
  projectCheck(projectObject(advanced)&&Object.entries(advanced).every(([k,v])=>["mod","mga"].includes(k)&&projectObject(v)&&
    projectObject(v.configuration)&&projectObject(v.result)&&Array.isArray(v.sourceRows))&&projectObject(extras)&&
    Object.entries(extras).every(([k,v])=>Object.hasOwn(XKINDS,k)&&projectObject(v)&&projectObject(v.result)&&projectObject(v.options)&&
    (k!=="micom"||projectObject(v.meta))),"un análisis adicional no es compatible");
  const arrays={ipma:["ipma"],predict:["constructs","metrics","insample"],cvpat:["cvpat"],indirect:["effects"],modmed:["index","conditional"],
    fimix:["segments","paths"],bipma:["bipma"],ncarob:["robustness"],power:["power"],micom:["micom"]};
  const objectRows=(r,k)=>Array.isArray(r[k])&&r[k].every(projectObject);
  projectCheck(Object.entries(extras).every(([k,v])=>arrays[k].every(f=>objectRows(v.result,f))&&
    (v.result.lectura==null||Array.isArray(v.result.lectura)&&v.result.lectura.every(projectString))&&
    (k!=="modmed"||v.result.index.length>0)&&
    (k!=="predict"||v.result.constructs.every(c=>projectString(c.valoracion)))&&
    (k!=="cvpat"||v.result.cvpat.every(c=>projectString(c.benchmark)))&&
    (k!=="indirect"||v.result.effects.every(c=>projectString(c.path)))),"las tablas adicionales no son válidas");
  projectCheck(!advanced.mod||(Array.isArray(advanced.mod.result.ci)&&objectRows(advanced.mod.result,"slopes")&&
    objectRows(advanced.mod.result,"lines")),"la interacción guardada no es válida");
  projectCheck(!advanced.mga||objectRows(advanced.mga.result,"micom"),"el análisis multigrupo guardado no es válido");
  projectCheck(doc.extraMemory===undefined||(projectObject(doc.extraMemory)&&Object.entries(doc.extraMemory).every(([k,v])=>Object.hasOwn(XKINDS,k)&&projectObject(v)&&
    Object.entries(v).every(([id,val])=>PROJECT_EXTRA_FIELDS.includes(id)&&(typeof val==="boolean"||projectString(val))))),"las opciones guardadas de los análisis adicionales no son válidas");
  const integ=doc.integrity;
  projectCheck(integ===undefined||(projectObject(integ)&&integ.algorithm==="SHA-256"&&projectString(integ.data)&&projectString(integ.session)),"la huella de contenido está dañada");
  if(integ===undefined)Object.defineProperty(doc,"_integrity",{value:{legacy:true,dataOk:true,sessionOk:true},enumerable:false});
  else{const now=projectIntegrity(data,model,settings);
    Object.defineProperty(doc,"_integrity",{value:{legacy:false,dataOk:now.data===integ.data,sessionOk:now.session===integ.session},enumerable:false});}
  return doc;
}
function decodeProject(text){
  let doc;
  // Un editor puede añadir la marca BOM al guardar el archivo; no forma parte del JSON.
  try {doc=JSON.parse(text.replace(/^\uFEFF/,""),(key,value)=>{
    if(["__proto__","prototype","constructor"].includes(key)||typeof value==="number"&&!Number.isFinite(value))throw Error();
    return value;
  });}catch{throw Error("No se pudo leer el proyecto: JSON incompleto o no válido. La sesión actual se conserva.");}
  return validateProject(doc);
}
function setProjectInput(id,value){
  const el=$(id);if(!el||value===undefined)return;
  if(el.type==="checkbox")el.checked=value===true;
  else if(el.tagName!=="SELECT"||[...el.options].some(o=>o.value===value)){
    el.value=value;
    if(el._ssel)el._ssel.querySelector(".ms-sum").textContent=el.selectedOptions[0]?.textContent||"—";
  }
}
function showRecordedExtra(){
  const kind=$("x-kind").value, record=state.extras[kind];
  if(!record)return;
  renderExtra(kind,record.result,record);
  const note=document.createElement("p");note.className="hint";
  note.textContent="Último resultado disponible de este análisis. "+(xConfigLine(record.options)||"Las opciones del formulario no recalculan ese resultado.");
  $("x-results").prepend(note);
}
function restoreProjectView(doc){
  const {data,model,settings,extraSettings,analyses}=doc;
  Object.assign(state,{headers:data.headers,rows:data.rows,name:data.name,hash:data.hash,
    constructs:model.constructs,paths:model.paths,serial:model.serial,
    result:analyses.result,nca:analyses.nca,extras:analyses.extras,advanced:analyses.advanced,figs:{}});
  for(const id of PROJECT_FIELDS)setProjectInput(id,settings[id]);
  $("outcome").dataset.user="1";
  render();
  setProjectInput("outcome",settings.outcome);conditions();
  $("conditions").querySelectorAll("input").forEach(e=>{e.checked=doc.conditions.includes(e.value);});
  setProjectInput("mod-path",settings["mod-path"]);renderModerators();
  setProjectInput("mod-w",settings["mod-w"]);
  setProjectInput("mga-var",settings["mga-var"]);renderGroupLevels();
  for(const id of ["mga-a","mga-b"])setProjectInput(id,settings[id]);
  for(const id of ["boot","mod-reps"])if($(id+"-custom"))$(id+"-custom").hidden=$(id).value!=="custom";
  for(const id of ["nca-scale-field","nca-scope-hint"])$(id).hidden=settings["nca-scope"]!=="theoretical";
  // A new execution still requires the user's confirmations.
  $("confirmed").checked=false;$("mga-confirm").checked=false;
  $("results").replaceChildren();$("nca-results").replaceChildren();
  $("mod-results").replaceChildren();$("mga-results").replaceChildren();
  if(state.result){
    const {data,results}=state.result;
    renderResults(results,{n:data.n,missing:data.excluded});
  }
  if(state.nca)renderNca(state.nca);
  for(const kind of ["mod","mga"])if(state.advanced[kind])renderAdvancedExecution(kind,state.advanced[kind]);
  for(const k of Object.keys(xMemory))delete xMemory[k];
  Object.assign(xMemory,JSON.parse(JSON.stringify(doc.extraMemory||{})));
  if($("x-controls"))delete $("x-controls").dataset.kind;
  $("x-kind").onchange();
  setProjectInput("x-gvar",extraSettings["x-gvar"]);
  $("x-gvar")?.onchange?.();
  for(const id of PROJECT_EXTRA_FIELDS)setProjectInput(id,extraSettings[id]);
  if($("x-reps-custom"))$("x-reps-custom").hidden=$("x-reps").value!=="custom";
  $("export").disabled=!state.result;$("registry").disabled=!state.result;
  $("file-name").textContent=data.name;
  for(const id of ["estimate-status","nca-status","advanced-status"]){$(id).textContent="";$(id).hidden=true;}
  tab(doc.stage);reportState();audit();
}
function openProject(doc){
  /* Si los datos, el modelo o los ajustes de cálculo no coinciden con la huella guardada, se recupera el trabajo pero se retiran
     los resultados: deben recalcularse. Si cambiaron los datos, la huella del CSV original ya no los describe. */
  const chk=doc._integrity||{legacy:true,dataOk:true,sessionOk:true};
  let warning="";
  if(!chk.dataOk||!chk.sessionOk){
    const hadResults=!!(doc.analyses.result||doc.analyses.nca||Object.keys(doc.analyses.advanced).length||Object.keys(doc.analyses.extras).length);
    doc={...doc,data:{...doc.data,hash:chk.dataOk?doc.data.hash:""},analyses:{result:null,nca:null,advanced:{},extras:{}}};
    // Sin resultados guardados no hay nada que invalidar: se recupera el trabajo sin alarma.
    if(hadResults)warning=(chk.dataOk?"El modelo o los ajustes de cálculo":"Los datos")+" no coinciden con la huella guardada en el proyecto (el archivo se modificó después de guardarlo). Se han recuperado los datos y el modelo, pero los resultados guardados se han retirado: recalcúlelos.";
  } else if(chk.legacy&&(doc.analyses.result||Object.keys(doc.analyses.extras).length))
    warning="Proyecto guardado con una versión anterior, sin huella de contenido: no puede verificarse que los resultados correspondan a los datos actuales. Recalcule antes de citarlos.";
  const previous=projectSnapshot(), oldFigures=state.figs, oldDescFigures={...descFigs};
  const confirmations=projectInputs(["confirmed","mga-confirm","x-confirm"]);
  const oldOutputs=["results","nca-results","mod-results","mga-results","x-results"].map(id=>[id,[...$(id).childNodes]]);
  try{restoreProjectView(doc);}
  catch{
    restoreProjectView(previous);
    state.figs=oldFigures;
    Object.keys(descFigs).forEach(k=>delete descFigs[k]);Object.assign(descFigs,oldDescFigures);
    oldOutputs.forEach(([id,nodes])=>$(id).replaceChildren(...nodes));
    for(const [id,value] of Object.entries(confirmations))setProjectInput(id,value);
    throw Error("El proyecto contiene resultados que no se pueden mostrar. La sesión actual se conserva.");
  }
  // Do not reuse a fitted R object from a different project's data.
  fittedRuntime=null;
  const msg="Proyecto abierto: "+state.name+". "+(warning||"Los resultados guardados no se han recalculado.");
  if($("project-status"))$("project-status").textContent=msg;
  status(msg,!!warning);
}
function encodeProject(doc){
  const content=JSON.stringify(doc,(key,value)=>typeof value==="number"&&!Number.isFinite(value)?null:value);
  if(new Blob([content]).size>PROJECT_LIMIT)throw Error("El proyecto supera 50 MiB. Exporte los resultados por separado.");
  // La validación es sobre el archivo que realmente vamos a entregar, no sobre
  // el estado JS previo a su normalización JSON. Lo que se descarga se puede abrir.
  try{decodeProject(content);}
  catch(e){throw Error("No se ha descargado ningún proyecto. "+e.message.replace(" No se ha reemplazado la sesión.",""));}
  return content;
}
const saveProject=guard(()=>{
  if(!state.rows.length)throw Error("Cargue datos antes de guardar un proyecto.");
  const content=encodeProject(projectSnapshot());
  const filename=(state.name.replace(/\.[^.]+$/,"").replace(/[^\p{L}\p{N}._-]+/gu,"-").slice(0,90)||"mediaPLS")+".mediapls.json";
  download(filename,content,"application/json");
  const message="Descarga iniciada. El archivo contiene los datos: guárdelo con cuidado.";
  if($("project-status"))$("project-status").textContent=message;
  status(message);
});
if($("save-project-global"))$("save-project-global").onclick=saveProject;
if($("open-project"))$("open-project").onchange=guard(async e=>{
  const selected=e.target.files[0];e.target.value="";
  if(!selected)return;
  if(selected.size>PROJECT_LIMIT)throw Error("El archivo supera el límite de 50 MiB.");
  const candidate=decodeProject(await selected.text());
  if(busy)throw Error("Espere a que termine el cálculo antes de abrir un proyecto.");
  if(state.rows.length&&!window.confirm("Abrir este proyecto sustituye la sesión actual. ¿Continuar?"))return;
  openProject(candidate);
});


render();
tab("data");
reportState();
/* Arranque: el ejemplo TAM se carga por defecto para que la consola muestre un modelo completo desde el inicio. */
if(!state.headers.length)loadDemo().catch(e=>status(String(e.message||e),true));

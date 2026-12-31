"use strict";
const D=window.PIZZURNO_DATA;
const $=id=>document.getElementById(id);
const state={type:"all",query:"",period:"all",sort:"date",mode:"dated",view:"canvas",zoom:1,selected:null};
const years=[1865,1942]; const maxYear=1942;
const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const isDated=r=>!!(r.a||r.b);
const point=r=>r.a?.x??r.b?.x;
const earliest=r=>Math.min(r.a?.x??Infinity,r.b?.x??Infinity);
const latest=r=>Math.max(r.a?.x??-Infinity,r.b?.x??-Infinity);
const isInterval=r=>!!(r.a&&r.b&&r.start!==r.end&&r.a.x<r.b.x);
const hasSingleBound=r=>!!(r.a!==null)!==!!(r.b!==null);
const fmtDate=s=>{if(!s)return "";if(/^\d{4}-\d{2}-\d{2}$/.test(s)){const [y,m,d]=s.split("-");return d+"/"+m+"/"+y}if(/^\d{4}-\d{2}$/.test(s)){const [y,m]=s.split("-");return m+"/"+y}return s};
function dateText(r){if(r.start&&r.end&&r.start!==r.end)return fmtDate(r.start)+" – "+fmtDate(r.end);return fmtDate(r.start||r.end)||"Sin fecha consignada"}
function dateNote(r){let n=[];if(!isDated(r)){n.push(r.start||r.end?"La fecha registrada no permite ubicar el vínculo en un año.":"No hay fecha consignada en este registro.");}else if(r.start&&!r.end)n.push("Solo se consigna el inicio; no se supone una duración.");else if(r.end&&!r.start)n.push("Solo se consigna la finalización; no se supone una fecha de inicio.");else if(r.start===r.end)n.push("Fecha puntual registrada.");else n.push("Intervalo entre fechas consignadas, sin presuponer contacto continuo.");if(r.a?.year>1940||r.b?.year>1940)n.push("Registro posterior al fallecimiento de Pizzurno (1940).");if(r.a?.precision==="aproximada"||r.b?.precision==="aproximada")n.push("Fecha aproximada en la fuente.");return n.join(" ")}
function getPeriod(){if(state.period==="all")return [years[0],years[1]+1];const start=+state.period;return[start,Math.min(start+10,maxYear+1)]}
function baseFiltered(){
  const q=norm(state.query.trim()),matches=CDH.searchTest(q);
  return D.records.filter(r=>(state.type==="all"||r.type===state.type)&&
    (!q||matches(r,norm([r.name,r.kind,r.description,r.activity,r.category,r.institution,r.letter?.reference,r.letter?.start].join(" ")))));
}
function rangeFiltered(rs){const [lo,hi]=getPeriod();return rs.filter(r=>isDated(r)&&latest(r)>=lo&&earliest(r)<hi)}
function group(rs){const map=new Map();for(const r of rs){if(!map.has(r.entity))map.set(r.entity,{entity:r.entity,name:r.name,type:r.type,records:[],activity:r.activity||r.category||""});map.get(r.entity).records.push(r)}const x=[...map.values()];for(const g of x)g.records.sort((a,b)=>earliest(a)-earliest(b)||a.id.localeCompare(b.id));x.sort((a,b)=>state.sort==="name"?a.name.localeCompare(b.name,"es"):earliest(a.records[0])-earliest(b.records[0])||a.name.localeCompare(b.name,"es"));return x}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
function countLabel(n,s,p){return n+" "+(n===1?s:p)}
function renderHistogram(base){const hist=$("histogram");hist.replaceChildren();const [lo,hi]=getPeriod();let counts={};for(let y=years[0];y<=years[1];y++)counts[y]={p:0,i:0,c:0};for(const r of base.filter(isDated)){let y=r.a?.year??r.b?.year;if(counts[y])counts[y][r.letter?"c":r.type==="persona"?"p":"i"]++}const max=Math.max(1,...Object.values(counts).map(c=>c.p+c.i+c.c));for(let y=years[0];y<=years[1];y++){let c=counts[y],b=el("button","hist-col"+(y<lo||y>=hi?" outside":""));b.type="button";b.title=y+": "+c.p+" personas / "+c.i+" instituciones / "+c.c+" piezas de correspondencia";b.setAttribute("aria-label",b.title);for(let k of ["p","i","c"]){const bar=el("span",k);bar.style.height=(c[k]/max*100)+"%";b.append(bar)}b.addEventListener("click",()=>{state.mode="dated";state.period=String(Math.floor(y/10)*10);$("period").value=state.period;state.zoom=1;render(true)});hist.append(b)}}
function adjustWidth(){let sc=$("timelineScroll");let left=parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--left"))||288;let available=Math.max(360,sc.clientWidth-left);const plot=Math.round(Math.max(available,600)*state.zoom);document.documentElement.style.setProperty("--plot",plot+"px");$("scaleLabel").textContent=Math.round(state.zoom*100)+"%";$("minus").disabled=state.zoom<=1;$("plus").disabled=state.zoom>=4}
function stylePosition(node,x,lo,hi){node.style.left=(Math.max(0,Math.min(100,(x-lo)/(hi-lo)*100)))+"%"}
function addGrid(track,lo,hi,axis){const step=hi-lo<=11?1:state.zoom>=3?1:state.zoom>=2?2:5;let tickStart=Math.ceil(lo/step)*step;for(let y=tickStart;y<hi;y+=step){const line=el("span","gridline "+(y%5===0?"major":""));stylePosition(line,y,lo,hi);track.append(line);if(axis){let text=el("span","tick"+(y%5!==0&&hi-lo>11?" minor":""),String(y));if(y===lo)text.style.transform="translateX(3px)";stylePosition(text,y,lo,hi);track.append(text)}}const death=1940+(2+(20-1)/31)/12;if(death>lo&&death<hi){let bg=el("span","axis-post");stylePosition(bg,death,lo,hi);bg.style.right="0";track.append(bg);let line=el("span","postline");stylePosition(line,death,lo,hi);track.append(line);if(axis){let label=el("span","start-end-label","1940 · fallecimiento");stylePosition(label,death,lo,hi);track.append(label)}}}
function recordTooltip(rs){return rs.map(r=>r.name+" · "+dateText(r)+" · "+r.kind).join("\n")}
function renderTimeline(rs){const sc=$("timelineScroll");const grid=$("timeGrid");grid.replaceChildren();adjustWidth();const [lo,hi]=getPeriod();const groups=group(rs);if(!groups.length){grid.append(el("div","empty",D.records.length?"No hay registros con fechas que coincidan con los filtros.":"Todavía no hay registros cargados."));return}
let axis=el("div","axis-row"),left=el("div","name-cell");left.append(el("span","","Ficha o documento"),el("span","","REG."));axis.append(left);let at=el("div","axis-track");addGrid(at,lo,hi,true);axis.append(at);grid.append(axis);
for(const g of groups){let row=el("div","entity-row"+(state.selected===g.entity?" selected":""));row.dataset.entity=g.entity;let label=el("div","name-cell");let shape=el("span","node-icon "+g.type);let tx=el("div","node-text");tx.append(el("div","entity-name",g.name),el("div","entity-sub",g.activity||g.records[0].kind));label.append(shape,tx,el("span","rec-count",g.records.length));label.setAttribute("role","button");label.setAttribute("tabindex","0");label.setAttribute("aria-label","Ver registros de "+g.name);label.addEventListener("click",()=>openDetails(g.records));label.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openDetails(g.records)}});row.append(label);
let track=el("div","track");addGrid(track,lo,hi,false);const events=new Map();
for(const r of g.records){if(isInterval(r)){let btn=el("button","interval "+(r.type==="institución"?"inst ":"")+(r.certainty==="Inferida"?"infer":""));let x1=Math.max(lo,r.a.x),x2=Math.min(hi,r.b.x);stylePosition(btn,x1,lo,hi);btn.style.width=Math.max(.3,(x2-x1)/(hi-lo)*100)+"%";btn.title=recordTooltip([r]);btn.setAttribute("aria-label",btn.title);btn.onclick=()=>openDetails([r]);track.append(btn)}else{let y=r.a?.year??r.b?.year; if(!events.has(y))events.set(y,[]);events.get(y).push(r)}}
for(const [y,rs2] of events){let one=rs2[0];let marker=el("button","marker "+(one.letter?"cdh-marker ":"")+(g.type==="institución"?"inst ":"")+(rs2.every(r=>r.certainty==="Inferida")?"infer ":"")+(rs2.length>1?"multiple":(hasSingleBound(one)?"bound":"")),rs2.length>1?String(rs2.length):"");let position=rs2.length===1?point(one):y+.5;stylePosition(marker,position,lo,hi);marker.type="button";marker.title=recordTooltip(rs2);marker.setAttribute("aria-label",marker.title);marker.onclick=()=>openDetails(rs2);track.append(marker)}
row.append(track);grid.append(row)}
}
function renderUndated(rs){const root=$("undatedList");root.replaceChildren();const gs=group(rs);if(!gs.length){root.append(el("div","empty",D.records.length?"No hay registros sin fecha que coincidan con los filtros.":"Todavía no hay registros cargados."));return}for(const g of gs){let b=el("button","undated-row");let name=el("div","name");name.append(el("span","node-icon "+g.type),el("span","",g.name));b.append(name,el("div","desc",g.records.length===1?g.records[0].kind+" · "+(g.records[0].start||g.records[0].end||"Sin fecha consignada"):countLabel(g.records.length,"registro sin fecha","registros sin fecha")),el("span","arrow","›"));b.onclick=()=>openDetails(g.records);root.append(b)}}
let canvas=null;
function updateZoomControls(z,level){
  if(state.view!=="canvas"||state.mode!=="dated")return;
  $("scaleLabel").textContent=Math.round(z*100)+"%";
  $("zoomSlider").value=z;
  $("zoomSlider").setAttribute("aria-valuetext",Math.round(z*100)+"%");
  $("minus").disabled=z<=1.0001;$("plus").disabled=z>=canvas.maxZoom-.0001;
}
function render(resetScroll=false,{navigation="auto"}={}){
  const sc=$("timelineScroll"),prev=sc.scrollLeft,prevY=sc.scrollTop;
  const base=baseFiltered(),dated=rangeFiltered(base),undated=base.filter(r=>!isDated(r));
  $("datedCount").textContent=dated.length;$("undatedCount").textContent=undated.length;
  const rs=state.mode==="dated"?dated:undated,groups=group(rs);
  $("stats").innerHTML="<strong>"+groups.length+"</strong> "+(groups.length===1?"entidad":"entidades")+" <span>·</span> <strong>"+rs.length+"</strong> "+(rs.length===1?"registro":"registros");
  if(rs.length&&rs.every(r=>r.letter))$("stats").textContent=countLabel(rs.length,"pieza de correspondencia","piezas de correspondencia");
  $("datedBtn").classList.toggle("active",state.mode==="dated");$("undatedBtn").classList.toggle("active",state.mode==="undated");
  $("datedBtn").setAttribute("aria-selected",state.mode==="dated");$("undatedBtn").setAttribute("aria-selected",state.mode==="undated");
  const isTime=state.mode==="dated",isCanvas=isTime&&state.view==="canvas";
  if(!isCanvas)canvas?.stopAnimation();
  $("canvasShell").classList.toggle("hidden",!isCanvas);
  $("overview").classList.toggle("hidden",!isTime||isCanvas);
  $("timelineScroll").classList.toggle("hidden",!isTime||isCanvas);
  $("legend").classList.toggle("hidden",!isTime);
  $("undatedList").classList.toggle("hidden",isTime);
  $("period").disabled=!isTime;$("sort").disabled=isCanvas;$("fitView").disabled=!isCanvas;$("zoomSlider").disabled=!isCanvas;
  // Preserve every control, but show it only in the view where it is relevant.
  $("sceneInfo").classList.toggle("hidden",!isCanvas);
  $("sort").classList.toggle("hidden",isCanvas);
  $("period").classList.toggle("hidden",!isTime);
  $("fitView").classList.toggle("hidden",!isCanvas);
  $("gridSettings").classList.toggle("hidden",!isCanvas);
  $("distanceNote").classList.toggle("hidden",!isCanvas||!D.records.length);
  if(!isCanvas)$("gridSettings").open=false;
  $("zoomControl").classList.toggle("hidden",!isTime);
  $("zoomSlider").classList.toggle("hidden",!isCanvas);
  $("canvasView").classList.toggle("active",state.view==="canvas");$("tableView").classList.toggle("active",state.view==="table");
  $("canvasView").setAttribute("aria-pressed",state.view==="canvas");$("tableView").setAttribute("aria-pressed",state.view==="table");
  if(isCanvas){
    if(!canvas)canvas=new window.TimelineCanvas($("zoomStage"),{minYear:1865,maxYear:1943,records:D.records,positions:window.PIZZURNO_POSITIONS,dateText,drawLetters:Archivo.draw,onOpen:openDetails,onZoom:updateZoomControls});
    canvas.setRecords(dated,{reset:resetScroll,period:state.period,search:state.query,navigation,contextRecords:navigation==="period"?base.filter(isDated):null});
    updateZoomControls(canvas.camera.z,canvas.level());
  }else if(isTime){
    renderHistogram(base);renderTimeline(dated);
    if(resetScroll){sc.scrollLeft=0;sc.scrollTop=0}else{sc.scrollLeft=prev;sc.scrollTop=prevY}
  }else{
    $("minus").disabled=true;$("plus").disabled=true;renderUndated(undated);
  }
}
let focusBefore=null;
function field(label,val){return val?'<div class="detail-field"><dt>'+safe(label)+'</dt><dd>'+safe(val)+'</dd></div>':""}
function detailRecord(r){const a=$("recordDetail");const ev=r.source;let applied="";
if(r.type==="persona")applied+=field("Certeza",r.certainty)+field("Identificación",r.identity)+field("Institución",r.institution)+field("Acontecimiento",r.event);else applied+=field("Tipo",r.category)+field("Lugar",r.place);
applied+=field("Registro",r.id)+field("Observaciones",r.notes);
let source=(ev?.reference?'<p class="note-text">'+safe(ev.reference)+'</p>':"")+(ev?.fragment?'<blockquote class="source-quote">'+safe(ev.fragment)+'</blockquote>':"");if(!source)source='<p class="note-text">No se ha consignado una referencia documental en esta ficha.</p>';
a.innerHTML='<div class="section-label">Temporalidad</div><div class="date-big">'+safe(dateText(r))+'</div><p class="note-text">'+safe(dateNote(r))+'</p><div class="section-label">Vínculo registrado</div><p class="rel-description">'+safe(r.description||r.kind)+'</p><dl class="detail-list">'+applied+'</dl><div class="section-label">Fuente documental</div>'+source;
}
function openDetails(rs){if(!rs.length)return;canvas?.stopAnimation();if(rs.length===1&&rs[0].letter){Archivo.read(rs[0]);return}focusBefore=document.activeElement;state.selected=rs[0].entity;document.querySelectorAll(".entity-row").forEach(r=>r.classList.toggle("selected",r.dataset.entity===state.selected));const first=rs[0];$("drawerType").textContent=first.type;$("drawerTitle").textContent=first.name;$("drawerSubtitle").textContent=[first.activity||first.category||"",countLabel(rs.length,"registro","registros")].filter(Boolean).join(" · ");const body=$("drawerBody");body.replaceChildren();if(first.letter){Archivo.list(rs,body)}else{if(rs.length>1){const heading=el("div","section-label","Registros disponibles");body.append(heading)}const tabWrap=el("div","");const detail=el("section","record-detail");detail.id="recordDetail";body.append(tabWrap,detail);const select=r=>{tabWrap.querySelectorAll("button").forEach(b=>b.classList.toggle("active",b.dataset.record===r.id));detailRecord(r)};if(rs.length>1){for(const r of rs){let b=el("button","rec-tab");b.dataset.record=r.id;b.innerHTML='<span><strong>'+safe(r.kind)+'</strong><small>'+safe(dateText(r))+'</small></span><span>›</span>';b.onclick=()=>select(r);tabWrap.append(b)}}select(first)}$("drawer").classList.add("open");$("drawer").removeAttribute("inert");$("drawer").setAttribute("aria-hidden","false");$("overlay").classList.add("open");$("closeDrawer").focus();}
function closeDetails(){state.selected=null;document.querySelectorAll(".entity-row.selected").forEach(r=>r.classList.remove("selected"));$("drawer").classList.remove("open");$("drawer").setAttribute("inert","");$("drawer").setAttribute("aria-hidden","true");$("overlay").classList.remove("open");focusBefore?.focus?.();focusBefore=null}
$("closeDrawer").onclick=closeDetails;$("overlay").onclick=closeDetails;document.addEventListener("keydown",e=>{if($("letterReader").open)return;if(e.key==="Escape"&&$("drawer").classList.contains("open"))closeDetails();if(e.key==="Tab"&&$("drawer").classList.contains("open")){const f=[...$("drawer").querySelectorAll('button:not([disabled]),a[href]')];if(f.length){if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0].focus()}}}})
$("typeButtons").addEventListener("click",e=>{let b=e.target.closest("button[data-type]");if(!b)return;state.type=b.dataset.type;document.querySelectorAll("#typeButtons button").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",x===b)});render(false,{navigation:"filter"})});
let timer;
const searchBox=$("search");
function cancelPendingSearch(){clearTimeout(timer);timer=null}
searchBox.onfocus=()=>canvas?.setSearchHint(!!searchBox.value.trim());
searchBox.onblur=()=>canvas?.setSearchHint(false);
searchBox.oninput=e=>{
  canvas?.stopAnimation();state.query=e.target.value;
  canvas?.setSearchHint(!!state.query.trim());
  cancelPendingSearch();
  timer=setTimeout(()=>{timer=null;render(false,{navigation:"filter"})},120);
};
searchBox.onkeydown=e=>{
  if(e.key==="Enter"){
    e.preventDefault();cancelPendingSearch();
    state.query=searchBox.value;
    if(state.query.trim())render(true,{navigation:"search"});
    else render(false,{navigation:"filter"});
  }
};
$("period").onchange=e=>{
  cancelPendingSearch();state.period=e.target.value;state.zoom=1;
  render(true,{navigation:"period"});
};
$("sort").onchange=e=>{state.sort=e.target.value;render(true)};
$("datedBtn").onclick=()=>{state.mode="dated";render(true)};$("undatedBtn").onclick=()=>{state.mode="undated";render(true)};
function zoom(d){let old=state.zoom;const sc=$("timelineScroll");let left=parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--left"))||288;const c=sc.scrollLeft+(sc.clientWidth-left)/2;state.zoom=Math.max(1,Math.min(4,state.zoom+d));render();sc.scrollLeft=Math.max(0,c/old*state.zoom-(sc.clientWidth-left)/2)}
$("minus").onclick=()=>state.view==="canvas"?canvas.zoomBy(1/1.5):zoom(-.5);
$("plus").onclick=()=>state.view==="canvas"?canvas.zoomBy(1.5):zoom(.5);
$("zoomSlider").oninput=e=>canvas?.setZoom(+e.target.value);
$("fitView").onclick=()=>{cancelPendingSearch();state.period="all";$("period").value="all";render(true,{navigation:"overview"});};
function updateGrid(){
  const enabled=$("gridEnabled").checked,raw=$("gridTime").value;
  $("gridStatus").textContent=enabled?"Sí":"No";
  $("gridSettings").classList.toggle("grid-active",enabled);
  canvas?.setGrid({enabled,months:raw==="auto"?"auto":Number(raw),vertical:Number($("gridVertical").value),weight:Number($("gridWeight").value)});
}
for(const id of ["gridEnabled","gridTime","gridVertical","gridWeight"])$(id).addEventListener("change",updateGrid);
document.addEventListener("pointerdown",e=>{if($("gridSettings").open&&!$("gridSettings").contains(e.target))$("gridSettings").open=false});
$("gridSettings").addEventListener("keydown",e=>{if(e.key==="Escape"&&$("gridSettings").open){e.stopPropagation();$("gridSettings").open=false;$("gridSettings").querySelector("summary").focus()}});
$("canvasView").onclick=()=>{state.view="canvas";state.mode="dated";state.zoom=1;render(true)};
$("tableView").onclick=()=>{state.view="table";state.mode="dated";state.zoom=1;render(true)};
const surface=document.querySelector(".surface");
function toggleExpanded(force){
  const enabled=force??!surface.classList.contains("is-expanded");
  surface.classList.toggle("is-expanded",enabled);document.body.classList.toggle("expanded-view",enabled);
  $("expandView").setAttribute("aria-pressed",String(enabled));$("expandView").setAttribute("aria-label",enabled?"Salir del lienzo expandido":"Expandir lienzo");
  $("expandView").title=enabled?"Salir del lienzo expandido":"Expandir lienzo";
  setTimeout(()=>{if(state.view==="canvas"){canvas.syncViewport();canvas.schedule()}else adjustWidth()},30);
}
$("expandView").onclick=()=>toggleExpanded();
document.addEventListener("keydown",e=>{if($("letterReader").open)return;if(e.key==="Escape"&&!$("drawer").classList.contains("open")&&surface.classList.contains("is-expanded"))toggleExpanded(false)});
$("reset").onclick=()=>{cancelPendingSearch();state.type="all";state.query="";state.period="all";state.mode="dated";state.sort="date";state.zoom=1;$("search").value="";$("period").value="all";$("sort").value="date";document.querySelectorAll("#typeButtons button").forEach(b=>{const a=b.dataset.type==="all";b.classList.toggle("active",a);b.setAttribute("aria-pressed",a)});render(true)};
document.querySelector(".toolbar").addEventListener("pointerdown",()=>canvas?.stopAnimation(),true);
document.addEventListener("keydown",e=>{
  if(!$("letterReader").open&&e.key==="Escape"&&canvas?.isMoving()&&!$("drawer").classList.contains("open")){
    e.preventDefault();e.stopPropagation();canvas.stopAnimation();
  }
},true);
let resizeTimer;window.addEventListener("resize",()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(state.mode==="dated"&&state.view==="table")render()},150)});
render(true);

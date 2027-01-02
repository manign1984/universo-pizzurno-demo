"use strict";
(()=>{
const $=id=>document.getElementById(id),D=Draft,K=D.types,L=D.limits,stage=$("zoomStage"),panel=$("panel"),inspector=$("inspector");
const make=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e};
const button=(txt,fn,cls)=>{const b=make("button",txt,cls);b.type="button";b.onclick=fn;return b};
const shapeFamilies=[["Formas básicas",["Rectángulo","Redondeada","Elipse","Triángulo","Rombo"]],["Polígonos",["Pentágono","Hexágono","Octógono"]],["Estrellas",["Estrella","Estrella de 8 puntas"]],["Líneas y flechas",["Línea","Flecha","Flecha doble","Línea punteada"]],["Corchetes",["Corchete superior","Corchete inferior","Corchete izquierdo","Corchete derecho"]]];
const shapeNames=shapeFamilies.flatMap(f=>f[1]);
function shapeGraphic(name,w,h,color,weight=2,fill=color+"19",unit=1){
 weight=Math.min(weight*unit,w/2,h/2);
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
 svg.setAttribute("viewBox","0 0 "+w+" "+h);svg.setAttribute("aria-hidden","true");
 const el=(tag,attrs)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);svg.append(e);return e};
 const p=Math.min(weight/2,w/4,h/4),a=w/2-p,b=h/2-p,cx=w/2,cy=h/2;
 const style={fill,stroke:color,"stroke-width":weight,"stroke-linejoin":"round"};
 if(name.startsWith("Corchete ")){
 const tx=(w-2*p)*.25,ty=(h-2*p)*.25;
 const paths={"Corchete superior":`M ${p} ${h-p} V ${p+ty} H ${w-p} V ${h-p} M ${cx} ${p+ty} V ${p}`,"Corchete inferior":`M ${p} ${p} V ${h-p-ty} H ${w-p} V ${p} M ${cx} ${h-p-ty} V ${h-p}`,"Corchete izquierdo":`M ${w-p} ${p} H ${p+tx} V ${h-p} H ${w-p} M ${p+tx} ${cy} H ${p}`,"Corchete derecho":`M ${p} ${p} H ${w-p-tx} V ${h-p} H ${p} M ${w-p-tx} ${cy} H ${w-p}`};
 el("path",{d:paths[name],fill:"none",stroke:color,"stroke-width":weight,"stroke-linejoin":"round"});
 }else if(["Línea","Flecha","Flecha doble","Línea punteada"].includes(name)){
 const q=Math.min(h*.32,w*.18,weight*4+4*unit);el("line",{x1:p,y1:cy,x2:w-p,y2:cy,stroke:color,"stroke-width":weight,...(name==="Línea punteada"?{"stroke-dasharray":weight+" "+weight*3}:{})});
 if(name.includes("Flecha"))el("path",{d:"M "+(w-p-q)+" "+(cy-q)+" L "+(w-p)+" "+cy+" L "+(w-p-q)+" "+(cy+q),fill:"none",stroke:color,"stroke-width":weight});
 if(name==="Flecha doble")el("path",{d:"M "+(p+q)+" "+(cy-q)+" L "+p+" "+cy+" L "+(p+q)+" "+(cy+q),fill:"none",stroke:color,"stroke-width":weight});
 }else if(name==="Elipse")el("ellipse",{cx,cy,rx:a,ry:b,...style});
 else if(["Rectángulo","Redondeada"].includes(name))el("rect",{x:p,y:p,width:2*a,height:2*b,rx:name==="Redondeada"?Math.min(22*unit,a,b):0,...style});
 else {const n=({"Triángulo":3,"Rombo":4,"Pentágono":5,"Hexágono":6,"Octógono":8,"Estrella":10,"Estrella de 8 puntas":16})[name]||4;const points=Array.from({length:n},(_,i)=>{const t=i*2*Math.PI/n-Math.PI/2,k=name.startsWith("Estrella")&&i%2?.45:1;return (cx+a*k*Math.cos(t))+","+(cy+b*k*Math.sin(t))}).join(" ");el("polygon",{points,...style})}
 return svg;
}
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
let sync=null;
let db,rev=0,saving=false,saveQueued=false,failed=false,ready=false,selected="",files={},cursor=0,history=[{doc:D.blank(),time:Date.now(),label:"Inicio"}],currentForm,drag,busy=false,liveGroup=null;
const doc=()=>history[cursor].doc,items=()=>doc().items,find=id=>items().find(r=>r.id===id);
// A source is assigned a stable editorial palette, independently of event type.
// Individual overrides and the source's Color control remain available.
const sourcePalette=["#365C50","#375A83","#873E2E","#785F25","#73506B","#465D70"];
function sourceAccent(id){
 let hash=0;for(const c of id||"")hash=(Math.imul(hash,31)+c.charCodeAt(0))>>>0;
 return sourcePalette[hash%sourcePalette.length];
}
const sourceTone=id=>find(id)?.color||sourceAccent(id);
function defaultTone(r){
 if(isSourceEvent(r))return sourceTone(r.source);
 if(r.type==="fuente"&&items().some(i=>isSourceEvent(i)&&i.source===r.id))return sourceAccent(r.id);
 return doc().colors[r.type];
}
const tone=r=>r.color||defaultTone(r);
const small=()=>matchMedia("(max-width:1060px)").matches;
const previewMode=location.pathname.endsWith("/editor-sync-preview.html");
const storageKey=previewMode?"universo-pizzurno-sync-preview-v1":"universo-pizzurno-editor-v1";
let timer,spacePan=false,activeKind="",textSession=null,reading=null,previewCache={};
function notice(text){$("alert").textContent=text;$("alert").hidden=false;clearTimeout(timer);timer=setTimeout(()=>$("alert").hidden=true,5200)}
function status(text,error=false){$("saving").textContent=text;$("saving").classList.toggle("error",error)}
function leave(){
 if(busy)return false;
 liveGroup=null;
 if(textSession)finishText();
 return true;
}
function syncTool(){
 const mark=(b,on)=>{b.classList.toggle("primary",on);b.setAttribute("aria-pressed",String(on))};
 for(const b of document.querySelectorAll("#inserts > button[data-kind]"))mark(b,b.dataset.kind===activeKind);
}
function clearPanel(){discardSource();discardReading();hideTextEditor();panel.hidden=true;selected="";activeKind="";liveGroup=null;currentForm=null;inspector.replaceChildren();syncTool()}
function close(){if(sourceVisit){endSource(true);return}if(reading){endReading(true);return}if(leave()){clearPanel();refresh()}}
function mount(title){
 panel.hidden=false;$("panelTitle").textContent=title;inspector.replaceChildren();inspector.scrollTop=0;
 if(small())$("library").hidden=true;
}
function openDB(){
 return new Promise((resolve,reject)=>{
   const req=indexedDB.open(storageKey,1);
   req.onupgradeneeded=()=>req.result.createObjectStore("state");
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{db=req.result;const load=db.transaction("state").objectStore("state").get("draft");
     load.onsuccess=()=>resolve(load.result);load.onerror=()=>reject(load.error)};
 });
}
async function persist(){
 if(!db||failed){status("Sin guardar · descargá una copia",true);return}
 if(saving){saveQueued=true;return}
 const keep={};for(const h of history)for(const r of h.doc.items){if(r.file)keep[r.file]=files[r.file];for(const a of JSON.parse(r.attachments||"[]"))keep[a.id]=files[a.id];}files=keep;
 saving=true;status("Guardando…");
 const version=++rev,snapshot={...(doc().cdhEdition ? {cdhEdition:doc().cdhEdition} : {}),rev:version,history:history.slice(),cursor,files:{...files}};
 try{
   await new Promise((resolve,reject)=>{
     const tx=db.transaction("state","readwrite"),store=tx.objectStore("state"),read=store.get("draft");
     tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
     read.onsuccess=()=>{
       if((read.result?.rev??0)!==version-1){tx.abort();return}
       store.put(snapshot,"draft");
     };
   });
   if(!saveQueued)status(textPending()?"Editando texto · guardado al terminar":"Guardado en este navegador");
 }catch{
   failed=true;status("Sin guardar · descargá una copia",true);notice("No se pudo guardar. Revisá el espacio o las otras pestañas. Descargá una copia antes de salir.");
 }finally{saving=false;if(saveQueued){saveQueued=false;if(!failed)persist()}}
}
function commit(next,label,id="",options={}){
 D.validate(next,files);
 if(options.live&&JSON.stringify(next)===JSON.stringify(doc()))return false;
 const group=options.group;
 if(options.live&&group&&liveGroup===group&&cursor===history.length-1&&cursor>0)history[cursor]={doc:next,time:Date.now(),label};
 else{
   history=history.slice(0,cursor+1);history.push({doc:next,time:Date.now(),label});
   if(history.length>31)history.shift();
 }
 cursor=history.length-1;
 if(!options.live)clearPanel();
 liveGroup=options.live?group:null;selected=id;refresh();persist();sync?.changed();
 return true;
}
function jump(i){if(i<0||i>=history.length||!leave())return;cursor=i;clearPanel();refresh();persist();sync?.changed()}
// All points on one source have the same overview correction, including
// during a drag. The median keeps the rest of a lane stable as one item moves.
const sourceBaselines=new Map();
function refresh(){
 sourceBaselines.clear();
 const heights=new Map();
 for(const r of items())if(isSourceEvent(r)&&anchor(r)){
   if(!heights.has(r.source))heights.set(r.source,[]);
   heights.get(r.source).push(r.y);
 }
 for(const [key,values] of heights)sourceBaselines.set(key,values.sort((a,b)=>a-b)[Math.floor(values.length/2)]);
 $("undo").disabled=cursor===0&&!textPending();$("redo").disabled=cursor===history.length-1||textPending();
 stage.style.setProperty("--paper",doc().colors.paper);
 library();canvas.schedule();
}
function anchor(r){
 if(r.type==="vinculo")return null;
 const x=D.kind(r)?D.at(r):r.x;
 return D.onAxis(x)?{x,y:r.y}:null;
}
function period(r){return r.start&&r.end&&r.start!==r.end?r.start+" – "+r.end:r.start||r.end||"Sin fecha"}
function library(){
 const q=$("find").value.trim().toLocaleLowerCase(),scope=$("scope").value,matches=CDH.searchTest(q);
 const list=items().filter(r=>(!scope||r.type===scope||scope==="undated"&&D.kind(r)&&!D.at(r))&&
 (!q||matches(r,[r.title,r.recordNumber,r.body,r.reference,r.relation,r.start,r.end,r.notes,r.sender,r.recipient,r.people,r.topics,r.institutions].join(" ").toLocaleLowerCase())));
 const scroll=$("entries").scrollTop;$("count").textContent=items().length;$("entries").replaceChildren();
 if(!list.length)$("entries").append(make("p",items().length?"Sin coincidencias.":"Agregá tu primera ficha o fuente desde la barra del lienzo.","muted"));
 for(const r of list.slice().reverse()){
   const b=button("",()=>activateRecord(r,true));b.dataset.entryId=r.id;b.style.setProperty("--tone",tone(r));b.setAttribute("aria-pressed",String(selected===r.id));
   b.append(make("small",K[r.type]+(D.kind(r)?" · "+period(r):"")+(r.locked?" · Bloqueado":"")),make("span",r.title));
   if(D.kind(r)&&D.at(r)&&!D.onAxis(D.at(r)))b.append(make("small","Fuera de la escala"));
   $("entries").append(b);
 }
 $("entries").scrollTop=scroll;
}
const canvas=new TimelineCanvas(stage,{records:[],maxZoom:L.maxZoom,reference:{sx:D.paper.width,sy:D.paper.height/540},panBounds:{top:L.minY,bottom:L.maxY},onZoom:z=>{
 if(document.activeElement!==$("zoomValue"))$("zoomValue").value=Number((z*100).toFixed(2));
 paint();
}});
for(const [id,key] of [["guideYears","years"],["guideMonths","calendarMonths"],["guideMinisters","ministers"]]){const b=$(id);b.onclick=()=>{const on=b.getAttribute("aria-pressed")!=="true";b.setAttribute("aria-pressed",String(on));canvas.setGrid({[key]:on})};}
const point=r=>{
 const a=anchor(r);if(!a)return null;
 const p=canvas.project(a.x,a.y);
 if(isSourceEvent(r))p.y+=SourceLane.rowOffset(canvas.dimensions(),sourceBaselines.get(r.source));
 // El contorno y el eje biográfico conservan espacio legible al alejarse.
 // El desplazamiento en pantalla es común a la fila, nunca altera la fecha.
 if(CDH.own(r)){
   const d=canvas.dimensions();
   p.y+=Math.max(0,Math.min(90,d.h*.29)-(CDH.frame.y-270)*d.sy);
 }
 return p;
};
const place=(el,x,y)=>Object.assign(el.style,{left:x+"px",top:y+"px"});
const itemScale=r=>D.scaleOf(r,canvas.camera.z);
// Decoded dimensions are a local rendering cache, not a modification of the file.
const imageSizes=new Map();
function readImageSize(data){
 return new Promise((resolve,reject)=>{
   const img=new Image();
   img.onload=()=>img.naturalWidth&&img.naturalHeight?resolve({w:img.naturalWidth,h:img.naturalHeight}):reject(Error("La imagen no tiene dimensiones válidas."));
   img.onerror=()=>reject(Error("No se pudo abrir la imagen original."));
   img.src=data;
 });
}
function imageSize(key,data){
 if(!imageSizes.has(key)){
   imageSizes.set(key,null);
   readImageSize(data).then(size=>{imageSizes.set(key,size);canvas.schedule()},()=>{imageSizes.set(key,{error:true});canvas.schedule()});
 }
 return imageSizes.get(key);
}
function originalAsset(r){
 if(!["medio","fuente"].includes(r.type))return null;
 const data=files[r.file];
 if(data?.startsWith("data:image/"))return {kind:"image",data,size:imageSize(r.file,data)};
 if(data?.startsWith("data:application/pdf;"))return {kind:"pdf",data};
 return null;
}
function extent(r,z=canvas.camera.z){
 const scale=D.scaleOf(r,z),original=originalAsset(r);
 const size=original?.size,baseHeight=size?.w&&size.h?r.w*size.h/size.w:textSession?.item.id===r.id?Math.max(r.h,$("inlineTextBox").offsetHeight):r.h;
 return {w:r.w*scale,h:baseHeight*scale,scale,original};
}
const font=()=>({"Serif":"Georgia,serif","Monoespaciada":"monospace"}[doc().font]||"inherit");
function textAppearance(el,r){
 const m=D.textRenderMetrics(r);
 el.dataset.textFactor=String(m.factor);
 Object.assign(el.style,{
   fontFamily:D.textFonts[r.textFont]||font(),fontSize:m.reference+"px",fontWeight:r.bold?"750":"450",fontStyle:r.italic?"italic":"normal",
   textDecoration:[r.underline?"underline":"",r.strike?"line-through":""].filter(Boolean).join(" ")||"none",textTransform:r.uppercase?"uppercase":"none",
   textAlign:({Centro:"center",Derecha:"right"}[r.align]||"left"),letterSpacing:m.letterSpacing+"px",lineHeight:String(r.lineSpacing??1.25),
   color:tone(r),background:r.highlight?"#ffe8a2":"transparent",
   width:m.widthPercent+"%",transform:"scale("+m.factor+")",transformOrigin:"top left"
 });
}
function measureTextLayout(el){
 const factor=Number(el.dataset.textFactor);
 if(el.tagName==="TEXTAREA"){
   el.style.height="0px";
   const h=Math.max(1,el.scrollHeight);
   el.style.height=h+"px";
   el.parentElement.style.height=h*factor+"px";
 }else el.parentElement.style.height=el.offsetHeight*factor+"px";
}
function textPending(){return !!textSession&&(!textSession.original||JSON.stringify(textSession.item)!==JSON.stringify(textSession.original))}
function hideTextEditor(){
 textSession=null;$("textTools").hidden=true;$("inlineTextBox").hidden=true;$("textSelection").hidden=true;$("inlineTextBox").removeAttribute("data-id");
 $("textTools").querySelector("details").open=false;
}
function syncTextPending(){
 if(!failed&&!saving)status(textPending()?"Editando texto · guardado al terminar":cursor?"Guardado en este navegador":"Sin publicar · guardado local");
 $("undo").disabled=cursor===0&&!textPending();$("redo").disabled=cursor===history.length-1||textPending();
}
function textDefaults(r){
 return {textFont:r.textFont??"Proyecto",size:r.size,scale:r.scale??100,color:tone(r),align:r.align??"Izquierda",lineSpacing:r.lineSpacing??1.25,letterSpacing:r.letterSpacing??0,opacity:r.opacity};
}
function syncTextTools(){
 if(!textSession)return;
 const r=textSession.item,opts=textDefaults(r);
 for(const el of $("textTools").querySelectorAll("[data-text-key]"))el.value=opts[el.dataset.textKey];
 for(const b of $("textTools").querySelectorAll("[data-text-toggle]"))b.setAttribute("aria-pressed",String(!!r[b.dataset.textToggle]));
}
function positionText(reflow=false){
 if(!textSession)return;
 const r=textSession.item,b=$("inlineTextBox"),t=$("inlineText"),p=point(r),s=itemScale(r);
 if(!p)return;
 place(b,p.x,p.y);b.style.width=r.w+"px";b.style.minHeight=r.h+"px";b.style.transform="translate(-50%,-50%) scale("+s+")";
 
 b.style.opacity=r.opacity/100;
 if(reflow){
   // Measure in unscaled element units; camera movement never recreates the editor.
   textAppearance(t,r);
   measureTextLayout(t);
 }
 // Selection and handles stay in screen pixels, independent of the scale of the content.
 const selection=$("textSelection"),w=b.offsetWidth*s,h=b.offsetHeight*s;
 Object.assign(selection.style,{left:(p.x-w/2)+"px",top:(p.y-h/2)+"px",width:w+"px",height:h+"px"});
 selection.hidden=false;
}
function applyText(changes){
 if(!textSession)return;
 Object.assign(textSession.item,changes);positionText(true);syncTextPending();canvas.schedule();
}
function beginText(r,reveal=false){
 clearPanel();
 const original=find(r.id),item=original?{...original}:{...r,title:"Texto"};
 if(!original)Object.assign(item,placeNew(item));
 textSession={original,item};selected=item.id;activeKind="texto";syncTool();
 const t=$("inlineText"),b=$("inlineTextBox");
 $("textTools").hidden=false;b.hidden=false;b.dataset.id=item.id;t.value=item.title;
 syncTextTools();canvas.syncViewport();positionText(true);focusItem(item,reveal);positionText();
 refresh();syncTextPending();t.focus({preventScroll:true});
 if(!original)t.select();else t.setSelectionRange(t.value.length,t.value.length);
}
function finishText(){
 if(!textSession)return null;
 const {original,item}=textSession;
 if(!item.title.trim()){
   if(!original){hideTextEditor();clearPanel();refresh();syncTextPending();return null}
   item.title=original.title;notice("El texto vacío no se guardó. Usá Eliminar si querés quitar la caja.");
 }
 const changed=textPending(),r={...item};
 hideTextEditor();
 if(changed){
   const next=original?items().map(i=>i.id===r.id?r:i):[...items(),r];
   commit({...doc(),items:next},(original?"Editar texto · ":"Crear texto · ")+r.title,r.id);
 }else{clearPanel();selected=r.id;refresh();syncTextPending()}
 return r;
}
function startInlineDrag(e,resize){
 if(!textSession||e.button!==0)return;
 e.preventDefault();e.stopPropagation();canvas.stopAnimation();
 const r=textSession.item,initial={...r},d=canvas.dimensions(),s=itemScale(r),x=e.clientX,y=e.clientY;
 const move=ev=>{
   if(ev.pointerId!==e.pointerId||textSession?.item!==r)return;
   if(resize)applyText({w:clamp(Math.round(initial.w+2*(ev.clientX-x)/s),45,L.maxW),h:clamp(Math.round(initial.h+2*(ev.clientY-y)/s),24,L.maxH)});
   else applyText({x:clamp(initial.x+(ev.clientX-x)/d.sx,1865,1942.99),y:clamp(initial.y+(ev.clientY-y)/d.sy,L.minY,L.maxY)});
 };
 const end=ev=>{
   if(ev.pointerId!==e.pointerId)return;
   document.removeEventListener("pointermove",move,true);document.removeEventListener("pointerup",end,true);document.removeEventListener("pointercancel",end,true);
   if(ev.type==="pointercancel"&&textSession?.item===r)applyText(initial);
 };
 document.addEventListener("pointermove",move,true);document.addEventListener("pointerup",end,true);document.addEventListener("pointercancel",end,true);
}

function imageOf(r){const value=files[r.file]||files[find(r.media)?.file];return value?.startsWith("data:image/")?value:null}
// Resolve collisions only when adding an object. Existing positions never reflow.
function placeNew(r){
 const p=point(r);if(!p||r.type==="marco"||r.placed)return r;
 const d=canvas.dimensions(),axis=canvas.project(0,270).y,{w,h}=extent(r);
 const used=items().filter(i=>i.type!=="marco").map(i=>({p:point(i),...extent(i)})).filter(i=>i.p);
 const free=(x,y)=>Math.abs(y-axis)>h/2+26&&used.every(b=>Math.abs(x-b.p.x)>(w+b.w)/2+10||Math.abs(y-b.p.y)>(h+b.h)/2+10);
 if(free(p.x,p.y)&&p.y>h/2&&p.y<d.h-h/2&&p.x>w/2&&p.x<d.w-w/2)return r;
 const choices=[];
 for(let y=h/2+10;y<=d.h-h/2-5;y+=16){
   for(let x=D.kind(r)?p.x:w/2+10;x<=(D.kind(r)?p.x:d.w-w/2-5);x+=20){
     const q=canvas.unproject(x,y);
     if(free(x,y)&&q.y>=L.minY&&q.y<=L.maxY&&D.onAxis(q.x))choices.push({...q,d:Math.hypot(x-p.x,y-p.y)});
   }
 }
 const best=choices.sort((a,b)=>a.d-b.d)[0];return best?{...r,x:best.x,y:best.y}:r;
}
const envelopeGraphic=r=>CDH.envelope(tone(r));
const archiveFrame=r=>r.type==="marco"&&!!r.archiveCollection;
const archiveLetter=r=>["fuente","correspondencia"].includes(r.type)&&!!r.archiveCollection;
// Keep all source anchors on their date. At small scales, only the visual
// markers are grouped; the underlying source records remain independent.
const archiveGroups=CDH.archiveGroups;
function showArchiveCluster(records){
 if(!leave())return;
 clearPanel();mount("Correspondencia del fondo documental");
 const dated=records.map(anchor).filter(Boolean).sort((a,b)=>a.x-b.x);
 const unique=[...new Set(dated.map(a=>a.x))];
 const gaps=unique.slice(1).map((x,i)=>x-unique[i]);
 const sameDate=unique.length<dated.length;
 inspector.append(make("p",records.length+" piezas en este tramo. "+(sameDate?"Algunas comparten fecha; elegí una para leerla.":"Seleccioná una para abrir su lectura individual."),"muted"));
 for(const record of records){
   const b=button(record.title,()=>activateRecord(find(record.id),true),"archive-list-entry");
   b.title=record.reference||record.title;inspector.append(b);
 }
 if(dated.length){
   canvas.syncViewport();const d=canvas.dimensions(),sx=canvas.engine.metrics(1).sx;
   const span=unique.at(-1)-unique[0];
   const fit=span>0?d.w*.78/(span*sx):Infinity;
   const separation=gaps.length?52/(Math.min(...gaps)*sx):0;
   const z=canvas.engine.clampZoom(Math.max(canvas.camera.z,Math.min(fit,Math.max(.42,canvas.camera.z*(gaps.length?1.55:1),separation))));
   canvas.moveTo({x:(unique[0]+unique.at(-1))/2,y:dated[0].y,z},true,"Correspondencia · "+records.length+" piezas");
 }
 refresh();
}
function paintArchives(root,mapped,dims){
 const all=[...mapped.values()];
 for(const {r,p,w,h} of all.filter(n=>archiveFrame(n.r)&&n.p)){
   const members=all.filter(n=>archiveLetter(n.r)&&n.r.archiveCollection===r.archiveCollection&&n.p);
   const minX=Math.min(p.x-w/2,...members.map(n=>n.p.x-22)),maxX=Math.max(p.x+w/2,...members.map(n=>n.p.x+22));
   const left=Math.max(0,minX),right=Math.min(dims.w,maxX),height=reading?122:clamp(h,92,142);
   if(right<=left||p.y+height/2<0||p.y-height/2>dims.h)continue;
   const band=make("div",null,"archive-band");place(band,left,p.y-height/2);
   Object.assign(band.style,{width:(right-left)+"px",height:height+"px",opacity:r.opacity/100,borderLeftWidth:minX<0?"0":"2px",borderRightWidth:maxX>dims.w?"0":"2px"});
   band.style.setProperty("--tone",tone(r));
   const title=button(r.title,e=>{if(e.detail===0)edit(r)},"archive-band-title");title.dataset.id=r.id;title.title=r.title;
   title.setAttribute("aria-pressed",String(selected===r.id));title.onpointerdown=e=>startDrag(e,r,title);
   band.append(title);root.append(band);
 }
 const rows=new Map();
 for(const n of all){
   if(!archiveLetter(n.r)||!n.p||n.p.x < -32||n.p.x>dims.w+32||n.p.y < -20||n.p.y>dims.h+20)continue;
   const key=n.r.archiveCollection+"|"+n.r.y;
   if(!rows.has(key))rows.set(key,[]);rows.get(key).push(n);
 }
 for(const row of rows.values()){
   const focus=reading&&row.find(n=>n.r.id===reading.id);
   const groups=archiveGroups(focus?row.filter(n=>n!==focus):row);
   if(focus){groups.push([focus]);groups.sort((a,b)=>a[0].p.x-b[0].p.x)}
   for(let k=0;k<groups.length;k++){
     const group=groups[k],first=group[0],x=first.p.x,y=first.p.y,r=first.r;
     const active=group.find(n=>n.r.id===selected);
     const cluster=group.length>1;
     const gap=Math.min(k?x-groups[k-1][0].p.x:Infinity,k+1<groups.length?groups[k+1][0].p.x-x:Infinity);
     const letter=r.type==="correspondencia";
     const readingFocus=!!(focus&&group.length===1&&r.id===focus.r.id);
     const width=readingFocus?clamp(Math.max(first.w,84),84,105):letter?clamp(Math.min(first.w,gap-6),26,100):cluster?Math.max(32,24+String(group.length).length*7):clamp(Math.min(first.w,gap-6),26,100);
     const label=letter?"":cluster?"✉ "+group.length:width>=70?period(r):"▤";
     const showDate=letter&&!cluster&&r.start&&(readingFocus||r.showDate&&width>=74&&gap>=95);
     const b=button(label,e=>{
       if(cluster)showArchiveCluster(group.map(n=>n.r));else if(e.detail===0)activateRecord(r);
     },"archive-marker"+(cluster?" archive-cluster":"")+(group.some(n=>n.r.certainty!=="Documentada")?" uncertain":""));
     place(b,x,y);b.style.width=width+"px";b.style.opacity=r.opacity/100;b.style.setProperty("--tone",tone(r));if(readingFocus)b.style.zIndex="5";
     if(letter){
       const height=Math.round(width*.68);
       b.style.cssText+=";height:"+height+"px;min-height:0;padding:0;border:none;background:transparent;overflow:visible";
       b.append(envelopeGraphic(r));
       if(cluster){
         const count=make("small",String(group.length),"archive-count");
         count.style.cssText="position:absolute;top:calc(100% + 2px);left:50%;transform:translateX(-50%);font-size:12px;line-height:14px;font-weight:700;white-space:nowrap;color:var(--tone);cursor:pointer";
         b.append(count);
       }else if(showDate){
         const label=make("small",period(r));label.style.cssText="position:absolute;top:100%;left:50%;transform:translateX(-50%);font-size:10px;white-space:nowrap;pointer-events:none;color:var(--tone)";b.append(label);
       }
       if(!cluster&&active&&!r.locked){
         for(const [sx,sy] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
           const grip=make("span",null,"resize-grip selection-corner");grip.dataset.sx=sx;grip.dataset.sy=sy;
           grip.style.cssText="position:absolute;left:"+(sx<0?0:100)+"%;top:"+(sy<0?0:100)+"%;width:9px;height:9px;border:1px solid #087f83;border-radius:50%;background:#fff;transform:translate(-50%,-50%);z-index:2;touch-action:none;cursor:"+(sx===sy?"nwse-resize":"nesw-resize");
           grip.title="Arrastrá para cambiar el tamaño";b.append(grip);
         }
       }
     }
     b.dataset.id=(active||first).r.id;
     b.title=cluster?group.length+" piezas · "+group.map(n=>n.r.title).join("\n"):r.title;
     b.setAttribute("aria-label",cluster?group.length+" piezas de correspondencia. Acercar y abrir listado.":K[r.type]+" · "+r.title);
     b.setAttribute("aria-pressed",String(!!active));
     if(cluster)b.onpointerdown=e=>{if(!spacePan)e.stopPropagation()};else b.onpointerdown=e=>startDrag(e,r,b);

     root.append(b);
   }
 }
}
// Screen-only navigation of sourced events. Each item stays a regular suceso.
function isSourceEvent(r){return r.type==="suceso"&&r.sourceLane&&!!r.source}
const sourceReader=$("sourceReader");
let sourceVisit=null;
const sourceBook=()=>{
 const book=make("span",null,"source-book");book.setAttribute("aria-hidden","true");
 book.append(make("i"),make("i"));return book;
};
function discardSource(){
 if(!sourceVisit)return;
 sourceVisit=null;sourceReader.hidden=true;sourceReader.replaceChildren();
 if(canvas.motion?.label==="Acontecimientos de la fuente")canvas.stopAnimation();
}
function endSource(restore){
 if(!sourceVisit)return;
 const before=sourceVisit.before;
 clearPanel();refresh();canvas.syncViewport();
 if(restore)canvas.moveTo(before,true,"Volver al eje");
 stage.focus({preventScroll:true});
}
function orderEvents(records){
 return records.slice().sort((a,b)=>(D.at(a)??Infinity)-(D.at(b)??Infinity)||
   (a.recordNumber||a.id).localeCompare(b.recordNumber||b.id)||a.title.localeCompare(b.title));
}
function sourceList(ordered,title,visit=false){
 mount(title);
 const list=make("div",null,"source-list");
 list.style.setProperty("--tone",sourceTone(ordered[0].source));
 for(const [i,r] of ordered.entries()){
   const b=button("",()=>visit?selectSourceEvent(i):activateRecord(find(r.id),true),"archive-list-entry source-list-entry");
   b.append(make("span",SourceLane.period(r,true),"source-list-date"),make("strong",r.title));
   b.dataset.sourceEntry=r.id;
   list.append(b);
 }
 inspector.append(list);
}
function showSourceEvents(records,title){
 if(!records.length||!leave())return;
 clearPanel();sourceList(orderEvents(records),title);
 inspector.prepend(make("p",records.length+" acontecimientos","source-list-total"));refresh();
}
function sourceStep(name,caption,fn){
 const b=button(caption,fn,"source-step");b.setAttribute("aria-label",name);b.title=name;return b;
}
function showSourceReader(record){
 const {records,index}=sourceVisit;
 const source=find(record.source),color=sourceTone(record.source);
 sourceReader.style.setProperty("--tone",color);
 const head=make("div",null,"source-read-head");
 head.append(make("time",SourceLane.period(record),"source-read-date"));
 if(records.length>1){
   const prev=sourceStep("Acontecimiento anterior","‹",()=>selectSourceEvent(index-1));
   const next=sourceStep("Acontecimiento siguiente","›",()=>selectSourceEvent(index+1));
   prev.disabled=index===0;next.disabled=index===records.length-1;
   head.append(prev,make("span",(index+1)+" de "+records.length,"source-index"),next);
 }
 const closeBtn=sourceStep("Cerrar lectura y volver al eje","×",()=>endSource(true));
 head.append(closeBtn);
 const main=make("div",null,"source-read-body");
 const heading=make("h2",record.title);heading.id="sourceReadTitle";
 main.append(heading);
 if(record.meta)main.append(make("p",record.meta,"source-place"));
 if(record.body)main.append(make("p",record.body,"source-summary"));
 const footer=make("div",null,"source-read-foot");
 const cite=make("div",null,"source-citation"),bibliography=make("div");
 bibliography.append(make("cite",source?.title||"Fuente documental"));
 if(record.page)bibliography.append(make("span",record.page));
 cite.append(sourceBook(),bibliography);
 const actions=make("div",null,"source-read-actions");
 if(/^https?:\/\//i.test(record.url||"")){
   const link=make("a","Ver original ↗");link.href=record.url;link.target="_blank";link.rel="noopener noreferrer";
   link.title="Abrir la página citada en otra pestaña";actions.append(link);
 }
 actions.append(button("Editar ficha",()=>{
   const current=find(record.id);if(!current)return;
   edit(current);canvas.syncViewport();
   const a=anchor(current);if(a)canvas.moveTo({...a,z:Math.max(canvas.camera.z,1/D.scaleOf(current))},true,"Editar acontecimiento");
 },"source-edit"));
 footer.append(cite,actions);
 sourceReader.replaceChildren(head,main,footer);
 sourceReader.hidden=false;sourceReader.style.visibility="hidden";
 sourceReader.scrollTop=0;
}
function selectSourceEvent(index,range=false){
 if(!sourceVisit||!sourceVisit.records[index])return;
 const visit=sourceVisit,record=visit.records[index];
 const a=anchor(record);if(!a)return;
 visit.index=index;visit.unitPage=null;selected=record.id;
 const prior=inspector.querySelector(".source-list-entry[aria-current]");
 if(prior)prior.removeAttribute("aria-current");
 const active=Array.from(inspector.querySelectorAll("[data-source-entry]")).find(b=>b.dataset.sourceEntry===record.id);
 if(active){active.setAttribute("aria-current","true");active.scrollIntoView({block:"nearest",inline:"nearest"})}
 showSourceReader(record);refresh();canvas.syncViewport();
 const points=range?visit.records.map(anchor):[a];
 const frame=more=>SourceLane.destination(canvas.engine,points,sourceReader.offsetHeight,canvas.camera.z,sourceBaselines.get(record.source),more);
 const d=canvas.dimensions(frame(false).z);
 const close=items().some(r=>isSourceEvent(r)&&r.id!==record.id&&r.source===record.source&&r.y===record.y&&
   Math.abs(D.at(r)-a.x)*d.sx<SourceLane.gapFor(d.w));
 const room=close||range&&new Set(points.map(p=>p.x)).size<points.length;
 sourceReader.classList.toggle("source-with-units",room);
 sourceReader.classList.toggle("is-low",d.h<475);
 sourceReader.style.setProperty("--unit-room",SourceLane.unitRoom(d.h)+"px");
 const target=frame(room);
 canvas.moveTo(target,true,"Acontecimientos de la fuente");
 visit.focusPending=true;
}
function openSourceEvents(records,chosen){
 if(!records.length||!leave())return;
 if(records.length===1&&anchor(records[0])){
   const r=records[0],x=D.at(r);
   chosen=r.id;
   records=items().filter(n=>isSourceEvent(n)&&n.source===r.source&&n.y===r.y&&D.at(n)===x);
 }
 const ordered=orderEvents(records),first=ordered[0];
 if(!anchor(first)){edit(first);return}
 const before=sourceVisit?.before||{...canvas.camera};
 clearPanel();
 const multiple=ordered.length>1;
 sourceVisit={records:ordered,index:0,before};
 if(multiple&&!small())sourceList(ordered,ordered.length+" acontecimientos",true);
 if(small())$("library").hidden=true;
 selectSourceEvent(Math.max(0,ordered.findIndex(r=>r.id===chosen)),multiple&&!chosen);
}
function positionSourceReader(){
 if(!sourceVisit)return;
 const p=point(sourceVisit.records[sourceVisit.index]),d=canvas.dimensions();
 if(!p||canvas.isMoving()||p.x<0||p.x>d.w||p.y<0||p.y>d.h){sourceReader.style.visibility="hidden";return}
 const w=sourceReader.offsetWidth,h=sourceReader.offsetHeight;
 const x=clamp(p.x-w/2,12,Math.max(12,d.w-w-12));
 place(sourceReader,x,clamp(p.y-h-31,8,Math.max(8,d.h-h-8)));
 sourceReader.style.setProperty("--pin",clamp(p.x-x,16,w-16)+"px");
 sourceReader.style.visibility="visible";
 if(sourceVisit.focusPending){sourceVisit.focusPending=false;sourceReader.focus({preventScroll:true})}
}
function drawSourceTitle(root,record,source,y,firstX,dims,accent){
 const title=source?.title||"Acontecimientos de la fuente";
 const label=button("",()=>showSourceEvents(items().filter(i=>isSourceEvent(i)&&i.source===record.source),title),"source-lane-label");
 const {name,work}=SourceLane.caption(title),caption=make("span",null,"source-caption");
 caption.append(make("strong",name));if(work)caption.append(make("em",work));
 label.append(sourceBook(),caption);label.style.setProperty("--tone",accent);
 label.title=title;label.setAttribute("aria-label",title);
 label.onpointerdown=e=>{if(!spacePan)e.stopPropagation()};
 const inline=firstX>=298;
 // At overview the empty left margin holds the book title. In a close-up
 // leave the axis free, including any tall, user-sized cards.
 let top=y;
 if(!inline){
   label.classList.add("source-label-raised");
   top=y+77;
   if(top>dims.h-30||canvas.camera.z>.25)top=y>120?35:dims.h-38;
 }
 if(!sourceVisit){
   place(label,12,top);root.append(label);
 }
 return !sourceVisit&&inline?258:0;
}
// The calendar position is the joint above the row. Each button below
// belongs to a real record, even if its only known date is an end year.
function drawSourceUnits(root,members,layout,x,y,accent){
 const records=orderEvents(members.map(n=>n.r));
 const {left,width,step,slots,gutter,compact}=layout;
 const row=make("div",null,"source-units"+(compact?" is-short":""));
 row.setAttribute("role","group");row.setAttribute("aria-label","Acontecimientos · "+SourceLane.span(records));
 place(row,left,y);row.style.width=width+"px";
 row.style.setProperty("--tone",accent);
 row.style.setProperty("--joint",x-left+"px");
 row.style.setProperty("--step",step+"px");
 row.style.setProperty("--inset",gutter+step/2+"px");
 const rail=make("div",null,"source-unit-rail");
 const active=records.findIndex(r=>r.id===selected);
 for(const record of records){
   const b=button("",()=>{
     const i=sourceVisit?.records.findIndex(r=>r.id===record.id)??-1;
     if(i>=0)selectSourceEvent(i);else openSourceEvents(records,record.id);
   },"source-unit");
   b.dataset.id=record.id;b.style.setProperty("--tone",tone(record));b.style.opacity=record.opacity/100;
   const label=SourceLane.period(record)+" · "+record.title;
   b.title=label;b.setAttribute("aria-label","Acontecimiento · "+label);
   b.setAttribute("aria-pressed",String(record.id===selected));
   b.append(make("time",SourceLane.unitDate(record)),make("strong",record.title));
   b.oncontextmenu=e=>{e.preventDefault();edit(record,true)};
   rail.append(b);
 }
 const joint=button("",()=>openSourceEvents(records,active>=0?records[active].id:undefined),"source-joint");
 joint.title="Ver "+records.length+" acontecimientos · "+SourceLane.span(records);
 joint.setAttribute("aria-label",joint.title);
 row.append(joint,make("span",null,"source-branch"));
 if(gutter){
   row.classList.add("is-scrollable");
   // The canvas can be redrawn while reading. Store a page of records
   // in this visit, never the browser scroll position or a document field.
   const visit=sourceVisit;
   const buttons=Array.from(rail.children);
   const prev=sourceStep("Mostrar tarjetas anteriores","‹",()=>show(offset-slots));
   const next=sourceStep("Mostrar más tarjetas","›",()=>show(offset+slots));
   let offset;
   function show(requested){
     offset=SourceLane.firstUnit(records.length,slots,active,requested);
     buttons.forEach((b,j)=>{b.hidden=j<offset||j>=offset+slots});
     prev.disabled=offset===0;next.disabled=offset+slots>=records.length;
     if(visit&&!canvas.isMoving())visit.unitPage=offset;
   }
   show(visit?.unitPage);
   row.append(prev,rail,next);
   let touchX,wheelTime=-Infinity;
   row.ontouchstart=e=>{touchX=e.touches.length===1?e.touches[0].clientX:null};
   row.ontouchend=e=>{
     if(touchX==null||!e.changedTouches.length)return;
     const dx=touchX-e.changedTouches[0].clientX;
     if(Math.abs(dx)>38)show(offset+Math.sign(dx)*slots);
     touchX=null;
   };
   row.onwheel=e=>{
     if(e.ctrlKey)return;
     e.stopPropagation();e.preventDefault();
     if(e.timeStamp-wheelTime<200)return;
     const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
     if(delta){show(offset+Math.sign(delta));wheelTime=e.timeStamp}
   };
 }else row.append(rail);
 row.onpointerdown=e=>{if(!spacePan)e.stopPropagation()};
 root.append(row);
}
function paintSourceLanes(root,mapped,dims){
 const rows=new Map(),marked=new Set();
 for(const n of mapped.values()){
   if(!isSourceEvent(n.r)||!n.p)continue;
   const key=n.r.source+"|"+n.r.y;
   if(!rows.has(key))rows.set(key,[]);rows.get(key).push(n);
 }
 for(const row of rows.values()){
   const r=row[0].r,y=row[0].p.y,source=find(r.source);
   if(y < -68||y>dims.h+68){for(const n of row)marked.add(n.r.id);continue}
   const accent=sourceTone(r.source);
   const groups=SourceLane.groups(row,dims.w,selected);
   const focused=sourceVisit&&groups.find(g=>g.members.length>1&&g.members.some(n=>n.r.id===selected));
   const start=sourceBaselines.get(r.source)===r.y?drawSourceTitle(root,r,source,y,groups[0].x,dims,accent):0;
   const line=make("div",null,"source-lane-line");place(line,start,y);
   line.style.setProperty("--tone",accent);root.append(line);
   for(let i=0;i<groups.length;i++){
     const {members:group,x}=groups[i],first=group[0],cluster=group.length>1;
     const active=group.find(n=>n.r.id===selected),record=(active||first).r;
     const gap=Math.min(i?x-groups[i-1].x:Infinity,i+1<groups.length?groups[i+1].x-x:Infinity);
     // Keep the native handles and size when editing. Outside the reader
     // well spaced, readable cards replace compact pins at larger zooms.
     const editing=active&&currentForm&&!sourceVisit;
     if(editing&&active.w>=96&&active.w<dims.w*.86&&active.h<dims.h*.8){
       for(const n of group)if(n!==active)marked.add(n.r.id);
       continue;
     }
     if(!sourceVisit&&!cluster&&first.w>=146&&first.h>=70&&first.w<gap-18&&first.w<Math.min(305,dims.w*.72))continue;
     group.forEach(n=>marked.add(n.r.id));
     if(x < -50||x>dims.w+50)continue;
     if(cluster&&!editing&&(!focused||focused===groups[i])){
       const layout=SourceLane.units(groups,i,dims,y,!!(sourceVisit&&active));
       if(layout){drawSourceUnits(root,group,layout,x,y,accent);continue}
     }
     const records=group.map(n=>n.r);
     const b=button("",e=>{
       if(cluster)openSourceEvents(records);
       else if(e.detail===0)activateRecord(record,true);
     },"source-event-marker"+(cluster?" source-event-cluster":""));
     place(b,x,y);b.style.setProperty("--tone",cluster?accent:tone(record));b.style.opacity=record.opacity/100;
     const dot=make("span",cluster?String(group.length):"","source-pin");
     const space=Math.min(gap-6,144,Math.max(0,2*Math.min(x,dims.w-x)-6));
     const stamp=SourceLane.compactPeriod(records,space);
     b.append(dot);
     if(!focused&&space>=stamp.length*5.9+3)b.append(make("span",stamp,"source-pin-date"));
     const name=cluster?group.length+" acontecimientos · "+SourceLane.span(records):record.title;
     b.dataset.id=record.id;
     b.title=cluster?name+" · Ver el tramo":SourceLane.period(record)+" · "+record.title;
     b.setAttribute("aria-label",cluster?name+" · "+(source?.title||"Fuente"):K.suceso+" · "+record.title);
     b.setAttribute("aria-pressed",String(!!active));
     if(cluster)b.onpointerdown=e=>{if(!spacePan)e.stopPropagation()};else b.onpointerdown=e=>startDrag(e,record,b);
     b.oncontextmenu=e=>{e.preventDefault();if(cluster)showSourceEvents(records,source?.title||"Acontecimientos");else edit(record,true)};
     root.append(b);
   }
 }
 return marked;
}
function paint(){
 if(!ready)return;
 const focused=document.activeElement?.dataset?.id;
 const layer=$("objects"),dims=canvas.dimensions(),f=document.createDocumentFragment(),textLayouts=[],nodes=items().map(r=>textSession?.item.id===r.id?textSession.item:drag?.id===r.id?{...r,...drag.change}:drag?.archive&&drag.group.includes(r.id)&&Number.isFinite(drag.change.y)?{...r,y:clamp(r.y+drag.change.y-drag.originY,L.minY,L.maxY)}:r);
 if(textSession&&!textSession.original)nodes.push(textSession.item);
 const mapped=new Map(nodes.filter(r=>r.type!=="vinculo").map(r=>[r.id,{r,p:point(r),...extent(r)}]));
 const centerY=canvas.project(0,270).y;
 for(const r of nodes.filter(r=>r.type==="vinculo")){
   const u=mapped.get(r.from),v=mapped.get(r.to),x=D.at(r);
   if(x!=null&&!D.onAxis(x))continue;
   const ego={x:x!=null?canvas.project(x,270).x:(u?.p||v?.p)?.x,y:centerY};
   const a=r.from==="ego"?ego:u?.p,b=r.to==="ego"?ego:v?.p;
   if(!a||!b||!Number.isFinite(a.x)||!Number.isFinite(b.x))continue;
   const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),ux=dx/(len||1),uy=dy/(len||1);
   const inset=n=>n?Math.min(n.w/2/Math.abs(ux||.0001),n.h/2/Math.abs(uy||.0001),len*.36):0;
   const start=inset(u),end=inset(v);
   const line=button("",()=>edit(r),"edge"+(r.arrow?" arrow":""));
   place(line,a.x+ux*start,a.y+uy*start);line.style.width=Math.max(1,len-start-end)+"px";
   const s=itemScale(r);
   line.dataset.id=r.id;line.style.setProperty("--thick",r.stroke*s+"px");line.style.setProperty("--tone",tone(r));line.style.setProperty("--edge-scale",s);
   line.style.transform="rotate("+Math.atan2(dy,dx)+"rad)";line.setAttribute("aria-label",r.title);line.setAttribute("aria-pressed",String(selected===r.id));
   if(r.certainty!=="Documentada")line.style.background="repeating-linear-gradient(to right,var(--tone) 0 "+6*s+"px,transparent "+6*s+"px "+10*s+"px)";
   f.append(line);
   const label=button(r.title,()=>edit(r),"connector-label");place(label,(a.x+b.x)/2,(a.y+b.y)/2);
   label.dataset.id=r.id;label.setAttribute("aria-pressed",String(selected===r.id));
   label.style.setProperty("--tone",tone(r));label.style.transform="translate(-50%,-50%) scale("+s+")";f.append(label);
 }
 paintArchives(f,mapped,dims);
 const sourceMarked=paintSourceLanes(f,mapped,dims);
 for(const {r,p,w,h,scale,original} of mapped.values()){
   if(textSession?.item.id===r.id||archiveFrame(r)||archiveLetter(r)||sourceMarked.has(r.id))continue;
   // Text may grow beyond its stored minimum height, so don't cull it vertically on that basis.
   if(!p||(w<.75&&h<.75&&selected!==r.id)||p.x < -w/2||p.x>dims.w+w/2||(r.type!=="texto"&&(!original||(original.kind==="image"&&original.size?.w))&&(p.y < -h/2||p.y>dims.h+h/2)))continue;
   const b=button("",e=>{if(e.detail===0)activateRecord(r)},"item "+r.type+(r.locked?" locked":"")+(isSourceEvent(r)?" source-lane-card":""));
   place(b,p.x,p.y);b.dataset.id=r.id;b.title=r.title;b.setAttribute("aria-label",K[r.type]+" · "+r.title);b.setAttribute("aria-pressed",String(selected===r.id));
   b.style.setProperty("--tone",tone(r));
   Object.assign(b.style,{width:r.w+"px",height:r.h+"px",opacity:r.opacity/100,fontSize:r.size+"px",fontFamily:font(),color:tone(r),textAlign:({Centro:"center",Derecha:"right"}[r.align]||"left")});
   // Keep layout in the element's own units. Transform the entire object so images,
   // text, borders and wrapping all scale together with the same camera.
   b.style.transform="translate(-50%,-50%) scale("+scale+")"+(r.type==="suceso"?" scale(var(--event-grow,1))":"");
   b.style.setProperty("--inverse-scale",1/scale);
   if(original){
     b.classList.add("original-file",original.kind==="image"?"original-image":"original-pdf");
     b.style.height="auto";b.style.minHeight="0";
   }else if(r.type==="texto"){b.style.height="auto";b.style.minHeight=r.h+"px"}
   if(D.kind(r)&&r.start&&r.end&&r.start!==r.end){
     const end=canvas.project(D.date(r.end).x,r.y);
     const bar=make("span",null,"duration");place(bar,p.x,p.y+h/2+4*scale);
     bar.style.width=Math.max(2*scale,end.x-p.x)+"px";bar.style.height=4*scale+"px";bar.style.background=tone(r);f.append(bar);
   }
   if(r.type==="forma"){b.classList.add("parametric-shape");b.append(shapeGraphic(r.shape,r.w,r.h,tone(r),r.stroke,undefined,r.shapeUnit??1));}
   if(r.type==="marco"){
     b.style.borderWidth=r.stroke+"px";b.style.borderRadius=r.shape==="Elipse"?"50%":r.shape==="Redondeada"?"22px":"3px";
     if(r.type==="forma")b.style.backgroundColor=tone(r)+"19";
   }
   if(D.kind(r)&&!original&&r.type!=="correspondencia")b.append(make("small",isSourceEvent(r)?SourceLane.period(r,true):K[r.type]+" · "+period(r)));
   if(false&&r.type==="forma"&&["Línea","Flecha"].includes(r.shape)){
     b.classList.add("free-line");if(r.shape==="Flecha")b.classList.add("arrowhead");
     b.style.setProperty("--thick",r.stroke+"px");b.style.background="transparent";b.style.border="none";
   }
   const img=imageOf(r);
   if(original?.kind==="image"&&!original.size?.error){
     const i=make("img");i.alt=r.title;i.src=original.data;i.draggable=false;
     if(original.size?.w){i.width=original.size.w;i.height=original.size.h}
     // The original image is the entire element: no border, cover crop, tint, or mask.
     b.append(i);
   }else if(r.type==="correspondencia"){
     b.style.background="transparent";b.style.border="none";b.style.padding="0";b.style.overflow="visible";
     b.append(envelopeGraphic(r));
     if(r.showDate&&r.start){const label=make("small",period(r));label.style.cssText="position:absolute;top:100%;left:0;width:100%;text-align:center";b.append(label)}
   }else if(original){
     // Multi-page PDFs remain the original file, opened in the document viewer.
     b.append(make("small",original.kind==="pdf"?"PDF · Ver original":"Imagen no disponible"),make("strong",r.title));
   }else{
     if(img){const i=make("img");i.src=img;i.alt="";i.style.cssText="width:34px;height:34px;object-fit:contain;border-radius:0;align-self:flex-end;position:absolute;right:6px;top:6px";b.style.paddingRight="46px";b.append(i)}
     const t=make("strong",r.title);if(r.type==="texto"){
       const layout=make("div",null,"text-layout");
       textAppearance(t,r);layout.append(t);b.append(layout);textLayouts.push(t);
     }else if(r.type!=="forma"||(!["Línea","Flecha","Flecha doble","Línea punteada"].includes(r.shape)&&r.title!==r.shape))b.append(t);
     if(r.type==="nota"&&r.body)b.append(make("span",r.body));
     if(D.kind(r)&&!isSourceEvent(r))b.append(make("small",r.relation||r.meta||r.certainty));
   }
   if(!r.locked&&selected===r.id){
     if(original||r.type==="forma"||r.type==="correspondencia"){
       for(const [sx,sy] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
         const grip=make("span",null,"resize-grip selection-corner");grip.dataset.sx=sx;grip.dataset.sy=sy;
         grip.style.setProperty("--corner-x",sx<0?"0%":"100%");grip.style.setProperty("--corner-y",sy<0?"0%":"100%");
         
         grip.style.cursor=sx===sy?"nwse-resize":"nesw-resize";grip.title="Arrastrá para cambiar el tamaño";b.append(grip);
       }
     }else{const grip=make("span","◢","resize-grip");grip.title="Arrastrá para cambiar el tamaño";b.append(grip);}
   }
   b.onpointerdown=e=>startDrag(e,r,b);b.oncontextmenu=e=>{e.preventDefault();edit(r)};
   f.append(b);
 }
 layer.replaceChildren(f);
 // Read the untransformed text heights together; reserve exactly the scaled
 // height in each box so multiline wrapping matches the live editor.
 const heights=textLayouts.map(t=>t.offsetHeight*Number(t.dataset.textFactor));
 textLayouts.forEach((t,i)=>{t.parentElement.style.height=heights[i]+"px"});
 positionText();positionReader();positionSourceReader();
 // The inactive text selection also uses screen-space geometry.
 const staticBox=$("staticTextSelection"),active=selected&&!textSession?layer.querySelector('.item.texto[data-id="'+selected+'"]'):null;
 staticBox.hidden=!active;
 if(active){
   const b=active.getBoundingClientRect(),a=stage.getBoundingClientRect();
   Object.assign(staticBox.style,{left:(b.left-a.left)+"px",top:(b.top-a.top)+"px",width:b.width+"px",height:b.height+"px"});
 }
 if(focused&&!drag&&!sourceVisit&&focused!==textSession?.item.id)(layer.querySelector('[data-id="'+focused+'"]')??stage).focus({preventScroll:true});
}
function startDrag(e,r,b){
 if(e.button!==0||drag||spacePan)return;
 e.stopPropagation();canvas.stopAnimation();if(!leave())return;
 const x=e.clientX,y=e.clientY,d=canvas.dimensions(),resize=e.target.classList.contains("resize-grip");
 const center=point(r),{w,h,scale,original}=extent(r);
 const isArchive=archiveFrame(r);
 const group=r.type==="marco"&&r.group&&!resize?items().filter(i=>{
   if(i.id===r.id||i.locked)return false;
   if(isArchive)return archiveLetter(i)&&i.archiveCollection===r.archiveCollection;
   if(D.kind(i))return false;
   const a=point(i);return a&&Math.abs(a.x-center.x)<=w/2&&Math.abs(a.y-center.y)<=h/2;
 }).map(i=>i.id):[];
 let moved=false;
 drag={id:r.id,change:{},group,archive:isArchive,originY:r.y};
 function move(ev){
   if(ev.pointerId!==e.pointerId||r.locked)return;
   if(!moved&&Math.hypot(ev.clientX-x,ev.clientY-y)<5)return;
   if(!moved){discardReading();discardSource()}moved=true;
   if(resize){
     if(r.type==="correspondencia"){
       const ratio=.68,dx=(ev.clientX-x)/scale*Number(e.target.dataset.sx||1),dy=(ev.clientY-y)/scale*Number(e.target.dataset.sy||1);
       const width=clamp(Math.round(r.w+2*(dx+ratio*dy)/(1+ratio*ratio)),45,Math.min(L.maxW,Math.floor(L.maxH/ratio)));
       drag.change={w:width,h:Math.round(width*ratio)};
     }else if(original?.kind==="image"){
       // Project the corner drag onto the original aspect ratio. Only width is stored.
       const ratio=h/w,dx=(ev.clientX-x)/scale*Number(e.target.dataset.sx||1),dy=(ev.clientY-y)/scale*Number(e.target.dataset.sy||1);
       drag.change={w:clamp(Math.round(r.w+2*(dx+ratio*dy)/(1+ratio*ratio)),45,L.maxW)};
     }else if(original?.kind==="pdf"){
       drag.change={w:clamp(Math.round(r.w+2*(ev.clientX-x)/scale*Number(e.target.dataset.sx||1)),45,L.maxW)};
     }else drag.change={w:clamp(Math.round(r.w+2*(ev.clientX-x)/scale*Number(e.target.dataset.sx||1)),45,L.maxW),h:clamp(Math.round(r.h+2*(ev.clientY-y)/scale*Number(e.target.dataset.sy||1)),24,L.maxH)};
     paint();return;
   }
   drag.change={y:clamp(r.y+(ev.clientY-y)/d.sy,L.minY,L.maxY)};
   if((!D.kind(r)||(r.type==="correspondencia"&&!r.start&&!r.end))&&!isArchive)drag.change.x=clamp(r.x+(ev.clientX-x)/d.sx,1865,1942.99);
   paint();
 }
 function finish(ev){
   if(ev.pointerId!==e.pointerId)return;
   document.removeEventListener("pointermove",move,true);document.removeEventListener("pointerup",finish,true);document.removeEventListener("pointercancel",finish,true);
   const change=drag.change;drag=null;
   if(ev.type==="pointercancel"){paint();return}
   if(moved){
     const list=items().map(i=>i.id===r.id?{...i,...change}:group.includes(i.id)?{...i,x:isArchive?i.x:clamp(i.x+change.x-r.x,1865,1942.99),y:clamp(i.y+change.y-r.y,L.minY,L.maxY)}:i);
     commit({...doc(),items:list},(resize?"Redimensionar · ":"Mover · ")+r.title,r.id);
     if(!small()&&r.type!=="texto")edit(find(r.id));else stage.focus({preventScroll:true});
   }
   else{if(r.type==="texto"&&!r.locked){const again=selected===r.id; if(again){edit(r)}else{clearPanel();selected=r.id;refresh();stage.focus({preventScroll:true})}}else{if(resize)edit(r);else activateRecord(r);if(!sourceVisit)stage.focus({preventScroll:true})}}
 }
 document.addEventListener("pointermove",move,true);document.addEventListener("pointerup",finish,true);document.addEventListener("pointercancel",finish,true);
}
function input(r,key,label,type="text",values=[],attrs={}){
 const row=make("label",label,type==="checkbox"?"check":"");
 const el=make(type==="textarea"?"textarea":type==="select"?"select":"input");
 if(el.tagName==="INPUT")el.type=type;
 el.name=key;
 el.dataset.field=key;
 el.setAttribute("autocomplete","off");
 if(el.tagName==="INPUT"&&type==="text"){el.setAttribute("autocapitalize","off");el.setAttribute("spellcheck","false");}
 for(const option of values){
   const [v,t]=Array.isArray(option)?option:[option,option];
   el.add(new Option(t,v));
 }
 if(type==="checkbox")el.checked=!!r[key];else if(r[key]!=null)el.value=r[key];
 Object.assign(el,attrs);
 row.append(el);return row;
}
function letterDate(r,form){
 const box=make("div"), heading=make("div","Fecha de emisión de la carta");
 const row=make("div");row.style.cssText="display:grid;grid-template-columns:0.8fr 1.4fr 1fr;gap:6px";
 const [yy="",mm="",dd=""]=(r.start||"").split("-");
 const select=(label,options,value)=>{const wrap=make("label",label),el=make("select");el.setAttribute("autocomplete","off");for(const [v,t] of options)el.add(new Option(t,v));el.value=value;wrap.append(el);row.append(wrap);return el};
 const pad=n=>String(n).padStart(2,"0");
 const day=select("Día",[["","—"]],"");
 const month=select("Mes",[["","—"],...["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"].map((m,i)=>[pad(i+1),m])],mm);
 const years=Array.from({length:76},(_,i)=>String(1865+i));if(yy&&!years.includes(yy))years.push(yy);
 const year=select("Año",[["","—"],...years.map(y=>[y,y])],yy);
 function sync(wanted){const max=year.value&&month.value?new Date(Date.UTC(+year.value,+month.value,0)).getUTCDate():31;day.replaceChildren(new Option("—",""));for(let i=1;i<=max;i++)day.add(new Option(String(i),pad(i)));day.value=+wanted<=max?wanted:"";month.disabled=!year.value||r.locked;day.disabled=!year.value||!month.value||r.locked;year.disabled=!!r.locked;}
 sync(dd);
 function change(e){e.stopPropagation();if(!year.value){month.value="";day.value=""}if(!month.value)day.value="";sync(day.value);const value=[year.value,month.value,day.value].filter(Boolean).join("-");const precision=form.querySelector('[name="datePrecision"]');const datePrecision=!value?"Sin determinar":precision?.value==="Aproximada"?"Aproximada":day.value?"Exacta":month.value?"Mes":"Año";if(form.applyPatch({start:value,datePrecision},e.target)&&precision)precision.value=datePrecision;}
 for(const el of [day,month,year]){el.addEventListener("input",e=>e.stopPropagation());el.addEventListener("change",change)}
 box.append(heading,row);return box;
}
function pair(...fields){const p=make("div",null,"pair");p.append(...fields);return p}
function section(title,...fields){
 const det=make("details"),box=make("div");box.append(...fields);det.append(make("summary",title),box);return det;
}
function fieldValue(field){
 return field.type==="checkbox"?field.checked:field.type==="number"||field.type==="range"?Number(field.value):field.value.trim();
}
function formFor(title,save){
 mount(title);
 const form=make("form");form.setAttribute("autocomplete","off");currentForm=form;inspector.append(form);
 const errors=new Map();
 function error(field,message){
   if(!field)return;
   errors.get(field)?.remove();errors.delete(field);
   if(message){
     const help=make("small",message,"live-field-error");help.setAttribute("role","status");
     field.setAttribute("aria-invalid","true");field.parentElement.append(help);errors.set(field,help);
   }else field.removeAttribute("aria-invalid");
 }
 form.applyPatch=(patch,field)=>{
   if(currentForm!==form)return false;
   try{save(patch,field);error(field,"");return true}
   catch(err){error(field,err.message);if(!field)notice(err.message);return false}
 };
 function apply(field){
   if(!field?.name||field.disabled||field.type==="file")return;
   if((field.type==="number"&&field.value==="")||!field.validity.valid){
     error(field,field.validationMessage||"Ingresá un valor válido.");return;
   }
   form.applyPatch({[field.dataset.field||field.name]:fieldValue(field)},field);
 }
 form.oninput=e=>{if(!e.isComposing)apply(e.target)};
 form.onchange=e=>{apply(e.target);liveGroup=null};
 form.addEventListener("compositionend",e=>apply(e.target));
 form.addEventListener("focusout",()=>{liveGroup=null});
 form.onsubmit=e=>{e.preventDefault();apply(document.activeElement)};
 return form;
}
function samplePlacement(type,where){
 const d=canvas.dimensions(),offset=[-.22,.22,-.34,.34,-.13,.13][items().length%6];
 const p=where||canvas.unproject(d.w*(.46+.09*(items().length%3)),d.h*(.5+offset));
 return D.create(type,p.x,p.y,canvas.camera.z);
}
const initialNames={persona:"Nueva persona",institucion:"Nueva institución",suceso:"Nuevo acontecimiento",fuente:"Nueva fuente",vinculo:"Nuevo vínculo",marco:"Nuevo marco",medio:"Nuevo recurso",forma:"Rectángulo",nota:"Nueva nota",correspondencia:"Nueva carta"};
function newItem(type,where,preset){
 if(!ready||!leave())return;
 if(type==="vinculo"&&!items().some(i=>i.type!=="vinculo")){notice("Creá primero una ficha u objeto para vincularlo con Pizzurno.");return}
 // Open the inspector before measuring; an overview zoom can change when
 // the visible canvas shrinks. The resize is synchronous for this measurement.
 if(type==="forma"){canvas.stopAnimation();mount(K.forma);canvas.syncViewport()}
 const r=samplePlacement(type,where);
 if(where)r.placed=true;
 if(type==="texto"){edit(r);return}
 r.title=initialNames[type]||K[type];
 if(type==="correspondencia"){const z=canvas.camera.z;const scale=D.fitScale(z),unit=1/D.scaleOf({scale},z);Object.assign(r,{scale,w:clamp(Math.round(100*unit),45,L.maxW),h:clamp(Math.round(68*unit),24,L.maxH),showDate:true});}
 if(type==="forma"){r.shape=preset||r.shape;r.title=r.shape;r.align="Centro";Object.assign(r,D.shapeCreationMetrics(r.shape,canvas.camera.z))}
 if(type==="vinculo")r.to=items().find(i=>i.id===selected&&anchor(i))?.id||items().find(i=>anchor(i))?.id||items().find(i=>i.type!=="vinculo").id;
 const item=placeNew(r);
 commit({...doc(),items:[...items(),item]},"Crear · "+item.title,item.id);
 edit(item,false,false,true);
}
function update(r,label){
 const next=items().map(x=>x.id===r.id?r:x);
 commit({...doc(),items:next},label+" · "+r.title,r.id);edit(r);
}
function confirmRemoval(r,action){
 const dialog=$("deleteDialog"),preview=$("deletePreview");
 const title=(r.title||"Texto nuevo").trim().replace(/\s+/g," ");
 preview.textContent=title.length>160?title.slice(0,157)+"…":title;
 $("deleteKind").textContent="¿Querés eliminar este elemento ("+K[r.type]+") del lienzo?";
 dialog.returnValue="cancel";
 dialog.onclose=()=>{if(dialog.returnValue==="delete")action();stage.focus({preventScroll:true})};
 dialog.showModal();
 $("deleteCancel").focus();
}
function remove(r){
 if(!r||!leave())return;
 if(r.locked){notice("Desbloqueá el elemento antes de eliminarlo.");return}
 const refs=items().filter(x=>x.media===r.id||x.source===r.id||x.type==="vinculo"&&(x.from===r.id||x.to===r.id));
 if(refs.length){notice("Antes de eliminar, revisá las referencias en "+refs.map(x=>x.title).join(", "));return}
 commit({...doc(),items:items().filter(x=>x.id!==r.id)},"Eliminar · "+r.title);
 stage.focus({preventScroll:true});
}
function duplicate(r){
 if(!leave())return;
 const offset=90/canvas.dimensions().sy;
 const copy={...r,id:D.uid(),title:r.title+" (copia)",locked:false,y:clamp(r.y+offset>L.maxY?r.y-offset:r.y+offset,L.minY,L.maxY)};
 commit({...doc(),items:[...items(),copy]},"Duplicar · "+r.title,copy.id);edit(copy);
}
function changeLayer(r,up){
 if(!leave())return;
 const list=items().filter(x=>x.id!==r.id);
 if(up)list.push(r);else list.unshift(r);
 commit({...doc(),items:list},(up?"Traer al frente · ":"Enviar al fondo · ")+r.title,r.id);edit(r);
}
function readFile(file){
 if(!["image/png","image/jpeg","image/webp","application/pdf"].includes(file.type))throw Error("Elegí una imagen PNG, JPG, WebP o un PDF.");
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onerror=()=>reject(Error("No se pudo leer el archivo."));
  reader.onload=()=>resolve(reader.result);reader.readAsDataURL(file);
 });
}
let viewURL;
function view(r,data){
 if(!data)return;
 $("viewerTitle").textContent=r.title||"Original";
 const body=$("viewContent");body.replaceChildren();
 const blobType=data.slice(5,data.indexOf(";")),binary=atob(data.split(",")[1]);
 const blob=new Blob([Uint8Array.from(binary,c=>c.charCodeAt(0))],{type:blobType});
 viewURL=URL.createObjectURL(blob);
 const download=make("a","Descargar original");download.href=viewURL;download.download=r.filename||"Documento";body.append(download);
 if(data.startsWith("data:image/")){
   const img=make("img");img.src=viewURL;img.alt=r.title;img.title="Clic para ampliar o ajustar";img.onclick=()=>img.classList.toggle("full");body.append(img);
 }else{
   const pdf=make("iframe");pdf.title="Documento PDF";pdf.src=viewURL+"#page="+(parseInt(r.page,10)||1);body.append(pdf);
 }
 $("viewer").showModal();
}
$("viewer").onclose=()=>{$("viewContent").replaceChildren();URL.revokeObjectURL(viewURL)};
$("dismiss").onclick=()=>$("viewer").close();
function syncFileControls(form,r){
 const data=files[r.file],hasImage=!!data?.startsWith("data:image/"),hasFile=hasImage||!!data?.startsWith("data:application/pdf;");
 for(const el of form.querySelectorAll("[data-rect-field]"))el.hidden=hasFile;
 for(const el of form.querySelectorAll("[data-image-field]"))el.hidden=hasImage;
 for(const el of form.querySelectorAll("[data-original-proportion]"))el.hidden=!hasImage;
}
function fileFields(form,r){
 const box=make("div",null,"actions"),file=make("input");file.type="file";file.accept=".png,.jpg,.jpeg,.webp,.pdf";file.setAttribute("aria-label","Adjuntar imagen o PDF");
 const show=()=>{
   const current=find(r.id);if(!current)return;
   box.replaceChildren();const resource=files[current.file];
   if(resource){
     box.append(make("small",current.filename||"Archivo asociado"),button("Ver original",()=>view(find(r.id),resource)));
     if(!current.locked)box.append(button("Quitar archivo",()=>{if(form.applyPatch({file:"",filename:""},file)){file.value="";show()}}));
   }
   syncFileControls(form,current);
 };
 const label=make("label","Imagen o PDF local");label.append(file);form.append(label,box);
 file.onchange=async()=>{
   const picked=file.files[0];if(!picked||busy)return;
   busy=true;
   let key;
   try{
     const data=await readFile(picked),size=data.startsWith("data:image/")?await readImageSize(data):null;
     if(currentForm!==form)return;
     key=D.uid();files[key]=data;if(size)imageSizes.set(key,size);
     const current=find(r.id),patch={file:key,filename:picked.name};
     if(current.title===initialNames[current.type]||!current.title.trim())patch.title=picked.name;
     if(form.applyPatch(patch,file)){
       if(patch.title)form.elements.title.value=patch.title;
       show();focusItem(find(r.id));
     }else{delete files[key];imageSizes.delete(key)}
   }catch(e){notice(e.message)}
   finally{file.value="";busy=false;liveGroup=null}
 };show();
}
// The reading card is a transient screen-space overlay, never a world item.
// Only archive links are persisted with the draft; optional page images are
// cached separately in IndexedDB so regular edits don't copy 538 images.
const reader=$("letterReader");
const readerWindow=ReaderWindow.attach(reader,initialReaderRect,fitArchiveLabels);
const isLetter=r=>r&&(r.type==="correspondencia"||archiveLetter(r));
const validDriveId=value=>typeof value==="string"&&/^[A-Za-z0-9_-]{15,150}$/.test(value);
const originalLink=CDH.originalLink;
function discardReading(){
 if(!reading)return;
 if(reading.blob)URL.revokeObjectURL(reading.blob);
 reading=null;reader.hidden=true;readerWindow.close();$("readerOriginal").replaceChildren();
 $("readerTitle").textContent="";$("readerTranscript").textContent="";
}
function endReading(restore){
 if(!reading)return;
 const {before,libraryHidden}=reading;
 clearPanel();if(!small())$("library").hidden=libraryHidden;
 refresh();canvas.syncViewport();
 if(restore&&before)canvas.moveTo(before,true,"Volver a la vista anterior");
 stage.focus({preventScroll:true});
}
function activateRecord(r,focus=false){
 if(!r)return;
 if(isSourceEvent(r)&&anchor(r)){openSourceEvents([r]);return}
 if(isLetter(r))openReading(r);else edit(r,focus);
}
function revealLibrary(id){
 if(small())return;
 $("library").hidden=false;
 if(!Array.from($("entries").children).some(b=>b.dataset.entryId===id)){
   $("find").value="";$("scope").value="";library();
 }
 const b=Array.from($("entries").children).find(x=>x.dataset.entryId===id);
 if(b)b.scrollIntoView({block:"nearest",inline:"nearest"});
}
function openReading(r){
 if(!isLetter(r)||!leave())return;
 if(reading?.id===r.id){revealLibrary(r.id);return}
 const previous=reading?{before:reading.before,libraryHidden:reading.libraryHidden}:{before:{...canvas.camera},libraryHidden:$("library").hidden};
 edit(r);
 if(selected!==r.id)return;
 reading={id:r.id,...previous,page:0,sourceKey:"",blob:null};
 $("readerTranscript").scrollTop=0;
 revealLibrary(r.id);
 // On narrow viewports the inspector overlays the canvas. The reader's
 // Ficha control opens it on demand; desktop keeps both sidebars visible.
 if(small())panel.hidden=true;
 canvas.syncViewport();
 const a=anchor(r),d=canvas.dimensions();
 const z=canvas.engine.clampZoom(clamp(d.w/(D.paper.width*2.8),.30,.72));
 if(a)canvas.moveTo(canvas.engine.anchoredPose(a,z,{x:d.w*(d.w>=620?.17:.5),y:d.h*(d.w>=620?.44:.13)}),true,r.title);
 canvas.schedule();
}
const transcriptText=CDH.transcriptText;
function sourceFor(r){
 const id=validDriveId(r.pdfDriveId)?r.pdfDriveId:"";
 const cached=id&&previewCache[id];
 if(cached?.length)return {key:"cache:"+id,pages:cached,id,facsimile:r.pdfFacsimile!==false};
 const local=[...JSON.parse(r.attachments||"[]").map(a=>({data:files[a.id],key:a.id})),...(r.file?[{data:files[r.file],key:r.file}]:[])].filter(a=>a.data?.startsWith("data:image/")||a.data?.startsWith("data:application/pdf;"));
 if(local.length)return {key:"local:"+local.map(a=>a.key).join(","),pages:local.map(a=>a.data),id,facsimile:r.pdfFacsimile!==false};
 const bundled=CDH.source(r);if(bundled)return bundled;
 if(id)return {key:"drive:"+id,id,count:r.pdfPageCount||1,facsimile:r.pdfFacsimile!==false};
 return {key:"missing",id:"",facsimile:true};
}
function renderReaderPage(){
 if(!reading)return;
 const r=find(reading.id);
 if(r)CDH.renderPage(r,reading,sourceFor(r));
}
function initialReaderRect(){
 const rect=stage.getBoundingClientRect(),d=canvas.dimensions();
 const a=anchor(find(reading.id)),p=a?canvas.project(a.x,a.y):{x:d.w*.16,y:d.h*.44};
 const wide=d.w>=620;
 const w=wide?Math.min(880,d.w*.66):d.w-22;
 const h=Math.max(140,Math.min(690,d.h*(wide?.76:.73),d.h-18));
 const left=wide?clamp(p.x+66,11,Math.max(11,d.w-w-11)):11;
 const top=wide?clamp(p.y-h*.43,9,Math.max(9,d.h-h-9)):Math.min(Math.max(9,d.h-h-9),d.h*.24);
 return {x:rect.left+left,y:rect.top+top,w,h};
}
function fitArchiveLabels(box){
 const rect=stage.getBoundingClientRect();
 const left=box.x-rect.left,top=box.y-rect.top;
 for(const title of $("objects").querySelectorAll(".archive-band-title")){
   const band=title.parentElement.style;
   const y=parseFloat(band.top),room=left-parseFloat(band.left)-16;
   title.style.maxWidth=y+26>top&&y<top+box.h&&room>0?"min(calc(100% - 14px), "+room+"px)":"";
 }
}
function positionReader(){
 if(!reading)return;
 const r=find(reading.id);if(!r||selected!==r.id){discardReading();return}
 if(canvas.isMoving()){reader.hidden=true;return}
 reader.hidden=false;$("readerInfo").hidden=!small();
 readerWindow.layout();
 if($("readerTitle").textContent!==r.title)$("readerTitle").textContent=r.title;
 const transcription=transcriptText(r);if($("readerTranscript").textContent!==transcription)$("readerTranscript").textContent=transcription;
 const key=sourceFor(r).key;
 if(reading.sourceKey!==key)renderReaderPage();
}
$("readerPrev").onclick=()=>{if(reading){reading.page--;renderReaderPage()}};
$("readerNext").onclick=()=>{if(reading){reading.page++;renderReaderPage()}};
$("readerClose").onclick=()=>endReading(true);
$("readerInfo").onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)$("library").hidden=true};
for(const event of ["pointerdown","pointermove","pointerup","click","dblclick","wheel","keydown","dragover","drop"]){
 reader.addEventListener(event,e=>e.stopPropagation());
}
function readPreviewCache(){
 if(!db)return Promise.resolve({});
 return new Promise((resolve,reject)=>{const req=db.transaction("state").objectStore("state").get("correspondence-previews");req.onsuccess=()=>resolve(req.result||{});req.onerror=()=>reject(req.error)});
}
function writePreviewCache(next){
 if(!db||failed)return Promise.reject(Error("No está disponible el almacenamiento local de previsualizaciones."));
 return new Promise((resolve,reject)=>{const tx=db.transaction("state","readwrite");tx.objectStore("state").put(next,"correspondence-previews");tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
}
function isDocumentIndex(data){
 return data?.format==="universo-pizzurno/correspondencia-preview/1"||
   (Array.isArray(data?.pieces)&&typeof data.archiveCollection==="string"&&data.pieces.every(p=>p&&typeof p.driveFileId==="string"&&typeof p.archiveRecord==="string"));
}
async function addDocumentIndex(data){
 if(!Array.isArray(data.pieces)||!data.pieces.length||data.pieces.length>2000)throw Error("Índice documental inválido.");
 const byId=new Map(),byRecord=new Map(),keys=new Set(),newCache={...previewCache};let pages=0;
 for(const p of data.pieces){
   if(!p||typeof p.itemId!=="string"||typeof p.archiveRecord!=="string"||!validDriveId(p.driveFileId)||
      !Number.isInteger(p.pageCount)||p.pageCount<1||p.pageCount>500||typeof p.facsimile!=="boolean"||byId.has(p.itemId)||keys.has(p.driveFileId))throw Error("El índice contiene una pieza inválida o duplicada.");
   byId.set(p.itemId,p);byRecord.set(p.archiveRecord,p);keys.add(p.driveFileId);
   if(p.previews!==undefined){
     if(!Array.isArray(p.previews)||p.previews.length!==p.pageCount||p.previews.some(v=>typeof v!=="string"||!/^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(v)))throw Error("Previsualización de páginas inválida en "+p.archiveRecord+".");
     newCache[p.driveFileId]=p.previews;pages+=p.pageCount;
   }
 }
 let matched=0,changed=0;const next=items().map(r=>{
   const code=r.archiveRecord||r.recordNumber;
   const alternate=byRecord.get(code);
   const p=byId.get(r.id)||(r.archiveCollection&&alternate?.title===r.title?alternate:null);
   if(!p||!isLetter(r)||code!==p.archiveRecord)return r;
   matched++;
   const patch={pdfDriveId:p.driveFileId,pdfPageCount:p.pageCount,pdfFacsimile:p.facsimile};
   if(Object.entries(patch).every(([k,v])=>r[k]===v))return r;
   changed++;return {...r,...patch};
 });
 if(!matched)throw Error("No hay correspondencias coincidentes en este borrador. Incorporá primero el fondo documental.");
 if(pages){
   await writePreviewCache(newCache);previewCache=newCache;
 }
 if(changed)commit({...doc(),archiveCleanup0530:true,items:next},"Vincular PDF de correspondencia · "+matched+" piezas");
 else{if(reading)reading.sourceKey="";refresh()}
 notice("Vinculación completada: "+matched+" piezas"+(pages?" · "+pages+" páginas de consulta local":"")+(matched<data.pieces.length?" · "+(data.pieces.length-matched)+" piezas no presentes en el borrador":"")+".");
}

function focusItem(r,reveal=false){
 const a=anchor(r);if(!a)return;
 canvas.syncViewport();
 const d=canvas.dimensions(),p=canvas.project(a.x,a.y),{w,h}=extent(r);
 // Library navigation reveals small details and oversized elements at a usable zoom.
 // Saving or clicking on the canvas never changes the user's chosen zoom.
 if(reveal&&(w<65||h<30||w>d.w*.85||h>d.h*.85)){
   const base=extent(r,1);
   const z=canvas.engine.clampZoom(Math.min(1/D.scaleOf(r),d.w*.75/base.w,d.h*.75/base.h));
   canvas.moveTo({...a,z},false);
 }else if(p.x<w/2||p.x>d.w-w/2||p.y<h/2||p.y>d.h-h/2)
   canvas.moveTo({...canvas.camera,...a},false);
}
function edit(r,focus=false,advanced=false,created=false){
 if(!r||!leave())return;
 r=find(r.id)||r;
 if(r.type==="texto"&&!r.locked&&!advanced){beginText(r,focus);return}
 clearPanel();selected=r.id;
 const type=r.type,structured=D.kind(r);
 activeKind=type;syncTool();
 const f=formFor(K[type],(patch,field)=>{
   const current=find(r.id);
   if(!current||current.locked)return;
   const item={...current,...patch};
   if(type==="correspondencia"&&"direction" in patch&&!item.archiveCollection){item.color=({"Enviada por Pizzurno":"#f6bd55","Recibida por Pizzurno":"#92b5d8","Entre terceros":"#a6c5a1","Por identificar":"#d6d6d6"})[item.direction];}
   if(!item.title?.trim())throw Error("Completá el nombre o el título.");
   if("color" in patch&&item.color===defaultTone(item))delete item.color;
   if(structured&&item.certainty==="Documentada"&&!item.source&&!item.reference&&!item.file&&!item.url&&!JSON.parse(item.attachments||"[]").length)throw Error("Indicá una fuente o referencia, o dejá la ficha por revisar.");
   const newItems=items().map(x=>x.id===item.id?item:x);
   const changed=commit({...doc(),items:newItems},"Editar · "+item.title,item.id,{live:true,group:field});
   if(!changed)return;
   for(const b of f.querySelectorAll("[data-live-reference]")){
     const value=item[b.dataset.liveReference];b.hidden=!value;
     if(b.tagName==="A")b.href=value||"#";
   }
   if(("start" in patch||"end" in patch)&&anchor(item))focusItem(item);
 });
 const actions=make("div",null,"actions");
 actions.append(button(r.locked?"Desbloquear":"Bloquear",()=>{const current=find(r.id);if(current&&leave())update({...current,locked:!current.locked},current.locked?"Desbloquear":"Bloquear")}),button("Duplicar",()=>duplicate(find(r.id))));
 if(!r.locked)actions.append(button("Eliminar",()=>remove(find(r.id)),"danger"));
 f.append(actions);
 const name={persona:"Nombre y apellido",institucion:"Nombre de la institución",suceso:"Acontecimiento",fuente:"Título de la fuente",vinculo:"Nombre del vínculo",texto:"Texto",nota:"Título de la nota",medio:"Título del recurso",marco:"Nombre del marco",forma:"Etiqueta de la forma",correspondencia:"Título de la carta"};
 f.append(input(r,"title",name[type],type==="texto"?"textarea":"text",[],{required:true}));
 if(type==="fuente"&&items().some(i=>isSourceEvent(i)&&i.source===r.id)){
   f.append(button("Consultar acontecimientos de esta fuente",()=>showSourceEvents(items().filter(i=>isSourceEvent(i)&&i.source===r.id),r.title)));
   const first=items().find(i=>isSourceEvent(i)&&i.source===r.id&&anchor(i));
   if(first)f.append(button("Ir al eje de acontecimientos",()=>{const a=anchor(first);if(a)canvas.moveTo({...a,z:canvas.camera.z},true)}));
 }
 if(type==="vinculo"){
   const opts=[["ego","Pablo Antonio Pizzurno"],...items().filter(i=>i.type!=="vinculo").map(i=>[i.id,K[i.type]+" · "+i.title])];
   f.append(input(r,"from","Desde","select",opts),input(r,"to","Hacia","select",opts),input(r,"arrow","Mostrar flecha","checkbox"));
 }
 if(type==="correspondencia"){
   const readActions=make("div",null,"actions");readActions.append(button("Leer carta",()=>openReading(find(r.id))));
   if(validDriveId(r.pdfDriveId)){const a=make("a","PDF individual");a.href=originalLink(r.pdfDriveId);a.target="_blank";a.rel="noopener noreferrer";readActions.append(a)}
   f.append(readActions);
   f.append(input(r,"recordNumber","Identificador archivístico","text",[],{autocomplete:"off"}),input(r,"letterType","Tipo de correspondencia","select",["Carta","Postal","Telegrama","Otro"]),letterDate(r,f),input(r,"datePrecision","Precisión","select",["Sin determinar","Exacta","Aproximada","Mes","Año"]),input(r,"sender","Remitente"),input(r,"recipient","Destinatario"),input(r,"direction","Dirección","select",["Por identificar","Enviada por Pizzurno","Recibida por Pizzurno","Entre terceros"]),input(r,"origin","Lugar de emisión"),input(r,"destination","Lugar de destino"),input(r,"people","Personas mencionadas","textarea"),input(r,"institutions","Instituciones mencionadas","textarea"),input(r,"topics","Temas y palabras clave","textarea"),input(r,"body","Transcripción completa","textarea"),input(r,"excerpt","Fragmentos relevantes","textarea"),input(r,"meta","Archivo o institución"),input(r,"archiveFund","Fondo documental"),input(r,"page","Signatura, folio o página"),input(r,"reference","Referencia documental","textarea"),input(r,"certainty","Estado","select",["Por revisar","Documentada","Inferida"]),input(r,"transcriptionDoubts","Dudas de transcripción","textarea"),input(r,"showDate","Mostrar fecha","checkbox"));
   const box=make("div"),picker=make("input");picker.type="file";picker.multiple=true;picker.accept=".pdf,.png,.jpg,.jpeg,.webp";const lab=make("label","Adjuntar facsímiles (PDF o imágenes)");lab.append(picker);f.append(lab,box);
   const show=()=>{box.replaceChildren();const cur=find(r.id);for(const a of JSON.parse(cur.attachments||"[]")){const row=make("div",null,"actions");row.append(make("small",a.name),button("Ver original",()=>view(cur,files[a.id])));if(!cur.locked)row.append(button("Quitar",()=>{if(f.applyPatch({attachments:JSON.stringify(JSON.parse(find(r.id).attachments||"[]").filter(x=>x.id!==a.id))},picker))show()}));box.append(row)}};
   picker.onchange=async()=>{if(busy)return;busy=true;try{const added=[];for(const file of picker.files){const data=await readFile(file);if(currentForm!==f)return;const id=D.uid();files[id]=data;added.push({id,name:file.name})}if(currentForm===f&&f.applyPatch({attachments:JSON.stringify([...JSON.parse(find(r.id).attachments||"[]"),...added])},picker))show()}catch(e){notice(e.message)}finally{busy=false;picker.value=""}};show();
 }else if(structured){
   const field={persona:"Actividad u ocupación",institucion:"Tipo de institución",suceso:"Lugar",fuente:"Archivo, colección o publicación",vinculo:"Ámbito del vínculo"};
   f.append(input(r,"meta",field[type]));
   if(["persona","institucion","suceso"].includes(type))f.append(input(r,"relation","Relación con Pizzurno"));
   f.append(pair(input(r,"start",type==="fuente"?"Fecha":"Fecha o inicio","text",[],{placeholder:"AAAA-MM-DD"}),input(r,"end","Fin","text",[],{placeholder:"Opcional"})),
     make("small",type==="vinculo"?"La línea conecta los elementos ubicados. La fecha del vínculo es opcional.":"Se admite año, año-mes o fecha completa. Sin fecha, la ficha queda en la biblioteca."),
     input(r,"certainty","Estado","select",["Por revisar","Documentada","Inferida"]),
     input(r,"body",type==="fuente"?"Transcripción o fragmento":"Descripción","textarea"));
   if(type!=="fuente"){
     const options=[["","Sin asociar"],...items().filter(i=>i.type==="fuente").map(i=>[i.id,i.title])];
     f.append(input(r,"source","Fuente de la biblioteca","select",options));
     const sourceButton=button("Consultar fuente",()=>edit(find(find(r.id)?.source)));sourceButton.dataset.liveReference="source";sourceButton.hidden=!r.source;f.append(sourceButton);
   }
   f.append(input(r,"reference","Referencia documental","textarea"),input(r,"page","Página, folio o signatura"));
 }
 if(type==="nota")f.append(input(r,"body","Observaciones","textarea"));
 if(["forma","marco"].includes(type))f.append(input(r,"shape","Contorno","select",["Rectángulo","Redondeada","Elipse",...(type==="forma"?shapeNames.filter(n=>!["Rectángulo","Redondeada","Elipse"].includes(n)):[])]));
 if(type==="marco")f.append(input(r,"group","Mover también los objetos libres del interior","checkbox"),make("small","Mové el marco desde el título. Las fichas fechadas y los objetos bloqueados conservan su lugar."));
 if(type==="medio"||type==="fuente")fileFields(f,r);
 if(structured&&type!=="vinculo"){
   f.append(input(r,"media","Recurso de la biblioteca","select",[["","Sin asociar"],...items().filter(i=>i.type==="medio").map(i=>[i.id,i.title])]));
   const mediaButton=button("Abrir recurso",()=>edit(find(find(r.id)?.media)));mediaButton.dataset.liveReference="media";mediaButton.hidden=!r.media;f.append(mediaButton);
 }
 if(type!=="nota"){
   f.append(input(r,"url","Enlace externo","url",[],{placeholder:"https://…"}));
   {const a=make("a","Abrir enlace");a.href=r.url||"#";a.target="_blank";a.rel="noopener noreferrer";a.dataset.liveReference="url";a.hidden=!r.url;f.append(a)}
   f.append(input(r,"notes","Notas de investigación locales","textarea"));
 }
 const colorField=input({...r,color:tone(r)},"color",r.type==="fuente"&&items().some(i=>isSourceEvent(i)&&i.source===r.id)?"Color de la fuente y su eje":"Color","color");
 colorField.dataset.imageField="";
 const scaleField=input({...r,scale:r.scale??100},"scale","Escala del objeto (%)","number",[],{min:L.minScale,max:L.maxScale,step:"any"});
 const styleFields=[colorField,scaleField,
   button("Ajustar al zoom actual",()=>{if(!r.locked){const field=scaleField.querySelector("input");field.value=D.fitScale(canvas.camera.z);f.applyPatch({scale:Number(field.value)},field);liveGroup=null}}),
   make("small","La escala cambia todo el objeto sin mover su fecha. Ajustá al zoom actual para verlo a un tamaño cómodo.")];
 if(type!=="vinculo"){
   const heightField=input(r,"h",type==="texto"?"Alto mínimo":"Alto","number",[],{min:24,max:L.maxH});
   heightField.dataset.rectField="";
   const proportion=make("small","Altura automática: conserva las proporciones originales del archivo.");
   proportion.dataset.originalProportion="";proportion.hidden=true;
   styleFields.push(pair(input(r,"w","Ancho","number",[],{min:45,max:L.maxW}),heightField),proportion,input(r,"opacity","Opacidad (%)","range",[],{min:10,max:100}));
   if(!structured){
     const align=input(r,"align","Alineación","select",["Izquierda","Centro","Derecha"]);align.dataset.imageField="";styleFields.push(align);
   }
 }
 if(["forma","marco","vinculo"].includes(type))styleFields.push(input(r,"stroke","Grosor","range",[],{min:1,max:8}));
 if(type==="texto")styleFields.push(input({...r,textFont:r.textFont??"Proyecto"},"textFont","Tipografía","select",Object.keys(D.textFonts)),input(r,"size","Tamaño","number",[],{min:L.minTextSize,max:L.maxTextSize,step:.5}),input(r,"bold","Negrita","checkbox"),input(r,"italic","Cursiva","checkbox"),input(r,"underline","Subrayado","checkbox"),input(r,"strike","Tachado","checkbox"),input(r,"uppercase","Mayúsculas","checkbox"),input(r,"highlight","Resaltado","checkbox"),input({...r,lineSpacing:r.lineSpacing??1.25},"lineSpacing","Interlineado","number",[],{min:1,max:2.5,step:.05}),input({...r,letterSpacing:r.letterSpacing??0},"letterSpacing","Espacio entre letras","number",[],{min:-2,max:12,step:.25}));
 if(!r.locked&&type!=="vinculo")styleFields.push(pair(button("Traer al frente",()=>changeLayer(find(r.id),true)),button("Enviar al fondo",()=>changeLayer(find(r.id),false))));
 const style=section("Aspecto y capas",...styleFields);style.open=["texto","forma","marco"].includes(type);f.append(style);
 if(["medio","fuente"].includes(type))syncFileControls(f,r);
 if(r.locked){for(const el of f.querySelectorAll("input,textarea,select"))el.disabled=true;f.append(make("small","Desbloqueá para modificar este elemento."))}
 else if(created&&type!=="forma"&&type!=="marco"){f.elements.title.focus();f.elements.title.select()}
 if(focus)focusItem(r,true);refresh();
}
function styles(){
 if(!leave())return;clearPanel();
 const f=formFor("Estilo del proyecto",(patch,field)=>{
   const {font,...colors}=patch;
   commit({...doc(),font:font??doc().font,colors:{...doc().colors,...colors}},"Modificar estilo","",{live:true,group:field});
 });
 f.append(input(doc(),"font","Tipografía del lienzo","select",["Sistema","Serif","Monoespaciada"]),make("small","Los colores se aplican a todos los objetos sin color individual."));
 for(const [key,label] of Object.entries({...K,paper:"Fondo del lienzo"}))f.append(input(doc().colors,key,label,"color"));
}
function revisions(){
 if(!leave())return;clearPanel();mount("Historial local");
 inspector.append(make("p","Últimos 30 cambios. Al editar desde una versión anterior se reemplazan los pasos posteriores.","muted"));
 history.forEach((h,i)=>{
  const b=button("",()=>jump(i),"revision");b.disabled=i===cursor;
  b.append(make("small",new Date(h.time).toLocaleString("es-AR")+(i===cursor?" · Actual":"")),make("span",h.label));inspector.prepend(b);
 });refresh();
}
// These separate local snapshots survive trimming the editor undo history.
// They contain only a validated project bundle, never the authorization.
function localCopy(mode,run){
 if(!db||failed)return Promise.reject(Error("Almacenamiento no disponible. Descargá una copia antes de continuar."));
 return new Promise((resolve,reject)=>{
   const tx=db.transaction("state",mode),store=tx.objectStore("state");
   let result;
   tx.oncomplete=()=>resolve(result);
   tx.onabort=()=>reject(Error("No se pudo resguardar el borrador. Se conserva la copia actual."));
   run(store,value=>{result=value});
 });
}
const copiesKey="sync-snapshots-v1";
async function protectCopy(pack){
 const key="local-snapshot:"+await PizzurnoSync.digest(pack);
 await localCopy("readwrite",store=>{
   const read=store.get(copiesKey);
   read.onsuccess=()=>{
     const list=read.result||[];
     if(list.some(x=>x.key===key))return;
     store.add(pack,key);
     store.put([{key,count:pack.doc.items.length,time:Date.now()},...list],copiesKey);
   };
 });
}
async function listCopies(){
 const list=await localCopy("readonly",(store,done)=>{
   const read=store.get(copiesKey);read.onsuccess=()=>done(read.result||[]);
 });
 const target=$("syncCopies");target.replaceChildren();
 for(const {key,time,count} of list){
   const stamp=new Date(time).toLocaleString("es-AR");
   target.append(button("Descargar · "+count+" elementos · "+stamp,async()=>{
     try{
       const pack=await localCopy("readonly",(store,done)=>{
         const req=store.get(key);req.onsuccess=()=>done(req.result);
       });
       if(!pack||"local-snapshot:"+await PizzurnoSync.digest(pack)!==key)throw Error();
       downloadPack(pack,"Respaldo-local-"+time);
     }catch{$("syncMessage").textContent="No se pudo verificar el respaldo local."}
   }));
 }
}
function download(){
 if(textSession)finishText();
 downloadPack(D.bundle(doc(),files),new Date().toISOString().slice(0,10));
}
function downloadPack(pack,name){
 const json=JSON.stringify(pack),url=URL.createObjectURL(new Blob([json],{type:"application/json"}));
 const a=make("a");a.href=url;a.download="Universo-Pizzurno-"+name+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
// A fondo is an additive import, not a restore of a complete local backup.
function addArchive(data){
 D.validate(data.doc,data.files);
 if(!data.doc.items.length||data.doc.items.some(r=>typeof r.archiveCollection!=="string"||!r.archiveCollection||!["fuente","marco","correspondencia"].includes(r.type))||[...new Set(data.doc.items.map(r=>r.archiveCollection))].some(cid=>!data.doc.items.some(r=>r.archiveCollection===cid&&archiveFrame(r))))throw Error("El archivo no contiene un fondo documental válido.");
 const known=new Map(items().map(r=>[r.id,r]));
 for(const incoming of data.doc.items){
   const old=known.get(incoming.id);
   if(old&&(old.archiveCollection!==incoming.archiveCollection||old.type!==incoming.type&&!(old.type==="correspondencia"&&incoming.type==="fuente")))throw Error("El identificador coincide con otro objeto del lienzo.");
 }
 const missing=data.doc.items.filter(r=>!known.has(r.id));
 if(!missing.length){notice("El fondo ya está incorporado. No se duplicaron fuentes.");return}
 const nextFiles={...files},fileMap=new Map(),offsets=new Map();
 for(const cid of new Set(missing.map(r=>r.archiveCollection))){
   const old=items().find(r=>r.archiveCollection===cid&&archiveFrame(r))||items().find(r=>r.archiveCollection===cid);
   const base=data.doc.items.find(r=>r.archiveCollection===cid&&archiveFrame(r))||data.doc.items.find(r=>r.archiveCollection===cid);
   let y=old?.y??base.y;
   if(!old){
     const a=anchor(base),reference=canvas.engine.metrics(1),occupied=items().map(r=>({r,a:anchor(r),...extent(r,1)})).filter(n=>n.a);
     const overlaps=candidate=>occupied.some(n=>Math.abs(n.a.x-a.x)<(n.w+base.w)/(2*reference.sx)+.3&&Math.abs(n.a.y-candidate)<(n.h+base.h)/(2*reference.sy)+60);
     const candidates=[y,...Array.from({length:12},(_,i)=>y+(i%2?1:-1)*Math.ceil((i+1)/2)*210)].filter(v=>v>=L.minY+80&&v<=L.maxY-80);
     y=candidates.find(v=>!overlaps(v))??y;
   }
   offsets.set(cid,y-base.y);
 }
 const added=missing.map(incoming=>{
   const r={...incoming,type:incoming.type==="fuente"?"correspondencia":incoming.type,y:clamp(incoming.y+offsets.get(incoming.archiveCollection),L.minY,L.maxY)};
   if(r.file){
     const original=r.file;if(!fileMap.has(original))fileMap.set(original,D.uid());
     r.file=fileMap.get(original);nextFiles[r.file]=data.files[original];
   }
   if(r.attachments)r.attachments=JSON.stringify(JSON.parse(r.attachments).map(a=>{
     if(!fileMap.has(a.id))fileMap.set(a.id,D.uid());
     const id=fileMap.get(a.id);nextFiles[id]=data.files[a.id];return {...a,id};
   }));
   return r;
 });
 // El borrador abierto puede tener fuentes antiguas o correcciones locales.
 // Solo se completan los datos de las piezas que se incorporan ahora.
 const next={...doc(),items:[...items(),...CDH.prepareItems(added)]};
 D.validate(next,nextFiles);files=nextFiles;
 const frame=added.find(archiveFrame)||items().find(r=>r.archiveCollection===added[0].archiveCollection&&archiveFrame(r));
 commit(next,"Incorporar fondo documental · "+added.filter(archiveLetter).length+" piezas",frame?.id||"");
 if(frame){
   canvas.syncViewport();
   const dims=canvas.dimensions(),z=canvas.engine.clampZoom(dims.w*.84/(frame.w*D.scaleOf(frame)));
   canvas.moveTo({x:frame.x,y:frame.y,z},false);
 }
 notice("Fondo incorporado: "+added.filter(archiveLetter).length+" piezas nuevas. Los objetos anteriores se conservaron.");
}
$("jsonFile").onchange=async e=>{
 const file=e.target.files[0];e.target.value="";if(!file)return;
 busy=true;
 try{
   const raw=await file.text(),parsed=JSON.parse(raw);
   if(parsed?.format==="universo-pizzurno/fondo/1"){addArchive(parsed);return}
   if(isDocumentIndex(parsed)){await addDocumentIndex(parsed);return}
   const data=D.read(raw);
   if(!confirm("¿Abrir la copia con "+data.doc.items.length+" elementos en lugar del borrador actual? Podés deshacer este cambio."))return;
   const imported={};
   for(const r of data.doc.items)if(r.file){const key=r.file;r.file=imported[key]??=D.uid();files[r.file]=data.files[key]}
   for(const r of data.doc.items)if(r.attachments){r.attachments=JSON.stringify(JSON.parse(r.attachments).map(a=>{const id=imported[a.id]??=D.uid();files[id]=data.files[a.id];return {...a,id}}))}
   commit(data.doc,"Abrir copia");canvas.fit(false);
 }catch(err){notice("No se abrió la copia. "+err.message)}finally{busy=false}
};
$("restore").onclick=()=>{if(leave())$("jsonFile").click()};
$("addCopy").onclick=()=>{if(leave())$("addCopyFile").click()};
$("addCopyFile").onchange=async e=>{
 const file=e.target.files[0];e.target.value="";if(!file)return;busy=true;
 try{
  const raw=await file.text(),data=D.read(raw),merged=PizzurnoSync.merge(D,D.bundle(doc(),files),data);
  if(merged.conflicts.length)throw Error(merged.conflicts.length+" identificadores tienen contenido diferente. No se incorporó nada.");
  if(!merged.added){notice("La copia no contiene elementos nuevos.");return}
  if(!confirm("Agregar "+merged.added+" elementos nuevos sin modificar los existentes?"))return;
  const nextFiles={...files};const remap=new Map();const known=new Set(items().map(r=>r.id));
  const added=merged.pack.doc.items.filter(r=>!known.has(r.id)).map(r=>{
   const n={...r};function asset(id){if(!remap.has(id)){const next=Object.hasOwn(nextFiles,id)&&nextFiles[id]!==merged.pack.files[id]?D.uid():id;remap.set(id,next);nextFiles[next]=merged.pack.files[id]}return remap.get(id)}
   if(n.file)n.file=asset(n.file);if(n.attachments)n.attachments=JSON.stringify(JSON.parse(n.attachments).map(a=>({...a,id:asset(a.id)})));return n;
  });
  const next={...doc(),items:[...items(),...added]};D.validate(next,nextFiles);files=nextFiles;commit(next,"Incorporar copia · "+added.length+" elementos");notice("Se incorporaron "+added.length+" elementos sin reemplazar los anteriores.");
 }catch(err){notice("No se incorporó la copia. "+err.message)}finally{busy=false}
};
$("backup").onclick=download;$("history").onclick=revisions;$("style").onclick=styles;
$("undo").onclick=()=>{if(textSession)finishText();jump(cursor-1)};$("redo").onclick=()=>{if(textSession)finishText();jump(cursor+1)};
$("find").oninput=library;$("scope").onchange=library;
for(const [type,label] of Object.entries(K))$("scope").add(new Option(label,type));
$("close").onclick=close;
$("toggleLib").onclick=()=>$("library").hidden=!$("library").hidden;
$("library").hidden=small();
document.addEventListener("pointerdown",e=>{
 if(small()&&!e.target.closest("#library,#toggleLib"))$("library").hidden=true;
});
const shapeMenu=$("shapeCatalog"),shapeTrigger=document.querySelector('[data-kind="forma"]');
for(const [family,names] of shapeFamilies){shapeMenu.append(make("h3",family));const group=make("div",null,"shape-options");for(const name of names){const b=button("",()=>{shapeMenu.hidden=true;shapeTrigger.setAttribute("aria-expanded","false");newItem("forma",undefined,name)});b.append(shapeGraphic(name,48,32,"#345963",1.5,"#345963"),make("span",name));group.append(b)}shapeMenu.append(group)}
function closeShapes(){shapeMenu.hidden=true;shapeTrigger.setAttribute("aria-expanded","false")}
document.addEventListener("pointerdown",e=>{if(!e.target.closest('#shapeCatalog,[data-kind="forma"]'))closeShapes()});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeShapes()});
for(const b of document.querySelectorAll("[data-kind]"))b.onclick=()=>{if(b===shapeTrigger){shapeMenu.hidden=!shapeMenu.hidden;b.setAttribute("aria-expanded",String(!shapeMenu.hidden))}else{closeShapes();newItem(b.dataset.kind)}};
syncTool();
// The reader itself is a scrollable reading surface, not a zoom control.
for(const type of ["pointerdown","wheel","dblclick"])sourceReader.addEventListener(type,e=>e.stopPropagation());
function leaveSourceView(){if(sourceVisit)endSource(false)}
stage.addEventListener("wheel",e=>{if(!sourceReader.contains(e.target)&&(e.ctrlKey||!e.target.closest(".source-units.is-scrollable")))leaveSourceView()},true);
stage.addEventListener("pointerdown",e=>{if(!e.target.closest("button,#sourceReader,.source-units"))leaveSourceView()},true);
for(const type of ["wheel","pointerdown","keydown"])$("sceneMinimap").addEventListener(type,leaveSourceView,true);
$("less").onclick=()=>{leaveSourceView();discardReading();canvas.zoomBy(1/1.5)};
$("more").onclick=()=>{leaveSourceView();discardReading();canvas.zoomBy(1.5)};
$("general").onclick=()=>{leaveSourceView();discardReading();canvas.fit()};
stage.addEventListener("wheel",e=>{if(!reader.contains(e.target)&&reading){discardReading();canvas.schedule()}},true);
stage.addEventListener("pointerdown",e=>{if(reading&&!reader.contains(e.target)&&!e.target.closest("button,.item,#inlineTextBox,#textSelection")){discardReading();canvas.schedule()}},true);
$("sceneMinimap").addEventListener("pointerdown",()=>{if(reading){discardReading();canvas.schedule()}},true);
$("sceneMinimap").addEventListener("wheel",()=>{if(reading){discardReading();canvas.schedule()}},true);
$("zoomValue").max=L.maxZoom*100;
$("zoomValue").onchange=()=>{
 leaveSourceView();discardReading();const raw=Number($("zoomValue").value);
 canvas.setZoom(raw>0?raw/100:canvas.camera.z);
 $("zoomValue").value=Number((canvas.camera.z*100).toFixed(2));
};
$("zoomValue").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();e.target.blur();stage.focus({preventScroll:true})}};
$("zoomValue").onblur=()=>{$("zoomValue").value=Number((canvas.camera.z*100).toFixed(2))};
// The editor lives in a stable overlay; neither camera redraws nor formatting
// clicks recreate the textarea or move its caret.
for(const name of Object.keys(D.textFonts))$("textFont").add(new Option(name==="Proyecto"?"Del proyecto":name,name));
$("inlineText").oninput=e=>applyText({title:e.target.value});
for(const el of $("textTools").querySelectorAll("[data-text-key]")){
 const key=el.dataset.textKey,update=()=>{
   if(!textSession)return;
   if(["number","range"].includes(el.type)){
     if(el.value==="")return;
     const raw=Number(el.value),step=Number(el.step)||1;
     const value=clamp(key==="scale"?raw:Math.round(raw/step)*step,Number(el.min),Number(el.max));
     if(Number.isFinite(value))applyText({[key]:Number(value.toFixed(key==="scale"?6:2))});
   }else applyText({[key]:el.value});
 };
 el.oninput=update;el.onchange=()=>{update();syncTextTools()};
}
for(const b of $("textTools").querySelectorAll("[data-text-toggle]")){
 b.onpointerdown=e=>e.preventDefault();
 b.onclick=()=>{if(textSession){const key=b.dataset.textToggle;applyText({[key]:!textSession.item[key]});syncTextTools();$("inlineText").focus({preventScroll:true})}};
}
for(const [id,delta] of [["textMinus",-1],["textPlus",1]]){
 const b=$(id);
 let timer=null,started=0,pointer=null,session=null;
 const stop=()=>{clearTimeout(timer);timer=null;pointer=null;session=null};
 const change=(amount=1)=>{
   if(!textSession)return false;
   const size=clamp(textSession.item.size+delta*amount,L.minTextSize,L.maxTextSize);
   if(size===textSession.item.size)return false;
   applyText({size});syncTextTools();return true;
 };
 const repeat=()=>{
   if(pointer===null||textSession!==session){stop();return}
   const elapsed=performance.now()-started;
   const amount=elapsed<1000?1:elapsed<2000?5:elapsed<3500?10:25;
   if(!change(amount)){stop();return}
   timer=setTimeout(repeat,elapsed<1000?90:elapsed<2000?65:45);
 };
 b.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary||!textSession)return;
   e.preventDefault();stop();pointer=e.pointerId;session=textSession;started=performance.now();
   b.setPointerCapture(e.pointerId);
   if(change())timer=setTimeout(repeat,350);
 };
 const release=e=>{if(e.pointerId===pointer)stop()};
 b.addEventListener("pointerup",release);
 b.addEventListener("pointercancel",release);
 b.addEventListener("lostpointercapture",release);
 window.addEventListener("blur",stop);
 document.addEventListener("visibilitychange",()=>{if(document.hidden)stop()});
 b.onclick=e=>{if(e.detail===0&&textSession){change();$("inlineText").focus({preventScroll:true})}};
}
$("textFitScale").onpointerdown=e=>e.preventDefault();
$("textFitScale").onclick=()=>{if(textSession){applyText({scale:D.fitScale(canvas.camera.z)});focusItem(textSession.item);syncTextTools();$("inlineText").focus({preventScroll:true})}};
$("textProperties").onclick=()=>{const r=finishText();if(r)edit(r,false,true)};
$("textDelete").onclick=()=>{
 if(!textSession)return;
 if(textSession.original){const r=finishText();if(r)remove(r)}
 else confirmRemoval(textSession.item,()=>{hideTextEditor();clearPanel();refresh();syncTextPending()});
};
$("textDone").onclick=()=>{finishText();stage.focus({preventScroll:true})};
$("textMove").onpointerdown=e=>startInlineDrag(e,false);
$("textResize").onpointerdown=e=>startInlineDrag(e,true);
$("inlineTextBox").addEventListener("pointerdown",e=>{
 if(!spacePan){
   e.stopPropagation();
   if(e.target!==$("inlineText"))$("inlineText").focus({preventScroll:true});
 }
});
$("textSelection").addEventListener("pointerdown",e=>{if(!spacePan)e.stopPropagation()});
stage.addEventListener("pointerdown",e=>{
 if(textSession&&!e.target.closest("#inlineTextBox,#textSelection,#objects button")&&!spacePan)finishText();
},true);
stage.addEventListener("dblclick",e=>{
 e.stopImmediatePropagation();if(e.target.closest("button,#inlineTextBox,#textSelection,#letterReader,#sourceReader"))return;
 const p=canvas.local(e);newItem("texto",canvas.unproject(p.x,p.y));
},true);
stage.addEventListener("keydown",e=>{if(e.target.closest("#inlineTextBox textarea,#sourceReader")||e.target!==stage&&[" ","Enter"].includes(e.key))e.stopImmediatePropagation()},true);
const typing=e=>e.target instanceof Element&&!!e.target.closest("input,textarea,select,[contenteditable]:not([contenteditable=false])");
const canvasKey=e=>e.target===document.body||stage.contains(e.target);
function panMode(on){spacePan=on;stage.classList.toggle("space-pan",on)}
document.addEventListener("keydown",e=>{
 if($("viewer").open||$("deleteDialog").open)return;
 if(sourceVisit&&e.key==="Escape"){e.preventDefault();e.stopPropagation();endSource(true);return}
 if(reading&&e.key==="Escape"){e.preventDefault();e.stopPropagation();endReading(true);return}
 if(reader.contains(e.target))return;
 if(textSession&&(e.key==="Escape"||((e.ctrlKey||e.metaKey)&&["Enter","s","S"].includes(e.key)))){
   if(e.isComposing)return;
   e.preventDefault();finishText();stage.focus({preventScroll:true});return;
 }
 if(sourceReader.contains(e.target)&&!e.target.closest("button,a")&&["ArrowLeft","ArrowRight"].includes(e.key)&&sourceVisit){e.preventDefault();selectSourceEvent(sourceVisit.index+(e.key==="ArrowLeft"?-1:1));return}
 if(!typing(e)&&!e.target.closest("button,a,#sourceReader")&&canvasKey(e)&&e.code==="Space"&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
   e.preventDefault();panMode(true);return;
 }
 if(e.key==="Delete"&&!sourceReader.contains(e.target)&&!e.repeat&&!e.isComposing&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!typing(e)&&canvasKey(e)&&!drag){
   const target=e.target instanceof Element?e.target.closest("[data-id]")?.dataset.id:null;
   const r=find(selected);
   if(r&&(!target||target===r.id)){e.preventDefault();remove(r);stage.focus({preventScroll:true})}
   return;
 }
 if(e.key==="Escape"&&!canvas.isMoving()){if(!panel.hidden)close();else if(small())$("library").hidden=true;return}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s"){e.preventDefault();download();return}
 if(typing(e))return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();if(textSession)finishText();jump(cursor+(e.shiftKey?1:-1))}
},true);
document.addEventListener("keyup",e=>{if(e.code==="Space")panMode(false)},true);
window.addEventListener("blur",()=>panMode(false));
stage.addEventListener("dragover",e=>{if(e.dataTransfer.types.includes("Files"))e.preventDefault()});
function insertFile(file,where){
 if(!file||!leave())return;
 try{
   if(!["image/png","image/jpeg","image/webp","application/pdf"].includes(file.type))throw Error("Elegí una imagen PNG, JPG, WebP o un PDF.");
   newItem(file.type==="application/pdf"?"fuente":"medio",where);
   const transfer=new DataTransfer();transfer.items.add(file);
   const field=currentForm.querySelector("input[type=file]");field.files=transfer.files;field.dispatchEvent(new Event("change"));
 }catch(e){notice(e.message)}
}
stage.addEventListener("drop",e=>{e.preventDefault();const p=canvas.local(e);insertFile(e.dataTransfer.files[0],canvas.unproject(p.x,p.y))});
document.addEventListener("paste",e=>{
 if(e.target.closest("input,textarea,[contenteditable=true]"))return;
 const raw=e.clipboardData.getData("text/plain");
 // Accept a fondo copied from JSON, using the same private additive import as Abrir copia.
 if(/^\s*\{\s*"format"\s*:\s*"universo-pizzurno\/fondo\/1"/.test(raw)){
  e.preventDefault();if(!leave())return;
  try{addArchive(JSON.parse(raw))}catch(error){notice("No se incorporó el fondo. "+error.message)}return;
 }
 if(/^\s*\{/.test(raw)){
  let data;try{data=JSON.parse(raw)}catch{}
  if(isDocumentIndex(data)){
   e.preventDefault();if(!leave())return;
   busy=true;addDocumentIndex(data).catch(error=>notice("No se vinculó el índice. "+error.message)).finally(()=>{busy=false});return;
  }
 }
 if(e.clipboardData.files.length){e.preventDefault();insertFile(e.clipboardData.files[0])}
});
window.addEventListener("beforeunload",e=>{if(textPending()||busy||saving||failed||sync?.unbacked()){e.preventDefault();e.returnValue=""}});
async function init(){
 $("work").inert=true;
 let installed=false;
 try{
  const saved=await openDB();
  try{previewCache=await readPreviewCache()}catch{previewCache={}}
  if(saved){
   for(const entry of saved.history)D.validate(entry.doc,saved.files);
   if(!saved.history[saved.cursor])throw Error("Revisión no encontrada");
   history=saved.history;cursor=saved.cursor;rev=saved.rev;files=saved.files;
   installed=!!saved.cdhEdition;
  }
  status(saved?"Guardado en este navegador":"Sin publicar · guardado local");
 }catch(e){failed=true;status("Sin almacenamiento · descargá una copia",true);notice("No se pudo abrir el almacenamiento del navegador. La sesión solo funcionará en memoria.")}
 // No se escribe en IndexedDB al visitar el sitio. El primer cambio se
 // guarda con el catálogo ya integrado y las bajas se respetan en las reaperturas.
 if(!installed){
   try{
     const next=CDH.integrate(doc());
     D.validate(next,files);
     history[cursor]={...history[cursor],doc:next};
   }catch{
     notice("Se conservó el borrador local sin integrar el fondo. Podés consultarlo en la cronología.");
   }
 }
 ready=true;
 sync=SyncUI.attach(D,{
  preview:previewMode,
  snapshot:()=>D.bundle(doc(),files),
  finish:()=>ready&&leave(),
  canAuto:()=>ready&&!busy&&!textPending()&&!saving&&!drag&&!failed,
  canReplace:()=>ready&&!busy&&!textSession&&!saving&&!drag&&!failed,
  canRefresh:()=>ready&&!busy&&!textSession&&!saving&&!drag&&!failed&&!currentForm&&!sourceVisit&&!reading&&!document.querySelector("dialog[open]"),
  protect:protectCopy,listCopies,
  adopt:(pack,label)=>{
   const mapped={...files},newItems=pack.doc.items.map(r=>({...r})),map=new Map();
   // Old local history must retain its original attachment IDs.
   function asset(id){if(!map.has(id)){const next=Object.hasOwn(mapped,id)&&mapped[id]!==pack.files[id]?D.uid():id;map.set(id,next);mapped[next]=pack.files[id]}return map.get(id)}
   for(const r of newItems){if(r.file)r.file=asset(r.file);if(r.attachments)r.attachments=JSON.stringify(JSON.parse(r.attachments).map(a=>({...a,id:asset(a.id)})))}
   const next={...pack.doc,items:newItems};D.validate(next,mapped);files=mapped;commit(next,label);canvas.fit(false);
  }
 });
 $("work").inert=false;
 refresh();canvas.syncViewport();
 // La vista inicial abarca el eje completo, igual que Vista general.
 canvas.fit(false);
 const code=new URLSearchParams(location.search).get("carta");
 if(code){
   const letter=items().find(r=>isLetter(r)&&(CDH.find(r)?.archiveRecord||r.archiveRecord||r.recordNumber)===code);
   if(letter)openReading(letter);
   else notice("Esta carta no está en el borrador actual. Podés consultarla en la cronología.");
 }
}
init();
})();

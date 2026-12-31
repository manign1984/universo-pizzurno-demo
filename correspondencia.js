"use strict";
// Colección común a la cronología y al editor. Solo se proyectan datos locales
// desde el editor, nunca se escriben en el catálogo original.
window.CDH = (() => {
  const {frame, letters} = window.CatalogoCDH ?? {frame:null,letters:[]};
  const byId = new Map(letters.map(r=>[r.id,r]));
  const byCode = new Map(letters.map(r=>[r.archiveRecord,r]));
  const byDrive = new Map(letters.map(r=>[r.pdfDriveId,r]));
  const pages = new Map(letters.map(r=>[r.id,Array.from({length:r.pdfPageCount},
    (_,i)=>"cdh/paginas/"+r.archiveRecord+"-"+(i+1)+".webp")]));
  const own = r => !!frame && r.archiveCollection === frame.archiveCollection;
  const forCode=q=>byCode.get(q.trim().toUpperCase());
  function find(r) {
    return byId.get(r.id) || (own(r) && byCode.get(r.archiveRecord || r.recordNumber));
  }
  // Una signatura también puede estar citada en una ficha o nota local.
  // El código procede del catálogo. I-111 y II-111 son piezas distintas.
  function searchTest(q) {
    const exact=forCode(q);
    if(!exact)return (_,text)=>text.includes(q);
    const pattern=new RegExp("\\b"+exact.archiveRecord+"\\b","i");
    return (record,text)=>find(record)===exact||pattern.test(text);
  }
  // Reconocer las importaciones antiguas sin reemplazar textos corregidos,
  // archivos, colores o posiciones. Los vínculos a una fuente siguen siendo válidos.
  function enrich(r, sources) {
    const original=find(r);
    if (!original || !["fuente","correspondencia"].includes(r.type)) return r;
    const next={...original,...r};
    if (!sources.has(r.id)) next.type="correspondencia";
    return next;
  }
  function prepareItems(records) {
    const sources=new Set(records.map(r=>r.source).filter(Boolean));
    return records.map(r=>enrich(r,sources));
  }
  function integrate(doc) {
    if (!frame || !letters.length || doc.cdhEdition) return doc;
    const items=prepareItems(doc.items);
    const ids=new Set(items.map(r=>r.id));
    const seen=new Set(items.map(find).filter(Boolean).map(r=>r.id));
    const currentFrame=items.find(r=>r.type==="marco" && own(r));
    const y=currentFrame?.y ?? items.find(r=>own(r))?.y ?? frame.y;
    const added=[];
    if(!currentFrame && !ids.has(frame.id))added.push({...frame,y});
    for(const letter of letters){
      if(!ids.has(letter.id) && !seen.has(letter.id))added.push({...letter,y});
    }
    items.unshift(...added);
    return {...doc,items,cdhEdition:1};
  }
  function source(r) {
    const original=r.pdfDriveId ? byDrive.get(r.pdfDriveId) : find(r);
    if(!original)return null;
    return {key:"cdh:"+original.id, id:original.pdfDriveId, pages:pages.get(original.id),facsimile:original.pdfFacsimile};
  }
  const $=id=>document.getElementById(id);
  function make(tag,text,cls){
    const node=document.createElement(tag);
    if(text!=null)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  }
  function button(text,fn,cls){
    const node=make("button",text,cls);
    node.type="button";node.onclick=fn;
    return node;
  }
  const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
  function mountReader(){
    $("letterReader").innerHTML=`    <header class="reader-head"><h2 id="readerTitle"></h2><div class="reader-actions"><a id="readerEdit" hidden>Editar carta</a><button type="button" id="readerInfo" hidden>Ficha</button><button type="button" id="readerClose" title="Cerrar y volver a la vista anterior" aria-label="Cerrar lectura y volver">×</button></div></header>
    <div class="reader-columns">
      <section class="reader-source" aria-label="Documento original">
        <div class="reader-subhead"><h3 id="readerOriginalLabel">Documento original</h3><a id="readerDrive" target="_blank" rel="noopener noreferrer" hidden>Abrir PDF</a></div>
        <div id="readerOriginal" class="reader-original" tabindex="0"></div>
        <footer class="reader-pagination"><button type="button" id="readerPrev" aria-label="Página anterior">‹</button><span id="readerPage" aria-live="polite"></span><button type="button" id="readerNext" aria-label="Página siguiente">›</button></footer>
      </section>
      <section class="reader-text" aria-label="Transcripción"><div class="reader-subhead"><h3>Transcripción</h3></div><div id="readerTranscript" tabindex="0"></div></section>
    </div>`;
  }
  
const originalLink=id=>"https://drive.google.com/file/d/"+id+"/view";
function envelope(color){
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 100 68");svg.style.cssText="width:100%;height:100%;overflow:visible;pointer-events:none";
 for(const [d,fill] of [["M2 2H98V66H2Z",color],["M2 66L50 28L98 66Z","#ffffff55"],["M2 2L45 37Q50 42 55 37L98 2Z","#ffffff88"]]){const p=document.createElementNS(svg.namespaceURI,"path");p.setAttribute("d",d);p.setAttribute("fill",fill);p.setAttribute("stroke","#493b29");p.setAttribute("stroke-width","2");svg.append(p)}return svg;
}
function archiveGroups(points,gap=40){
 const groups=[];
 for(const p of points.slice().sort((a,b)=>a.p.x-b.p.x||a.r.id.localeCompare(b.r.id))){
   const last=groups.at(-1);
   if(last&&p.p.x-last[0].p.x<gap)last.push(p);else groups.push([p]);
 }
 return groups;
}
function transcriptText(r){
 const text=r.body||"";
 const match=/^\s*Transcripción de trabajo\s*$/im.exec(text);
 return (match?text.slice(match.index+match[0].length):text).trim()||"No hay una transcripción incorporada.";
}
function renderPage(r,reading,src){
 const root=$("readerOriginal");
 if(reading.blob){URL.revokeObjectURL(reading.blob);reading.blob=null}
 root.replaceChildren();
 const link=$("readerDrive");link.hidden=!src.id;if(src.id)link.href=originalLink(src.id);
 $("readerOriginalLabel").textContent=src.facsimile?"Documento original":"Transcripción del CDH · sin facsímil";
 const prev=$("readerPrev"),next=$("readerNext"),status=$("readerPage");
 if(src.pages){
   reading.page=clamp(reading.page,0,src.pages.length-1);
   const data=src.pages[reading.page],pdf=data.startsWith("data:application/pdf;");
   if(pdf){
     const binary=atob(data.split(",")[1]);reading.blob=URL.createObjectURL(new Blob([Uint8Array.from(binary,c=>c.charCodeAt(0))],{type:"application/pdf"}));
     const frame=make("iframe");frame.title="PDF del documento";frame.src=reading.blob+"#page=1&view=Fit";root.append(frame);
   }else{
     const img=make("img");img.alt=r.title+" · página "+(reading.page+1);img.draggable=false;
     img.onerror=()=>{
       if(!root.contains(img))return;
       root.classList.remove("reader-expanded");
       const retry=button("Reintentar",()=>renderPage(r,reading,src));
       root.replaceChildren(make("p","No se pudo cargar esta página. Podés reintentar o abrir el PDF.","reader-empty"),retry);
     };
     img.src=data;
     const b=button("",()=>{img.classList.toggle("reader-full");root.classList.toggle("reader-expanded",img.classList.contains("reader-full"));b.setAttribute("aria-label",img.classList.contains("reader-full")?"Ajustar imagen":"Ampliar imagen")}, "reader-image-button");
     b.setAttribute("aria-label","Ampliar imagen");b.title="Clic para ampliar o ajustar";b.append(img);root.append(b);
   }
   prev.hidden=next.hidden=src.pages.length<2;prev.disabled=reading.page===0;next.disabled=reading.page>=src.pages.length-1;
   status.textContent=(pdf?"Archivo ":"Página ")+(reading.page+1)+" de "+src.pages.length;
 }else if(src.id){
   const frame=make("iframe");frame.title="PDF de Drive · "+r.title;frame.referrerPolicy="no-referrer";frame.src="https://drive.google.com/file/d/"+src.id+"/preview";root.append(frame);
   prev.hidden=next.hidden=true;status.textContent=src.count+" "+(src.count===1?"página":"páginas")+" · visor PDF";
 }else{
   prev.hidden=next.hidden=true;status.textContent="";
   root.append(make("p","Todavía no hay un facsímil individual vinculado.","reader-empty"));
   const b=button("Vincular índice documental",()=>{$("jsonFile").click()});root.append(b);
   if(r.url&&/^https?:\/\//i.test(r.url)){const a=make("a","Abrir fuente de referencia");a.href=r.url;a.target="_blank";a.rel="noopener noreferrer";root.append(a)}
 }
 root.classList.remove("reader-expanded");root.scrollTop=0;root.scrollLeft=0;
 reading.sourceKey=src.key;
}

  return {mountReader,frame,letters,own,forCode,find,searchTest,prepareItems,integrate,source,renderPage,transcriptText,envelope,archiveGroups,originalLink};
})();

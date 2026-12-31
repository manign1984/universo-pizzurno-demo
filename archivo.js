"use strict";
// La vista de consulta usa el catálogo del sitio, independiente del borrador.
window.Archivo = (()=>{
  const get=id=>document.getElementById(id);
  const text=(tag,cls,value)=>{
    const el=document.createElement(tag);
    el.className=cls;
    if(value)el.textContent=value;
    return el;
  };
  const records=CDH.letters.map(letter=>{
    const date=Draft.date(letter.start);
    const a={x:date.x,year:parseInt(letter.start,10)};
    return {
      id:letter.id,entity:letter.id, name:letter.title, type:"correspondencia",
      a,b:a,start:letter.start,end:letter.start,kind:letter.archiveRecord,
      activity:letter.topics, description:letter.body,letter
    };
  });
  window.PIZZURNO_DATA.records.push(...records);
  CDH.mountReader();
  const viewer=get("letterReader");
  const readerWindow=ReaderWindow.attach(viewer);
  let reading;
  function render(){
    CDH.renderPage(reading.letter,reading,CDH.source(reading.letter));
  }
  function read(record) {
    const r=record.letter;
    reading={letter:r,page:0};
    get("readerTitle").textContent=r.title;
    get("readerTranscript").textContent=CDH.transcriptText(r);
    get("readerTranscript").scrollTop=0;
    get("readerEdit").hidden=false;
    get("readerEdit").href="editor.html?carta="+encodeURIComponent(r.archiveRecord);
    render();
    viewer.showModal();
    readerWindow.layout();
    get("readerClose").focus();
  }
  get("readerClose").onclick=()=>viewer.close();
  get("readerPrev").onclick=()=>{reading.page--;render()};
  get("readerNext").onclick=()=>{reading.page++;render()};
  viewer.onclose=()=>{readerWindow.close();get("readerOriginal").replaceChildren();reading=null};
  function list(rs,body) {
    get("drawerType").textContent="Correspondencia · CDH";
    get("drawerTitle").textContent="Pizzurno y Romero Brest";
    get("drawerSubtitle").textContent=rs.length+" piezas. Elegí una para leerla.";
    for(const record of rs){
      const b=text("button","rec-tab cdh-entry");
      const label=text("span","");
      label.append(text("strong","",record.name),text("small","",record.activity));
      b.append(label,text("span","","›"));
      b.onclick=()=>read(record);
      body.append(b);
    }
  }
  // Las fechas permanecen en la misma escala que el eje biográfico. Solo
  // se agrupan las miniaturas, con el mismo criterio que usa el editor.
  function draw(canvas,root,d) {
    const records=canvas.world.letters;
    if(!records.length)return false;
    const y=canvas.project(1905,canvas.world.letterY,d).y;
    if(y+52<0 || y-52>d.h)return false;
    const points=records.map(r=>({r,p:canvas.project(r.a.x,canvas.world.letterY,d)}))
      .sort((a,b)=>a.p.x-b.p.x||a.r.id.localeCompare(b.r.id));
    const first=points[0].p.x,last=points.at(-1).p.x;
    if(first>d.w+20||last< -20)return false;
    const center=Math.min(d.w,Math.max(0,(first+last)/2));
    const width=Math.min(d.w-12,Math.max(296,last-first+58));
    const left=Math.max(6,Math.min(d.w-width-6,center-width/2));
    const band=text("div","cdh-band");
    Object.assign(band.style,{left:left+"px",width:width+"px",top:(y-52)+"px"});
    const heading=text("button","cdh-title","Pizzurno – Romero Brest · "+records.length+" "+(records.length===1?"pieza":"piezas"));
    heading.title=CDH.frame.title;
    heading.dataset.nodeId="fondo-cdh";
    heading.onclick=()=>canvas.opts.onOpen(points.map(p=>p.r));
    band.append(heading);root.append(band);
    const visible=points.filter(n=>n.p.x>=-15&&n.p.x<=d.w+15);
    const groups=CDH.archiveGroups(visible,47);
    for(const group of groups){
      const first=group[0],cluster=group.length>1;
      const icon=text("button","cdh-envelope");
      icon.type="button";icon.dataset.nodeId=first.r.id;
      icon.title=cluster?group.length+" piezas · "+first.r.name+" — "+group.at(-1).r.name:first.r.name;
      icon.setAttribute("aria-label",cluster?group.length+" piezas de correspondencia. Abrir listado a partir de "+first.r.name:"Leer "+first.r.name);
      icon.style.left=first.p.x+"px";icon.style.top=(y+1)+"px";
      icon.append(CDH.envelope(first.r.letter.color));
      if(cluster)icon.append(text("span","cdh-number",String(group.length)));
      icon.onclick=()=>canvas.opts.onOpen(group.map(n=>n.r));
      root.append(icon);
    }
    return true;
  }
  return {draw,read,list};
})();

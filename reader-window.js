"use strict";

// Coordenadas en píxeles de pantalla. Esta preferencia vive mientras esté
// abierta la página, fuera de la cámara, del borrador y de su historial.
const ReaderWindow=(()=>{
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
  function bounds(view){
    const x=(view.offsetLeft||0)+8,y=(view.offsetTop||0)+8;
    const w=Math.max(1,view.width-16),h=Math.max(1,view.height-16);
    return {x,y,w,h,minW:Math.min(w,340),minH:Math.min(h,255)};
  }
  function fit(rect,b){
    const w=clamp(rect.w,b.minW,b.w),h=clamp(rect.h,b.minH,b.h);
    return {x:clamp(rect.x,b.x,b.x+b.w-w),y:clamp(rect.y,b.y,b.y+b.h-h),w,h};
  }
  function adjust(start,edge,dx,dy,b){
    const r=fit(start,b);
    if(edge==="move")return fit({...r,x:r.x+dx,y:r.y+dy},b);
    // El lado opuesto sigue fijo incluso al alcanzar un límite.
    const right=r.x+r.w,bottom=r.y+r.h;
    if(edge.includes("w")){
      r.x=clamp(r.x+dx,b.x,right-b.minW);
      r.w=right-r.x;
    }
    if(edge.includes("n")){
      r.y=clamp(r.y+dy,b.y,bottom-b.minH);
      r.h=bottom-r.y;
    }
    if(edge.includes("e"))r.w=clamp(r.w+dx,b.minW,b.x+b.w-r.x);
    if(edge.includes("s"))r.h=clamp(r.h+dy,b.minH,b.y+b.h-r.y);
    return r;
  }
  function centered(b){
    const w=Math.min(1020,(b.w+16)*.95);
    const h=Math.min(820,(b.h+16)*(b.w+16<=620?.95:.84));
    return {x:b.x+(b.w-w)/2,y:b.y+(b.h-h)/2,w,h};
  }
  function attach(reader,initial=centered,onLayout){
    const head=reader.querySelector(".reader-head"),title=reader.querySelector("#readerTitle");
    const toggle=document.createElement("button");
    toggle.type="button";
    toggle.className="reader-max";
    reader.querySelector("#readerClose").before(toggle);
    const viewport=()=>bounds(window.visualViewport||{width:window.innerWidth,height:window.innerHeight});
    let manual=null,full=false,gesture=null,current=null;
    function layout(){
      if(reader.hidden||reader.matches("dialog:not([open])"))return;
      const b=viewport();
      current=fit(full?b:manual||initial(b),b);
      const {x,y,w,h}=current;
      Object.assign(reader.style,{left:x+"px",top:y+"px",width:w+"px",height:h+"px"});
      onLayout?.(current);
    }
    function stop(){
      if(!gesture)return;
      const {handle,id}=gesture;
      gesture=null;
      reader.removeAttribute("data-drag");
      if(handle.hasPointerCapture(id))handle.releasePointerCapture(id);
    }
    function maximize(value){
      stop();
      full=value;
      reader.classList.toggle("reader-maximized",full);
      toggle.title=full?"Restaurar tamaño de la ventana":"Maximizar ventana";
      toggle.setAttribute("aria-label",toggle.title);
      layout();
    }
    function reset(){manual=null;maximize(false)}
    toggle.onclick=()=>maximize(!full);
    head.title="Arrastrá para mover. Doble clic para restablecer tamaño y posición.";
    title.tabIndex=0;
    title.title=head.title+" Usá las flechas para mover, Mayús y flechas para cambiar el tamaño, o Inicio para restablecer.";
    title.setAttribute("aria-description",title.title);
    head.addEventListener("dblclick",e=>{
      if(!e.target.closest(".reader-actions"))reset();
    });
    title.addEventListener("keydown",e=>{
      if(e.ctrlKey||e.altKey||e.metaKey)return;
      if(e.key==="Home"){e.preventDefault();reset();return}
      const delta={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
      if(!delta||full)return;
      e.preventDefault();
      const [dx,dy]=delta;
      manual=fit(e.shiftKey?{...current,w:current.w+dx,h:current.h+dy}:
        {...current,x:current.x+dx,y:current.y+dy},viewport());
      layout();
    });
    function start(e,edge){
      if(full||gesture||e.button!==0||!e.isPrimary||e.target.closest(".reader-actions"))return;
      e.preventDefault();
      const handle=e.currentTarget;
      handle.setPointerCapture(e.pointerId);
      gesture={id:e.pointerId,handle,edge,start:current,x:e.clientX,y:e.clientY};
      reader.dataset.drag=edge;
    }
    head.addEventListener("pointerdown",e=>start(e,"move"));
    for(const edge of ["n","s","e","w","nw","ne","sw","se"]){
      const grip=document.createElement("span");
      grip.className="reader-grip";
      grip.dataset.edge=edge;
      grip.title="Arrastrá para cambiar el tamaño";
      grip.setAttribute("aria-hidden","true");
      grip.addEventListener("pointerdown",e=>start(e,edge));
      reader.append(grip);
    }
    function move(e){
      if(gesture?.id!==e.pointerId)return;
      const {start,edge,x,y}=gesture;
      if(e.clientX===x&&e.clientY===y&&current===start)return;
      manual=adjust(start,edge,e.clientX-x,e.clientY-y,viewport());
      layout();
    }
    reader.addEventListener("pointermove",move);
    reader.addEventListener("pointerup",e=>{if(gesture?.id===e.pointerId){move(e);stop()}});
    for(const event of ["pointercancel","lostpointercapture"]){
      reader.addEventListener(event,e=>{if(gesture?.id===e.pointerId)stop()});
    }
    window.addEventListener("blur",stop);
    window.addEventListener("resize",layout);
    window.visualViewport?.addEventListener("resize",layout);
    window.visualViewport?.addEventListener("scroll",layout);
    maximize(false);
    return {layout,close:()=>maximize(false)};
  }
  return {attach,bounds,fit,adjust,centered};
})();
if(typeof module!=="undefined")module.exports=ReaderWindow;

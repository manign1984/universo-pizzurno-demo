"use strict";

/* DOM renderer and input controller for the fixed 2D TimelineWorld.
   All coordinates and camera transformations live in independent modules.
   Cards remain readable screen-space labels anchored to world-space pins. */
class TimelineCanvas {
  constructor(stage, options) {
    this.stage = stage;
    this.opts = options;
    this.minYear = options.minYear ?? 1865;
    this.maxYear = options.maxYear ?? 1943;
    this.axisH = 0;
    this.maxZoom = 24;
    this.monthNames = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
    this.world = new window.TimelineWorld(options.records??[],{
      minYear:this.minYear,maxYear:this.maxYear,positions:options.positions??{}
    });
    this.engine = new window.TimelineCamera(this.world.bounds,{
      width:stage.clientWidth,height:stage.clientHeight,maxZoom:this.maxZoom
    });
    this.records = [];
    this.period = "all";
    this.frame = 0;
    this.animation = 0;
    this.pointers = new Map();
    this.suppressClick = false;
    this.dragged = false;
    this.lastLevel = "";
    this.layers = {
      background: stage.querySelector(".scene-background"),
      content: stage.querySelector(".scene-content"),
      empty: stage.querySelector(".scene-empty")
    };
    this.map = document.getElementById("sceneMinimap");
    this.mapGrid = this.map.querySelector(".mini-grid");
    this.rulerTicks = this.map.querySelector(".ruler-ticks");
    this.mapReadout = document.getElementById("sceneRange");
    this.feedback = document.getElementById("sceneLevel");
    this.zoneLabel = document.getElementById("sceneZone");
    this.stage.addEventListener("wheel", e => this.wheel(e), {passive:false});
    this.stage.addEventListener("pointerdown", e => this.pointerDown(e));
    this.stage.addEventListener("pointermove", e => this.pointerMove(e));
    this.stage.addEventListener("pointerup", e => this.pointerUp(e));
    this.stage.addEventListener("pointercancel", e => this.pointerUp(e));
    this.stage.addEventListener("pointerleave",e=>{if(!this.dragged)this.pointerUp(e)});
    this.stage.addEventListener("lostpointercapture", e => this.pointerUp(e));
    this.stage.addEventListener("click", e => {
      if(this.suppressClick){e.preventDefault();e.stopImmediatePropagation();this.suppressClick=false;}
    }, true);
    this.stage.addEventListener("dblclick",e=>{
      if(e.target.closest("button")) return;
      const p=this.local(e); this.zoomAt(this.camera.z*1.85,p.x,p.y,true);
    });
    this.stage.addEventListener("keydown",e=>this.key(e));
    this.map.addEventListener("pointerdown",e=>{
      if(e.pointerType==="mouse"&&e.button!==0)return;
      if(this.mapDrag)return;
      if(this.animation){cancelAnimationFrame(this.animation);this.animation=0}
      this.map.setPointerCapture(e.pointerId);
      this.mapDrag={id:e.pointerId,start:e.clientX,last:e.clientX,moved:false};
    });
    this.map.addEventListener("pointermove",e=>{
      const drag=this.mapDrag;
      if(!drag||drag.id!==e.pointerId)return;
      if(!drag.moved&&Math.abs(e.clientX-drag.start)<4)return;
      drag.moved=true;this.map.classList.add("is-dragging");
      this.pan(e.clientX-drag.last,0);drag.last=e.clientX;
    });
    const finishMini=e=>{
      const drag=this.mapDrag;if(!drag||drag.id!==e.pointerId)return;
      this.mapDrag=null;this.map.classList.remove("is-dragging");
      if(e.type==="pointerup"&&!drag.moved){
        const d=this.dimensions(),x=e.clientX-this.map.getBoundingClientRect().left;
        this.moveTo({...this.camera,x:this.unproject(x,d.h/2,d).x},true);
      }
    };
    this.map.addEventListener("pointerup",finishMini);
    this.map.addEventListener("pointercancel",finishMini);
    this.map.addEventListener("lostpointercapture",finishMini);
    this.map.addEventListener("wheel",e=>{
      e.preventDefault();
      const d=this.dimensions();
      const unit=e.deltaMode===1?16:e.deltaMode===2?d.h:1;
      if(!e.ctrlKey&&(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)*1.1)){
        this.pan(-(Math.abs(e.deltaX)>0?e.deltaX:e.deltaY)*unit,0);return;
      }
      const x=e.clientX-this.map.getBoundingClientRect().left;
      this.zoomAt(this.camera.z*Math.exp(-Math.max(-280,Math.min(280,e.deltaY*unit))*.0025),x,d.h/2,false);
    },{passive:false});
    this.map.addEventListener("keydown",e=>this.key(e));
    if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>{this.syncViewport();this.schedule()}).observe(stage);
  }
  get camera(){return this.engine.pose}
  syncViewport(){
    const w=this.stage.clientWidth,h=this.stage.clientHeight;
    if(w&&h&&(this.engine.viewport.w!==w||this.engine.viewport.h!==h))this.engine.setViewport(w,h);
  }
  dimensions(z=this.camera.z){return this.engine.metrics(z)}
  level(z=this.camera.z){return z<1.75?0:z<4?1:2}
  levelName(z=this.camera.z){return ["Panorama","Exploración","Detalle"][this.level(z)]}
  local(e){const r=this.stage.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
  project(x,y,d=this.dimensions()){return this.engine.project(x,y,d)}
  unproject(x,y,d=this.dimensions()){return this.engine.unproject(x,y,d)}
  edges(d=this.dimensions()){return this.engine.edges(d)}
  setRecords(records,{reset=false,period="all",search=""}={}){
    this.syncViewport();
    this.world.show(records);
    this.records=this.world.visibleRecords;
    const changed=this.period!==period;
    this.period=period;
    if(reset||changed){
      if(period!=="all"){
        const start=+period;
        this.focusRange(start,Math.min(start+10,this.maxYear),false);
      }else if(search.trim()&&this.records.length){
        const starts=this.records.map(r=>this.world.start(r));
        const ends=this.records.map(r=>this.world.end(r));
        this.focusRange(Math.min(...starts)-1,Math.max(...ends)+1,false);
      }else this.fit(false);
    }else this.schedule();
  }
  fit(animate=true){this.moveTo(this.engine.fitPose(),animate)}
  nodes(z=this.camera.z){
    return this.world.nodes(this.level(z),this.engine.viewport.w<600);
  }
  cardSize(item,d,level){
    return {w:level===0?Math.min(158,Math.max(105,d.sx*(d.w<600?20:10)-24)):level===1?188:238,
      h:level===0?100:level===1?111:165};
  }
  focusY(item){
    // Center the world pin, not the screen label, so subsequent centered
    // zooms continue to inspect the same fixed location.
    return item?.y??this.engine.fitPose().y;
  }
  focusRange(a,b,animate=true){
    const span=Math.max(4,b-a);
    const z=this.engine.clampZoom((this.maxYear-this.minYear)/(span+5)*.87);
    const x=(a+b)/2;
    const matches=this.nodes(z).filter(n=>n.records.some(r=>this.world.start(r)<b&&this.world.end(r)>=a));
    const target=matches.sort((p,q)=>Math.abs(p.x-x)-Math.abs(q.x-x))[0];
    this.moveTo({x,y:z===1?this.engine.fitPose().y:this.focusY(target),z},animate);
  }
  focusNode(item){
    // An intentional navigation to a group can reframe the camera. A manual
    // wheel/pinch never invokes this function or changes the world layout.
    const z=this.camera.z,targetZ=this.engine.clampZoom(Math.max(z<1.75?2.4:4.2,z*1.6));
    const ids=new Set(item.records.map(r=>r.id));
    const candidates=this.nodes(targetZ).filter(n=>n.records.some(r=>ids.has(r.id)));
    const chosen=candidates.sort((a,b)=>Math.abs(a.x-item.x)-Math.abs(b.x-item.x)||Math.abs(a.y-item.y)-Math.abs(b.y-item.y))[0]??item;
    this.moveTo({x:chosen.x,y:this.focusY(chosen),z:targetZ},true);
  }
  stopAnimation(){
    if(this.animation){cancelAnimationFrame(this.animation);this.animation=0}
  }
  tween(poseAt,animate=true){
    this.stopAnimation();
    if(!animate||window.matchMedia("(prefers-reduced-motion: reduce)").matches){
      this.engine.setPose(poseAt(1));this.schedule();return;
    }
    const t0=performance.now(),duration=280;
    const tick=now=>{
      const k=Math.min(1,(now-t0)/duration),t=1-Math.pow(1-k,3);
      this.engine.setPose(poseAt(t));this.schedule();
      if(k<1)this.animation=requestAnimationFrame(tick);else this.animation=0;
    };
    this.animation=requestAnimationFrame(tick);
  }
  moveTo(target,animate=true){
    const source={...this.camera},end=this.engine.constrain(target);
    this.tween(t=>({x:source.x+(end.x-source.x)*t,y:source.y+(end.y-source.y)*t,
      z:source.z*Math.pow(end.z/source.z,t)}),animate);
  }
  zoomAt(z,x,y,animate=false,to={x,y}){
    this.syncViewport();
    const source={...this.camera},from={x,y},target=this.engine.clampZoom(z);
    const anchor=this.engine.unproject(x,y,this.dimensions(source.z),source);
    // Recompute from the same anchor on every animation frame; linear
    // interpolation of camera centers would otherwise drift under the cursor.
    this.tween(t=>this.engine.anchoredPose(anchor,source.z*Math.pow(target/source.z,t),
      {x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t}),animate);
  }
  zoomBy(mult){const d=this.dimensions();this.zoomAt(this.camera.z*mult,d.w/2,d.h/2,true)}
  setZoom(z){const d=this.dimensions();this.zoomAt(+z,d.w/2,d.h/2,false)}
  pan(dx,dy){
    this.stopAnimation();this.engine.setPose(this.engine.panPose(dx,dy));this.schedule();
  }
  wheel(e){
    e.preventDefault();
    const unit=e.deltaMode===1?16:e.deltaMode===2?this.stage.clientHeight:1;
    if(!e.ctrlKey&&(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)*1.1)){
      this.pan(-(Math.abs(e.deltaX)>0?e.deltaX:e.deltaY)*unit,0);return;
    }
    const p=this.local(e);
    const f=Math.exp(-Math.max(-280,Math.min(280,e.deltaY*unit))*.0025);
    this.zoomAt(this.camera.z*f,p.x,p.y,false);
  }
  pointerDown(e){
    if(e.pointerType==="mouse"&&e.button!==0)return;
    if(this.animation){cancelAnimationFrame(this.animation);this.animation=0}
    const p=this.local(e);this.pointers.set(e.pointerId,{...p,startX:p.x,startY:p.y});
    if(this.pointers.size===1){this.dragged=false;this.suppressClick=false}
    if(this.pointers.size>1){this.dragged=true;this.stage.classList.add("is-dragging");for(const id of this.pointers.keys())try{this.stage.setPointerCapture(id)}catch{}}
  }
  pointerMove(e){
    const prev=this.pointers.get(e.pointerId);if(!prev)return;
    const p=this.local(e);this.pointers.set(e.pointerId,{...prev,...p});
    if(this.pointers.size>=2){
      const other=[...this.pointers.entries()].find(([id])=>id!==e.pointerId)[1];
      const dist=Math.hypot(prev.x-other.x,prev.y-other.y),next=Math.hypot(p.x-other.x,p.y-other.y);
      const x=(prev.x+other.x)/2,y=(prev.y+other.y)/2;
      const targetX=(p.x+other.x)/2,targetY=(p.y+other.y)/2;
      if(dist>5&&next>5)this.zoomAt(this.camera.z*next/dist,x,y,false,{x:targetX,y:targetY});
      else this.pan(targetX-x,targetY-y);
      return;
    }
    if(!this.dragged&&Math.hypot(p.x-prev.startX,p.y-prev.startY)>5){
      this.dragged=true;this.stage.classList.add("is-dragging");
      try{this.stage.setPointerCapture(e.pointerId)}catch{}
      this.pan(p.x-prev.startX,p.y-prev.startY);
    }else if(this.dragged)this.pan(p.x-prev.x,p.y-prev.y);
  }
  pointerUp(e){
    if(!this.pointers.has(e.pointerId))return;
    this.pointers.delete(e.pointerId);
    if(this.dragged){this.suppressClick=true;setTimeout(()=>{this.suppressClick=false},260)}
    if(!this.pointers.size){this.stage.classList.remove("is-dragging");this.dragged=false}
    else for(const p of this.pointers.values()){p.startX=p.x;p.startY=p.y}
  }
  key(e){
    const actions={ArrowLeft:()=>this.pan(120,0),ArrowRight:()=>this.pan(-120,0),ArrowUp:()=>this.pan(0,100),ArrowDown:()=>this.pan(0,-100),"+":()=>this.zoomBy(1.5),"=":()=>this.zoomBy(1.5),"-":()=>this.zoomBy(1/1.5),"0":()=>this.fit()};
    if(actions[e.key]){e.preventDefault();actions[e.key]()}
  }
  schedule(){if(!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=0;this.draw()})}
  make(tag,cls,str){
    const n=document.createElement(tag);if(cls)n.className=cls;if(str!==undefined)n.textContent=str;return n;
  }
  position(node,{left,top,width,height}){for(const [key,val] of Object.entries({left,top,width,height}))if(Number.isFinite(val))node.style[key]=val+"px";return node}
  describe(item){
    if(item.cluster){
      const count=item.records.length;
      const representative=item.records.find(r=>r.featured===true)??item.records[0];
      return {label:"Acercar "+count+" "+(count===1?"registro":"registros")+" de "+item.lane+" de "+Math.floor(item.start)+" a "+(Math.ceil(item.end)-1),
        title:representative.name+" · "+(count===1?"1 registro":count+" registros")+" · Acercar",
        activate:()=>this.focusNode(item),representative,count};
    }
    const r=item.record,date=this.opts.dateText(r);
    return {label:"Abrir ficha de "+r.name+", "+date,title:r.name+" · "+date,activate:()=>this.opts.onOpen([r]),date};
  }
  identify(el,item){
    el.dataset.nodeId=item.id;
    el.dataset.worldX=String(item.x);el.dataset.worldY=String(item.y);
  }
  createCard(item,box,level,typeClass,info){
    const card=this.make("button","scene-card "+typeClass+" level-"+level+(item.cluster?" cluster-card":""));
    card.type="button";
    this.position(card,{left:box.left,top:box.top,width:box.width,height:box.height});
    this.identify(card,item);
    if(item.cluster){
      card.append(this.make("div","scene-card-date",Math.floor(item.start)+"–"+(Math.ceil(item.end)-1)));
      card.append(this.make("div","scene-card-title",info.representative.name),
        this.make("div","scene-card-sub",info.count===1?"1 registro":info.count+" registros · acercar"),
        this.make("span","scene-card-action","＋"));
    }else{
      const r=item.record;
      card.append(this.make("div","scene-card-date",info.date),
        this.make("div","scene-card-title",r.name),
        this.make("div","scene-card-sub",r.kind||r.activity||r.category||"Registro"));
      if(level===2)card.append(this.make("p","scene-card-note",r.description||r.notes||"Abrí la ficha para ver más información."),this.make("span","scene-card-open","Ver ficha →"));
      if(r.certainty==="Inferida")card.classList.add("inferred");
    }
    card.setAttribute("aria-label",info.label);card.title=info.title;card.addEventListener("click",info.activate);
    return card;
  }
  draw(){
    if(!this.stage.clientWidth||!this.stage.clientHeight)return;
    this.syncViewport();
    const d=this.dimensions(),v=this.edges(d),level=this.level();
    const result=this.make("div","scene-nodes"),background=document.createDocumentFragment();
    // Diagnostic coordinates describe the same camera used by the ruler.
    Object.assign(this.stage.dataset,{cameraX:String(this.camera.x),cameraY:String(this.camera.y),cameraZoom:String(this.camera.z)});
    const scale=this.timeScale(d.sx),ticks=this.timeTicks(v,scale,d);
    for(const tick of ticks){
      const line=this.make("div","scene-gridline"+(tick.major?" major":""));
      this.position(line,{left:tick.x,top:0,height:d.h});background.append(line);
    }
    const occupied=[];
    for(const band of this.world.visibleBands){
      const a=this.project(0,band.top,d).y,b=this.project(0,band.bottom,d).y;
      if(b<0||a>d.h)continue;
      const typeClass=band.type==="persona"?"people":"institutions";
      const el=this.make("div","scene-band "+typeClass);
      this.position(el,{left:0,top:Math.max(0,a),width:d.w,height:Math.min(d.h,b)-Math.max(0,a)});background.append(el);
      const label=this.make("div","scene-band-label "+typeClass);
      label.append(this.make("span","band-dot"),this.make("span","",band.type==="persona"?"Personas":"Instituciones"),this.make("span","band-count",String(band.count)));
      const top=Math.max(8,a+9);
      if(top<d.h-15){this.position(label,{left:14,top});result.append(label);occupied.push({left:14,right:168,top,bottom:top+27});}
    }
    const candidates=[];
    for(const item of this.nodes()){
      const anchor=this.project(item.x,item.y,d),size=this.cardSize(item,d,level);
      const box={left:anchor.x-size.w/2,top:anchor.y-size.h-7,width:size.w,height:size.h,
        right:anchor.x+size.w/2,bottom:anchor.y-7};
      const xa=item.cluster?this.project(item.start,item.y,d).x:anchor.x;
      const xb=this.project(item.end??item.x,item.y,d).x;
      const railVisible=anchor.y>=-6&&anchor.y<=d.h+6&&Math.max(xa,xb)>=0&&Math.min(xa,xb)<=d.w;
      const cardVisible=box.left<d.w&&box.right>0&&box.top<d.h&&box.bottom>0;
      const pinVisible=anchor.x>=0&&anchor.x<=d.w&&anchor.y>=0&&anchor.y<=d.h;
      if(!railVisible&&!cardVisible&&!pinVisible)continue;
      candidates.push({item,anchor,box,xa,xb,railVisible,cardVisible,pinVisible});
    }
    // Do not reflow rows to handle collisions. Keep the original pin in the
    // exact world location and hide only redundant labels on crowded screens.
    const intersects=(a,b)=>a.left<b.right+3&&a.right>b.left-3&&a.top<b.bottom+3&&a.bottom>b.top-3;
    candidates.sort((a,b)=>Number(!!b.item.records.some(r=>r.featured))-Number(!!a.item.records.some(r=>r.featured))||
      a.item.x-b.item.x||a.item.id.localeCompare(b.item.id));
    for(const c of candidates){
      const {item,anchor,box,xa,xb,railVisible,cardVisible,pinVisible}=c;
      const typeClass=item.lane==="persona"?"people":"institutions",info=this.describe(item);
      const style=item.cluster?" cluster":item.record?.certainty==="Inferida"?" inferred":"";
      if(railVisible){
        const rail=this.make("div","scene-rail "+typeClass+style);
        this.position(rail,{left:Math.min(xa,xb),top:anchor.y,width:Math.max(6,Math.abs(xb-xa))});
        result.append(rail);
      }
      const showCard=cardVisible&&!occupied.some(other=>intersects(box,other));
      if(pinVisible){
        const pin=this.make(showCard?"span":"button","scene-pin "+typeClass+style+(showCard?"":" pin-action"));
        this.position(pin,{left:anchor.x,top:anchor.y});this.identify(pin,item);
        if(showCard)pin.setAttribute("aria-hidden","true");
        else{pin.type="button";pin.title=info.title;pin.setAttribute("aria-label",info.label);pin.addEventListener("click",info.activate)}
        result.append(pin);
      }
      if(showCard){occupied.push(box);result.append(this.createCard(item,box,level,typeClass,info))}
    }
    const focused=this.layers.content.contains(document.activeElement)?document.activeElement.dataset.nodeId:null;
    this.layers.background.replaceChildren(background);
    this.layers.content.replaceChildren(result);
    if(focused){
      const replacement=[...result.querySelectorAll("button[data-node-id]")].find(b=>b.dataset.nodeId===focused);
      (replacement??this.stage).focus({preventScroll:true});
    }
    this.layers.empty.hidden=candidates.length>0;
    this.layers.empty.textContent=this.records.length?"No hay registros en esta región. Arrastrá el lienzo o restablecé la vista.":"No hay registros con fechas que coincidan con los filtros.";
    this.drawRuler(v,scale,ticks,d);
    this.zoneLabel.textContent=this.levelName();
    if(this.lastLevel!==this.levelName()){
      this.feedback.textContent=["Decenios agrupados","Vínculos y fechas","Fichas individuales"][level];this.lastLevel=this.levelName();
    }
    this.opts.onZoom?.(this.camera.z,level);
  }
  timeScale(pxPerYear){
    // Choose spacing by screen pixels, not by arbitrary zoom percentages.
    // Monthly subdivisions start when individual marks are distinguishable.
    if(pxPerYear>=84){
      const monthSpacing=pxPerYear/12;
      const labelEvery=[1,2,3,6,12].find(n=>n*monthSpacing>=31)??12;
      return {months:true,tickMonths:1,labelMonths:labelEvery};
    }
    const labelYears=[1,2,5,10,20,50].find(n=>n*pxPerYear>=36)??50;
    const tickYears=[1,2,5,10,20,50].find(n=>n*pxPerYear>=8)??50;
    return {months:false,tickMonths:tickYears*12,labelMonths:labelYears*12};
  }
  timeTicks(v,scale,d){
    // Integer month indices prevent accumulated fractional-year rounding.
    const step=scale.tickMonths;
    const first=Math.ceil(Math.max(this.minYear*12,v.left*12-1e-7)/step)*step;
    const last=Math.min(this.maxYear*12-1,v.right*12+1e-7);
    const ticks=[];
    for(let month=first;month<=last;month+=step){
      const year=Math.floor(month/12),m=month%12;
      const x=this.project(month/12,0,d).x;
      if(x<-.1||x>d.w+.1)continue;
      const major=scale.months?m===0:month%scale.labelMonths===0;
      ticks.push({x,year,m,major,
        yearLabel:m===0&&(scale.months||major),
        monthLabel:scale.months&&m%scale.labelMonths===0});
    }
    return ticks;
  }
  drawRuler(v,scale,ticks,d){
    const f=document.createDocumentFragment(),marks=document.createDocumentFragment();
    this.map.classList.toggle("monthly-scale",scale.months);
    for(const tick of ticks){
      const mark=this.make("span","ruler-mark"+(tick.major?" major":""));
      this.position(mark,{left:tick.x});f.append(mark);
      if(tick.yearLabel&&tick.x>=17&&tick.x<=d.w-17){
        const label=this.make("span","ruler-year",String(tick.year));
        this.position(label,{left:tick.x});f.append(label);
      }
      if(tick.monthLabel&&tick.x>=13&&tick.x<=d.w-13){
        const label=this.make("span","ruler-month",this.monthNames[tick.m]);
        this.position(label,{left:tick.x});f.append(label);
      }
    }
    // Data marks follow the same coordinate system. Group by screen pixels
    // when records overlap, preserving both colors and the data's precision.
    const counts=new Map();
    for(const r of this.records){
      const date=r.a??r.b;if(!date)continue;
      const x=this.project(date.x,0,d).x;
      if(x<0||x>d.w)continue;
      const bin=Math.floor(x/5),key=bin+"/"+r.type;
      const current=counts.get(key)??{x,n:0,type:r.type};
      current.n++;counts.set(key,current);
    }
    const max=Math.max(1,...[...counts.values()].map(n=>n.n));
    for(const {x,n,type} of counts.values()){
      const mark=this.make("span","mini-point "+(type==="persona"?"people":"institutions"));
      this.position(mark,{left:x,height:2+3*n/max});marks.append(mark);
    }
    this.rulerTicks.replaceChildren(f);
    this.mapGrid.replaceChildren(marks);
    const lo=Math.max(this.minYear,v.left),hi=Math.min(this.maxYear,v.right);
    const first=Math.max(this.minYear*12,Math.floor(lo*12+1e-7));
    const last=Math.min(this.maxYear*12-1,Math.max(first,Math.ceil(hi*12-1e-7)-1));
    const dateString=n=>this.monthNames[n%12]+" "+Math.floor(n/12);
    const range=scale.months?dateString(first)+" – "+dateString(last):Math.floor(first/12)+"–"+Math.floor(last/12);
    this.mapReadout.textContent=range;
    this.map.setAttribute("aria-valuetext",range);
    this.map.setAttribute("aria-valuenow",String(Math.max(this.minYear,Math.min(this.maxYear-1,Math.floor(this.camera.x)))));
  }
}
window.TimelineCanvas=TimelineCanvas;

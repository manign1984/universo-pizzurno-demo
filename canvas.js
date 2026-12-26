"use strict";

/* A 2D camera, not a 3D scene. The x coordinate is time; the y coordinate is
   the spatial arrangement of the cards. Labels remain readable as we zoom. */
class TimelineCanvas {
  constructor(stage, options) {
    this.stage = stage;
    this.opts = options;
    this.minYear = options.minYear ?? 1865;
    this.maxYear = options.maxYear ?? 1943;
    this.baseHeight = 540;
    this.axisH = 0;
    this.maxZoom = 24;
    this.monthNames = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
    this.camera = { x: (this.minYear+this.maxYear)/2, y: this.baseHeight/2, z: 1 };
    this.records = [];
    this.period = "all";
    this.frame = 0;
    this.animation = 0;
    this.pointers = new Map();
    this.suppressClick = false;
    this.dragged = false;
    this.layout = null;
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
    if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>{this.layout=null;this.schedule()}).observe(stage);
  }
  dimensions(z=this.camera.z){
    const w=this.stage.clientWidth,h=this.stage.clientHeight;
    const pad=Math.min(76,Math.max(24,w*.058));
    const bh=Math.max(100,h-this.axisH);
    return {w,h,bh,sx:Math.max(1,(w-pad*2)/(this.maxYear-this.minYear))*z,sy:bh/this.baseHeight*Math.min(z,9),pad};
  }
  level(z=this.camera.z){return z<1.75?0:z<4?1:2}
  levelName(z=this.camera.z){return ["Panorama","Exploración","Detalle"][this.level(z)]}
  local(e){const r=this.stage.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
  project(x,y,d=this.dimensions()){return {x:(x-this.camera.x)*d.sx+d.w/2,y:(y-this.camera.y)*d.sy+this.axisH+d.bh/2}}
  unproject(x,y,d=this.dimensions()){return{x:this.camera.x+(x-d.w/2)/d.sx,y:this.camera.y+(y-this.axisH-d.bh/2)/d.sy}}
  edges(d=this.dimensions()){const a=this.unproject(0,this.axisH,d),b=this.unproject(d.w,d.h,d);return{left:a.x,right:b.x,top:a.y,bottom:b.y}}
  clamp(){
    const d=this.dimensions();
    if(!d.w||!d.h)return;
    const l=this.layout ?? this.getLayout(d);
    const halfX=d.w/(2*d.sx), halfY=d.bh/(2*d.sy);
    const padYear=Math.min(10,(d.pad+125)/d.sx);
    const lo=this.minYear-padYear,hi=this.maxYear+padYear;
    const clampMid=(v,a,b,half)=>b-a<=2*half?(a+b)/2:Math.max(a+half,Math.min(b-half,v));
    this.camera.x=clampMid(this.camera.x,lo,hi,halfX);
    this.camera.y=clampMid(this.camera.y,-10,l.height+12,halfY);
  }
  setRecords(records,{reset=false,period="all",search=""}={}){
    this.records=records.slice();
    this.layout=null;
    const changed=this.period!==period;
    this.period=period;
    if(reset||changed){
      if(period!=="all"){
        const start=+period;
        this.focusRange(start,Math.min(start+10,this.maxYear),false);
      }else if(search.trim()&&records.length){
        const starts=records.map(r=>this.start(r));
        const ends=records.map(r=>this.end(r));
        const a=Math.min(...starts), b=Math.max(...ends);
        this.focusRange(a-1,b+1,false);
      }else this.fit(false);
    }else this.schedule();
  }
  start(r){return r.a?.x??r.b?.x??this.minYear}
  end(r){return Math.max(this.start(r),r.b?.x??this.start(r))}
  fit(animate=true){this.moveTo({x:(this.minYear+this.maxYear)/2,y:this.baseHeight/2,z:1},animate)}
  layoutAt(z){
    const saved=this.camera.z,oldLayout=this.layout;this.camera.z=z;this.layout=null;
    const d=this.dimensions(z),layout=this.getLayout(d);
    this.camera.z=saved;this.layout=oldLayout;
    return {layout,d};
  }
  targetY(r,z,x){
    const {layout,d}=this.layoutAt(z);
    const ids=new Set(r.map(i=>i.id));
    const matches=layout.items.filter(i=>i.records.some(j=>ids.has(j.id)));
    const item=matches.sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x))[0];
    return item?item.y+item.h/(2*d.sy):this.baseHeight/2;
  }
  focusRange(a,b,animate=true){
    const span=Math.max(4,b-a);
    const z=Math.max(1,Math.min(this.maxZoom,(this.maxYear-this.minYear)/(span+5)*.87));
    const x=(a+b)/2, matches=this.records.filter(r=>this.start(r)<b&&this.end(r)>=a);
    this.moveTo({x,y:z===1?this.baseHeight/2:this.targetY(matches,z,x),z},animate);
  }
  focusNode(item){
    const z=this.camera.z;
    const target=Math.min(this.maxZoom,Math.max(z<1.75?2.4:4.2,z*1.6));
    this.moveTo({x:item.x,y:this.targetY(item.records,target,item.x),z:target},true);
  }
  moveTo(target,animate=true){
    if(this.animation)cancelAnimationFrame(this.animation);
    const source={...this.camera}; target.z=Math.max(1,Math.min(this.maxZoom,target.z));
    if(!animate||window.matchMedia("(prefers-reduced-motion: reduce)").matches){
      this.camera={...target};this.layout=null;this.clamp();this.schedule();return;
    }
    const t0=performance.now(),duration=280;
    const tick=now=>{
      const k=Math.min(1,(now-t0)/duration),t=1-Math.pow(1-k,3);
      this.camera={x:source.x+(target.x-source.x)*t,y:source.y+(target.y-source.y)*t,z:source.z*Math.pow(target.z/source.z,t)};
      this.layout=null;this.clamp();this.schedule();
      if(k<1)this.animation=requestAnimationFrame(tick);else this.animation=0;
    };
    this.animation=requestAnimationFrame(tick);
  }
  zoomAt(z,x,y,animate=false){
    z=Math.max(1,Math.min(this.maxZoom,z));
    const old=this.unproject(x,y),next=this.dimensions(z);
    const target={z,x:old.x-(x-next.w/2)/next.sx,y:old.y-(y-this.axisH-next.bh/2)/next.sy};
    // At semantic transitions, row packing changes. If a zoom would leave
    // every card of the visible time slice off-screen vertically, bring
    // the nearest one into view without changing the requested time/zoom.
    if(z>this.camera.z&&this.level(z)>0)this.keepDetailsInView(target,next);
    this.moveTo(target,animate);
  }
  keepDetailsInView(target,d){
    const {layout}=this.layoutAt(target.z);
    const left=target.x-d.w/(2*d.sx),right=target.x+d.w/(2*d.sx);
    const candidates=layout.items.filter(item=>{
      const half=item.w/(2*d.sx);
      return item.x+half>=left&&item.x-half<=right;
    });
    if(!candidates.length)return;
    const halfY=d.bh/(2*d.sy),top=target.y-halfY,bottom=target.y+halfY;
    if(candidates.some(item=>item.y+item.h/d.sy>top&&item.y<bottom))return;
    const center=item=>item.y+item.h/(2*d.sy);
    candidates.sort((a,b)=>Math.abs(center(a)-target.y)-Math.abs(center(b)-target.y)||Math.abs(a.x-target.x)-Math.abs(b.x-target.x));
    target.y=center(candidates[0]);
  }
  zoomBy(mult){const d=this.dimensions();this.zoomAt(this.camera.z*mult,d.w/2,this.axisH+d.bh/2,true)}
  setZoom(z){const d=this.dimensions();this.zoomAt(+z,d.w/2,this.axisH+d.bh/2,false)}
  pan(dx,dy){
    if(this.animation){cancelAnimationFrame(this.animation);this.animation=0}
    const d=this.dimensions();this.camera.x-=dx/d.sx;this.camera.y-=dy/d.sy;this.clamp();this.schedule();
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
      if(dist>5&&next>5)this.zoomAt(this.camera.z*next/dist,x,y,false);
      this.pan(targetX-x,targetY-y);return;
    }
    if(!this.dragged&&Math.hypot(p.x-prev.startX,p.y-prev.startY)>5){
      this.dragged=true;this.stage.classList.add("is-dragging");
      try{this.stage.setPointerCapture(e.pointerId)}catch{}
    }
    if(this.dragged)this.pan(p.x-prev.x,p.y-prev.y);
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
  itemsFor(type,level,d){
    const rs=this.records.filter(r=>r.type===type).sort((a,b)=>this.start(a)-this.start(b)||String(a.name).localeCompare(String(b.name),"es"));
    const decade=d.w<600?20:10;
    const bin=level===0?decade:level===1?3:0;
    if(!bin)return rs.map(r=>({record:r,records:[r],x:this.start(r),end:this.end(r),lane:type}));
    const groups=new Map();
    for(const r of rs){const key=Math.floor(this.start(r)/bin)*bin;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r)}
    return [...groups].map(([start,records])=>{
      if(records.length===1&&level===1){const r=records[0];return{record:r,records,x:this.start(r),end:this.end(r),lane:type}}
      const lo=Math.max(start,this.minYear),hi=Math.min(start+bin,this.maxYear);
      return {cluster:true,records,x:(lo+hi)/2,start:lo,end:hi,lane:type};
    });
  }
  getLayout(d){
    const level=this.level();
    const w=level===0?Math.min(158,Math.max(105,d.sx*(d.w<600?20:10)-24)):level===1?188:238;
    const h=level===0?100:level===1?111:165;
    const key=[d.w,d.h,this.camera.z.toFixed(5),this.records.length,level].join("/");
    if(this.layout?.key===key)return this.layout;
    const bands=[],items=[];
    let top=0;
    for(const type of ["persona","institución"]){
      const typed=this.itemsFor(type,level,d),rows=[];
      const padTop=46/d.sy;
      const rowStep=(h+29)/d.sy;
      for(const item of typed){
        const left=item.x-w/(2*d.sx),right=Math.max(item.x+w/(2*d.sx),item.end??item.x);
        let row=rows.findIndex(last=>last+6/d.sx<=left);
        if(row<0){row=rows.length;rows.push(-Infinity)}
        rows[row]=right;
        items.push({...item,y:top+padTop+row*rowStep,w,h,row});
      }
      const bandH=Math.max(this.baseHeight/2,(padTop+Math.max(1,rows.length)*rowStep+24/d.sy));
      bands.push({type,top,bottom:top+bandH,count:typed.reduce((s,i)=>s+i.records.length,0)});
      top+=bandH;
    }
    this.layout={key,level,bands,items,height:Math.max(this.baseHeight,top)};
    return this.layout;
  }
  make(tag,cls,str){
    const n=document.createElement(tag);if(cls)n.className=cls;if(str!==undefined)n.textContent=str;return n;
  }
  position(node,{left,top,width,height}){for(const [key,val] of Object.entries({left,top,width,height}))if(Number.isFinite(val))node.style[key]=val+"px";return node}
  draw(){
    const d=this.dimensions();if(!d.w||!d.h)return;
    const l=this.getLayout(d);this.clamp();
    const v=this.edges(d),level=l.level;
    const result=this.make("div","scene-nodes");const background=document.createDocumentFragment();
    // One adaptive ruler and the grid share the exact same projection.
    const scale=this.timeScale(d.sx);
    const ticks=this.timeTicks(v,scale,d);
    for(const tick of ticks){
      const line=this.make("div","scene-gridline"+(tick.major?" major":""));
      this.position(line,{left:tick.x,top:0,height:d.h});background.append(line);
    }
    for(const band of l.bands){
      const a=this.project(0,band.top,d).y,b=this.project(0,band.bottom,d).y;
      if(b<this.axisH||a>d.h)continue;
      const el=this.make("div","scene-band "+(band.type==="persona"?"people":"institutions"));
      this.position(el,{left:0,top:Math.max(this.axisH,a),width:d.w,height:Math.min(d.h,b)-Math.max(this.axisH,a)});background.append(el);
      const label=this.make("div","scene-band-label "+(band.type==="persona"?"people":"institutions"));
      label.append(this.make("span","band-dot"),this.make("span","",band.type==="persona"?"Personas":"Instituciones"),this.make("span","band-count",String(band.count)));
      this.position(label,{left:14,top:Math.max(this.axisH+8,a+9)});result.append(label);
    }
    let visible=0;
    for(const item of l.items){
      const anchor=this.project(item.x,item.y,d);
      const x=anchor.x-item.w/2,y=anchor.y;
      const projectedEnd=this.project(item.end??item.x,item.y,d).x;
      if(Math.max(x+item.w,projectedEnd)<-20||x>d.w+20||y+item.h+15<this.axisH||y>d.h+20)continue;
      const typeClass=item.lane==="persona"?"people":"institutions";
      const rail=this.make("div","scene-rail "+typeClass+(item.cluster?" cluster":item.record?.certainty==="Inferida"?" inferred":""));
      const xa=item.cluster?this.project(item.start,item.y,d).x:anchor.x;
      const xb=projectedEnd;
      this.position(rail,{left:Math.min(xa,xb),top:y+item.h+7,width:Math.max(6,Math.abs(xb-xa))});
      result.append(rail);
      const pin=this.make("span","scene-pin "+typeClass+(item.cluster?" cluster":item.record?.certainty==="Inferida"?" inferred":""));
      this.position(pin,{left:anchor.x,top:y+item.h+7});result.append(pin);
      // The card labels are accessible buttons; more records appear as the camera approaches.
      const card=this.make("button","scene-card "+typeClass+" level-"+level+(item.cluster?" cluster-card":""));
      this.position(card,{left:x,top:y,width:item.w,height:item.h});
      if(item.cluster){
        const count=item.records.length;
        card.append(this.make("div","scene-card-date",Math.floor(item.start)+"–"+(Math.ceil(item.end)-1)));
        // A researcher may designate a visible landmark later. In its absence
        // the first chronologically listed record is only a representative.
        const representative=item.records.find(r=>r.featured===true)??item.records[0];
        const headline=this.make("div","scene-card-title",representative.name);
        card.append(headline,this.make("div","scene-card-sub",count===1?"1 registro":count+" registros · acercar"),this.make("span","scene-card-action","＋"));
        card.title=representative.name+" · "+(count===1?"1 registro":count+" registros")+" · Acercar";
        card.setAttribute("aria-label","Acercar "+count+" "+(count===1?"registro":"registros")+" de "+item.lane+" de "+Math.floor(item.start)+" a "+(Math.ceil(item.end)-1));
        card.addEventListener("click",()=>this.focusNode(item));
      }else{
        const r=item.record;
        card.append(this.make("div","scene-card-date",this.opts.dateText(r)));
        card.append(this.make("div","scene-card-title",r.name));
        card.append(this.make("div","scene-card-sub",r.kind||r.activity||r.category||"Registro"));
        if(level===2){
          card.append(this.make("p","scene-card-note",r.description||r.notes||"Abrí la ficha para ver más información."));
          card.append(this.make("span","scene-card-open","Ver ficha →"));
        }
        if(r.certainty==="Inferida")card.classList.add("inferred");
        card.setAttribute("aria-label","Abrir ficha de "+r.name+", "+this.opts.dateText(r));
        card.title=r.name+" · "+this.opts.dateText(r);
        card.addEventListener("click",()=>this.opts.onOpen([r]));
      }
      result.append(card);visible++;
    }
    this.layers.background.replaceChildren(background);
    this.layers.content.replaceChildren(result);
    this.layers.empty.hidden=visible>0;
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

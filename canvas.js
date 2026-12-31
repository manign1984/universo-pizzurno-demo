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
    this.maxZoom = options.maxZoom ?? 24;
    this.grid={enabled:false,months:12,vertical:50,weight:1};
    this.monthNames = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
    this.world = new window.TimelineWorld(options.records??[],{
      minYear:this.minYear,maxYear:this.maxYear,positions:options.positions??{}
    });
    this.engine = new window.TimelineCamera(this.world.bounds,{
      width:stage.clientWidth,height:stage.clientHeight,maxZoom:this.maxZoom,
      panBounds:{...this.world.bounds,...options.panBounds},reference:options.reference??null
    });
    this.records = [];
    this.period = "all";
    this.frame = 0;
    this.animation = 0;
    this.motion = null;
    this.contextRestore = null;
    this.motionEpoch = 0;
    this.searchHint = false;
    this.motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.pointers = new Map();
    this.suppressClick = false;
    this.dragged = false;
    this.layers = {
      background: stage.querySelector(".scene-background"),
      content: stage.querySelector(".scene-content"),
      empty: stage.querySelector(".scene-empty")
    };
    this.map = document.getElementById("sceneMinimap");
    this.mapGrid = this.map.querySelector(".mini-grid");
    this.rulerTicks = this.map.querySelector(".ruler-ticks");
    this.feedback = document.getElementById("sceneLevel");
    this.zoneLabel = document.getElementById("sceneZone");
    this.instructions = document.getElementById("sceneInstructions");
    this.baseHelp = this.instructions.textContent.trim();
    const reduceMotion=e=>{if(e.matches&&this.motion)this.finishAnimation()};
    if(this.motionPreference.addEventListener)this.motionPreference.addEventListener("change",reduceMotion);
    else this.motionPreference.addListener?.(reduceMotion);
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
      const interrupted=this.stopAnimation();
      this.map.setPointerCapture(e.pointerId);
      this.mapDrag={id:e.pointerId,start:e.clientX,last:e.clientX,moved:false,interrupted};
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
      if(e.type==="pointerup"&&!drag.moved&&!drag.interrupted){
        const d=this.dimensions(),x=e.clientX-this.map.getBoundingClientRect().left;
        this.moveTo({...this.camera,x:this.unproject(x,d.h/2,d).x},true,"Fecha seleccionada");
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
    if(w&&h&&(this.engine.viewport.w!==w||this.engine.viewport.h!==h)){
      this.stopAnimation();
      this.engine.setViewport(w,h);
    }
  }
  dimensions(z=this.camera.z){return this.engine.metrics(z)}
  level(z=this.camera.z){return z<1.75?0:z<4?1:2}
  levelName(z=this.camera.z){return ["Panorama","Exploración","Detalle"][this.level(z)]}
  local(e){const r=this.stage.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
  project(x,y,d=this.dimensions()){return this.engine.project(x,y,d)}
  unproject(x,y,d=this.dimensions()){return this.engine.unproject(x,y,d)}
  edges(d=this.dimensions()){return this.engine.edges(d)}
  showRecords(records){
    this.world.show(records);this.records=this.world.visibleRecords;
  }
  restoreContext(){
    if(this.contextRestore){
      const selected=this.contextRestore;this.contextRestore=null;this.showRecords(selected);
    }
  }
  setRecords(records,{reset=false,period="all",search="",navigation="auto",contextRecords=null}={}){
    this.syncViewport();
    this.stopAnimation();
    this.showRecords(records);
    const changed=this.period!==period;
    this.period=period;
    if(navigation==="filter"){this.schedule();return}
    if(navigation==="search"){this.focusSearch(true);return}
    if(navigation==="overview"){this.fit(true);return}
    if(navigation==="period"){
      if(period==="all")this.fit(true);
      else this.focusRange(Math.max(+period,this.minYear),Math.min(+period+10,this.maxYear),true,null,contextRecords);
      return;
    }
    if(reset||changed){
      if(period!=="all"){
        this.focusRange(Math.max(+period,this.minYear),Math.min(+period+10,this.maxYear),false);
      }else if(search.trim()&&this.records.length)this.focusSearch(false);
      else this.fit(false);
    }else this.schedule();
  }
  setGrid(settings){
    this.grid={...this.grid,...settings};
    this.schedule();
  }
  centerEgo(){
    this.syncViewport();this.stopAnimation(false);
    this.engine.setPose({...this.camera,y:this.world.middle});
    this.updateStatus();this.schedule();
  }
  fit(animate=true){this.moveTo(this.engine.fitPose(),animate,"Vista general")}
  focusSearch(animate=true){
    if(!this.records.length){this.schedule();return}
    if(this.records.length===1){
      const item=this.world.byId.get(this.records[0].id);
      if(item){
        this.moveTo({x:item.x,y:item.y,z:Math.max(4.2,Math.min(8,this.camera.z))},animate,"Resultado");
        return;
      }
    }
    const starts=this.records.map(r=>this.world.start(r)),ends=this.records.map(r=>this.world.end(r));
    this.focusRange(Math.min(...starts)-1,Math.max(...ends)+1,animate,"Resultados");
  }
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
  focusRange(a,b,animate=true,label=null,contextRecords=null){
    a=Math.max(this.minYear,a);b=Math.min(this.maxYear,b);
    label??=Math.floor(a)+"–"+Math.max(Math.floor(a),Math.ceil(b)-1);
    const span=Math.max(4,b-a);
    const z=this.engine.clampZoom((this.maxYear-this.minYear)/(span+5)*.87);
    const x=(a+b)/2;
    const matches=this.nodes(z).filter(n=>n.records.some(r=>this.world.start(r)<b&&this.world.end(r)>=a));
    if(!matches.length && this.world.letters?.length)matches.push({x,y:this.world.letterY});
    const target=matches.sort((p,q)=>Math.abs(p.x-x)-Math.abs(q.x-x))[0];
    this.moveTo({x,y:z===1?this.engine.fitPose().y:this.focusY(target),z},animate,label,contextRecords);
  }
  focusNode(item){
    // An intentional navigation to a group can reframe the camera. A manual
    // wheel/pinch never invokes this function or changes the world layout.
    const z=this.camera.z,targetZ=this.engine.clampZoom(Math.max(z<1.75?2.4:4.2,z*1.6));
    const ids=new Set(item.records.map(r=>r.id));
    const candidates=this.nodes(targetZ).filter(n=>n.records.some(r=>ids.has(r.id)));
    const chosen=candidates.sort((a,b)=>Math.abs(a.x-item.x)-Math.abs(b.x-item.x)||Math.abs(a.y-item.y)-Math.abs(b.y-item.y))[0]??item;
    this.moveTo({x:chosen.x,y:this.focusY(chosen),z:targetZ},true,Math.floor(item.start)+"–"+(Math.ceil(item.end)-1));
  }
  isMoving(){return !!this.motion}
  stopAnimation(redraw=true){
    const wasMoving=!!this.motion||!!this.animation;
    if(this.animation)cancelAnimationFrame(this.animation);
    this.animation=0;this.motion=null;this.motionEpoch++;this.restoreContext();
    if(wasMoving&&redraw){this.updateStatus();this.schedule()}
    return wasMoving;
  }
  finishAnimation(){
    const end=this.motion?.poseAt(1);
    this.stopAnimation(false);
    if(end)this.engine.setPose(end);
    this.updateStatus();this.schedule();
  }
  tween(poseAt,{animate=true,duration=280,kind="anchor",label="",phaseAt=()=>"Enfocando",contextRecords=null}={}){
    this.stopAnimation(false);
    if(!animate||this.motionPreference.matches||duration===0){
      this.engine.setPose(poseAt(1));this.updateStatus();this.schedule();return;
    }
    const epoch=this.motionEpoch,t0=performance.now();
    // During long period-to-period trips only, display the surrounding
    // filtered world as context. The chosen period is restored on arrival,
    // cancellation or a new interaction; type/search filters are respected.
    if(kind==="contextual"&&contextRecords){
      this.contextRestore=this.records.slice();this.showRecords(contextRecords);
    }
    this.motion={kind,label,phase:phaseAt(0),poseAt};
    this.updateStatus();
    const tick=now=>{
      // Cancellation invalidates even a formerly queued callback.
      if(epoch!==this.motionEpoch||!this.motion)return;
      const k=Math.max(0,Math.min(1,(now-t0)/duration));
      this.engine.setPose(poseAt(k));
      this.motion.phase=phaseAt(k);
      if(k<1)this.animation=requestAnimationFrame(tick);
      else{this.animation=0;this.motion=null;this.restoreContext()}
      this.schedule();
    };
    this.animation=requestAnimationFrame(tick);
  }
  moveTo(target,animate=true,label="",contextRecords=null){
    this.syncViewport();
    const plan=this.engine.planRoute(target,this.camera);
    this.tween(plan.at,{animate,duration:plan.duration,kind:plan.kind,label,phaseAt:plan.phaseAt,contextRecords});
  }
  setSearchHint(active){this.searchHint=!!active;this.updateStatus()}
  updateStatus(){
    const level=this.level(),zone=this.levelName();
    if(this.zoneLabel.textContent!==zone)this.zoneLabel.textContent=zone;
    const fallback=this.world.letters?.length && this.world.letters.length===this.records.length?"Correspondencia · CDH":!this.world.records.length?"Sin registros fechados":["Decenios agrupados","Vínculos y fechas","Fichas individuales"][level];
    const guidance=this.motion?.label?this.motion.phase+" · "+this.motion.label:fallback;
    if(this.feedback.textContent!==guidance)this.feedback.textContent=guidance;
    const instruction=this.motion?(this.contextRestore?"Vista contextual · Esc para detener":"Esc para detener"):
      this.searchHint?"Enter para enfocar los resultados":this.baseHelp;
    if(this.instructions.textContent!==instruction)this.instructions.textContent=instruction;
    this.stage.dataset.motion=this.motion?.kind??"idle";
    this.stage.dataset.motionPhase=this.motion?.phase??"";
    this.stage.dataset.motionTarget=this.motion?.label??"";
    this.stage.dataset.context=this.contextRestore?"true":"false";
  }
  zoomAt(z,x,y,animate=false,to={x,y}){
    this.syncViewport();
    const source={...this.camera},from={x,y},target=this.engine.clampZoom(z);
    const anchor=this.engine.unproject(x,y,this.dimensions(source.z),source);
    // Recompute from the same anchor on every animation frame; linear
    // interpolation of camera centers would otherwise drift under the cursor.
    this.tween(t=>{
      const k=t*t*(3-2*t);
      return this.engine.anchoredPose(anchor,source.z*Math.pow(target/source.z,k),
        {x:from.x+(to.x-from.x)*k,y:from.y+(to.y-from.y)*k});
    },{animate,duration:210,kind:"anchor"});
  }
  zoomFromControl(z,animated){
    const d=this.dimensions();
    let y=d.h/2;
    if(this.world.letters?.length && this.world.letters.length===this.records.length){
      const row=this.project(this.camera.x,this.world.letterY,d).y;
      if(row>=0&&row<=d.h)y=row;
    }
    this.zoomAt(z,d.w/2,y,animated);
  }
  zoomBy(mult){this.zoomFromControl(this.camera.z*mult,true)}
  setZoom(z){this.zoomFromControl(+z,false)}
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
    const interrupted=this.stopAnimation();
    const p=this.local(e);this.pointers.set(e.pointerId,{...p,startX:p.x,startY:p.y});
    if(this.pointers.size===1){this.dragged=false;this.suppressClick=interrupted}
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
    if(e.key==="Escape"&&this.isMoving()){e.preventDefault();this.stopAnimation();return}
    const actions={ArrowLeft:()=>this.pan(120,0),ArrowRight:()=>this.pan(-120,0),ArrowUp:()=>this.pan(0,100),ArrowDown:()=>this.pan(0,-100),"+":()=>this.zoomBy(1.5),"=":()=>this.zoomBy(1.5),"-":()=>this.zoomBy(1/1.5),"0":()=>this.fit(),"e":()=>this.centerEgo(),"E":()=>this.centerEgo()};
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
    if(this.grid.ministers)this.drawHistoricalLayer(background,d,"ministers");
    if(this.grid.enabled)this.drawGrid(background,v,scale,d);
    if(this.grid.years||this.grid.calendarMonths)this.drawCalendarGuides(background,v,d);
    const occupied=[];
    const axis=this.drawLifeAxis(result,v,d);
    if(axis)occupied.push(axis);
    const candidates=[];
    for(const item of this.nodes()){
      const anchor=this.project(item.x,item.y,d),size=this.cardSize(item,d,level);
      const boxAt=above=>{const top=above?anchor.y-size.h-7:anchor.y+7;
        return {left:anchor.x-size.w/2,top,width:size.w,height:size.h,right:anchor.x+size.w/2,bottom:top+size.h}};
      let box=boxAt(true);
      const alternative=boxAt(false);
      const crossesAxis=b=>axis&&b.left<axis.right&&b.right>axis.left&&b.top<axis.bottom&&b.bottom>axis.top;
      // Only the screen-space annotation can flip, never the historical pin.
      if((crossesAxis(box)||box.top<0)&&!crossesAxis(alternative)&&alternative.bottom<=d.h)box=alternative;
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
    const hasLetters=this.opts.drawLetters?.(this,result,d);
    const focused=this.layers.content.contains(document.activeElement)?document.activeElement.dataset.nodeId:null;
    this.layers.background.replaceChildren(background);
    this.layers.content.replaceChildren(result);
    if(focused){
      const replacement=[...result.querySelectorAll("button[data-node-id]")].find(b=>b.dataset.nodeId===focused);
      (replacement??this.stage).focus({preventScroll:true});
    }
    this.layers.empty.hidden=!this.world.records.length||candidates.length>0||!!hasLetters;
    this.layers.empty.textContent=this.records.length?"No hay registros en esta región. Arrastrá el lienzo o restablecé la vista.":"No hay registros con fechas que coincidan con los filtros.";
    this.drawRuler(v,scale,ticks,d);
    this.updateStatus();
    this.opts.onZoom?.(this.camera.z,level);
  }
  drawHistoricalLayer(root,d,key){
    const layers={ministers:[{"minister":"Eduardo Costa","start":"12/10/1862","end":"06/09/1867","president":"Bartolomé Mitre","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"José Evaristo Uriburu","start":"06/09/1867","end":"25/01/1868","president":"Bartolomé Mitre","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Eduardo Costa (2.º)","start":"25/01/1868","end":"12/10/1868","president":"Bartolomé Mitre","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Nicolás Avellaneda","start":"12/10/1868","end":"23/11/1873","president":"Domingo F. Sarmiento","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Juan Crisóstomo Albarracín","start":"23–24/11/1873","end":"12/10/1874","president":"Domingo F. Sarmiento","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Onésimo Leguizamón","start":"12/10/1874","end":"03/10/1877","president":"Nicolás Avellaneda","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"José María Gutiérrez","start":"04/10/1877","end":"08/05/1878","president":"Nicolás Avellaneda","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Bonifacio Lastra","start":"08/05/1878","end":"09/10/1879","president":"Nicolás Avellaneda","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Miguel Goyena","start":"09/10/1879","end":"12/10/1880","president":"Nicolás Avellaneda","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Manuel Dídimo Pizarro","start":"12/10/1880","end":"13/02/1882","president":"Julio A. Roca (I)","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Eduardo Wilde","start":"14/02/1882","end":"12/10/1886","president":"Julio A. Roca (I)","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Filemón Posse","start":"12/10/1886","end":"12/04/1890","president":"Miguel Juárez Celman","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Amancio Alcorta","start":"18/04/1890","end":"08/06/1890","president":"Miguel Juárez Celman","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"José Mariano Astigueta","start":"09/06/1890","end":"06/08/1890","president":"Miguel Juárez Celman","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"José María Gutiérrez (2.º)","start":"06–07/08/1890","end":"28–29/10/1890","president":"Carlos Pellegrini","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Juan Carballido","start":"28–29/10/1890","end":"23–24/10/1891","president":"Carlos Pellegrini","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Juan Balestra","start":"24/10/1891","end":"12/10/1892","president":"Carlos Pellegrini","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Calixto de la Torre","start":"12–13/10/1892","end":"23–24/03/1893","president":"Luis Sáenz Peña","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Amancio Alcorta (2.º)","start":"24/03/1893","end":"26–27/06/1893","president":"Luis Sáenz Peña","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Francisco Lucio García","start":"27/06/1893","end":"05–06/07/1893","president":"Luis Sáenz Peña","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Enrique S. Quintana","start":"05–06/07/1893","end":"11/08/1893","president":"Luis Sáenz Peña","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Eduardo Costa (3.º)","start":"12/08/1893","end":"13/04/1894","president":"Luis Sáenz Peña","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"José Vicente Zapata","start":"13/04/1894","end":"23/01/1895","president":"Luis Sáenz Peña","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Antonio Bermejo","start":"23/01/1895","end":"23/07/1897","president":"José E. Uriburu","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Luis Beláustegui","start":"23/07/1897","end":"12/10/1898","president":"José E. Uriburu","office":"Ministerio de Justicia, Culto e Instrucción Pública"},{"minister":"Osvaldo Magnasco","start":"12/10/1898","end":"01/07/1901","president":"Julio A. Roca (II)","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Juan E. Serú","start":"11/07/1901","end":"15/01/1902","president":"Julio A. Roca (II)","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Joaquín V. González (interino)","start":"15/01/1902","end":"22/04/1902","president":"Julio A. Roca (II)","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Juan Ramón Fernández","start":"22/04/1902","end":"12/10/1904","president":"Julio A. Roca (II)","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Joaquín V. González (titular)","start":"12/10/1904","end":"12/03/1906","president":"Manuel Quintana","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Federico Pinedo (padre)","start":"14/03/1906","end":"11/07/1907","president":"José Figueroa Alcorta","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Juan Antonio Bibiloni","start":"11/07/1907","end":"14/01/1908","president":"José Figueroa Alcorta","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Estanislao S. Zeballos (interino)","start":"14/01/1908","end":"22/06/1908","president":"José Figueroa Alcorta","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Rómulo S. Naón","start":"22/06/1908","end":"12/10/1910","president":"José Figueroa Alcorta","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Juan M. Garro","start":"12/10/1910","end":"16/07/1913","president":"Roque Sáenz Peña","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Carlos Ibarguren","start":"21/07/1913","end":"12/02/1914","president":"Roque Sáenz Peña","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Tomás Rufino Cullen","start":"12–16/02/1914","end":"20/08/1915","president":"R. Sáenz Peña / V. de la Plaza","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Carlos Saavedra Lamas","start":"20/08/1915","end":"12/10/1916","president":"Victorino de la Plaza","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"José Santos Salinas","start":"12/10/1916","end":"12/10/1922","president":"Hipólito Yrigoyen (I)","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Celestino I. Marcó","start":"12/10/1922","end":"19/10/1923","president":"Marcelo T. de Alvear","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Antonio Sagarna","start":"22/10/1923","end":"10/09/1928","president":"Marcelo T. de Alvear","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Juan de la Campa","start":"12/10/1928","end":"06/09/1930","president":"Hipólito Yrigoyen (II)","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Ernesto E. Padilla","start":"06/09/1930","end":"15/04/1931","president":"José Félix Uriburu (de facto)","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Guillermo Rothe","start":"16/04/1931","end":"20/02/1932","president":"José Félix Uriburu (de facto)","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Manuel María de Iriondo","start":"20/02/1932","end":"26/12/1935","president":"Agustín P. Justo","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Ramón S. Castillo","start":"04/01/1936","end":"06/08/1936","president":"Agustín P. Justo","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Jorge de la Torre","start":"08/08/1936","end":"20/02/1938","president":"Agustín P. Justo","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Jorge Eduardo Coll","start":"20/02/1938","end":"02/09/1940","president":"Roberto M. Ortiz (licencia desde 03/07/1940)","office":"Ministerio de Justicia e Instrucción Pública"},{"minister":"Guillermo Rothe (2.º)","start":"02/09/1940","end":"04/06/1943","president":"R. M. Ortiz / R. S. Castillo (en ejercicio)","office":"Ministerio de Justicia e Instrucción Pública"}]};
    const coord=s=>{const [day,month,year]=s.split("/");return window.PizzurnoBiography.coordinate(+year,+month,parseInt(day,10))};
    const colors=["#759db5","#c4a16c","#78aa91","#a38abb","#bd8e89"];
    for(const [i,r] of (layers[key]||[]).entries()){
      const a=this.project(coord(r.start),0,d).x,b=this.project(coord(r.end),0,d).x;
      const left=Math.max(0,a),right=Math.min(d.w,b),width=right-left;
      if(width<=0)continue;
      const band=this.make("div","historical-band");
      this.position(band,{left,top:0,width,height:d.h});
      band.style.backgroundColor=colors[i%colors.length]+"1a";
      if(a>=0)band.style.borderLeft="1px solid "+colors[i%colors.length]+"66";
      const label=this.make("button","historical-label");
      label.type="button";
      if(width>=115){
        for(const [kind,value] of [["president",r.president],["minister",r.minister],["period",r.start+" – "+r.end]]){
          const line=this.make("span","historical-"+kind);
          line.textContent=value;label.append(line);
        }
      }else if(width>=45){label.textContent=r.minister;}
      label.title=r.president+" | "+r.minister+" | "+r.start+" – "+r.end;
      label.setAttribute("aria-label",label.title);
      label.addEventListener("pointerdown",e=>e.stopPropagation());
      label.addEventListener("click",e=>{e.stopPropagation();const dialog=document.getElementById("historicalDetail");if(!dialog)return;dialog.querySelector("h2").textContent=r.minister;dialog.querySelector(".historical-detail-body").textContent=r.president+"\n"+r.office+"\nAsunción: "+r.start+"\nCese: "+r.end+"\nRelevamiento aportado por el investigador; pendiente de verificación documental independiente. Las fechas alternativas se conservan; la franja utiliza el primer día indicado.";dialog.showModal()});
      band.append(label);root.append(band);
    }
  }
  drawCalendarGuides(root,v,d){
    const first=Math.ceil(Math.max(this.minYear,v.left)*12-1e-7),last=Math.min(this.maxYear*12-1,Math.floor(v.right*12+1e-7));
    const yearStep=Math.max(1,Math.ceil(12/d.sx));
    const monthStep=[1,2,3,6,12].find(n=>n*d.sx/12>=9)??12;
    for(let m=first;m<=last;m++){
      const year=Math.floor(m/12),month=m%12;
      const annual=month===0&&this.grid.years&&year%yearStep===0;
      const monthly=this.grid.calendarMonths&&monthStep<12&&month%monthStep===0&&(!this.grid.years||month!==0);
      if(!annual&&!monthly)continue;
      const line=this.make("div","editor-calendar-guide "+(annual?"annual":"monthly"));
      this.position(line,{left:this.project(m/12,0,d).x,top:0,height:d.h});
      root.append(line);
    }
  }
  drawGrid(root,v,scale,d){
    // Keep the selected grid anchored to calendar months and the ego axis.
    // At small scales, omit a whole multiple rather than rendering subpixel lines.
    const months=this.grid.months==="auto"?scale.tickMonths:this.grid.months;
    const effectiveMonths=months*Math.max(1,Math.ceil(6/(months*d.sx/12)));
    const gridTicks=this.timeTicks(v,{months:false,tickMonths:effectiveMonths,labelMonths:effectiveMonths},d);
    for(const tick of gridTicks){
      const line=this.make("div","scene-mesh-line vertical");
      this.position(line,{left:tick.x,top:0,width:this.grid.weight,height:d.h});
      root.append(line);
    }
    const step=this.grid.vertical*Math.max(1,Math.ceil(6/(this.grid.vertical*d.sy)));
    const first=Math.ceil((Math.max(v.top,this.world.bounds.top)-this.world.middle)/step)*step;
    const last=Math.min(v.bottom,this.world.bounds.bottom)-this.world.middle;
    for(let delta=first;delta<=last;delta+=step){
      if(delta===0)continue; // The biographical axis is a separate layer.
      const line=this.make("div","scene-mesh-line horizontal");
      this.position(line,{left:0,top:this.project(0,this.world.middle+delta,d).y,width:d.w,height:this.grid.weight});
      root.append(line);
    }
  }
  drawLifeAxis(root,v,d){
    const bio=window.PizzurnoBiography,y=this.project(0,this.world.middle,d).y;
    const birthX=this.project(bio.birth,0,d).x,deathX=this.project(bio.death,0,d).x;
    const left=Math.max(0,birthX),right=Math.min(d.w,deathX);
    if(y<-22||y>d.h+22||right<=left)return null;
    const axis=this.make("div","scene-life-axis");
    axis.setAttribute("role","img");
    axis.setAttribute("aria-label","Vida de Pablo Pizzurno: 11 de julio de 1865 a 20 de marzo de 1940. Las marcas indican años cumplidos. Las distancias verticales aún no representan intensidad.");
    this.position(axis,{left,top:y,width:right-left});
    root.append(axis);
    const axisLabel=this.make("span","ego-axis-title","Pizzurno · edad (años)");
    this.position(axisLabel,{left:Math.max(5,left+4),top:y+10});
    if(right-left>135&&y+28<d.h){
      if(d.sx>d.w*1.2){
        const age=bio.ageAt(this.camera.x);
        if(age!==null)axisLabel.textContent="Pizzurno · "+age+" años"+(v.left<bio.birthday(age)||v.right>=bio.birthday(age+1)?" en el centro de la vista":"");
      }
      root.append(axisLabel);
    }
    const marks=bio.ticks(v.left,v.right,d.sx);
    const deathVisible=deathX>=0&&deathX<=d.w;
    const birthVisible=birthX>=0&&birthX<=d.w;
    const labelBounds=[];
    const addLabel=(m,x)=>{
      const special=m.kind!=="birthday";
      const value=String(m.age),w=24;
      const labelLeft=special?Math.max(2,Math.min(d.w-w-2,x-w/2)):x-w/2;
      if(labelLeft<1||labelLeft+w>d.w-1||labelBounds.some(b=>labelLeft<b.right+5&&labelLeft+w>b.left-5))return;
      labelBounds.push({left:labelLeft,right:labelLeft+w});
      const label=this.make("span","ego-age-label"+(special?" endpoint":""),value);
      this.position(label,{left:labelLeft,top:y-22,width:w});label.style.textAlign="center";
      root.append(label);
    };
    // Reserve the endpoints first; nearby age labels yield to them.
    if(birthVisible)addLabel({kind:"birth",age:0},birthX);
    if(deathVisible)addLabel({kind:"death",age:74},deathX);
    for(const m of marks){
      const x=this.project(m.x,0,d).x;
      const mark=this.make("span","ego-age-mark"+(m.label?" major":"")+(m.kind==="death"||m.kind==="birth"?" endpoint":""));
      this.position(mark,{left:x,top:y});
      root.append(mark);
      if(m.label&&m.kind==="birthday")addLabel(m,x);
    }
    return {left:Math.max(0,left-5),right:Math.min(d.w,right+5),top:y-25,bottom:y+29};
  }
  timeScale(pxPerYear){
    // Choose spacing by screen pixels, not by arbitrary zoom percentages.
    // Monthly subdivisions start when individual marks are distinguishable.
    if(pxPerYear/372>=8){
      const daySpacing=pxPerYear/372;
      const labelDays=[1,2,5,10].find(n=>n*daySpacing>=28)??10;
      return {days:true,months:true,tickMonths:1,labelMonths:1,labelDays};
    }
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
    if(scale.days){
      const ticks=[];
      for(const month of this.visibleMonths(v,d)){
        const {year,m}=month,count=new Date(Date.UTC(year,m+1,0)).getUTCDate();
        for(let day=1;day<=count;day++){
          const x=this.project(window.PizzurnoBiography.coordinate(year,m+1,day),0,d).x;
          if(x<-.1||x>d.w+.1)continue;
          ticks.push({x,year,m,day,major:day===1,dayLabel:day===1||(day-1)%scale.labelDays===0});
        }
      }
      return ticks;
    }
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
  visibleMonths(v,d){
    const first=Math.max(this.minYear*12,Math.floor(v.left*12+1e-7));
    const last=Math.min(this.maxYear*12-1,Math.floor(v.right*12+1e-7));
    const months=[];
    for(let index=first;index<=last;index++){
      const x=this.project(index/12,0,d).x,end=this.project((index+1)/12,0,d).x;
      months.push({year:Math.floor(index/12),m:index%12,left:Math.max(0,x),right:Math.min(d.w,end)});
    }
    return months;
  }
  drawRuler(v,scale,ticks,d){
    const f=document.createDocumentFragment(),marks=document.createDocumentFragment();
    this.map.classList.toggle("monthly-scale",scale.months);
    this.map.classList.toggle("daily-scale",!!scale.days);
    for(const tick of ticks){
      const mark=this.make("span","ruler-mark"+(tick.major?" major":""));
      this.position(mark,{left:tick.x});f.append(mark);
      if(tick.dayLabel&&tick.x>=9&&tick.x<=d.w-9){
        const label=this.make("span","ruler-day",String(tick.day));
        this.position(label,{left:tick.x});f.append(label);
      }
      if(tick.yearLabel&&tick.x>=17&&tick.x<=d.w-17){
        const label=this.make("span","ruler-year",String(tick.year));
        this.position(label,{left:tick.x});f.append(label);
      }
      if(tick.monthLabel&&tick.x>=13&&tick.x<=d.w-13){
        const label=this.make("span","ruler-month",this.monthNames[tick.m]);
        this.position(label,{left:tick.x});f.append(label);
      }
    }
    if(scale.days){
      for(const month of this.visibleMonths(v,d)){
        if(month.right-month.left<62)continue;
        const label=this.make("span","ruler-day-context",this.monthNames[month.m]+" "+month.year);
        this.position(label,{left:(month.left+month.right)/2});f.append(label);
      }
    }
    // Data marks follow the same coordinate system. Group by screen pixels
    // when records overlap, preserving both colors and the data's precision.
    const counts=new Map();
    for(const r of this.records){
      if(r.type==="correspondencia")continue;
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
    const dayString=x=>{
      x=Math.max(this.minYear,Math.min(this.maxYear-1e-10,x));
      const year=Math.floor(x),monthFrac=(x-year)*12,index=Math.min(11,Math.floor(monthFrac+1e-8));
      const count=new Date(Date.UTC(year,index+1,0)).getUTCDate();
      const day=Math.max(1,Math.min(count,Math.floor((monthFrac-index)*count+1e-7)+1));
      return day+" "+this.monthNames[index]+" "+year;
    };
    const range=scale.days?dayString(lo)+" – "+dayString(hi):scale.months?dateString(first)+" – "+dateString(last):Math.floor(first/12)+"–"+Math.floor(last/12);
    this.map.setAttribute("aria-valuetext",range);
    this.map.setAttribute("aria-valuenow",String(Math.max(this.minYear,Math.min(this.maxYear-1,Math.floor(this.camera.x)))));
  }
}
window.TimelineCanvas=TimelineCanvas;

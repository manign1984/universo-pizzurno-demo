"use strict";

/* Pure 2D camera: the scene owns world coordinates and the view owns a single
   zoom factor. Calendar years and vertical world units are normalized once
   when fitting the current scene to the viewport. No DOM, layout or data
   dependencies; relative-to-camera arithmetic also keeps subpixel precision. */
class TimelineCamera {
  constructor(bounds,{width=1,height=1,minZoom=1,maxZoom=24,panBounds=bounds,reference=null}={}){
    this.bounds=Object.freeze({...bounds});
    // A larger traversable canvas need not change the original projection or overview.
    this.panBounds=Object.freeze({...panBounds});
    this.baseMinZoom=minZoom;this.maxZoom=maxZoom;this.reference=reference?Object.freeze({...reference}):null;
    this.viewport={w:Math.max(1,width),h:Math.max(1,height)};
    this.pose=this.fitPose();
  }
  get minZoom(){
    if(!this.reference)return this.baseMinZoom;
    const {w,h}=this.viewport,b=this.bounds,{sx,sy}=this.reference;
    const pad=Math.min(76,Math.max(24,w*.058),w*.25);
    return Math.min(1,Math.max(1e-8,Math.min((w-2*pad)/(b.right-b.left)/sx,h/(b.bottom-b.top)/sy)));
  }
  fitPose(){
    const b=this.bounds;
    return {x:(b.left+b.right)/2,y:(b.top+b.bottom)/2,z:this.minZoom};
  }
  clampZoom(z){return Math.max(this.minZoom,Math.min(this.maxZoom,Number.isFinite(z)?z:this.minZoom))}
  setViewport(w,h){
    const overview=this.reference&&Math.abs(this.pose.z-this.minZoom)<1e-9;
    if(w>0&&h>0)this.viewport={w,h};
    // A fixed reference scale is independent of viewport resizing.
    this.setPose(overview?this.fitPose():this.pose);
  }
  metrics(z=this.pose.z){
    const {w,h}=this.viewport,b=this.bounds;
    const pad=Math.min(76,Math.max(24,w*.058),w*.25);
    return {w,h,bh:h,pad,sx:(this.reference?.sx??Math.max(.001,(w-2*pad)/(b.right-b.left)))*z,sy:(this.reference?.sy??h/(b.bottom-b.top))*z};
  }
  project(x,y,d=this.metrics(),pose=this.pose){
    return {x:(x-pose.x)*d.sx+d.w/2,y:(y-pose.y)*d.sy+d.h/2};
  }
  unproject(x,y,d=this.metrics(),pose=this.pose){
    return {x:pose.x+(x-d.w/2)/d.sx,y:pose.y+(y-d.h/2)/d.sy};
  }
  edges(d=this.metrics(),pose=this.pose){
    const a=this.unproject(0,0,d,pose),b=this.unproject(d.w,d.h,d,pose);
    return {left:a.x,right:b.x,top:a.y,bottom:b.y};
  }
  constrain(pose){
    const z=this.clampZoom(pose.z),d=this.metrics(z),b=this.panBounds;
    const hx=d.w/(2*d.sx),hy=d.h/(2*d.sy);
    const px=Math.min(10,(d.pad+125)/d.sx);
    const py=Math.min(32,Math.max(8,190/d.sy));
    const mid=(v,a,c,half)=>c-a<=2*half?(a+c)/2:Math.max(a+half,Math.min(c-half,v));
    const fit=this.fitPose();
    return {x:mid(Number.isFinite(pose.x)?pose.x:fit.x,b.left-px,b.right+px,hx),
      y:mid(Number.isFinite(pose.y)?pose.y:fit.y,b.top-py,b.bottom+py,hy),z};
  }
  // Intentional navigation only. Measure distance in normalized viewport
  // units so the rule works identically on desktop and mobile. This is a
  // bounded, eased three-phase route (not an optical simulation or a copy
  // of any proprietary flight engine).
  planRoute(destination,origin=this.pose){
    const source=this.constrain(origin),target=this.constrain(destination);
    const base=this.metrics(1);
    const extent=Math.max(Math.abs(target.x-source.x)*base.sx/base.w,
      Math.abs(target.y-source.y)*base.sy/base.h);
    const commonZoom=Math.min(source.z,target.z);
    const distance=extent*commonZoom;
    const zoomChange=Math.abs(Math.log2(target.z/source.z));
    // At the wide part of a route, the two centers fit in the same
    // viewport with a little margin. Respect the world's overview limit.
    const travelZoom=this.clampZoom(extent>0?Math.min(commonZoom,.72/extent):commonZoom);
    const pullBack=travelZoom<source.z*.999,approach=travelZoom<target.z*.999;
    const distant=(distance>.85&&travelZoom<commonZoom*.9)||
      (extent>.16&&extent*Math.max(source.z,target.z)>1.8&&zoomChange>1.3);
    // If an endpoint already provides a wide enough view, omit that phase.
    const leaveEnd=pullBack?(approach?.34:.46):0;
    const arriveStart=approach?(pullBack?.66:.48):1;
    const panStart=pullBack?leaveEnd-.12:0,panEnd=approach?arriveStart+.12:1;
    const same=extent<1e-9&&zoomChange<1e-9;
    const duration=same?0:distant
      ?Math.round(Math.min(1050,Math.max(660,650+75*(Math.log2(source.z/travelZoom)+Math.log2(target.z/travelZoom))+100*extent)))
      :Math.round(Math.min(500,230+130*Math.min(1,distance)+65*Math.min(2,zoomChange)));
    const clamp01=t=>Math.max(0,Math.min(1,t));
    const smooth=t=>{t=clamp01(t);return t*t*(3-2*t)};
    const lerp=(a,b,t)=>a+(b-a)*t;
    const logLerp=(a,b,t)=>a*Math.pow(b/a,t);
    const at=t=>{
      t=clamp01(t);
      if(t===0)return {...source};
      if(t===1)return {...target};
      if(!distant){
        const k=smooth(t);
        return this.constrain({x:lerp(source.x,target.x,k),y:lerp(source.y,target.y,k),z:logLerp(source.z,target.z,k)});
      }
      // Pull back first, travel at wide scale, then approach the target.
      // The overlap removes unnecessary pauses at the phase boundaries.
      const k=smooth((t-panStart)/(panEnd-panStart));
      const z=pullBack&&t<leaveEnd?logLerp(source.z,travelZoom,smooth(t/leaveEnd)):
        approach&&t>arriveStart?logLerp(travelZoom,target.z,smooth((t-arriveStart)/(1-arriveStart))):travelZoom;
      return this.constrain({x:lerp(source.x,target.x,k),y:lerp(source.y,target.y,k),z});
    };
    const phaseAt=t=>!distant?"Enfocando":pullBack&&t<leaveEnd?"Alejando":approach&&t>arriveStart?"Acercando":"Recorriendo";
    return Object.freeze({kind:distant?"contextual":"direct",duration,travelZoom:distant?travelZoom:commonZoom,
      source:Object.freeze(source),target:Object.freeze(target),at,phaseAt});
  }

  setPose(pose){this.pose=this.constrain(pose);return this.pose}
  // The same world point must land under the new screen anchor (pinch is
  // simply a zoom whose old and new anchor pixels may differ).
  anchoredPose(world,z,screen){
    z=this.clampZoom(z);const d=this.metrics(z);
    return this.constrain({z,x:world.x-(screen.x-d.w/2)/d.sx,y:world.y-(screen.y-d.h/2)/d.sy});
  }
  zoomPose(z,from,to=from,source=this.pose){
    return this.anchoredPose(this.unproject(from.x,from.y,this.metrics(source.z),source),z,to);
  }
  panPose(dx,dy,source=this.pose){
    const d=this.metrics(source.z);
    return this.constrain({...source,x:source.x-dx/d.sx,y:source.y-dy/d.sy});
  }
}
if(typeof module!=="undefined"&&module.exports)module.exports=TimelineCamera;
if(typeof window!=="undefined")window.TimelineCamera=TimelineCamera;

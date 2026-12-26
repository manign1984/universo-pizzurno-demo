"use strict";

/* Pure 2D camera: the scene owns world coordinates and the view owns a single
   zoom factor. Calendar years and vertical world units are normalized once
   when fitting the current scene to the viewport. No DOM, layout or data
   dependencies; relative-to-camera arithmetic also keeps subpixel precision. */
class TimelineCamera {
  constructor(bounds,{width=1,height=1,minZoom=1,maxZoom=24}={}){
    this.bounds=Object.freeze({...bounds});
    this.minZoom=minZoom;this.maxZoom=maxZoom;
    this.viewport={w:Math.max(1,width),h:Math.max(1,height)};
    this.pose=this.fitPose();
  }
  fitPose(){
    const b=this.bounds;
    return {x:(b.left+b.right)/2,y:(b.top+b.bottom)/2,z:this.minZoom};
  }
  clampZoom(z){return Math.max(this.minZoom,Math.min(this.maxZoom,Number.isFinite(z)?z:this.minZoom))}
  setViewport(w,h){
    if(w>0&&h>0)this.viewport={w,h};
    // Resizing changes projection, never canonical node positions.
    this.setPose(this.pose);
  }
  metrics(z=this.pose.z){
    const {w,h}=this.viewport,b=this.bounds;
    const pad=Math.min(76,Math.max(24,w*.058),w*.25);
    return {w,h,bh:h,pad,sx:Math.max(.001,(w-2*pad)/(b.right-b.left))*z,sy:h/(b.bottom-b.top)*z};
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
    const z=this.clampZoom(pose.z),d=this.metrics(z),b=this.bounds;
    const hx=d.w/(2*d.sx),hy=d.h/(2*d.sy);
    const px=Math.min(10,(d.pad+125)/d.sx);
    const py=Math.min(32,Math.max(8,190/d.sy));
    const mid=(v,a,c,half)=>c-a<=2*half?(a+c)/2:Math.max(a+half,Math.min(c-half,v));
    const fit=this.fitPose();
    return {x:mid(Number.isFinite(pose.x)?pose.x:fit.x,b.left-px,b.right+px,hx),
      y:mid(Number.isFinite(pose.y)?pose.y:fit.y,b.top-py,b.bottom+py,hy),z};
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

"use strict";
const assert=require("node:assert/strict");
const Camera=require("./camera"),D=require("./draft");
const bio=require("./biography");
global.window={PizzurnoBiography:bio};require("./canvas");
const C=window.TimelineCanvas.prototype;
const bounds={left:1865,right:1943,top:0,bottom:540};
const panBounds={...bounds,top:D.limits.minY,bottom:D.limits.maxY};
const baseline=new Camera(bounds,{width:1658,height:680});
const deep=new Camera(bounds,{width:1658,height:680,maxZoom:D.limits.maxZoom,panBounds});
assert.deepEqual(deep.metrics(1),baseline.metrics(1));
assert.deepEqual(deep.fitPose(),baseline.fitPose());
assert.deepEqual(deep.project(1900,125),baseline.project(1900,125));
deep.setPose({x:1900.5,y:-1800,z:1});
assert.equal(deep.pose.y,-1800);
deep.setPose({x:1900.5,y:270,z:80});
const cursor={x:444,y:300},fixed=deep.unproject(cursor.x,cursor.y);
for(const z of [120,250,600,1200,4096,800,80]){
 deep.setPose(deep.zoomPose(z,cursor));
 const p=deep.project(fixed.x,fixed.y);assert.ok(Math.hypot(p.x-cursor.x,p.y-cursor.y)<1e-6);
}
for(const z of [100,500,4096]){
 const r=D.create("texto",1904.1,270,z);
 assert.ok(Math.abs(D.scaleOf(r,z)-1)<.0001);
}
const ruler={minYear:1865,maxYear:1943,project:(x,y,d)=>deep.project(x,y,d),visibleMonths:C.visibleMonths};
const testDays=(year,month,days)=>{
 deep.setPose({x:bio.coordinate(year,month,days-1),y:270,z:1000});
 const d=deep.metrics(),v=deep.edges(d),scale=C.timeScale(d.sx);
 assert.equal(scale.days,true);
 const ticks=C.timeTicks.call(ruler,v,scale,d);
 assert.ok(ticks.some(t=>t.year===year&&t.m===month-1&&t.day===days));
 assert.ok(ticks.some(t=>t.year===(month===12?year+1:year)&&t.m===month%12&&t.day===1));
 for(const t of ticks)assert.ok(Math.abs(t.x-deep.project(bio.coordinate(t.year,t.m+1,t.day),0,d).x)<1e-7);
 return ticks;
};
assert.ok(!testDays(1900,2,28).some(t=>t.year===1900&&t.m===1&&t.day===29));
assert.ok(testDays(1904,2,29).some(t=>t.year===1904&&t.m===1&&t.day===29));
testDays(1904,12,31);
assert.equal(C.timeScale(15).days,undefined);
assert.equal(C.timeScale(320).months,true);
console.log("OK: zoom profundo, proyección original, expansión vertical y días reales de calendario.");

// A4 work coordinates remain fixed at 100%, independent of viewport size.
const a4=new Camera(bounds,{width:1658,height:680,maxZoom:D.limits.maxZoom,panBounds,
 reference:{sx:D.paper.width,sy:D.paper.height/540}});
const fit=a4.fitPose();
assert.ok(fit.z<.03&&fit.z>0);
assert.ok(a4.edges().left<=1865&&a4.edges().right>=1943);
a4.setPose({x:1904.5,y:270,z:1});
const before=a4.project(1904,270),after=a4.project(1905,270);
assert.ok(Math.abs(after.x-before.x-D.paper.width)<1e-8);
assert.ok(Math.abs(a4.project(1904,540).y-a4.project(1904,0).y-D.paper.height)<1e-8);
assert.ok(Math.abs(D.paper.width/D.paper.height-297/210)<1e-10);
a4.setViewport(390,500);
assert.deepEqual(a4.pose,{x:1904.5,y:270,z:1});
assert.equal(a4.metrics().sx,D.paper.width);
a4.setPose(a4.fitPose());
assert.ok(a4.edges().left<=1865&&a4.edges().right>=1943);
a4.setViewport(1658,680);
assert.ok(Math.abs(a4.pose.z-fit.z)<1e-9);
assert.equal(D.fitScale(.5),200);
assert.equal(D.fitScale(1),100);
const fullPage={...D.create("texto",1915.5,270,1),title:"Prueba",w:1123,h:794,size:12};
assert.deepEqual(D.read(JSON.stringify(D.bundle({...D.blank(),items:[fullPage]},{}))).doc.items[0],fullPage);
console.log("OK: A4 fijo, panorama adaptable, fechas intactas y cajas de tamaño A4.");

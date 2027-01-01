"use strict";
const assert=require("node:assert/strict");
const Camera=require("./camera"),Lane=require("./source-lane");
const events=Array.from({length:16},(_,i)=>({id:"e"+i,start:"1902",x:1902.5,y:4600}));
events.unshift({id:"a",start:"1899-08",x:1899.6,y:4600});
events.push({id:"b",start:"1903-01-04",x:1903.01,y:4600},{id:"c",start:"1942-04-05",x:1942.26,y:4600});
const original=JSON.stringify(events);
assert.equal(Lane.period({}),"Sin fecha");
assert.equal(Lane.period({end:"1900"}),"Hasta 1900");
assert.equal(Lane.period(events[0]),"agosto de 1899");
assert.equal(Lane.period(events.at(-1)),"5 de abril de 1942");
assert.equal(Lane.period({start:"1902",end:"1904"}),"1902 – 1904");
assert.equal(Lane.compactPeriod([events.at(-1)],66),"1942");
assert.equal(Lane.compactPeriod([events.at(-1)],140),"5 abr 1942");
assert.equal(Lane.span(events.slice(1,17)),"1902");
assert.deepEqual(Lane.caption("Autor · Obra (año)"),{name:"Autor",work:"Obra (año)"});
for(const [width,height] of [[1471,640],[1080,550],[690,425],[360,540],[320,300]]){
 const engine=new Camera({left:1865,right:1943,top:0,bottom:540},{
   width,height,panBounds:{left:1865,right:1943,top:-1e6,bottom:1e6},
   reference:{sx:1122,sy:1.47},maxZoom:4096
 });
 const fit=engine.fitPose();
 const markers=()=>events.map(r=>({r,p:engine.project(r.x,r.y)}));
 function checkLayout(bins){
   assert.equal(bins.flatMap(b=>b.members).length,events.length);
   assert.deepEqual(new Set(bins.flatMap(b=>b.members.map(n=>n.r.id))),new Set(events.map(r=>r.id)));
   for(let i=1;i<bins.length;i++)assert.ok(bins[i].x-bins[i-1].x>=Lane.gapFor(width)-1e-8);
 }
 checkLayout(Lane.groups(markers(),width));
 const readerHeight=Math.min(310,height-98);
 for(const group of [events.slice(0,18),events.slice(1,17),[events.at(-1)],...events.map(e=>[e])]){
   const first=group[0],last=group.at(-1);
   const target=Lane.destination(engine,group,readerHeight,fit.z);
   assert.ok(target.z>fit.z);
   engine.setPose(engine.planRoute(target,fit).at(1));
   const start=engine.project(first.x,first.y),end=engine.project(last.x,last.y);
   const y=start.y+Lane.rowOffset(engine.metrics(),first.y);
   assert.ok(start.x>=0&&end.x<=width);
   assert.ok(y>readerHeight+26&&y<=height-40);
   const focused=Lane.groups(markers(),width,first.id);
   checkLayout(focused);
   const selected=focused.find(b=>b.members.some(m=>m.r.id===first.id));
   assert.equal(selected.x,start.x);
   if(first.x===1902.5)assert.equal(selected.members.length,16);
   engine.setPose(engine.planRoute(fit).at(1));
   assert.ok(Math.abs(engine.pose.z-fit.z)<1e-8);
 }
}
assert.equal(JSON.stringify(events),original);
console.log("Ejes documentales OK. Fechas, grupos, acercamiento, retorno y coordenadas.");

"use strict";
const assert=require("node:assert/strict");
const Camera=require("./camera");
const World=require("./world");
global.window={};
require("./data");require("./scene-layout");
// Anonymous mathematical fixtures, never loaded into the website.
assert.deepEqual(window.PIZZURNO_DATA.records,[]);
assert.deepEqual(window.PIZZURNO_POSITIONS,{});
const empty=new World(window.PIZZURNO_DATA.records,{positions:window.PIZZURNO_POSITIONS});
assert.equal(empty.byId.size,0);
assert.ok(Object.values(empty.levels).every(level=>level.length===0));
const records=Array.from({length:12},(_,i)=>{
  const year=1880+5*i;
  return {id:"TEST-"+i,type:i%4<2?"persona":"institución",a:{x:year+.5,year},b:null};
});
records.push({id:"TEST-U",type:"persona",a:null,b:null});
const saved=new World(records).snapshot();
const near=(a,b,epsilon=1e-7)=>assert.ok(Math.abs(a-b)<epsilon, a+" != "+b);
let assertions=0;
const check=(fn)=>{fn();assertions++};
const world=new World(records,{positions:saved});
const baseline=new Map([...world.byId].map(([id,n])=>[id,[n.x,n.y,n.row]]));
const canonical=Object.fromEntries(Object.entries(world.levels).map(([level,nodes])=>[level,new Map(nodes.map(n=>[n.id,[n.x,n.y]]))]));
check(()=>assert.equal(world.byId.size,12));
check(()=>assert.equal(records.length,13));
check(()=>assert.equal((world.bounds.top+world.bounds.bottom)/2,world.middle));
for(const type of world.types){
  const typed=[...world.byId.values()].filter(n=>n.lane===type);
  check(()=>assert.ok(typed.some(n=>n.y<world.middle)&&typed.some(n=>n.y>world.middle)));
}
check(()=>assert.deepEqual(world.snapshot(),saved));
for(const filter of [r=>r.type==="persona",r=>r.type==="institución",r=>r.id==="TEST-7",r=>r.a?.year===1900,()=>false,()=>true]){
  world.show(records.filter(filter));
  check(()=>assert.equal(world.visibleRecords.length,records.filter(r=>filter(r)&&(r.a||r.b)).length));
  for(const [level,nodes] of Object.entries(world.views))for(const n of nodes){
    check(()=>assert.deepEqual([n.x,n.y],canonical[level].get(n.id)));
    check(()=>assert.ok(n.records.every(filter)));
  }
  check(()=>assert.deepEqual(new Map([...world.byId].map(([id,n])=>[id,[n.x,n.y,n.row]])),baseline));
}
// Reordering or adding a record must not move known slots. Dense growth
// may extend symmetric world bounds, but not the positions of existing records.
const synthetic=Array.from({length:12},(_,i)=>({id:"NEW-"+i,type:"persona",a:{x:1903.3,year:1903},b:null}));
const expanded=new World([...synthetic,...records].reverse(),{positions:saved});
check(()=>assert.ok(expanded.bounds.top<world.bounds.top));
check(()=>assert.equal(expanded.bounds.bottom-world.middle,world.middle-expanded.bounds.top));
for(const [id,pos] of baseline)check(()=>{const n=expanded.byId.get(id);assert.deepEqual([n.x,n.y,n.row],pos)});
for(const [level,nodes] of Object.entries(world.levels)){
  const expandedNodes=new Map(expanded.levels[level].map(n=>[n.id,[n.x,n.y]]));
  for(const n of nodes)if(expandedNodes.has(n.id))check(()=>assert.deepEqual(expandedNodes.get(n.id),[n.x,n.y]));
}
let maxError=0;
for(const [w,h] of [[390,300],[768,460],[1707,553],[1920,790]]){
  const camera=new Camera(world.bounds,{width:w,height:h});
  const m1=camera.metrics(1);
  for(const z of [1,1.74,1.75,2.4,3.99,4,9,24]){
    camera.setPose({x:1904,y:270,z});
    const d=camera.metrics();
    check(()=>near(d.sx/m1.sx,d.sy/m1.sy));
    for(const node of world.byId.values()){
      const p=camera.project(node.x,node.y),back=camera.unproject(p.x,p.y);
      maxError=Math.max(maxError,Math.abs(back.x-node.x)*d.sx,Math.abs(back.y-node.y)*d.sy);
      check(()=>{near(back.x,node.x);near(back.y,node.y)});
    }
  }
  for(const screen of [{x:w*.3,y:h*.36},{x:w*.72,y:h*.64},{x:w*.5,y:h*.5}]){
    camera.setPose({x:1904,y:270,z:3});
    const worldPoint=camera.unproject(screen.x,screen.y);
    for(const z of [3.5,4,5,9,16,24,4,3]){
      camera.setPose(camera.zoomPose(z,screen));
      const q=camera.project(worldPoint.x,worldPoint.y);
      maxError=Math.max(maxError,Math.abs(q.x-screen.x),Math.abs(q.y-screen.y));
      check(()=>{near(q.x,screen.x);near(q.y,screen.y)});
    }
    const target={x:screen.x+8,y:screen.y-12};
    camera.setPose(camera.zoomPose(6,screen,target));
    const q=camera.project(worldPoint.x,worldPoint.y);
    check(()=>{near(q.x,target.x);near(q.y,target.y)});
  }
  camera.setPose({x:1904,y:270,z:6});
  const p0=camera.project(1904,270);
  camera.setPose(camera.panPose(100,-75));
  const p1=camera.project(1904,270);
  check(()=>{near(p1.x-p0.x,100);near(p1.y-p0.y,-75)});
  const pose={...camera.pose};
  camera.setViewport(w+100,h+50);
  check(()=>{near(camera.pose.x,pose.x);near(camera.pose.y,pose.y);near(camera.pose.z,pose.z)});
  camera.setPose({x:-1e9,y:1e9,z:100});
  check(()=>assert.ok(camera.pose.x>=1860&&camera.pose.y<=world.bounds.bottom+32&&camera.pose.z===24));
  camera.setPose(camera.fitPose());
  check(()=>assert.equal(camera.pose.z,1));
}
console.log("OK:",assertions,"comprobaciones; error máximo de proyección",maxError.toExponential(3),"px.");

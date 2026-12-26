"use strict";
const assert=require("node:assert/strict");
const Camera=require("./camera");
const World=require("./world");
global.window={TimelineCamera:Camera,TimelineWorld:World};
require("./data");require("./scene-layout");require("./canvas");
assert.deepEqual(window.PIZZURNO_DATA.records,[]);
const records=[1885,1900,1935].map((year,i)=>({id:"TEST-"+i,type:"persona",a:{x:year+.5,year},b:null}));
const bounds={left:1865,right:1943,top:0,bottom:540};
let count=0;
const check=(f)=>{f();count++};
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+" != "+b);
for(const [width,height] of [[390,300],[768,460],[1707,553],[1920,790]]){
  const c=new Camera(bounds,{width,height});
  const origin={x:1885,y:150,z:6};
  c.setPose(origin);
  const nearTarget={x:1887,y:165,z:6};
  const nearTrip=c.planRoute(nearTarget);
  check(()=>assert.equal(nearTrip.kind,"direct"));
  check(()=>assert.ok(nearTrip.duration<=500));
  check(()=>assert.ok(nearTrip.at(.5).z>=Math.min(origin.z,nearTarget.z)));
  const longTarget={x:1935,y:420,z:8};
  const trip=c.planRoute(longTarget);
  check(()=>assert.equal(trip.kind,"contextual"));
  check(()=>assert.ok(trip.duration>=660&&trip.duration<=1050));
  check(()=>assert.ok(trip.at(.5).z<Math.min(origin.z,longTarget.z)));
  check(()=>assert.equal(trip.phaseAt(.05),"Alejando"));
  check(()=>assert.equal(trip.phaseAt(.5),"Recorriendo"));
  check(()=>assert.equal(trip.phaseAt(.95),"Acercando"));
  check(()=>assert.deepEqual(trip.at(0),c.constrain(origin)));
  check(()=>assert.deepEqual(trip.at(1),c.constrain(longTarget)));
  const outward=c.planRoute(c.fitPose(),{x:1935,y:420,z:24});
  check(()=>assert.equal(outward.kind,"contextual"));
  check(()=>assert.equal(outward.phaseAt(.95),"Recorriendo"));
  check(()=>assert.equal(outward.at(.8).z,1));
  const inward=c.planRoute({x:1935,y:420,z:24},c.fitPose());
  check(()=>assert.equal(inward.kind,"contextual"));
  check(()=>assert.equal(inward.phaseAt(.05),"Recorriendo"));
  check(()=>assert.equal(inward.at(.15).z,1));
  const middle=trip.at(.5);
  const d=c.metrics(middle.z);
  for(const p of [origin,longTarget]){
    const screen=c.project(p.x,p.y,d,middle);
    check(()=>assert.ok(screen.x>=-.1&&screen.x<=width+.1&&screen.y>=-.1&&screen.y<=height+.1));
  }
  // Sample all phases, including boundary cases and differing scales.
  for(const from of [{x:1865,y:0,z:24},{x:1904,y:270,z:1},{x:1930,y:420,z:4.5}]){
    for(const to of [{x:1943,y:540,z:24},{x:1904,y:270,z:1},{x:1885,y:150,z:4.5}]){
      const route=c.planRoute(to,from);
      check(()=>assert.deepEqual(route.at(0),c.constrain(from)));
      check(()=>assert.deepEqual(route.at(1),c.constrain(to)));
      for(let i=0;i<=100;i++){
        const p=route.at(i/100);
        check(()=>assert.ok(Object.values(p).every(Number.isFinite)&&p.z>=1&&p.z<=24));
        check(()=>{const q=c.constrain(p);near(p.x,q.x);near(p.y,q.y);near(p.z,q.z)});
      }
    }
  }
  check(()=>assert.equal(c.planRoute(c.pose).duration,0));
}
// Controller-level tests with a deterministic animation clock. No browser
// or actual research data is needed. A cancelled queued frame is explicitly
// invoked to verify that its epoch can no longer move the camera.
let clock=0,nextId=0;
const queue=new Map();
global.performance={now:()=>clock};
global.requestAnimationFrame=fn=>{queue.set(++nextId,fn);return nextId};
global.cancelAnimationFrame=id=>queue.delete(id);
function advance(ms){
  clock+=ms;const calls=[...queue.values()];queue.clear();
  for(const fn of calls)fn(clock);
}
const ctrl=Object.create(window.TimelineCanvas.prototype);
Object.assign(ctrl,{engine:new Camera(bounds,{width:1707,height:553}),world:new World(records,{positions:window.PIZZURNO_POSITIONS}),
  records:[],contextRestore:null,motion:null,motionEpoch:0,animation:0,searchHint:false,
  motionPreference:{matches:false},stage:{clientWidth:1707,clientHeight:553,dataset:{}},
  zoneLabel:{textContent:""},feedback:{textContent:""},instructions:{textContent:""},baseHelp:"Ayuda"});
ctrl.schedule=()=>ctrl.updateStatus();
const selected=records.filter(r=>r.a?.x>=1930&&r.a?.x<1940);
const selectedIds=selected.map(r=>r.id);
ctrl.showRecords(selected);
const initial={x:1885,y:150,z:6},target={x:1935,y:420,z:6};
ctrl.engine.setPose(initial);
ctrl.moveTo(target,true,"1930–1939",records);
check(()=>assert.equal(ctrl.stage.dataset.motion,"contextual"));
check(()=>assert.equal(ctrl.stage.dataset.context,"true"));
check(()=>assert.ok(ctrl.records.length>selected.length));
const route=ctrl.engine.planRoute(target,initial);
advance(route.duration/2);
check(()=>assert.ok(ctrl.camera.z<initial.z));
const cancelled={...ctrl.camera};
const stale=[...queue.values()][0];
check(()=>assert.equal(ctrl.stopAnimation(),true));
check(()=>assert.equal(ctrl.stage.dataset.motion,"idle"));
check(()=>assert.deepEqual(ctrl.records.map(r=>r.id),selectedIds));
stale(clock+5000);advance(5000);
check(()=>assert.deepEqual(ctrl.camera,cancelled));
check(()=>assert.equal(queue.size,0));
ctrl.engine.setPose(initial);
ctrl.moveTo(target,true,"1930–1939",records);
advance(route.duration+1);
check(()=>assert.deepEqual(ctrl.camera,ctrl.engine.constrain(target)));
check(()=>assert.equal(ctrl.stage.dataset.context,"false"));
check(()=>assert.deepEqual(ctrl.records.map(r=>r.id),selectedIds));
ctrl.engine.setPose(initial);
ctrl.motionPreference.matches=true;
ctrl.moveTo(target,true,"1930–1939",records);
check(()=>assert.deepEqual(ctrl.camera,ctrl.engine.constrain(target)));
check(()=>assert.equal(queue.size,0));
check(()=>assert.equal(ctrl.stage.dataset.context,"false"));
ctrl.motionPreference.matches=false;
ctrl.engine.setPose(initial);
ctrl.moveTo(target,true,"1930–1939",records);
advance(100);
ctrl.finishAnimation();
check(()=>assert.deepEqual(ctrl.camera,ctrl.engine.constrain(target)));
check(()=>assert.equal(queue.size,0));
check(()=>assert.equal(ctrl.stage.dataset.motion,"idle"));
// Manual input cancels a route and preserves its exact currently visible
// geometry instead of jumping to the old target.
ctrl.engine.setPose({x:1904,y:270,z:3});
const x=920,y=290,anchor=ctrl.unproject(x,y);
ctrl.zoomAt(8,x,y,false);
let point=ctrl.project(anchor.x,anchor.y);
check(()=>{near(point.x,x);near(point.y,y)});
ctrl.zoomAt(10,x,y,true);advance(105);
point=ctrl.project(anchor.x,anchor.y);
check(()=>{near(point.x,x);near(point.y,y)});
advance(120);
check(()=>{near(ctrl.camera.z,10);const p=ctrl.project(anchor.x,anchor.y);near(p.x,x);near(p.y,y)});
// The former center button is now a canvas/ruler keyboard shortcut.
ctrl.engine.setPose({x:1904,y:190,z:5});
const beforeCenter={...ctrl.camera};let prevented=false;
ctrl.key({key:"e",preventDefault(){prevented=true}});
check(()=>{assert.equal(prevented,true);near(ctrl.camera.x,beforeCenter.x);near(ctrl.camera.z,beforeCenter.z);near(ctrl.camera.y,ctrl.world.middle)});
console.log("OK:",count,"comprobaciones de rutas, fases, límites, anclaje, movimiento reducido y cancelación.");

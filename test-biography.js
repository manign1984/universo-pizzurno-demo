"use strict";
const assert=require("node:assert/strict"),bio=require("./biography"),Camera=require("./camera");
assert.equal(bio.ageAt(bio.birth-1e-5),null);
assert.equal(bio.ageAt(bio.birth),0);
for(let age=1;age<=74;age++){
  const x=bio.birthday(age);
  assert.equal(bio.ageAt(x-1e-6),age-1);
  assert.equal(bio.ageAt(x),age);
  assert.equal(bio.ageAt(x+1e-6),age);
}
assert.equal(bio.ageAt(bio.death),74);
assert.equal(bio.ageAt(bio.death+1e-5),null);
assert.equal(bio.coordinate(1904,2,29),1904+(1+28/29)/12);
assert.equal(bio.ticks(1941,1942,1000).length,0);
const marks=bio.ticks(1865,1943,20);
assert.equal(marks.find(m=>m.kind==="birth").x,bio.birth);
assert.equal(marks.at(-1).x,bio.death);
assert.equal(marks.at(-1).age,74);
assert.ok(bio.ticks(1900,1905,100).every(m=>m.label));
for(const zoom of [1,2,5,24]){
  const cam=new Camera({left:1865,right:1943,top:-105,bottom:645},{width:1800,height:700});
  cam.setPose({x:1904,y:145,z:zoom});
  const before={...cam.pose};
  cam.setPose({...cam.pose,y:270});
  assert.equal(cam.pose.x,before.x);assert.equal(cam.pose.z,before.z);
  assert.equal(cam.project(1904,270).y,350);
}
console.log("OK: aniversarios exactos, fechas extremas, densidad de etiquetas y eje centrado.");

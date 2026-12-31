"use strict";
const assert=require("node:assert/strict");
global.PizzurnoBiography=require("./biography");
const D=require("./draft");
const blank=D.blank();
assert.equal(blank.items.length,0);
assert.equal(D.date(""),null);
assert.equal(D.date("1905").x,1905.5);
assert.equal(D.date("1905-07").x,1905+6.5/12);
assert.equal(D.date("1865-07-11").x,PizzurnoBiography.birth);
for(const v of ["1900-02-29","1920-09-31","1920-02-00","1900-00","1900-13","ayer"])assert.throws(()=>D.date(v));
assert.ok(D.date("1904-02-29"));
const fixture=type=>({...D.create(type,1900,100),title:"TEST"});
const a=fixture("persona"),b=fixture("fuente"),v=fixture("vinculo");
a.source=b.id;v.to=a.id;
const doc={...blank,items:[a,b,v]};
assert.equal(D.at(a),undefined);
a.start="1900";a.end="1899";
assert.throws(()=>D.validate(doc,{}));a.end="1905";
assert.equal(D.at(a),1900.5);
assert.throws(()=>D.validate({...doc,items:[a,v]},{}));
assert.throws(()=>D.validate({...doc,items:[a,b,v,a]},{}));
a.url="javascript:void(0)";assert.throws(()=>D.validate(doc,{}));a.url="";
b.file=D.uid();assert.throws(()=>D.validate(doc,{}));
const files={[b.file]:"data:image/png;base64,AA==",unused:"data:application/pdf;base64,AA=="};
const pack=D.bundle(doc,files);assert.equal(Object.keys(pack.files).length,1);
assert.deepEqual(D.read(JSON.stringify(pack)),pack);
assert.throws(()=>D.read('{"format":"otro"}'));
// Object scale is optional in backups made before the spatial zoom release.
const legacy=fixture("texto");delete legacy.scale;
assert.equal(D.scaleOf(legacy,1),1);assert.equal(D.scaleOf(legacy,24),24);
const detail={...D.create("medio",1900,100,8),title:"TEST"};
assert.equal(detail.scale,12.5);assert.equal(D.scaleOf(detail,1),.125);
assert.equal(D.scaleOf(detail,8),1);assert.equal(D.scaleOf(detail,16),2);
for(const z of [1,1.5,3,7.27,24,80,240,1200,4096]){
 const r={...D.create("texto",1900,100,z),title:"TEST"};
 assert.ok(Math.abs(D.scaleOf(r,z)-1)<.0015);
}
const scaled={...D.blank(),items:[legacy,detail]};
assert.deepEqual(D.read(JSON.stringify(D.bundle(scaled,{}))).doc,scaled);
for(const scale of [0,-1,.009,201,"50",NaN])
 assert.throws(()=>D.validate({...scaled,items:[{...detail,scale}]},{}));
const styled={...D.create("texto",1900,100),title:"Renglón 1\nRenglón 2",textFont:"Georgia",size:82,lineSpacing:1.5,letterSpacing:.5,underline:true,strike:false,uppercase:true};
const styledDoc={...D.blank(),items:[styled]};
assert.deepEqual(D.read(JSON.stringify(D.bundle(styledDoc,{}))).doc,styledDoc);
for(const change of [{textFont:"invalid"},{lineSpacing:3},{letterSpacing:90},{underline:"sí"},{size:D.limits.maxTextSize+1}])
 assert.throws(()=>D.validate({...styledDoc,items:[{...styled,...change}]},{}));
const micro={...D.create("texto",1900.057,-2000,D.limits.maxZoom),title:"Detalle",size:1.5};
assert.ok(Math.abs(D.scaleOf(micro,D.limits.maxZoom)-1)<.00001);
assert.equal(micro.y,-2000);
const microDoc={...D.blank(),items:[micro,{...D.create("medio",1900.057,2800,1000),title:"Archivo",scale:.01}]};
assert.deepEqual(D.read(JSON.stringify(D.bundle(microDoc,{}))).doc,microDoc);
assert.throws(()=>D.validate({...microDoc,items:[{...micro,y:D.limits.maxY+1}]},{}));
assert.throws(()=>D.validate({...microDoc,items:[{...micro,size:.5}]},{}));
for(const size of [1,1.5,4,8,11,12,13,22,64,82,160,161,200,D.limits.maxTextSize]){
 const m=D.textRenderMetrics({size,letterSpacing:1.5});
 assert.ok(m.reference>=64);
 assert.ok(Math.abs(m.reference*m.factor-size)<1e-10);
 assert.ok(Math.abs(m.widthPercent*m.factor-100)<1e-10);
 assert.ok(Math.abs(m.letterSpacing*m.factor-1.5)<1e-10);
}
console.log("OK: fechas, archivos, vínculos, escalas de objetos, compatibilidad y restauración de la copia local.");

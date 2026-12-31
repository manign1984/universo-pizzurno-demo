const assert=require("node:assert/strict");
const {adjust,bounds,centered,fit}=require("./reader-window.js");
const desktop=bounds({width:1363,height:936});
const original=Object.freeze({x:434,y:220,w:522,h:576});
assert.deepEqual(adjust(original,"move",-285,-99,desktop),{x:149,y:121,w:522,h:576});
assert.deepEqual(adjust(original,"move",-5000,5000,desktop),{x:8,y:352,w:522,h:576});
assert.deepEqual(adjust(original,"nw",45,28,desktop),{x:479,y:248,w:477,h:548});
assert.deepEqual(adjust(original,"se",300,120,desktop),{x:434,y:220,w:822,h:696});
assert.deepEqual(adjust(original,"sw",50,25,desktop),{x:484,y:220,w:472,h:601});
assert.deepEqual(adjust(original,"ne",-415,10,desktop),{x:434,y:230,w:340,h:566});

const phone=bounds({width:320,height:640,offsetLeft:25,offsetTop:71});
assert.deepEqual(fit(original,phone),{x:33,y:127,w:304,h:576});
const landscape=bounds({width:660,height:242});
assert.deepEqual(fit(original,landscape),{x:130,y:8,w:522,h:226});
for(const b of [desktop,phone,landscape,bounds({width:1024,height:768})]){
  const c=fit(centered(b),b);
  assert.equal(c.x+c.w/2,b.x+b.w/2);
  assert.equal(c.y+c.h/2,b.y+b.h/2);
  const start=fit(original,b);
  for(const edge of ["move","n","s","e","w","nw","ne","sw","se"]){
    for(const dx of [-5000,-10,0,38,5000])for(const dy of [-5000,-5,0,20,5000]){
      const r=adjust(start,edge,dx,dy,b);
      assert.deepEqual(fit(r,b),r);
      if(edge==="move"){
        assert.equal(r.w,start.w);
        assert.equal(r.h,start.h);
        continue;
      }
      if(!edge.includes("w"))assert.equal(r.x,start.x);
      if(!edge.includes("n"))assert.equal(r.y,start.y);
      if(!edge.includes("e"))assert.equal(r.x+r.w,start.x+start.w);
      if(!edge.includes("s"))assert.equal(r.y+r.h,start.y+start.h);
    }
  }
}
console.log("Lector de cartas · posición, bordes, esquinas y límites verificados.");

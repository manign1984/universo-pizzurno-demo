"use strict";
const assert=require("node:assert/strict"),S=require("./github-sync"),D=require("./draft");
const old=D.create("suceso",1900,300);old.title="Prueba abstracta";
const entry2=D.create("persona",1901,300);entry2.title="Prueba nueva";
const base=D.bundle({...D.blank(),items:[old]},{}),extra=D.bundle({...D.blank(),items:[old,entry2]},{});
assert.equal(S.merge(D,base,extra).added,1);assert.deepEqual(S.merge(D,base,extra).pack.doc.items,[old,entry2]);
assert.equal(S.merge(D,extra,extra).added,0);
assert.equal(S.merge(D,base,D.bundle({...D.blank(),items:[{...old,title:"Cambio"}]},{})).conflicts.length,1);
const a="a".repeat(40),b="b".repeat(40),c="c".repeat(40),d="d".repeat(40),e="e".repeat(40);
let head=a,pack=base,staged,publicRepo=false,race=false,patches=0,large=false;
const ok=data=>({ok:true,json:async()=>data});
const fail=status=>({ok:false,status});
const fake=async(url,opt)=>{
 assert.ok(url.startsWith("https://api.github.com/repos/manign1984/universo-pizzurno"));
 assert.equal(opt.redirect,"error");assert.equal(opt.credentials,"omit");
 assert.equal(opt.headers.Authorization,"Bearer github_pat_TEST");
 const path=url.split("universo-pizzurno")[1];
 if(!path)return ok({private:!publicRepo,full_name:"manign1984/universo-pizzurno"});
 if(path==="/git/ref/heads/datos-editor")return ok({object:{sha:head}});
 if(path.startsWith("/contents/editor/estado.json?ref=")){
  assert.equal(opt.headers.Accept,"application/vnd.github.object+json"); const buf=Buffer.from(JSON.stringify(pack));return ok({type:"file",sha:b,size:buf.length,encoding:large?"none":"base64",content:large?"":buf.toString("base64")});
 }
 if(path==="/git/blobs/"+b)return ok({encoding:"base64",content:Buffer.from(JSON.stringify(pack)).toString("base64")});
 if(path.startsWith("/git/commits/"))return ok({tree:{sha:c}});
 if(path==="/git/blobs"){staged=JSON.parse(JSON.parse(opt.body).content);return ok({sha:b})}
 if(path==="/git/trees")return ok({sha:d});
 if(path==="/git/commits"){if(race)head="f".repeat(40);return ok({sha:e});}
 if(path==="/git/refs/heads/datos-editor"&&opt.method==="PATCH"){assert.equal(JSON.parse(opt.body).force,false);patches++;head=e;pack=staged;return ok({object:{sha:e}})}
 if(path.startsWith("/commits?"))return ok([]);
 throw Error("unexpected "+path);
};
(async()=>{
 let api=S.client("github_pat_TEST",fake);assert.deepEqual((await api.current(D)).pack,base);
 large=true;assert.deepEqual((await api.current(D)).pack,base);
 let saved=await api.save(a,extra,D);assert.equal(saved.commit,e);assert.deepEqual(saved.pack,extra);assert.equal(patches,1);
 await assert.rejects(api.save(a,base,D),/Otra sesión/);assert.equal(patches,1);
 head=a;race=true;await assert.rejects(api.save(a,base,D),/guardó primero/);assert.equal(patches,1);
 race=false;publicRepo=true;await assert.rejects(api.current(D),/no es privado/);await assert.rejects(api.save(a,base,D),/no es privado/);assert.equal(patches,1);
 publicRepo=false;api.disconnect();await assert.rejects(api.current(D),/desconectada/);
 assert.notEqual(await S.digest(base),await S.digest(extra));assert.equal(await S.digest(base),await S.digest(JSON.parse(JSON.stringify(base))));
 console.log("GitHub: lectura, guardado verificado, rechazo de repositorio público, concurrencia, cierre de sesión e importación aditiva; API simulada.");
})().catch(e=>{console.error(e);process.exitCode=1});

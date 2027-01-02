"use strict";
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const D=require("./draft"),S=require("./github-sync");
const code=fs.readFileSync(__dirname+"/sync-ui.js","utf8");
const pack=items=>D.bundle({...D.blank(),items},{});
const make=n=>pack(Array.from({length:n},(_,i)=>({...D.create("suceso",1900,10),title:"Ejemplo "+i})));
const example=make(6),main=make(570),a="a".repeat(40),b="b".repeat(40);
const testKey="github_pat_EXAMPLE_ONLY";
function setup(local,shared=new Map()){
 const jobs=[],events={},elements=new Map(),backups=[];
 let server=main,head=a,writes=0,denied=false,failBackup=false;
 const el=id=>{if(!elements.has(id))elements.set(id,{value:"",textContent:"",dataset:{},disabled:false,checked:true,open:false,addEventListener(){},replaceChildren(){},showModal(){this.open=true},close(){this.open=false}});return elements.get(id)};
 const api={current:async(_,known)=>{
   if(denied)throw Object.assign(Error("Unauthorized"),{status:401});
   return known===head?{commit:head,unchanged:true}:{commit:head,pack:server};
 },disconnect(){},save:()=>{writes++;throw Error("No guardar durante la conexión")}};
 const credentials={read:async()=>shared.get("key"),remember:async t=>shared.set("key",t),forget:async()=>shared.delete("key")};
 const editor={snapshot:()=>local,adopt:next=>{local=next},finish:()=>true,canAuto:()=>true,canReplace:()=>true,canRefresh:()=>true,
   protect:async value=>{if(failBackup)throw Error("Sin espacio");backups.push(value)},listCopies:async()=>{}};
 const listen=(name,fn)=>events[name]=fn;
 const env={D,editor,document:{getElementById:el,addEventListener:listen},window:{addEventListener:listen},PizzurnoSync:{...S,client:t=>{assert.equal(t,testKey);return api}},PizzurnoCredentials:{create:()=>credentials},localStorage:{setItem:(k,v)=>shared.set(k,v),getItem:k=>shared.get(k)||null},confirm:()=>{throw Error("No pedir guardar al conectar")},setTimeout:fn=>jobs.push(fn),clearTimeout(){}};
 vm.runInNewContext(code+"\nSyncUI.attach(D,editor)",env);
 return {shared,el,jobs,backups,events,state:()=>local,writes:()=>writes,fail:()=>failBackup=true,deny:()=>denied=true,server:s=>{server=s;head=b},boot:()=>jobs[0](),connect:()=>{el("syncToken").value=testKey;return el("syncConnect").onclick()}};
}
(async()=>{
 const notebook=setup(example);await notebook.boot();await notebook.connect();
 assert.equal(notebook.el("syncChoice").hidden,false);
 assert.deepEqual(notebook.backups,[example]);assert.deepEqual(notebook.state(),example);
 assert.equal(notebook.writes(),0);assert.equal(notebook.shared.get("key"),testKey);
 await notebook.el("syncAdopt").onclick();assert.deepEqual(notebook.state(),main);
 assert.equal(notebook.writes(),0);assert.equal(notebook.jobs.length,1);
 const updated=make(571),reopen=setup(main,notebook.shared);reopen.server(updated);
 await reopen.boot();assert.deepEqual(reopen.state(),updated);assert.equal(reopen.writes(),0);
 const device=setup(example);await device.boot();await device.connect();await device.el("syncMerge").onclick();
 assert.equal(device.state().doc.items.length,576);assert.equal(device.jobs.length,1);assert.equal(device.writes(),0);
 const offline=setup(example,device.shared);await offline.boot();
 assert.equal(offline.state(),example);assert.equal(offline.jobs.length,1);assert.equal(offline.writes(),0);
 const stale=setup(example);await stale.boot();await stale.connect();stale.server(updated);await stale.el("syncAdopt").onclick();
 assert.deepEqual(stale.state(),example);assert.equal(stale.writes(),0);assert.ok(stale.el("syncSave").disabled);
 const collisions=setup(pack([{...main.doc.items[0],title:"Otra redacción"}]));await collisions.boot();await collisions.connect();
 assert.equal(collisions.el("syncMerge").disabled,true);assert.equal(collisions.writes(),0);
 const full=setup(example);full.fail();await full.boot();await full.connect();assert.equal(full.state(),example);assert.ok(full.el("syncSave").disabled);
 const revoked=setup(example,notebook.shared);revoked.deny();await revoked.boot();
 assert.ok(!revoked.shared.get("key"));assert.match(revoked.el("cloudStatus").textContent,/venció/);
 const fresh=setup(make(0));await fresh.boot();await fresh.connect();assert.deepEqual(fresh.state(),main);
 fresh.events.storage({key:"universo-pizzurno-logout"});assert.ok(fresh.el("syncSave").disabled);
 console.log("Sesión OK. Dos equipos, respaldo local, actualización sin escritura, cambios desconectados, fusión voluntaria, conflictos, revocación y cierre.");
})().catch(e=>{console.error(e);process.exitCode=1});

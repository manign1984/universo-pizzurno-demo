"use strict";
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const source=fs.readFileSync(__dirname+"/sync-ui.js","utf8");
const pack={doc:{items:[{id:"test"}]},files:{}},repoCommit="a".repeat(40);
let stored=null,disconnects=0,reads=0,rememberCalls=0;
const marker=new Map();
const credential={read:async()=>{reads++;return stored},remember:async t=>{rememberCalls++;stored=t},forget:async()=>{stored=null}};
const testToken="github_pat_FAKE_TEST";
const mockApi={current:async()=>({commit:repoCommit,pack}),disconnect:()=>{disconnects++},save:()=>{throw Error("No debe escribir en conexión inicial")}};
function boot(){
 const elements=new Map();
 const el=id=>{if(!elements.has(id))elements.set(id,{value:"",textContent:"",disabled:false,checked:true,open:false,addEventListener(){},replaceChildren(){},showModal(){this.open=true},close(){this.open=false}});return elements.get(id)};
 const jobs=[];
 const context={document:{getElementById:el},PizzurnoSync:{equal:(a,b)=>JSON.stringify(a)===JSON.stringify(b),digest:async()=> "hash",client:t=>{assert.equal(t,testToken);return mockApi}},PizzurnoCredentials:{create:()=>credential},localStorage:{setItem:(k,v)=>marker.set(k,v),getItem:k=>marker.get(k)||null},confirm:()=>{throw Error("No requiere confirmación cuando las copias coinciden")},setTimeout:f=>{jobs.push(f);return jobs.length},clearTimeout:()=>{}};
 vm.createContext(context);
 vm.runInContext(source+"\nSyncUI.attach({}, {snapshot:()=>sharedPack,finish:()=>true,canAuto:()=>true,preview:false})",Object.assign(context,{sharedPack:pack}));
 return {el,jobs};
}
(async()=>{
 const first=boot();await first.jobs[0]();assert.equal(first.el("cloudStatus").textContent,"GitHub desconectado");
 first.el("syncToken").value=testToken;await first.el("syncConnect").onclick();
 assert.equal(first.el("syncToken").value,"");assert.equal(stored,testToken);assert.equal(rememberCalls,1);assert.match(first.el("cloudStatus").textContent,/Respaldado en GitHub/);
 const second=boot();await second.jobs[0]();assert.match(second.el("cloudStatus").textContent,/Respaldado en GitHub/);assert.equal(second.el("syncToken").value,"");assert.equal(rememberCalls,1);
 await second.el("syncDisconnect").onclick();assert.equal(stored,null);assert.match(second.el("cloudStatus").textContent,/clave olvidada/);assert.equal(disconnects,1);
 const third=boot();await third.jobs[0]();assert.equal(third.el("cloudStatus").textContent,"GitHub desconectado");assert.equal(reads,3);
 console.log("UI simulada: conectar una vez, recordar, reabrir y reconectar sin interacción; desconectar y olvidar.");
})().catch(e=>{console.error(e);process.exitCode=1});

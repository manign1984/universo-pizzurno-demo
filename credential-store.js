"use strict";
// A remembered authorization is local to the current browser profile.
// AES-GCM protects against casual plaintext inspection of the browser database;
// scripts on the same origin can still use the stored key, so it is not a vault.
const PizzurnoCredentials=(()=>{
 const DB="universo-pizzurno-local-authorization-v1",STORE="authorization",ID="github";
 const valid=t=>typeof t==="string"&&/^github_pat_[A-Za-z0-9_]+$/.test(t);
 const context=new TextEncoder().encode("Universo Pizzurno · manign1984/universo-pizzurno · datos-editor");
 function open(){
   return new Promise((resolve,reject)=>{
     const r=indexedDB.open(DB,1);
     r.onupgradeneeded=()=>r.result.createObjectStore(STORE);
     r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
   });
 }
 async function access(mode,fn){
   const db=await open();
   try{return await new Promise((resolve,reject)=>{
     const tx=db.transaction(STORE,mode),r=fn(tx.objectStore(STORE));
     tx.oncomplete=()=>resolve(r.result);tx.onabort=()=>reject(tx.error||Error("No se pudo acceder al almacenamiento local"));tx.onerror=()=>reject(tx.error);
   })}finally{db.close()}
 }
 const localStorageAdapter={get:()=>access("readonly",s=>s.get(ID)),put:x=>access("readwrite",s=>s.put(x,ID)),clear:()=>access("readwrite",s=>s.delete(ID))};
 function create(storage=localStorageAdapter,crypt=crypto){
   return {
     async remember(token){
       if(!valid(token))throw Error("Autorización inválida");
       const key=await crypt.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
       const iv=crypt.getRandomValues(new Uint8Array(12));
       const ciphertext=await crypt.subtle.encrypt({name:"AES-GCM",iv,additionalData:context},key,new TextEncoder().encode(token));
       await storage.put({v:1,key,iv,ciphertext});
     },
     async read(){
       const r=await storage.get();if(!r)return null;
       if(r.v!==1||!r.key||!r.iv||!r.ciphertext)throw Error("Autorización local inválida");
       const raw=await crypt.subtle.decrypt({name:"AES-GCM",iv:r.iv,additionalData:context},r.key,r.ciphertext);
       const token=new TextDecoder().decode(raw);
       if(!valid(token))throw Error("Autorización local inválida");
       return token;
     },
     forget:()=>storage.clear()
   };
 }
 return {create};
})();
if(typeof module!=="undefined")module.exports=PizzurnoCredentials;

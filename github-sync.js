"use strict";
// The credential is session memory only. Never exported, logged, embedded or persisted.
const PizzurnoSync=(()=>{
 const ROOT="https://api.github.com/repos/manign1984/universo-pizzurno",BRANCH="datos-editor",PATH="editor/estado.json";
 const MAX=40*1024*1024;
 const shaOK=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
 const equal=(a,b)=>canonical(a)===canonical(b);
 function canonical(x){
  if(x===null||typeof x!=="object")return JSON.stringify(x);
  if(Array.isArray(x))return "["+x.map(canonical).join(",")+"]";
  return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}";
 }
 function copy(x){return JSON.parse(JSON.stringify(x))}
 async function digest(x){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(canonical(x)));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}
 function merge(D,local,incoming){
   local=D.read(JSON.stringify(local));incoming=D.read(JSON.stringify(incoming));
   const files={...local.files},known=new Map(local.doc.items.map(r=>[r.id,r])),added=[],conflicts=[];
   const ids=new Map();
   for(const r of incoming.doc.items){
     const old=known.get(r.id);
     if(old){
       const keys=r=>[r.file,...JSON.parse(r.attachments||"[]").map(a=>a.id)].filter(Boolean);
       if(!equal(old,r)||keys(r).some(k=>local.files[k]!==incoming.files[k]))conflicts.push(r.id);
       continue;
     }
     const n={...r};
     const map=id=>{
       if(ids.has(id))return ids.get(id);
       let key=id;if(Object.hasOwn(files,key)&&files[key]!==incoming.files[id])key=D.uid();
       files[key]=incoming.files[id];ids.set(id,key);return key;
     };
     if(n.file)n.file=map(n.file);
     if(n.attachments)n.attachments=JSON.stringify(JSON.parse(n.attachments).map(a=>({...a,id:map(a.id)})));
     added.push(n);
   }
   if(conflicts.length)return {conflicts,added:0};
   const doc={...local.doc,items:[...local.doc.items,...added]};
   D.validate(doc,files);
   return {pack:D.bundle(doc,files),added:added.length,conflicts:[]};
 }
 function client(credential,fetcher=fetch){
   let token=credential;credential="";
   if(!/^github_pat_[A-Za-z0-9_]+$/.test(token))throw Error("Usá un token de acceso detallado (fine-grained) de GitHub.");
   async function req(path,method="GET",body){
     if(!token)throw Error("Sesión desconectada.");
     const res=await fetcher(ROOT+path,{method,headers:{Accept:path.startsWith("/contents/")?"application/vnd.github.object+json":"application/vnd.github+json",Authorization:"Bearer "+token,"X-GitHub-Api-Version":"2022-11-28",...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store",redirect:"error",credentials:"omit",referrerPolicy:"no-referrer"});
     if(!res.ok){let e=Error(({401:"La autorización caducó o no es válida.",403:"GitHub rechazó la operación. Revisá los permisos o el límite de solicitudes.",404:"No se encontró el repositorio, rama o archivo autorizado.",409:"Conflicto de versiones. No se sobrescribieron datos.",422:"GitHub rechazó el cambio. Puede existir una versión posterior."})[res.status]||"GitHub no respondió correctamente ("+res.status+").");e.status=res.status;throw e}
     return res.json();
   }
   async function privacy(){let r=await req("");if(r.private!==true||r.full_name?.toLowerCase()!=="manign1984/universo-pizzurno")throw Error("El repositorio no es privado o no coincide. Operación bloqueada.");}
   async function head(){const j=await req("/git/ref/heads/"+BRANCH);if(!shaOK(j.object?.sha))throw Error("Referencia inválida.");return j.object.sha}
   async function at(commit,D){if(!shaOK(commit))throw Error("Versión inválida.");
     let meta;try{meta=await req("/contents/"+PATH+"?ref="+commit)}catch(e){if(e.status===404)return null;throw e}
     if(!shaOK(meta.sha)||meta.type!=="file"||!Number.isFinite(meta.size)||meta.size>MAX)throw Error("Archivo remoto inválido o demasiado grande.");
     let blob=meta.encoding==="base64"&&meta.content?meta:await req("/git/blobs/"+meta.sha);
     if(blob.encoding!=="base64"||typeof blob.content!=="string")throw Error("Formato remoto no admitido.");
     const bytes=Uint8Array.from(atob(blob.content.replace(/\s/g,"")),s=>s.charCodeAt(0));
     if(bytes.length!==meta.size)throw Error("El archivo remoto está incompleto.");
     return D.read(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
   }
   async function current(D,known){
   await privacy();const commit=await head();
   if(known&&known===commit)return {commit,unchanged:true};
   return {commit,pack:await at(commit,D)};
 }
   async function save(expected,pack,D,label="Guardar"){
     await privacy();if(!shaOK(expected)||await head()!==expected)throw Error("Otra sesión cambió GitHub. No se sobrescribió nada.");
     const text=JSON.stringify(D.read(JSON.stringify(pack)));
     if(new TextEncoder().encode(text).length>MAX)throw Error("La copia supera 40 MB. Descargá un respaldo; no se escribió en GitHub.");
     const parent=await req("/git/commits/"+expected);
     if(!shaOK(parent.tree?.sha))throw Error("Árbol remoto inválido.");
     const blob=await req("/git/blobs","POST",{content:text,encoding:"utf-8"});
     if(!shaOK(blob.sha))throw Error("Respuesta de archivo inválida.");
     const tree=await req("/git/trees","POST",{base_tree:parent.tree.sha,tree:[{path:PATH,mode:"100644",type:"blob",sha:blob.sha}]});
     if(!shaOK(tree.sha))throw Error("Respuesta de árbol inválida.");
     const commit=await req("/git/commits","POST",{message:"Universo Pizzurno · "+label,tree:tree.sha,parents:[expected]});
     if(!shaOK(commit.sha))throw Error("Respuesta de versión inválida.");
     await privacy();
     if(await head()!==expected)throw Error("Otra sesión guardó primero. No se sobrescribió nada.");
     await req("/git/refs/heads/"+BRANCH,"PATCH",{sha:commit.sha,force:false});
     const verified=await current(D);
     if(verified.commit!==commit.sha||!equal(verified.pack,pack))throw Error("No se pudo confirmar el respaldo. Volvé a consultar GitHub antes de continuar.");
     return verified;
   }
   async function history(){await privacy();return req("/commits?sha="+BRANCH+"&path="+encodeURIComponent(PATH)+"&per_page=50")}
   return {current,at,save,history,disconnect:()=>{token=""}};
 }
 return {client,merge,equal,copy,digest,MAX,BRANCH,PATH};
})();
if(typeof module!=="undefined")module.exports=PizzurnoSync;

"use strict";
// Each browser keeps its own authorization. Opening or resuming a session
// can read the private repository, but must not publish a local draft.
const SyncUI=(()=>{
 const $=id=>document.getElementById(id),S=PizzurnoSync;
 function attach(D,editor){
   let api=null,base=null,remote=null,timer=null,locked=false,conflict=false,remembered=false;
   let choice=null,review=false,epoch=0,lastCheck=0,offline=false;
   const credentials=PizzurnoCredentials.create();
   const dialog=$("syncDialog"),status=$("cloudStatus"),msg=$("syncMessage");
   const snapshot=()=>editor.snapshot();
   const dirty=()=>!remote||!S.equal(snapshot(),remote);
   const markerKey="universo-pizzurno-cloud-marker-v1",logoutKey="universo-pizzurno-logout",autoKey="universo-pizzurno-auto";
   const readLocal=k=>{try{return localStorage.getItem(k)}catch{return null}};
   function writeLocal(k,v){try{localStorage.setItem(k,v)}catch{}}
   async function mark(){
     if(remote&&base){
       const commit=base,hash=await S.digest(remote);
       if(api&&base===commit)writeLocal(markerKey,JSON.stringify({commit,hash}));
     }
   }
   function marker(){try{return JSON.parse(readLocal(markerKey)||"null")}catch{return null}}
   function update(text,warn=conflict){
     status.textContent=text;status.title=text;msg.textContent=text;
     if(status.dataset)status.dataset.warning=String(warn);
     if(msg.dataset)msg.dataset.warning=String(warn);
     $("syncLogin").hidden=!!api;
     $("syncSession").hidden=!api;
     $("syncExit").hidden=!api&&!remembered;
     $("syncChoice").hidden=!choice;
     $("syncDevice").textContent=remembered?"Conexión recordada en este navegador. Se actualizará al abrir el editor.":"Conexión temporal. Se cerrará al recargar la página.";
     $("syncSave").disabled=!api||!base||locked||conflict;
     $("syncHistory").disabled=!api||locked;
     $("syncPull").disabled=!api||locked;
     $("syncDisconnect").disabled=(!api&&!remembered)||locked;
     $("syncConnect").disabled=locked||!!api||editor.preview;
     $("syncToken").disabled=locked||!!api||editor.preview;
     $("syncRemember").disabled=locked||!!api||editor.preview;
     $("syncClose").disabled=locked&&dialog.open;
     $("syncAdopt").disabled=locked||!choice;
     $("syncMerge").disabled=locked||!choice?.merged;
     $("syncAuto").disabled=locked||conflict;
     $("syncProtect").disabled=locked||!snapshot().doc.items.length;
   }
   function changed(){
     clearTimeout(timer);
     if(!api||!base||conflict||locked)return;
     if(!dirty()){review=false;update("Respaldado en GitHub · "+base.slice(0,7));return}
     if(review){update("Cambios locales · revisá antes de guardar en GitHub",true);return}
     update("Cambios pendientes · copia local");
     if($("syncAuto").checked)timer=setTimeout(()=>{if(!locked&&editor.canAuto())save();else changed()},30000);
   }
   function reset(){
     epoch++;clearTimeout(timer);api?.disconnect();api=base=remote=choice=null;
     remembered=review=conflict=offline=false;
     $("syncToken").value="";$("syncVersions").replaceChildren();
   }
   async function action(fn){
     if(locked)return;
     const start=epoch;
     locked=true;clearTimeout(timer);update("Consultando GitHub…");
     try{await fn()}catch(e){
       if(epoch!==start)return;
       conflict=true;
       if(e.status===401){
         reset();try{await credentials.forget()}catch{remembered=true}
         update("La clave venció o es inválida. Ingresá una clave vigente.",true);
       }else if(e instanceof TypeError&&/fetch|network|internet/i.test(e.message)){
         offline=true;update("Sin conexión a GitHub. El borrador local se conserva.");
       }else update(e.message||"No se pudo completar la operación. Copia local conservada.");
     }finally{
       locked=false;
       if(start!==epoch&&!api&&!msg.textContent.includes("clave venció"))update("Sesión cerrada · clave olvidada");
       else update(msg.textContent,msg.dataset?.warning==="true"||conflict);
       if(api&&!conflict&&base&&dirty())changed();
     }
   }
   async function save(label="Guardar"){
     if(!api||!base||conflict)return;
     if(!editor.finish()){update("Terminá la edición antes de guardar.");changed();return}
     if(review&&!confirm("¿Guardar los "+snapshot().doc.items.length+" elementos de este equipo como nueva versión de GitHub? La versión anterior se conserva en el historial."))return;
     await action(async()=>{
       const pack=snapshot(),session=api;
       if(remote&&S.equal(pack,remote)){review=false;update("Respaldado en GitHub");return}
       const result=await session.save(base,pack,D,label);
       if(session!==api)return;
       base=result.commit;remote=result.pack;review=false;await mark();update("Respaldado en GitHub · "+base.slice(0,7));
     });
   }
   function stable(local){
     if(!api||editor.canReplace?.()===false||!S.equal(snapshot(),local))
       throw Error("El borrador cambió o no se pudo guardar. Terminá la edición y pulsá Sincronizar.");
   }
   async function useRemote(current,local,pack=current.pack){
     stable(local);
     if(!S.equal(local,pack))editor.adopt(pack,"Abrir versión de GitHub");
     choice=null;base=current.commit;remote=current.pack;conflict=false;
     review=!S.equal(snapshot(),remote);
     await mark();
     update(review?"Cambios locales · revisá antes de guardar en GitHub":"Respaldado en GitHub · "+base.slice(0,7),review);
   }
   async function reconcile(current){
     const local=snapshot();
     lastCheck=Date.now();offline=false;choice=null;
     if(current.unchanged){update("Respaldado en GitHub · "+base.slice(0,7));return}
     base=null;remote=null;conflict=true;
     if(!current.pack){
       if(!local.doc.items.length)throw Error("No hay datos que respaldar. Abrí primero una copia.");
       base=current.commit;conflict=false;review=true;
       update("Sin versión activa. Usá Guardar en GitHub para iniciar el respaldo.",true);return;
     }
     if(S.equal(local,current.pack))return useRemote(current,local);
     const previous=marker();
     const clean=previous?.hash&&previous.hash===await S.digest(local);
     stable(local);
     // Only the unchanged local baseline or a fresh device can follow the
     // current branch without asking. An offline deletion is a change too.
     if(clean||(!previous&&!local.doc.items.length))return useRemote(current,local);
     if(previous?.commit===current.commit&&previous.hash===await S.digest(current.pack)){
       stable(local);base=current.commit;remote=current.pack;review=true;conflict=false;
       update("Cambios locales · revisá antes de guardar en GitHub",true);return;
     }
     await editor.protect(local);stable(local);
     const merged=S.merge(D,current.pack,local);
     const allowed=!merged.conflicts.length&&merged.added>0;
     choice={current,local,merged:allowed?merged.pack:null};
     $("syncComparison").textContent="GitHub tiene "+current.pack.doc.items.length+" elementos. Resguardamos los "+local.doc.items.length+" de este equipo en «Respaldos en este navegador». Podés abrir la versión de GitHub sin enviar cambios.";
     $("syncMerge").hidden=!allowed;
     $("syncMergeHint").textContent=allowed?"Incorporar suma "+merged.added+" elementos locales a la copia de GitHub. Solo se guardarán en GitHub cuando lo confirmes.":merged.conflicts.length?"Hay "+merged.conflicts.length+" fichas con cambios diferentes. Se conservan ambas copias por separado.":"La copia local no tiene elementos nuevos.";
     update("Dos copias · elegí cuál abrir");
     if(!dialog.open)dialog.showModal();
     await editor.listCopies();
   }
   function choose(merge){
     if(!choice||!api||locked)return;
     const pending=choice;
     return action(async()=>{
       const now=await api.current(D,pending.current.commit);
       if(!now.unchanged||choice!==pending||!S.equal(snapshot(),pending.local)){
         choice=null;throw Error("Hay una versión más reciente. Pulsá Sincronizar para revisarla.");
       }
       await useRemote(pending.current,pending.local,merge?pending.merged:pending.current.pack);
     });
   }
   $("syncAdopt").onclick=()=>choose(false);
   $("syncMerge").onclick=()=>choose(true);
   $("syncOpen").onclick=()=>{if(editor.finish()){dialog.showModal();update(status.textContent);editor.listCopies?.().catch(()=>{})}};
   $("syncClose").onclick=()=>{if(!locked)dialog.close()};
   dialog.addEventListener("close",()=>{$("syncToken").value=""});
   dialog.addEventListener("cancel",e=>{if(locked)e.preventDefault()});
   $("syncProtect").onclick=async()=>{
     const local=snapshot();
     try{
       await editor.protect(local);await editor.listCopies();
       $("syncCopies").prepend(Object.assign(document.createElement("p"),{textContent:"Respaldo local verificado · "+local.doc.items.length+" elementos"}));
     }catch(e){$("syncCopies").textContent=e.message}
   };
   async function connect(value,remember,alreadySaved=false){
     if(editor.preview)throw Error("La conexión está deshabilitada en la vista de prueba.");
     let verified=false;
     try{
       const session=S.client(value);api=session;
       const current=await session.current(D);
       if(api!==session)return;
       verified=true;
       let failedRemember=false;
       if(remember){
         try{if(!alreadySaved)await credentials.remember(value);remembered=true}
         catch{failedRemember=true;remembered=false}
       }else if(remembered){
         await credentials.forget();remembered=false;
       }
       if(api!==session)return;
       await reconcile(current);
       if(failedRemember)update("Conectado solo por esta sesión. No se pudo recordar la clave.",true);
     }catch(e){
       if(!verified){api?.disconnect();api=null}
       throw e;
     }finally{value=""}
   }
   $("syncConnect").onclick=()=>action(async()=>{
     let value=$("syncToken").value.trim();$("syncToken").value="";
     if(!value&&remembered)value=await credentials.read();
     if(!value)throw Error("Ingresá tu clave de acceso de GitHub.");
     try{await connect(value,$("syncRemember").checked)}finally{value=""}
   });
   async function autoConnect(){
     if(editor.preview||api)return;
     await action(async()=>{
       let value;const start=epoch;
       try{value=await credentials.read()}catch{remembered=true;throw Error("No se pudo recuperar la autorización local. Ingresá la clave o cerrá la sesión.")}
       if(start!==epoch)return;
       if(!value){update("GitHub desconectado");return}
       remembered=true;$("syncRemember").checked=true;
       try{await connect(value,true,true)}finally{value=""}
     });
   }
   async function pull(background=false){
     if(!api||locked)return;
     if(!background&&!editor.finish())return;
     const session=api;
     await action(async()=>{
       const current=await session.current(D,background?base:null);
       if(session!==api)return;
       lastCheck=Date.now();
       if(background&&(dirty()||!editor.canRefresh())){update("Sincronización pendiente");return}
       await reconcile(current);
     });
   }
   function resume(){
     if(editor.preview||locked||!remembered||!editor.canRefresh?.())return;
     if(!api){if(offline)autoConnect();return}
     if(offline){pull();return}
     if(!conflict&&!dirty()&&Date.now()-lastCheck>60000)pull(true);
   }
   if(typeof window!=="undefined"){
     window.addEventListener("online",resume);
     window.addEventListener("pageshow",e=>{if(e.persisted)resume()});
     document.addEventListener("visibilitychange",()=>{if(!document.hidden)resume()});
     window.addEventListener("storage",e=>{if(e.key===logoutKey){reset();update("Sesión cerrada · clave olvidada")}});
   }
   $("syncSave").onclick=()=>save();
   $("syncPull").onclick=()=>pull();
   $("syncDisconnect").onclick=async()=>{
     if(locked)return;
     reset();
     locked=true;update("Cerrando sesión…");
     try{await credentials.forget();writeLocal(logoutKey,String(Date.now()));update("Sesión cerrada · clave olvidada")}
     catch{remembered=true;update("No se pudo olvidar la clave local. Intentá cerrar sesión de nuevo.",true)}
     finally{locked=false;update(msg.textContent,remembered)}
   };
   $("syncHistory").onclick=()=>action(async()=>{
     const versions=await api.history(),list=$("syncVersions");list.replaceChildren();
     for(const v of versions){
       if(!/^[a-f0-9]{40}$/.test(v.sha))continue;
       const b=document.createElement("button");b.type="button";b.className="revision";
       b.textContent=(v.commit?.author?.date||"").slice(0,19).replace("T"," ")+" · "+v.sha.slice(0,7)+" · "+String(v.commit?.message||"Versión").slice(0,100);
       b.onclick=()=>action(async()=>{
         const cur=await api.current(D);
         if(!base||conflict||cur.commit!==base||dirty())throw Error("Guardá y sincronizá los cambios actuales antes de restaurar una versión.");
         const pack=await api.at(v.sha,D);if(!pack)throw Error("No existe una copia en esa versión.");
         if(!confirm("¿Restaurar la versión "+v.sha.slice(0,7)+" con "+pack.doc.items.length+" elementos? Se creará un nuevo commit y la versión anterior seguirá en GitHub."))return;
         const saved=await api.save(base,pack,D,"Restaurar "+v.sha.slice(0,7));base=saved.commit;remote=saved.pack;await mark();editor.adopt(saved.pack,"Restaurar versión de GitHub");update("Versión restaurada · "+base.slice(0,7));
       });list.append(b);
     }
     update("Historial de GitHub · "+versions.length+" versiones recientes");
   });
   if(readLocal(autoKey)==="off")$("syncAuto").checked=false;
   $("syncAuto").onchange=()=>{writeLocal(autoKey,$("syncAuto").checked?"on":"off");if($("syncAuto").checked)changed();else clearTimeout(timer)};
   update(editor.preview?"Vista de prueba · conexión desactivada":"GitHub desconectado");
   if(!editor.preview)setTimeout(autoConnect,0);
   return {changed,unbacked:()=>!!api&&!!base&&dirty()};
 }
 return {attach};
})();
if(typeof module!=="undefined")module.exports=SyncUI;

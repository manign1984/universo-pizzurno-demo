"use strict";
// UI is opt-in: a disconnected editor retains the existing IndexedDB behavior.
const SyncUI=(()=>{
 const $=id=>document.getElementById(id),S=PizzurnoSync;
 function attach(D,editor){
   let api=null,base=null,remote=null,timer=null,locked=false,conflict=false,remembered=false;
   const credentials=PizzurnoCredentials.create();
   const dialog=$("syncDialog"),status=$("cloudStatus"),msg=$("syncMessage");
   const snapshot=()=>editor.snapshot();
   const dirty=()=>!remote||!S.equal(snapshot(),remote);
   const markerKey="universo-pizzurno-cloud-marker-v1";
   async function mark(){try{if(remote&&base)localStorage.setItem(markerKey,JSON.stringify({commit:base,hash:await S.digest(remote)}))}catch{}}
   function marker(){try{return JSON.parse(localStorage.getItem(markerKey)||"null")}catch{return null}}
   function update(text){
     status.textContent=text;
     msg.textContent=text;
     $("syncSave").disabled=!api||!base||locked||conflict;
     $("syncHistory").disabled=!api||locked;
     $("syncPull").disabled=!api||locked;
     $("syncDisconnect").disabled=(!api&&!remembered)||locked;
     $("syncConnect").disabled=locked||!!api||editor.preview;
     $("syncToken").disabled=locked||!!api||editor.preview;
     $("syncRemember").disabled=locked||!!api||editor.preview;
     $("syncClose").disabled=locked&&dialog.open;
   }
   function changed(){
     clearTimeout(timer);
     if(!api||!base||conflict)return;
     if(!dirty()){update("Respaldado en GitHub");return}
     update("Cambios pendientes · copia local");
     if($("syncAuto").checked)timer=setTimeout(()=>{if(!locked&&editor.canAuto())save();else changed()},30000);
   }
   async function action(fn){
     if(locked)return;locked=true;clearTimeout(timer);update("Consultando GitHub…");
     try{await fn()}catch(e){conflict=true;update(e.message||"No se pudo completar la operación. Copia local conservada.");}
     finally{locked=false;update(msg.textContent);if(api&&!conflict&&base&&dirty())changed()}
   }
   async function save(label="Guardar"){
     if(!api||!base||conflict)return;
     if(!editor.finish()){update("Terminá la edición antes de guardar.");changed();return}
     await action(async()=>{
       const pack=snapshot();
       if(remote&&S.equal(pack,remote)){update("Respaldado en GitHub");return}
       const result=await api.save(base,pack,D,label);
       base=result.commit;remote=result.pack;await mark();update("Respaldado en GitHub · "+base.slice(0,7));
     });
   }
   async function reconcile(){
     if(!editor.finish())throw Error("Terminá la edición antes de conectar.");
     const current=await api.current(D),local=snapshot();
     base=null;remote=null;conflict=true;
     if(!current.pack){
       if(!local.doc.items.length)throw Error("No hay datos que respaldar. Abrí primero una copia.");
       if(!confirm("GitHub todavía no tiene un estado activo. ¿Respaldar estos "+local.doc.items.length+" elementos en el repositorio privado?"))throw Error("Sin guardar. Datos locales conservados.");
       const result=await api.save(current.commit,local,D,"Respaldo inicial");
       base=result.commit;remote=result.pack;conflict=false;await mark();update("Respaldado en GitHub · "+base.slice(0,7));return;
     }
     if(S.equal(local,current.pack)){base=current.commit;remote=current.pack;conflict=false;await mark();update("Respaldado en GitHub · "+base.slice(0,7));return}
     // Empty browsers can adopt the verified remote state. Non-empty browsers
     // merge only if common IDs are identical; no last-write-wins.
     const previous=marker();
     // A known, previously verified baseline lets an edited offline copy
     // reconnect if the server did not change, or an unchanged copy pull.
     if(previous?.commit===current.commit&&previous.hash===await S.digest(current.pack)){
       if(!confirm("GitHub conserva la última versión conocida ("+current.pack.doc.items.length+" elementos). El borrador local tiene "+local.doc.items.length+" elementos y contiene cambios. ¿Confirmás que corresponde a tu trabajo más reciente y querés respaldarlo como una nueva versión? La anterior seguirá recuperable."))throw Error("Se conservaron ambas copias sin cambios.");
       base=current.commit;remote=current.pack;conflict=false;update("Cambios locales pendientes de guardar");return;
     }
     if(!local.doc.items.length||(previous?.hash&&previous.hash===await S.digest(local))){
       if(!confirm("Hay "+current.pack.doc.items.length+" elementos en GitHub. ¿Abrirlos en este navegador?"))throw Error("Carga cancelada.");
       editor.adopt(current.pack,"Abrir versión de GitHub");
     }else{
       const merged=S.merge(D,local,current.pack);
       if(merged.conflicts.length)throw Error("Hay "+merged.conflicts.length+" elementos con cambios distintos. No se fusionaron ni sobrescribieron. Descargá tu copia; consultá el historial o coordiná una revisión.");
       if(!confirm("Se conservarán los "+local.doc.items.length+" elementos locales y se agregarán "+merged.added+" de GitHub. ¿Continuar?"))throw Error("Fusión cancelada. Ambas copias siguen intactas.");
       if(merged.added)editor.adopt(merged.pack,"Incorporar registros de GitHub");
     }
     base=current.commit;remote=current.pack;conflict=false;await mark();
     update(dirty()?"Fusión pendiente de guardar":"Respaldado en GitHub · "+base.slice(0,7));
   }
   $("syncOpen").onclick=()=>{if(editor.finish()){dialog.showModal();update(status.textContent)}};
   $("syncClose").onclick=()=>{if(!locked)dialog.close()};
   dialog.addEventListener("cancel",e=>{if(locked)e.preventDefault()});
   async function connect(value,remember,alreadySaved=false){
     if(editor.preview)throw Error("La conexión está deshabilitada en la vista de prueba.");
     try{
       api=S.client(value);
       await reconcile();
       if(remember){
         try{if(!alreadySaved)await credentials.remember(value);remembered=true}
         catch{update("Conectado; no se pudo recordar la clave en este navegador.")}
       }else if(remembered){
         await credentials.forget();remembered=false;
       }
     }catch(e){
       if(!base){api?.disconnect();api=null}
       if(e.status===401){await credentials.forget().catch(()=>{});remembered=false;throw Error("La autorización venció o es inválida. Introducí una nueva clave.")}
       throw e;
     }finally{value=""}
   }
   $("syncConnect").onclick=()=>action(async()=>{
     let value=$("syncToken").value.trim();$("syncToken").value="";
     if(!value&&remembered)value=await credentials.read();
     if(!value)throw Error("Introducí la clave de acceso de GitHub.");
     try{await connect(value,$("syncRemember").checked)}finally{value=""}
   });
   async function autoConnect(){
     if(editor.preview)return;
     // Begin after editor initialization, without opening a dialog or writing
     // to the project. Reconcile still prompts only for genuinely different data.
     await action(async()=>{
       let value;
       try{value=await credentials.read()}catch{remembered=true;throw Error("No se pudo recuperar la autorización local. Introducí la clave o desconectá y olvidá.")}
       if(!value){update("GitHub desconectado");return}
       remembered=true;$("syncRemember").checked=true;
       try{await connect(value,true,true)}finally{value=""}
     });
   }
   $("syncSave").onclick=()=>save();
   $("syncPull").onclick=()=>action(reconcile);
   $("syncDisconnect").onclick=()=>action(async()=>{
     clearTimeout(timer);api?.disconnect();api=null;base=null;remote=null;conflict=false;$("syncVersions").replaceChildren();
     try{await credentials.forget();remembered=false;update("GitHub desconectado · clave olvidada")}
     catch{remembered=true;throw Error("Desconectado, pero no se pudo eliminar la clave local. Probá desconectar de nuevo.")}
   });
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
   $("syncAuto").onchange=()=>{if($("syncAuto").checked)changed();else clearTimeout(timer)};
   update(editor.preview?"Vista de prueba · conexión desactivada":"GitHub desconectado");
   if(!editor.preview)setTimeout(autoConnect,0);
   return {changed,unbacked:()=>!!api&&dirty()};
 }
 return {attach};
})();

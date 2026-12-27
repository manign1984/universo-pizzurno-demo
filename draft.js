"use strict";
const Draft=(()=>{
 const types={persona:"Persona",institucion:"Institución",suceso:"Acontecimiento",fuente:"Fuente",vinculo:"Vínculo",texto:"Texto",forma:"Forma",marco:"Marco",medio:"Medios",nota:"Nota",correspondencia:"Correspondencia"};
 const dated=["persona","institucion","suceso","fuente","vinculo","correspondencia"];
 const theme={persona:"#08777a",institucion:"#a76418",suceso:"#65529a",fuente:"#576f87",vinculo:"#49677b",texto:"#173541",forma:"#4b8e92",marco:"#567289",medio:"#506577",nota:"#92651e",correspondencia:"#f6bd55",paper:"#ffffff"};
 const limits=Object.freeze({maxZoom:4096,minScale:.01,maxScale:200,minTextSize:1,maxTextSize:10000,minY:-1000000,maxY:1000540,maxW:48000,maxH:36000});
 const paper=Object.freeze({width:297/25.4*96,height:210/25.4*96});
 const textFonts=Object.freeze({Proyecto:"",Arial:"Arial,sans-serif",Georgia:"Georgia,serif","Times New Roman":"Times New Roman,serif",Verdana:"Verdana,sans-serif","Trebuchet MS":"Trebuchet MS,sans-serif","Courier New":"Courier New,monospace",Monoespaciada:"monospace"});
 const uid=()=>crypto.randomUUID();
 const blank=()=>({items:[],colors:{...theme},font:"Sistema"});
 const fail=message=>{throw new Error(message)};
 function date(value){
   if(!value)return null;
   const match=/^(\d{4})(?:-(\d\d)(?:-(\d\d))?)?$/.exec(value);
   if(!match)fail("Usá AAAA, AAAA-MM o AAAA-MM-DD.");
   const [,yy,mm,dd]=match,y=+yy,m=+mm,day=+dd;
   if(y<1||mm&&(m<1||m>12)||dd&&(day<1||day>new Date(Date.UTC(y,m,0)).getUTCDate()))fail("La fecha no existe. Revisá el día y el mes.");
   const lo=mm?y+(m-1)/12:y;
   const x=dd?PizzurnoBiography.coordinate(y,m,day):lo+(mm?1/24:.5);
   return {x,lo:dd?x:lo,hi:dd?x:lo+(mm?1/12:1)-1e-9};
 }
 const at=r=>date(r.start)?.x??date(r.end)?.x??(r.type==="correspondencia"?r.x:undefined);
 const onAxis=x=>x>=1865&&x<1943;
 const kind=r=>dated.includes(r.type);
 // A new element has practical screen dimensions at its creation zoom.
 // Older drafts had no scale field; retain their original overview dimensions.
 const scaleOf=(r,z=1)=>(r.scale??100)*z/100;
 const fitScale=z=>Math.max(limits.minScale,Math.min(limits.maxScale,Number((100/Math.max(100/limits.maxScale,Math.min(limits.maxZoom,z))).toFixed(6))));
 // Shape creation uses screen-space dimensions, compensating for the
 // permitted object scale being capped at 200% in wide timeline views.
 function shapeCreationMetrics(shape,zoom=1){
   const z=Math.max(1e-8,Math.min(limits.maxZoom,Number.isFinite(zoom)&&zoom>0?zoom:1));
   const scale=fitScale(z),s=scaleOf({scale},z);
   const linear=["Línea","Flecha","Flecha doble","Línea punteada"].includes(shape);
   const regular=["Triángulo","Rombo","Pentágono","Hexágono","Octógono","Estrella","Estrella de 8 puntas"].includes(shape);
   const verticalBracket=["Corchete izquierdo","Corchete derecho"].includes(shape),horizontalBracket=["Corchete superior","Corchete inferior"].includes(shape);
   const targetW=verticalBracket?48:regular?150:180,targetH=verticalBracket?180:linear||horizontalBracket?48:regular?150:120;
   const unit=Math.min(1/s,limits.maxW/targetW,limits.maxH/targetH);
   return {scale,w:Math.max(45,Math.round(targetW*unit)),h:Math.max(24,Math.round(targetH*unit)),shapeUnit:unit};
 }
 // Render at a sufficiently large reference font, then geometrically scale
 // the glyphs. A browser's minimum CSS font size must not change world units.
 const textRenderMetrics=r=>{
   const reference=Math.max(64,r.size),factor=r.size/reference;
   return {reference,factor,widthPercent:100/factor,letterSpacing:(r.letterSpacing??0)/factor};
 };
 const assetOK=x=>typeof x==="string"&&/^data:(image\/(png|jpeg|webp)|application\/pdf);base64,[a-zA-Z0-9+/]+=*$/.test(x);
 const color=x=>/^#[0-9A-Fa-f]{6}$/.test(x);
 function validate(doc,files){
   if(!doc||!Array.isArray(doc.items)||!doc.colors||!["Sistema","Serif","Monoespaciada"].includes(doc.font))fail("Formato de proyecto inválido.");
   for(const key of Object.keys(theme))if(key==="correspondencia"&&!doc.colors[key])doc.colors[key]=theme[key];else if(!color(doc.colors[key]))fail("Paleta inválida.");
   const ids=new Map();
   for(const r of doc.items){
     if(!r||typeof r.id!=="string"||!/^[a-f0-9-]{36}$/.test(r.id)||ids.has(r.id)||!Object.hasOwn(types,r.type)||typeof r.title!=="string"||!r.title.trim())fail("Cada elemento debe tener un título y un identificador único.");
     for(const [k,v] of Object.entries(r))if(!["string","boolean","number"].includes(typeof v))fail("Campo inválido en la copia.");
     for(const k of ["title","start","end","url","body","notes","reference","source","media","file","from","to","shape","align","relation","page","certainty","caption","meta"])if(k in r&&typeof r[k]!=="string")fail("Revisá el campo "+k);
     if(r.url&&!/^https?:\/\/[^\s]+$/i.test(r.url))fail("El enlace debe comenzar con https:// o http://");
     if(r.color&&!color(r.color))fail("Color inválido.");
     for(const [key,min,max] of [["x",1865,1943],["y",limits.minY,limits.maxY],["w",45,limits.maxW],["h",24,limits.maxH],["size",r.type==="texto"?limits.minTextSize:10,r.type==="texto"?limits.maxTextSize:50],["opacity",10,100],["stroke",1,8],["crop",100,400],["cropX",0,100],["cropY",0,100]])if(!Number.isFinite(r[key])||r[key]<min||r[key]>max)fail("Valor fuera de rango en "+key);
     if(r.type==="texto"){
       if("textFont" in r&&!Object.hasOwn(textFonts,r.textFont))fail("Tipografía inválida.");
       for(const [key,min,max] of [["lineSpacing",1,2.5],["letterSpacing",-2,12]])if(key in r&&(!Number.isFinite(r[key])||r[key]<min||r[key]>max))fail("Espaciado fuera de rango.");
       for(const key of ["underline","strike","uppercase"])if(key in r&&typeof r[key]!=="boolean")fail("Formato de texto inválido.");
     }
     if("shapeUnit" in r&&(!Number.isFinite(r.shapeUnit)||r.shapeUnit<=0||r.shapeUnit>1000))fail("Escala de trazo de la forma inválida.");
     if("scale" in r&&(!Number.isFinite(r.scale)||r.scale<limits.minScale||r.scale>limits.maxScale))fail("Escala del objeto fuera de rango (0,01–200 %).");
     const a=date(r.start),b=date(r.end);if(a&&b&&a.lo>b.hi)fail("El final es anterior al inicio.");
     if(r.file&&(!/^[a-f0-9-]{36}$/.test(r.file)||!assetOK(files[r.file])))fail("Falta un archivo o su formato no es compatible.");
     if(r.attachments){const list=JSON.parse(r.attachments);if(!Array.isArray(list)||list.some(a=>!a||typeof a.name!=="string"||!assetOK(files[a.id])))fail("Adjunto inválido.");}
     ids.set(r.id,r);
   }
   for(const r of doc.items){
     if(r.source&&(r.source===r.id||ids.get(r.source)?.type!=="fuente"))fail("Revisá la fuente vinculada.");
     if(r.media&&ids.get(r.media)?.type!=="medio")fail("Revisá el recurso multimedia.");
     if(r.type==="vinculo"){
       if(!r.from||!r.to||r.from===r.to)fail("Elegí dos extremos distintos para el vínculo.");
       for(const id of [r.from,r.to])if(id!=="ego"&&(!ids.has(id)||ids.get(id).type==="vinculo"))fail("El vínculo requiere dos elementos existentes.");
     }
   }
   return doc;
 }
 function create(type,x,y,zoom=1){
   const width={forma:128,marco:360,medio:200,texto:235,nota:192};
   const height={forma:84,marco:205,medio:135,texto:62,nota:105};
   return {id:uid(),type,title:"",scale:fitScale(zoom),x:Math.max(1865,Math.min(1942.99,x)),y:Math.max(limits.minY,Math.min(limits.maxY,y)),w:width[type]||184,h:height[type]||89,size:type==="texto"?22:14,opacity:100,stroke:2,crop:100,cropX:50,cropY:50,shape:"Rectángulo",align:"Izquierda",from:"ego",to:"",start:"",end:"",certainty:"Por revisar",source:"",media:"",file:"",locked:false};
 }
 function bundle(doc,files){
   const selected={};
   for(const r of doc.items){if(r.file)selected[r.file]=files[r.file];for(const a of JSON.parse(r.attachments||"[]"))selected[a.id]=files[a.id];}
   return {format:"universo-pizzurno/1",doc,files:selected};
 }
 function read(raw){
   const data=JSON.parse(raw);
   if(data?.format!=="universo-pizzurno/1"||!data.files||typeof data.files!=="object")fail("La copia no es de Universo Pizzurno.");
   return bundle(validate(data.doc,data.files),data.files);
 }
 return {types,theme,blank,create,validate,read,bundle,uid,kind,date,at,onAxis,scaleOf,fitScale,shapeCreationMetrics,limits,paper,textFonts,textRenderMetrics};
})();
if(typeof module!=="undefined")module.exports=Draft;

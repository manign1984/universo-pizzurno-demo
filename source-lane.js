"use strict";
// Layout is calculated in screen pixels. No changes to dates or saved coordinates.
const SourceLane=(()=>{
 const months=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
 function date(value,brief=false){
   if(!value)return "";
   const [year,m,d]=value.split("-");
   if(!m)return year;
   const month=months[+m-1];
   if(!month)return value;
   if(brief)return (d?Number(d)+" ":"")+month.slice(0,3)+" "+year;
   return (d?Number(d)+" de ":"")+month+" de "+year;
 }
 function period(r,brief=false){
   if(!r.start&&!r.end)return "Sin fecha";
   if(!r.start)return "Hasta "+date(r.end,brief);
   if(!r.end||r.start===r.end)return date(r.start,brief);
   return date(r.start,brief)+" – "+date(r.end,brief);
 }
 const year=r=>(r.start||r.end||"").slice(0,4);
 function span(records){
   const first=year(records[0]),last=year(records.at(-1));
   return first===last?first:first+"–"+last;
 }
 const gapFor=width=>width<620?68:86;
 function compactPeriod(records,space){
   if(records.length>1)return span(records);
   const r=records[0],short=period(r,true);
   if(short.length*6.6+8<=space)return short;
   return r.start&&r.end&&year(r)!==r.end.slice(0,4)?year(r)+"–"+r.end.slice(0,4):year(r);
 }
 // Preserve the exact coordinate of the chosen event even when several
 // neighbours still coincide at reading scale. Never split coincident dates.
 function groups(row,width,selected){
   const sorted=row.slice().sort((a,b)=>a.p.x-b.p.x||a.r.id.localeCompare(b.r.id));
   const gap=gapFor(width);
   const active=selected&&sorted.find(n=>n.r.id===selected);
   function collect(nodes,sign=1){
     const bins=[];
     for(const n of nodes){
       const last=bins.at(-1);
       if(last&&(n.p.x-last.x)*sign<gap)last.members.push(n);
       else bins.push({x:n.p.x,members:[n]});
     }
     return bins;
   }
   if(!active)return collect(sorted);
   const x=active.p.x,left=[],right=[],middle=[];
   for(const n of sorted){
     if(n.p.x<=x-gap)left.push(n);
     else if(n.p.x>=x+gap)right.push(n);
     else middle.push(n);
   }
   const before=collect(left.reverse(),-1).reverse();
   for(const bin of before)bin.members.reverse();
   return [...before,{x,members:middle},...collect(right)];
 }
 // Fit the actual dates of a group. Coincident events instead zoom to a
 // single reading scale. The bottom of the summary points to the chosen pin.
 function destination(engine,points,readerHeight,currentZoom,baseline=points[0].y){
   const {w,h,sx}=engine.metrics(1);
   const first=points[0],last=points.at(-1);
   const distance=Math.abs(last.x-first.x);
   const reading=Math.min(1.32,Math.max(.70,w/(sx*.94)));
   const z=engine.clampZoom(distance>1e-8
     ?Math.max(currentZoom*1.08,Math.min(w*.72/(distance*sx),Math.max(reading,currentZoom*1.6)))
     :Math.max(reading,currentZoom));
   const y=Math.min(h-44,Math.max(h*.61,(h+readerHeight)/2-4,readerHeight+43))-rowOffset(engine.metrics(z),baseline);
   return engine.anchoredPose({x:(first.x+last.x)/2,y:first.y},z,{x:w/2,y});
 }
 // The world contains large historical labels above the source. Reserve a
 // little space under them at overview zoom, returning to normal upon zoom-in.
 function rowOffset(d,baseline){
   if(!Number.isFinite(baseline)||baseline<=270)return 0;
   return Math.max(0,Math.min(d.w<1120?127:110,d.h*.35)-(baseline-270)*d.sy);
 }
 function caption(title){
   const parts=title.split(/\s+·\s+/);
   return {name:parts[0],work:parts.slice(1).join(" · ")};
 }
 return {period,span,compactPeriod,groups,gapFor,destination,rowOffset,caption};
})();
if(typeof module!=="undefined")module.exports=SourceLane;

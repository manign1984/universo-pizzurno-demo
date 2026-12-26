"use strict";
/* Calendar positions use the existing dataset's month/day projection.
   Public biographical endpoints: Biblioteca Nacional de Maestros,
   https://bnm.educacion.gob.ar/homenaje-a-pablo-pizzurno/ */
const PizzurnoBiography=(()=>{
  const coordinate=(year,month,day)=>year+(month-1+(day-1)/new Date(Date.UTC(year,month,0)).getUTCDate())/12;
  const birth=coordinate(1865,7,11),death=coordinate(1940,3,20);
  const birthday=age=>coordinate(1865+age,7,11);
  const ageAt=x=>{
    if(x<birth||x>death)return null;
    let age=Math.floor(x)-1865;
    if(x<birthday(age))age--;
    return age;
  };
  const ticks=(left,right,pixelsPerYear)=>{
    const step=[1,2,5,10,20,50].find(n=>n*pixelsPerYear>=46)??50;
    const out=[];
    for(let age=0;age<=74;age++){
      const x=birthday(age);
      if(x>=left&&x<=right&&x<=death)out.push({x,age,label:age%step===0,kind:age===0?"birth":"birthday"});
    }
    if(death>=left&&death<=right)out.push({x:death,age:ageAt(death),label:true,kind:"death"});
    return out;
  };
  return Object.freeze({coordinate,birth,death,birthday,ageAt,ticks,source:"https://bnm.educacion.gob.ar/homenaje-a-pablo-pizzurno/"});
})();
if(typeof module!=="undefined"&&module.exports)module.exports=PizzurnoBiography;
if(typeof window!=="undefined")window.PizzurnoBiography=PizzurnoBiography;

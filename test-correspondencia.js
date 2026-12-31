"use strict";
const assert=require("node:assert/strict");
global.window=global;
global.PizzurnoBiography=require("./biography");
const D=require("./draft");
require("./correspondencia");
// La edición pública puede ejecutarse sin un catálogo reservado.
const frame={...D.create("marco",1900,400),archiveCollection:"QA"};
const letter={...D.create("correspondencia",1900,400),archiveCollection:"QA",archiveRecord:"I-001",body:"Prueba de transcripción"};
const doc={...D.blank(),items:[frame,letter]};
assert.equal(CDH.integrate(doc),doc);
assert.deepEqual(CDH.prepareItems(doc.items),doc.items);
assert.equal(CDH.own(letter),false);
assert.equal(CDH.source(letter),null);
assert.equal(CDH.searchTest("prueba")(letter,letter.body.toLowerCase()),true);
assert.equal(CDH.transcriptText(letter),"Prueba de transcripción");
assert.deepEqual(CDH.archiveGroups([{r:letter,p:{x:10}},{r:{id:"b"},p:{x:20}}]).map(g=>g.length),[2]);
console.log("Correspondencia sin catálogo publicado: importación no destructiva, consulta y agrupación.");

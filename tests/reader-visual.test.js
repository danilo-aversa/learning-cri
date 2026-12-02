import test from "node:test";import assert from "node:assert/strict";import {parsePilot} from "../src/reader.js";import {visualSamples,readerGalleryGroups,gallerySampleId} from "../src/reader-visual-demo.js";import {blockTypes} from "../src/studio-core.js";import {visualTypes,calculateFormula} from "../src/reader-visual-schema.js";
const bi={it:"Test",en:"Test"};const parse=blocks=>parsePilot({schemaVersion:2,lessonId:"lesson",steps:[{id:"t",type:"theory",title:bi,blocks},{id:"f",type:"final",title:bi,questions:["q"]}]},[],[{id:"q"}],[{id:"lesson"}]);
test("gallery covers all twenty-four active Reader block types and both list variants",()=>{const samples=visualSamples(),blocks=parse(samples).steps[0].blocks;assert.equal(blocks.length,28);assert.deepEqual(new Set(blocks.map(b=>b.type)),new Set(blockTypes));assert.deepEqual(blocks.filter(b=>b.type==="list").map(b=>b.ordered).sort(),[false,true]);assert.equal(blocks.filter(b=>visualTypes.has(b.type)).length,15)});
test("gallery categories are bilingual and contain every specimen exactly once",()=>{const groups=readerGalleryGroups(),samples=visualSamples();assert.equal(groups.length,5);assert.equal(new Set(groups.map(g=>g.id)).size,groups.length);for(const g of groups){assert.ok(g.title.it&&g.title.en&&g.description.it&&g.description.en);assert.ok(g.samples.length)}const ids=groups.flatMap(g=>g.samples.map(gallerySampleId));assert.equal(ids.length,28);assert.equal(new Set(ids).size,ids.length);assert.deepEqual(new Set(ids),new Set(samples.map(gallerySampleId)))});
test("reject overlapping plans, invalid flow edges, and formula injection",()=>{const samples=visualSamples(),plan=structuredClone(samples.find(b=>b.type==="site-plan"));plan.zones[1].col=1;assert.throws(()=>parse([plan]));const flow={type:"flowchart",title:bi,start:"start",nodes:[{id:"start",title:bi,text:bi,next:[{label:bi,to:"end"}]},{id:"end",title:bi,text:bi,next:[]}]};assert.equal(parse([flow]).steps[0].blocks[0].type,"flowchart");flow.nodes[0].next[0].to="unknown";assert.throws(()=>parse([flow]));const formula=structuredClone(samples.find(b=>b.type==="formula"));formula.operation="eval";assert.throws(()=>parse([formula]))});
test("formula arithmetic is fixed and handles invalid inputs",()=>{assert.equal(calculateFormula("multiply",[3,5]),15);assert.equal(calculateFormula("sum",[3,5]),8);assert.equal(calculateFormula("divide",[8,2]),4);assert.equal(calculateFormula("divide",[8,0]),null);assert.equal(calculateFormula("multiply",[NaN,2]),null)});
test("reject non-raster images, duplicate matching IDs and incomplete translations",()=>{const gallery=structuredClone(visualSamples().find(b=>b.type==="gallery"));gallery.items[0].src="data:image/svg+xml;base64,AAAA";assert.throws(()=>parse([gallery]));const matching=structuredClone(visualSamples().find(b=>b.type==="matching"));matching.pairs[1].id=matching.pairs[0].id;assert.throws(()=>parse([matching]));const chart=structuredClone(visualSamples().find(b=>b.type==="bar-chart"));delete chart.title.en;assert.throws(()=>parse([chart]))});

test("timeline preserves registered custom icons and supports older icon-less items",()=>{
 const timeline=structuredClone(visualSamples().find(b=>b.type==="timeline"));
 assert.deepEqual(parse([timeline]).steps[0].blocks[0].items.map(x=>x.icon),["notebook-pen","workflow","clipboard-check"]);
 delete timeline.items[0].icon;
 assert.equal(parse([timeline]).steps[0].blocks[0].items[0].icon,undefined);
 for(const invalid of ["unknown-icon","__proto__","<svg>",42,null]){timeline.items[0].icon=invalid;assert.throws(()=>parse([timeline]))}
});

test("comparison preserves optional registered icons and old icon-less concepts",()=>{
 const sample=structuredClone(visualSamples().find(b=>b.type==="comparison"));
 assert.deepEqual(parse([sample]).steps[0].blocks[0].items.map(x=>x.icon),["target","workflow"]);
 delete sample.items[0].icon;
 assert.equal(parse([sample]).steps[0].blocks[0].items[0].icon,undefined);
 sample.items[0].icon="unregistered";assert.throws(()=>parse([sample]));
});

test("formula extensions stay bounded and arithmetic-only",()=>{assert.equal(calculateFormula("subtract",[8,3]),5);assert.equal(calculateFormula("percent",[200,15]),30);assert.equal(calculateFormula("percent",[1,2,3]),null);const b=structuredClone(visualSamples().find(b=>b.type==="formula"));b.operation="subtract";b.variables=b.variables.slice(0,2);assert.equal(parse([b]).steps[0].blocks[0].operation,"subtract")});
test("chart modes and hotspot positions survive validation",()=>{const samples=visualSamples();for(const mode of ["line","pie"]){const b=structuredClone(samples.find(x=>x.type==="bar-chart"&&x.mode===mode));assert.equal(parse([b]).steps[0].blocks[0].mode,mode)}const im=structuredClone(samples.find(x=>x.hotspots?.length));assert.deepEqual(parse([im]).steps[0].blocks[0].hotspots,im.hotspots);im.hotspots[0].x=1.1;assert.throws(()=>parse([im]));});

test("custom formula retains symbols, expression and fractions and rejects executable syntax",()=>{
 const b=structuredClone(visualSamples().find(b=>b.type==="formula"));
 assert.equal(b.operation,"expression");assert.equal(b.expression,"(P*V*E)/C");
 const symbols=b.variables.map(v=>v.symbol);
 assert.equal(calculateFormula(b.operation,[3,2,4,2],b.expression,symbols),12);
 assert.equal(calculateFormula(b.operation,[3,2,4,0],b.expression,symbols),null);
 assert.deepEqual(parse([b]).steps[0].blocks[0],b);
 for(const expression of ["P;alert(1)","P.constructor","P+unknown","(P*V","P+V+E","P+V+E+C()"]){assert.throws(()=>parse([{...b,expression}]))}
});
test("gallery supports ten images, rejects eleven",()=>{
 const b=structuredClone(visualSamples().find(b=>b.type==="gallery"));
 b.items=Array.from({length:10},()=>structuredClone(b.items[0]));
 assert.equal(parse([b]).steps[0].blocks[0].items.length,10);
 b.items.push(b.items[0]);assert.throws(()=>parse([b]));
});

test("classification is absent from the authoring catalog, but saved groups remain valid",()=>{
 const groups=readerGalleryGroups();
 assert.ok(groups.find(g=>g.id==="content").samples.some(b=>b.type==="checklist"));
 assert.ok(groups.find(g=>g.id==="learning").samples.some(b=>b.type==="flashcards"));
 assert.deepEqual(groups.find(g=>g.id==="practice").samples.map(b=>b.type),["matching","ordering","completion"]);
 const legacy={type:"classification",title:bi,feedback:bi,groups:[{id:"g1",title:bi,items:[{id:"a",text:bi},{id:"b",text:bi}]},{id:"g2",title:bi,items:[{id:"c",text:bi}]}]};
 assert.deepEqual(parse([legacy]).steps[0].blocks[0],legacy);
 const match=structuredClone(visualSamples().find(b=>b.type==="matching"));match.pairs[1].answer=match.pairs[0].answer;
 assert.deepEqual(parse([match]).steps[0].blocks[0].pairs,match.pairs);
});

import {lineChartScale,chartGeometry,chartAxisLabels} from '../src/reader-chart.js';
test('line charts use readable ticks, cover zero and preserve point mapping',()=>{
 assert.deepEqual(lineChartScale([8,15,12]),{max:15,ticks:[0,5,10,15]});
 assert.deepEqual(lineChartScale([0,0]),{max:1,ticks:[0,1]});
 const small=lineChartScale([.1,.2,.3]);assert.ok(small.max>=.3&&small.ticks.length<=6);
 assert.equal(chartGeometry([8,15,12],'line')[1].y,30);
});

test('fractional bars are normalized to their actual maximum',()=>{
 assert.deepEqual(chartGeometry([.1,.2,.4],'bar'),[25,50,100]);assert.deepEqual(chartGeometry([0,0],'bar'),[0,0]);
});
test('direct line labels are used only when they fit the horizontal axis',()=>{
 assert.deepEqual(chartAxisLabels(['Day 1','Day 2','Day 3']),['Day 1','Day 2','Day 3']);assert.equal(chartAxisLabels(Array(16).fill('Long date')),null);assert.equal(chartAxisLabels(['','B']),null);
});

import {hierarchyProfile,formatFormulaValue} from "../src/reader-visual.js";
test("hierarchy profile counts leaves and depth without changing the tree",()=>{const root={children:[{children:[{},{}]},{},{}]};assert.deepEqual(hierarchyProfile(root),{leaves:4,depth:2});});
test("nonzero tiny formula results are not rendered as zero",()=>{assert.match(formatFormulaValue(.0000001,"en"),/E-7/);assert.match(formatFormulaValue(1e10,"it"),/E10/);assert.equal(formatFormulaValue(0,"en"),"0");});

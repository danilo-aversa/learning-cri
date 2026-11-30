import test from "node:test";import assert from "node:assert/strict";
import {demo} from "../src/demo.js";
import {createBlock,createDraft,parseDraft,diagnose,compileDraft,blockTypes} from "../src/studio-core.js";
import {componentTypes,dedicatedVisualTypes} from "../src/component-registry.js";
import {visualSamples} from "../src/reader-visual-demo.js";
test("registry covers every Reader specimen and Studio factory",()=>{
 assert.equal(componentTypes.length,24);assert.equal(new Set(componentTypes).size,24);
 assert.deepEqual(new Set(blockTypes),new Set(visualSamples().map(b=>b.type)));
 for(const type of componentTypes)assert.equal(createBlock(type).type,type);
});
test("each new visual editor starts with a recoverable incomplete draft",()=>{
 for(const type of dedicatedVisualTypes){
  const d=createDraft(demo,demo.lessons[0]);const b=createBlock(type);d.steps[0].blocks.push(b);
  const restored=parseDraft(JSON.stringify(d),demo);assert.deepEqual(restored.steps[0].blocks.at(-1),b,type);
  assert.ok(diagnose(demo,d).some(x=>x.severity==="error"&&x.code==="invalidBlock"),type);
 }
});
test("completed gallery visual samples compile without changing their type",()=>{
 const d=createDraft(demo,demo.lessons[0]);d.steps.at(-1).questions=["q2","q3","q4"];
 const blocks=visualSamples().filter(x=>dedicatedVisualTypes.includes(x.type)).map(x=>({...createBlock(x.type),...x}));
 for(const b of blocks){if(b.type==="gallery")b.items.forEach(x=>x.source="system");if(b.type==="reference")b.source="system"}
 d.steps[0].blocks.push(...blocks);const p=compileDraft(demo,d);
 assert.deepEqual(p.readerLessons.l1.steps[0].blocks.slice(-blocks.length).map(x=>x.type),blocks.map(x=>x.type));
});

test("retired flowcharts remain recoverable in saved drafts but are absent from authoring catalog",()=>{
 assert.ok(!componentTypes.includes("flowchart"));assert.ok(!visualSamples().some(b=>b.type==="flowchart"));
 const d=createDraft(demo,demo.lessons[0]),b=createBlock("flowchart");
 d.steps[0].blocks.push(b);assert.deepEqual(parseDraft(JSON.stringify(d),demo).steps[0].blocks.at(-1),b);
});

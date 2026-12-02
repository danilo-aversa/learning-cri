import {diagramSample} from "../src/diagram-model.js";
import test from 'node:test';import assert from 'node:assert/strict';
import {demo} from '../src/demo.js';import {createDraft,createStep,createBlock,diagnose,compileDraft,compilePreview,pilotFor,historyFor,linkSegment,duplicateStep,bi,parseDraft,visualPreviewBlock} from '../src/studio-core.js';
import {parseCoursePackage} from '../src/course-package.js';
test('migration preserves authored content, flags missing final without inventing question',()=>{const d=createDraft(demo,demo.lessons[0]);assert.ok(d.steps.some(s=>s.question==='q1'));assert.equal(d.steps.at(-1).questions.length,0);assert.ok(diagnose(demo,d).some(x=>x.code==='questionMissing'));assert.equal(demo.lessons[0].blocks.length,3)});
test('compile valid draft non-destructively, with canonical references and multiple lessons',()=>{const d=createDraft(demo,demo.lessons[0]);d.steps.at(-1).questions=['q2','q3','q4'];const p=compileDraft(demo,d);assert.equal(p.version,2);assert.equal(p.lessons[0].version,2);assert.equal(demo.version,1);assert.deepEqual(pilotFor(p,'l1').steps.at(-1).questions,['q2','q3','q4']);assert.ok(pilotFor(parseCoursePackage(JSON.stringify(p)),'l1'));const d2=createDraft(p,p.lessons[1]);d2.steps.at(-1).questions=['q4','q5','q6'];const p2=compileDraft(p,d2);assert.ok(pilotFor(p2,'l1'));assert.ok(pilotFor(p2,'l2'));});
test('duplicate questions rejected and undo/redo independent snapshots',()=>{const d=createDraft(demo,demo.lessons[0]);d.steps.at(-1).questions=['q1'];assert.ok(diagnose(demo,d).some(x=>x.code==='questionDuplicate'));const h=historyFor();h.push(d);d.title.it='modified';const original=h.undo(d);assert.notEqual(original.title.it,d.title.it);assert.equal(h.redo(original).title.it,'modified')});
test('term linking preserves surrounding text, duplicates use unique ids',()=>{assert.deepEqual(linkSegment({text:'a term b'},2,6,'system'),[{text:'a '},{ref:'system',label:'term'},{text:' b'}]);const s=createStep(),dup=duplicateStep(s);assert.notEqual(dup.id,s.id);assert.notEqual(dup.blocks[0].id,s.blocks[0].id)});
test('formatting and image references survive round trip',()=>{const d=createDraft(demo,demo.lessons[0]);d.steps.at(-1).questions=['q2','q3','q4'];d.steps[0].blocks[0].content.it=[{text:'test',bold:true,italic:true,href:'https://example.com'}];d.steps[0].blocks.push({...createBlock('image'),src:'data:image/png;base64,YQ==',alt:bi('test','test'),caption:bi('test','test'),source:'system'});const p=compileDraft(demo,d);assert.equal(p.readerLessons.l1.steps[0].blocks[0].content.it[0].bold,true);assert.equal(p.readerLessons.l1.steps[0].blocks.at(-1).type,'image')});

test('incomplete backups round-trip and reject another course/version',()=>{const d=createDraft(demo,null,'guided');const restored=parseDraft(JSON.stringify(d),demo);assert.equal(restored.id,d.id);assert.equal(restored.wizard,0);assert.ok(diagnose(demo,restored).some(x=>x.severity==='error'));assert.throws(()=>parseDraft(JSON.stringify(d),{...demo,id:'different'}));assert.throws(()=>parseDraft(JSON.stringify(d),{...demo,version:2}))});
test('heading, list and table render data survives package compile',()=>{const d=createDraft(demo,demo.lessons[0]);d.steps.at(-1).questions=['q2','q3','q4'];d.steps[0].blocks.push({...createBlock('heading'),content:{it:[{text:'Titolo'}],en:[{text:'Heading'}]}},{...createBlock('list'),ordered:true,items:[bi('Uno','One')]},{...createBlock('table'),columns:[bi('A','A'),bi('B','B')],rows:[[bi('Uno','One'),bi('Due','Two')]]});const p=compileDraft(demo,d);assert.deepEqual(p.readerLessons.l1.steps[0].blocks.slice(-3).map(b=>b.type),['heading','list','table']);assert.equal(p.readerLessons.l1.steps[0].blocks.at(-2).ordered,true)});

test('rejects resource collisions, lesson impersonation and stale version',()=>{const d=createDraft(demo,demo.lessons[0]);d.steps.at(-1).questions=['q2','q3','q4'];d.concepts.push({...demo.concepts[0]});assert.ok(diagnose(demo,d).some(x=>x.code==='resourceConflict'));assert.throws(()=>compileDraft(demo,d));assert.throws(()=>parseDraft(JSON.stringify(d),demo));d.concepts=[];d.lessonId=null;assert.throws(()=>compileDraft(demo,d));assert.throws(()=>parseDraft(JSON.stringify(d),demo))});
test('rejects duplicate options and unset correct answer',()=>{const d=createDraft(demo,demo.lessons[0]);d.steps.at(-1).questions=['q2','q3','q4'];d.questions.push({id:'new-q',prompt:bi('Q','Q'),options:[bi('A','A'),bi('a','a')],correct:-1,concept:'system',explanation:bi('E','E'),moduleId:'demo-module'});const errors=diagnose(demo,d);assert.ok(errors.some(x=>x.code==='duplicateOption'));assert.ok(errors.some(x=>x.code==='solution'));assert.equal(parseDraft(JSON.stringify(d),demo).questions[0].correct,-1)});
test('rejects unsafe IDs and duplicate step/block identifiers',()=>{const d=createDraft(demo,demo.lessons[0]);d.steps.at(-1).questions=['q2','q3','q4'];d.steps[0].blocks[0].id=d.steps[0].id;assert.ok(diagnose(demo,d).some(x=>x.code==='invalidBlock'));assert.throws(()=>parseDraft(JSON.stringify(d),demo));d.steps[0].blocks[0].id='constructor';assert.throws(()=>parseDraft(JSON.stringify(d),demo))});
test('content branch array imports into editor and edits one lesson without losing other overlays',()=>{const d=createDraft(demo,demo.lessons[0]);d.steps.at(-1).questions=['q2','q3','q4'];const first=compileDraft(demo,d);const d2=createDraft(first,first.lessons[1]);d2.steps.at(-1).questions=['q4','q5','q6'];const both=compileDraft(first,d2);const array={...both,readerPilots:Object.values(both.readerLessons)};delete array.readerLessons;const parsed=parseCoursePackage(JSON.stringify(array));const draft=createDraft(parsed,parsed.lessons[0]);assert.deepEqual(draft.steps.map(s=>s.id),parsed.readerLessons.l1.steps.map(s=>s.id));draft.title.en='Revised lesson';const edited=compileDraft(parsed,draft);assert.deepEqual(edited.readerLessons.l2,parsed.readerLessons.l2);assert.equal(edited.lessons[0].title.en,'Revised lesson');assert.equal(edited.questions.length,parsed.questions.length)});

import {visualSamples} from '../src/reader-visual-demo.js';
test('visual components survive draft backup and compilation without authoring controls',()=>{const d=createDraft(demo,demo.lessons[0]);d.steps.at(-1).questions=['q2','q3','q4'];const sample=visualSamples().find(b=>b.type==='timeline');d.steps[0].blocks.push({...sample,id:'timeline-example'});const restored=parseDraft(JSON.stringify(d),demo);assert.deepEqual(restored.steps[0].blocks.at(-1),d.steps[0].blocks.at(-1));const p=compileDraft(demo,restored);assert.deepEqual(p.readerLessons.l1.steps[0].blocks.at(-1),d.steps[0].blocks.at(-1));});

import {renderComparison} from '../src/reader-comparison.js';
test('comparison preview and export support 2–6 entries, preserving icons and order',()=>{
 const h=(tag,attrs,...children)=>({tag,attrs,children:children.flat(Infinity).filter(x=>x!=null)});
 for(let n=2;n<=6;n++){
  const d=createDraft(demo,demo.lessons[0]);d.steps.at(-1).questions=['q2','q3','q4'];
  const b=createBlock('comparison');b.items=Array.from({length:n},(_,i)=>({title:bi('Voce '+i,'Item '+i),text:bi('Spiegazione '+i,'Explanation '+i),icon:i%2?'scale':'building-2'}));d.steps[0].blocks.push(b);
  const restored=parseDraft(JSON.stringify(d),demo);const p=compilePreview(demo,restored);assert.equal(p.missingComparisonFields,0);
  const block=p.package.readerLessons[d.id].steps[0].blocks.at(-1);assert.deepEqual(block.items,b.items);
  const rendered=renderComparison(block,{h,icon:n=>n,loc:x=>x.it,title:'Comparison'});const body=rendered.children.at(-1);assert.equal(body.attrs['data-layout'],n===2?'pair':'stack');assert.equal(body.children.filter(x=>x.attrs.class==='comparison-cell').length,n);assert.equal(body.children.filter(x=>x.attrs.class==='comparison-divider').length,n-1);
  assert.deepEqual(compileDraft(demo,restored).readerLessons[d.id].steps[0].blocks.at(-1).items,b.items);
 }
});
test('unfinished third item previews without modifying the draft or weakening export validation',()=>{
 const d=createDraft(demo,demo.lessons[0]);d.steps.at(-1).questions=['q2','q3','q4'];const b=createBlock('comparison');b.items=[{title:bi('A','A'),text:bi('Uno','One')},{title:bi('B','B'),text:bi('Due','Two')},{title:bi('C',''),text:bi('',''),icon:'scale'}];d.steps[0].blocks.push(b);
 const before=JSON.stringify(d),p=compilePreview(demo,d);assert.equal(p.missingComparisonFields,3);const third=p.package.readerLessons[d.id].steps[0].blocks.at(-1).items[2];assert.equal(third.title.en,'C');assert.equal(third.text.it,'[Spiegazione da compilare]');assert.equal(third.text.en,'[Explanation to complete]');assert.equal(third.icon,'scale');assert.equal(JSON.stringify(d),before);assert.throws(()=>compileDraft(demo,d));assert.ok(diagnose(demo,d).some(x=>x.path==='items.2.title.en'));
 b.items[2].icon='not-a-real-icon';assert.throws(()=>compilePreview(demo,d));
});

test("freeform diagram draft and published course round trip",()=>{const d=createDraft(demo,demo.lessons[0]);d.steps.at(-1).questions=['q2','q3','q4'];const b={...createBlock('diagram'),...diagramSample()};d.steps[0].blocks.push(b);assert.deepEqual(parseDraft(JSON.stringify(d),demo).steps[0].blocks.at(-1),b);assert.equal(diagnose(demo,d).filter(x=>x.severity==='error').length,0);const p=compileDraft(demo,d);assert.deepEqual(pilotFor(p,'l1').steps[0].blocks.at(-1),b)});

test('structured canvas preview is current-language only, read-only and validates sources',()=>{
 const block=createBlock('timeline');
 assert.equal(visualPreviewBlock(block,'en'),null);
 block.title.en='Timeline';block.items[0].date.en='Day 1';block.items[0].title.en='Prepare';block.items[0].text.en='First line\nSecond line';
 const before=JSON.stringify(block),value=visualPreviewBlock(block,'en');
 assert.equal(value.items[0].text.en,'First line\nSecond line');
 assert.equal(JSON.stringify(block),before);assert.notEqual(value,block);
 assert.equal(visualPreviewBlock(block,'it'),null);
 const ref={...createBlock('reference'),title:bi('Fonte','Source'),text:bi('Testo','Text'),source:'synthetic'};
 assert.equal(visualPreviewBlock(ref,'en',{}),null);
 assert.equal(visualPreviewBlock(ref,'en',{synthetic:{}}).source,'synthetic');
 assert.equal(visualPreviewBlock(ref,'fr',{synthetic:{}}),null);
});

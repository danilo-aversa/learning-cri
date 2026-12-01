import test from 'node:test';
import assert from 'node:assert/strict';
import {planLiveFrames} from '../src/live-cloud-slides.js';
import {visibilityFields,questionVisibilityFields} from '../src/classroom-visibility.js';
const lesson={title:'Lesson',blocks:[]};
const rich=t=>({type:'rich',content:{it:[{text:t}],en:[{text:t}]}});
const heading=t=>({...rich(t),type:'heading'});
test('explicit headings bound composition and hidden headings remain barriers',()=>{const p={steps:[{id:'s',title:'S',blocks:[heading('A'),rich('one'),rich('two'),{...heading('B'),classroomVisible:false},rich('three'),rich('four'),{...rich('secret'),classroomVisible:false}]},{id:'q',title:'Quiz',questions:['a','b'],classroomHiddenQuestions:['a']}]};const before=JSON.stringify(p);const f=planLiveFrames(lesson,p,id=>({id}),{fits:()=>true});assert.equal(f.length,4);assert.equal(f[0].blocks.length,2);assert.equal(f[1].block.content.it[0].text,'three');assert.equal(f[3].q.id,'b');assert.equal(JSON.stringify(p),before)});
test('graphs and charts remain intact',()=>{const graph={type:'flowchart',nodes:[1,2,3,4],start:1};const f=planLiveFrames(lesson,{steps:[{title:'s',blocks:[graph,{type:'bar-chart',items:Array(16).fill(1)}]}]},()=>null);assert.equal(f.length,2);assert.equal(f[0].block.nodes.length,4);assert.equal(f[1].block.items.length,16)});
test('adaptive rich text split preserves exact characters',()=>{const b=rich('a long paragraph with several words that must remain unchanged');const f=planLiveFrames(lesson,{steps:[{title:'s',blocks:[b]}]},()=>null,{fits:x=>x.block.content.it.map(s=>s.text).join('').length<20});assert.equal(f.map(x=>x.block.content.it.map(s=>s.text).join('')).join(''),b.content.it[0].text)});
test('metadata strict and optional',()=>{const fail=()=>{throw Error('invalid')};assert.deepEqual(visibilityFields({},fail),{});assert.deepEqual(visibilityFields({classroomVisible:false},fail),{classroomVisible:false});assert.throws(()=>visibilityFields({classroomVisible:'false'},fail));assert.deepEqual(questionVisibilityFields({questions:['a','b'],classroomHiddenQuestions:['a']},fail),{classroomHiddenQuestions:['a']});assert.throws(()=>questionVisibilityFields({questions:['a'],classroomHiddenQuestions:['b']},fail))});

test('real authoring pattern: named step alone is sufficient to compose consecutive blocks',()=>{
 const p={steps:[{id:'one',type:'theory',title:'Topic',blocks:[rich('Definition'),{type:'list',items:['A','B']},{type:'reference',title:'Source',text:'Manual page 1'}]},{id:'two',type:'theory',title:'Other',blocks:[rich('Different topic')]}]};
 const f=planLiveFrames(lesson,p,()=>null,{fits:()=>true});
 assert.equal(f.length,2);assert.equal(f[0].blocks.length,3);assert.equal(f[0].layout,'stacked-source');assert.deepEqual(f[0].sourceIndexes,[0,1,2]);assert.equal(f[1].stepId,'two');
});
test('text and image layout preserves authored order and avoids hotspot association',()=>{
 const image={type:'image',src:'data:image/png;base64,abc'},p={steps:[{id:'s',title:'Topic',blocks:[rich('Text'),image]}]};
 const f=planLiveFrames(lesson,p,()=>null,{fits:()=>true});assert.equal(f.length,1);assert.equal(f[0].layout,'text-image');assert.deepEqual(f[0].blocks.map(x=>x.block.type),['rich','image']);
 const g=planLiveFrames(lesson,{steps:[{title:'Topic',blocks:[image,rich('Text')]}]},()=>null,{fits:()=>true});assert.equal(g[0].layout,'image-text');
 const h=planLiveFrames(lesson,{steps:[{title:'Topic',blocks:[rich('Text'),{...image,hotspots:[{}]}]}]},()=>null,{fits:()=>true});assert.equal(h.length,2);
});
test('actual fit controls composition and pagination, not a fixed item count',()=>{
 const b={type:'list',items:Array.from({length:11},(_,i)=>'item '+i)};
 const p={steps:[{title:'Topic',blocks:[b,rich('Text')]}]};
 const f=planLiveFrames(lesson,p,()=>null,{fits:x=>!x.blocks&&(!x.block?.items||x.block.items.length<=6)});
 assert.deepEqual(f.filter(x=>x.block?.type==='list').flatMap(x=>x.block.items),b.items);assert.equal(f.length,3);
 const full=planLiveFrames(lesson,{steps:[{title:'Topic',blocks:[b]}]},()=>null,{fits:()=>true});assert.equal(full.length,1);
});
test('cover is generated only when there is visible content; no crossing hidden blocks or exercises',()=>{
 const p={steps:[{id:'s',title:'Topic',blocks:[rich('A'),{...rich('Hidden'),classroomVisible:false},rich('B'),{type:'flashcards',items:[{front:'a',back:'b'}]},rich('C')]}]};
 const f=planLiveFrames(lesson,p,()=>null,{fits:()=>true,cover:true});assert.equal(f[0].layout,'cover');assert.equal(f.length,5);assert.ok(f.slice(1).every(x=>!x.blocks));
 assert.equal(planLiveFrames(lesson,{steps:[{title:'Hidden',blocks:[{...rich('H'),classroomVisible:false}]}]},()=>null,{fits:()=>true,cover:true}).length,0);
});

test('dense charts keep original scale and category indices across pages',()=>{const b={type:'bar-chart',mode:'line',items:Array.from({length:16},(_,i)=>({label:'Item '+i,value:i*100}))};const frames=planLiveFrames(lesson,{steps:[{title:'s',blocks:[b]}]},()=>null,{fits:f=>f.block.items.length<=4});assert.equal(frames.length,4);assert.deepEqual(frames.flatMap(f=>f.block.items),b.items);assert.deepEqual(frames.map(f=>f.offset),[0,4,8,12]);assert.ok(frames.every(f=>f.original===b))});
test('dense map retains complete map with paged legends',()=>{const b={type:'site-plan',zones:Array.from({length:30},(_,i)=>({id:'z'+i}))};const frames=planLiveFrames(lesson,{steps:[{title:'s',blocks:[b]}]},()=>null,{fits:f=>f.block.zones.length<=5});assert.deepEqual(frames.flatMap(f=>f.block.zones),b.zones);assert.ok(frames.every(f=>f.original===b))});
test('dense graph detail pages retain every node and edge, never clip an unfit overview',()=>{const b={type:'flowchart',start:'a',nodes:[{id:'a',title:'A',next:[{to:'b',label:'Yes'}]},{id:'b',title:'B',next:[{to:'a',label:'Retry'}]}]};const frames=planLiveFrames(lesson,{steps:[{title:'s',blocks:[b]}]},()=>null,{fits:f=>f.variant==='graph-detail'&&f.records.length<=2});assert.ok(frames.every(f=>f.variant==='graph-detail'&&!f.dense));assert.deepEqual(frames.flatMap(f=>f.records).filter(r=>r.node).map(r=>r.node.id),['a','b']);assert.deepEqual(frames.flatMap(f=>f.records).filter(r=>r.edge).map(r=>[r.from,r.to,r.edge.label]),[[1,2,'Yes'],[2,1,'Retry']]);assert.equal(frames.diagnostics[0].code,'graph-detail-fallback')});
test('long references and warnings paginate verbatim with stable part numbers',()=>{for(const type of ['reference','warning','example','text']){const b={type,text:'Sentence one. Sentence two. Another sentence. Final sentence.'};const f=planLiveFrames(lesson,{steps:[{title:'s',blocks:[b]}]},()=>null,{fits:x=>x.block.text.length<=23});assert.equal(f.map(x=>x.block.text).join(''),b.text);assert.deepEqual(f.map(x=>x.part),f.map((_,i)=>i+1));assert.ok(f.every(x=>!x.dense))}});

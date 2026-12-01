import test from 'node:test';
import assert from 'node:assert/strict';
import {planLiveFrames,previewKey,phonePreviewKey,canvasPlacement,contentPlacement,LIVE_WIDTH,LIVE_HEIGHT} from '../src/live-cloud-slides.js';
test('eleven long sequence steps paginate to three per slide without modifying source',()=>{
 const source={type:'sequence',items:Array.from({length:11},(_,i)=>'event '+i)};
 const lesson={title:'Lesson',blocks:[]},pilot={steps:[{title:'History',blocks:[source]}]};
 const before=JSON.stringify(pilot),frames=planLiveFrames(lesson,pilot,()=>null);
 assert.deepEqual(frames.map(f=>f.block.items.length),[3,3,3,2]);
 assert.deepEqual(frames.map(f=>f.offset),[0,3,6,9]);assert.deepEqual(frames.map(f=>f.part),[1,2,3,4]);assert.ok(frames.every(f=>f.total===4));
 assert.deepEqual(frames.flatMap(f=>f.block.items),source.items);assert.equal(JSON.stringify(pilot),before);assert.equal(LIVE_WIDTH/LIVE_HEIGHT,16/9);
});
test('table and gallery paginate; full matching and ordering and final questions remain intact',()=>{
 const blocks=[{type:'table',columns:['A'],rows:Array.from({length:11},(_,i)=>[i])},{type:'gallery',items:[1,2,3]},{type:'matching',pairs:Array.from({length:8},(_,i)=>({id:i}))},{type:'ordering',items:Array.from({length:10},(_,i)=>({id:i}))}];
 const frames=planLiveFrames({title:'L'}, {steps:[{title:'S',blocks},{title:'Final',questions:['q1','q2']}]},id=>({id}));
 assert.deepEqual(frames.filter(f=>f.block?.type==='table').map(f=>f.block.rows.length),[5,5,1]);assert.equal(frames.filter(f=>f.block?.type==='gallery').length,3);assert.equal(frames.find(f=>f.block?.type==='matching').block.pairs.length,8);assert.equal(frames.find(f=>f.block?.type==='ordering').block.items.length,10);assert.deepEqual(frames.filter(f=>f.q).map(f=>f.q.id),['q1','q2']);
});
test('legacy sequences and preview key do not use revision ticks',()=>{
 const frames=planLiveFrames({title:'Legacy',blocks:[{type:'sequence',refs:['a','b','c','d']}]},null,()=>null);
 assert.deepEqual(frames.map(f=>f.block.refs),[['a','b','c'],['d']]);assert.ok(frames.every(f=>f.legacy));
 assert.equal(previewKey({phone:'pending',index:0}),null);assert.equal(previewKey({phone:'approved',index:0,revealed:false,revision:1}),previewKey({phone:'approved',index:0,revealed:false,revision:99}));assert.notEqual(previewKey({phone:'approved',index:0,revealed:true}),previewKey({phone:'approved',index:0,revealed:false}));
});

test('widescreen canvas fits standard, ultrawide, portrait and 4:3 viewports without distortion',()=>{
 for(const [w,h] of [[1920,1080],[1366,768],[1024,768],[2560,1080],[390,844],[320,568]]){
  const p=canvasPlacement(w,h);
  assert.ok(p.width<=w+1e-8&&p.height<=h+1e-8);assert.ok(Math.abs(p.width/p.height-16/9)<1e-10);
  assert.ok(Math.abs(p.x*2+p.width-w)<1e-8);assert.ok(Math.abs(p.y*2+p.height-h)<1e-8);
 }
 assert.equal(canvasPlacement(1920,1080).scale,1.5);
 assert.equal(canvasPlacement(0,0).scale,0);
});
test('slide content fits both dimensions and is centered without minimum-scale clipping',()=>{
 assert.deepEqual(contentPlacement(1000,500,1000,1000),{scale:.5,x:250});
 assert.deepEqual(contentPlacement(1000,500,2000,500),{scale:.5,x:0});
 assert.deepEqual(contentPlacement(1000,500,1000,200),{scale:1,x:0});
 const p=contentPlacement(1000,500,1000,10000);assert.equal(p.scale,.05);
});

test('Phone invalidates a same-frame preview only when its server version changes',()=>{const s={phone:'approved',index:2,revealed:true,previewVersion:'123'};assert.equal(phonePreviewKey(s),'2/true/123');assert.equal(phonePreviewKey({...s,revision:99}),phonePreviewKey(s));assert.notEqual(phonePreviewKey({...s,previewVersion:'124'}),phonePreviewKey(s));assert.equal(phonePreviewKey({...s,previewVersion:null}),null);assert.equal(previewKey({...s,previewVersion:'124'}),previewKey(s));assert.equal(phonePreviewKey({phone:'approved',index:2,revealed:true}),'2/true')});

import test from 'node:test';
import assert from 'node:assert/strict';
import {planLiveFrames,previewKey,LIVE_WIDTH,LIVE_HEIGHT} from '../src/live-cloud-slides.js';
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

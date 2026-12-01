import test from 'node:test';
import assert from 'node:assert/strict';
import {createReorderGrip} from '../src/reorder-grip.js';
function setup(){let capture=null,enabled=true;const log=[];
 const h=(tag,attrs,...children)=>({tag,attrs,children,setPointerCapture:id=>{capture=id},hasPointerCapture:id=>capture===id,releasePointerCapture:()=>{capture=null}});
 const grip=createReorderGrip({h,icon:n=>n,label:'Move',enabled:()=>enabled,findTarget:()=>({id:'B'}),onMove:()=>log.push('move'),onClear:()=>log.push('clear'),onDrop:t=>{assert.equal(capture,null);log.push(t.id)}});
 const event=(name,patch={})=>grip.attrs[name]({pointerId:1,isPrimary:true,button:0,clientX:0,clientY:0,preventDefault(){},stopPropagation(){},...patch});
 return {grip,event,log,disable:()=>{enabled=false},capture:()=>capture};
}
test('tap and unrelated pointer never cause a reorder',()=>{const s=setup();s.event('onPointerDown');s.event('onPointerMove',{clientX:4});s.event('onPointerUp',{pointerId:2});assert.equal(s.capture(),1);s.event('onPointerUp');assert.deepEqual(s.log,['clear']);assert.equal(s.capture(),null)});
test('reorder drops after cleanup and release',()=>{const s=setup();s.event('onPointerDown');s.event('onPointerMove',{clientX:6});s.event('onPointerUp');assert.deepEqual(s.log,['move','clear','B']);assert.equal(s.capture(),null)});
test('cancel and changed permission never mutate domain state',()=>{for(const cancel of [true,false]){const s=setup();s.event('onPointerDown');s.event('onPointerMove',{clientY:7});if(cancel)s.event('onPointerCancel');else s.disable();s.event('onPointerUp');assert.deepEqual(s.log,['move','clear']);assert.equal(s.capture(),null)}});

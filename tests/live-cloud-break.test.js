import test from 'node:test';
import assert from 'node:assert/strict';
import {withBreakClock,breakText,attachBreakControl,BREAK_PRESETS} from '../src/live-cloud-break.js';
test('break countdown uses the authoritative deadline and remains at zero',()=>{
 const s=withBreakClock({serverNow:'2026-11-30T12:00:00Z',pauseUntil:'2026-11-30T12:05:00Z'},1000);
 assert.equal(breakText(s,1000),'05:00');assert.equal(breakText(s,2000),'04:59');assert.equal(breakText(s,301001),'00:00');
 assert.equal(breakText(null,0),'00:00');assert.deepEqual(BREAK_PRESETS,[2,5,10]);
});
test('short tap toggles, long hold selects without toggling, cancel does not trigger a break',()=>{
 const events={},jobs=new Map();let id=0,toggles=0,selected=0,active=false;
 class El{constructor(){this.children=[];this.events={};this.open=false}append(...x){this.children.push(...x)}prepend(...x){this.children.unshift(...x)}querySelectorAll(){return []}setAttribute(k,v){this[k]=v}addEventListener(k,v){this.events[k]=v}showModal(){this.open=true}close(){this.open=false;this.events.close?.()}remove(){}focus(){}}
 const body=new El(),button=new El();button.ownerDocument={body,createElement:()=>new El()};button.addEventListener=(k,v)=>events[k]=v;
 const win={setTimeout:fn=>{jobs.set(++id,fn);return id},clearTimeout:n=>jobs.delete(n)};
 const c=attachBreakControl(button,{tr:it=>it,state:()=>({pauseMinutes:5,pauseUntil:active?'deadline':null}),toggle:()=>toggles++,select:n=>selected=n,win});
 const down=()=>events.pointerdown({isPrimary:true,button:0,pointerId:1}),up=()=>events.pointerup({}),click=()=>events.click({preventDefault(){}});
 down();up();click();assert.equal(toggles,1);
 down();const fn=[...jobs.values()][0];jobs.clear();fn();up();click();assert.equal(toggles,1);
 const dialog=body.children.at(-1);assert.equal(dialog.open,true);assert.equal(dialog.children[1].children[0].children[0]['data-lucide'],'clock');dialog.children[1].children[0].onclick();assert.equal(selected,2);
 down();events.pointercancel({});click();assert.equal(toggles,1);
 active=true;down();up();click();assert.equal(toggles,2);c.close();
});

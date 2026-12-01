import test from 'node:test';
import assert from 'node:assert/strict';
import {homeTasks,createHomeCarousel} from '../src/home-dashboard.js';
import {pendingReceived} from '../src/course-cloud.js';
test('home shows only eligible learner tasks and active staff metrics',()=>{const snapshot={courses:[{staff:true,archived:false,draft:{},editions:[{id:'teacher'}]},{staff:true,archived:true,draft:{},editions:[{id:'archived'}]}],study:[{edition:{id:'learner'}}]};const now=Date.parse('2026-12-01');const work=[{id:'ok',editionId:'learner',state:'ASSIGNED',dueAt:'2026-12-02'},{id:'other',editionId:'teacher',state:'ASSIGNED'},{id:'graded',editionId:'learner',state:'GRADED'},{id:'late',editionId:'learner',state:'IN_PROGRESS',dueAt:'2026-11-30'}];const tasks=homeTasks(snapshot,work,[{edition_id:'teacher',waiting:2},{edition_id:'archived',waiting:50}],[],now);assert.deepEqual(tasks.assignments.map(x=>x.id),['ok']);assert.equal(tasks.waiting,2);assert.equal(tasks.drafts.length,1);assert.equal(homeTasks(snapshot,[],null,[],now).waiting,null)});
test('invitation badge excludes own, expired and resolved invitations',()=>{const base={recipient_email:'me@example.invalid',invited_by:'other',status:'pending',expires_at:'2026-12-02'};assert.equal(pendingReceived([base,{...base,recipient_email:'other@example.invalid'},{...base,invited_by:'me'},{...base,status:'accepted'},{...base,expires_at:'2026-11-30'}],'me',' ME@example.invalid ',Date.parse('2026-12-01')).length,1)});

test('carousel transitions only on actual navigation; resets and reduced motion stay instant',()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'document');
 const doc={hidden:false,addEventListener(){},removeEventListener(){}};
 Object.defineProperty(globalThis,'document',{configurable:true,value:doc});
 const flat=nodes=>nodes.flat(Infinity).filter(n=>n!==null&&n!==undefined&&n!==false);
 const walk=n=>typeof n==='object'&&n!==null?[n,...(n.children||[]).flatMap(walk)]:[];
 function h(tag,attrs={},...children){const classes=new Set((attrs.class||'').split(' '));return {tag,attrs:{...attrs},children:flat(children),classList:{add(x){classes.add(x)},remove(x){classes.delete(x)},toggle(x,on){if(on)classes.add(x);else classes.delete(x)},contains(x){return classes.has(x)}},setAttribute(k,v){this.attrs[k]=String(v)},getAttribute(k){return this.attrs[k]},replaceChildren(...nodes){this.children=flat(nodes)},querySelectorAll(sel){return walk(this).filter(n=>n.classList?.contains(sel.slice(1)))},addEventListener(){}}}
 let reduced=false;const c=createHomeCarousel({h,icon:n=>h('i',{},n),tr:it=>it,refreshIcons(){},reduceMotion:()=>reduced,interval:60000});
 try{
  const a=h('section',{class:'home-slide-content stack'}),b=h('section',{class:'home-slide-content stack'});c.set([a,b]);
  const stage=c.view.children[0];assert.equal(stage.classList.contains('panel'),true);assert.equal(stage.classList.contains('study-card'),true);assert.equal(stage.classList.contains('home-carousel-slide'),false);assert.equal(stage.children.every(s=>!s.classList.contains('panel')),true);
  const click=name=>walk(c.view).find(n=>n.tag==='button'&&n.attrs['aria-label']===name).attrs.onClick();
  assert.equal(stage.classList.contains('home-carousel-transitioning'),false);
  click('Attività 1');assert.equal(stage.classList.contains('home-carousel-transitioning'),false);
  click('Successiva');assert.equal(stage.classList.contains('home-carousel-transitioning'),true);assert.equal(a.inert,true);assert.equal(b.inert,false);
  click('Precedente');assert.equal(a.inert,false);assert.equal(b.inert,true);
  reduced=true;click('Successiva');assert.equal(stage.classList.contains('home-carousel-transitioning'),false);
  reduced=false;click('Precedente');c.set([a,b]);assert.equal(stage.classList.contains('home-carousel-transitioning'),false);
 }finally{c.dispose();if(original)Object.defineProperty(globalThis,'document',original);else delete globalThis.document}
});

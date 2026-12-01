import test from 'node:test';
import assert from 'node:assert/strict';
import {createWikiCloudUI} from '../src/wiki-cloud-ui.js';
import {catalogueFromRows} from '../src/wiki-cloud.js';
const org='11111111-1111-4111-8111-111111111111',uid='22222222-2222-4222-8222-222222222222',e={id:'33333333-3333-4333-8333-333333333333',organization_id:org,entry_key:'qa'};
const bi=x=>({it:x,en:x});
class Node {
 constructor(tag,attrs,children){this.tag=tag;this.attrs=attrs||{};this.children=children.flat(Infinity).filter(x=>x!=null&&x!==false);this.value='';this.listeners={}}
 replaceChildren(...c){this.children=c.flat(Infinity)} append(...c){this.children.push(...c)} addEventListener(k,fn){this.listeners[k]=fn}
 querySelectorAll(tag){return descendants(this).filter(n=>n.tag===tag)}
}
const h=(tag,attrs,...children)=>new Node(tag,attrs,children);
function descendants(n){return n instanceof Node?[n,...n.children.flatMap(descendants)]:[]}
function plain(n){return n instanceof Node?n.children.map(plain).join(' '):typeof n==='string'?n:''}
function controls(n){return descendants(n).filter(x=>['button','a'].includes(x.tag)).map(plain)}
const wait=async()=>{for(let i=0;i<8;i++)await Promise.resolve()};
function snapshot(role,status){
 const r={id:'44444444-4444-4444-8444-444444444444',entry_id:e.id,organization_id:org,revision:1,status,updated_at:'2026-11-30T12:00:00Z',payload:{title:bi('Voce QA'),text:bi('Testo'),source:'s',sources:{s:{title:bi('Fonte'),file:'qa.pdf',pages:'1'}},wiki:{type:'concept'}}};
 return {org,userId:uid,roles:[role],published:catalogueFromRows(org,[e],[r]),editorial:role==='learner'?null:catalogueFromRows(org,[e],[r],{publishedOnly:false}),bookmarks:[],courses:role==='teacher'?[{course_id:'qa',course_version:1,title:bi('Corso QA')}]:[],refs:[]}
}
function setup(s,enabled=true){
 const location={hash:'#wiki-cloud/'+org+'/manage'};globalThis.location=location;
 const ui=createWikiCloudUI({enabled,h,icon:x=>h('i',{},x),heading:(x,b)=>h('h1',{},x),readerHeader:x=>h('h2',{},x),readerDocument:(head,body)=>h('section',{},head,body),readerStage:doc=>doc,loc:v=>v?.it||'',language:()=> 'it',refresh:()=>{},goto:p=>location.hash='#'+p,createIcons:()=>{}},{cloud:{read:async()=>s,organizations:async()=>({signedOut:true})}});
 return {ui,location};
}
test('cloud staff management exposes only actions for the current editorial role',async()=>{
 const original=globalThis.location;try{
  for(const [role,status,allowed,forbidden] of [['teacher','draft',['Nuova voce','Modifica','Pubblica','Importa nuove voci'],['Approva','Invia in revisione']],['reviewer','submitted',[],['Nuova voce','Modifica','Pubblica','Approva','Torna in bozza']],['teacher','submitted',['Pubblica','Torna in bozza'],['Invia in revisione','Approva']],['admin','approved',['Pubblica','Torna in bozza'],['Invia in revisione','Approva']]]){
   const {ui,location}=setup(snapshot(role,status));assert.ok(plain(ui.render(location.hash)).includes('Caricamento'));await wait();const view=ui.render(location.hash),names=controls(view);
   for(const a of allowed)assert.ok(names.some(x=>x.endsWith(a)),role+' missing '+a);
   for(const a of forbidden)assert.ok(!names.some(x=>x.endsWith(a)),role+' unexpectedly exposes '+a);
   ui.leave();
  }
 }finally{globalThis.location=original}
});
test('learner management is denied; signed-out and offline never show editor controls',async()=>{
 const original=globalThis.location;try{
  const {ui,location}=setup(snapshot('learner','published'));ui.render(location.hash);await wait();assert.ok(plain(ui.render(location.hash)).includes('Accesso negato'));ui.leave();
  const off=setup(snapshot('admin','approved'),false);assert.ok(plain(off.ui.render(off.location.hash)).includes('offline'));
  const signed=setup({signedOut:true});signed.location.hash='#wiki-cloud';signed.ui.render(signed.location.hash);await wait();assert.ok(controls(signed.ui.render(signed.location.hash)).some(x=>x.endsWith('Accedi')));
 }finally{globalThis.location=original}
});

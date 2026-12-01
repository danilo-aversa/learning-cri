import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomeworkCloudUI} from '../src/homework-cloud-ui.js';
import {createHomework} from '../src/homework-ui.js';
import {createDocument,createBlock,learnerDocument} from '../src/homework-core.js';
import {emptyArchive,encodeArchive,decodeArchive} from '../src/homework-storage.js';
// Minimal DOM-shaped test double, not a browser/layout claim. Real UI handlers are invoked.
class Element {
 constructor(tag,attrs={},children=[]){this.tag=tag;this.attrs=attrs;this.children=children.flat(Infinity).filter(x=>x!==null&&x!==undefined&&x!==false);this.value=attrs.value??'';this.checked=!!attrs.checked;this.disabled=!!attrs.disabled;this.isConnected=true;this.classes=new Set((attrs.class||'').split(' '));this.classList={add:n=>this.classes.add(n),remove:n=>this.classes.delete(n),contains:n=>this.classes.has(n)};this._text=null}
 get textContent(){return this._text??this.children.map(x=>typeof x==='object'?x.textContent:String(x)).join(' ')}
 set textContent(v){this._text=String(v);this.children=[]}
 get valueAsNumber(){return this.value===''?NaN:Number(this.value)}
 replaceChildren(...children){this.children=children;this._text=null}
 querySelector(selector){return selector==='button:not(:disabled)'?find(this,n=>n.tag==='button'&&!n.disabled):null}
 focus(){}
 click(){if(!this.disabled)this.attrs.onClick?.({target:this})}
}
const h=(tag,attrs={},...children)=>new Element(tag,attrs,children);
const find=(n,p)=>!n||typeof n!=='object'?null:p(n)?n:n.children.map(x=>find(x,p)).find(Boolean)||null;
const all=(n,p)=>!n||typeof n!=='object'?[]:[...(p(n)?[n]:[]),...n.children.flatMap(x=>all(x,p))];
const button=(root,name)=>find(root,n=>n.tag==='button'&&(n.attrs['aria-label']===name||n.children.includes(name)));
const click=(root,name)=>{const b=button(root,name);assert.ok(b,'missing button '+name);assert.equal(b.disabled,false);b.click()};
const field=(root,name)=>{const label=find(root,n=>n.tag==='label'&&n.children.some(x=>x===name||x?.tag==='span'&&x.textContent===name));return label?find(label,n=>['input','select','textarea'].includes(n.tag)):null};
const fill=(node,value)=>{assert.ok(node,'missing field');node.value=value;(node.attrs.onInput||node.attrs.onChange)?.({target:node})};
const check=(node,value=true)=>{assert.ok(node);node.checked=value;node.attrs.onChange?.({target:node})};
const choose=(node,value)=>{assert.ok(node);node.value=value;node.attrs.onChange?.({target:node})};
const course={id:'synthetic-course',version:1,modules:[]};

const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve()};
const clone=x=>JSON.parse(JSON.stringify(x));
function setupCloud(initial='homework-cloud-run/r1',flag=true,options={}){
 const d=createDocument(course.id);d.title='Synthetic';d.steps[0].title='Section';const b=createBlock('open');b.prompt='Question';b.rubric='PRIVATE RUBRIC';d.steps[0].blocks=[b];
 let identity='u',route=initial,view,ui;const calls=[],map=new Map();let rejectSave=true;let document=null;
 let detail={id:'r1',document:learnerDocument(d),versionId:'v1',state:'ASSIGNED',cycle:1,revision:0,responses:{},availableAt:new Date(Date.now()-10000).toISOString(),dueAt:new Date(Date.now()+3600000).toISOString(),serverNow:new Date().toISOString()};
 const ok=data=>Promise.resolve({userId:identity,data:clone(data)});
 const api={identity:()=>{calls.push(['identity']);return options.identityGate?options.identityGate.then(()=>ok(true)):ok(true)},learnerGet:()=>ok(detail),history:()=>ok([]),learnerList:()=>ok([]),
 save:async(id,rev,resp,op,u)=>{calls.push(['save',id,rev,clone(resp),op,u]);if(rejectSave){rejectSave=false;throw Error('network')}detail={...detail,state:'IN_PROGRESS',revision:rev+1,responses:clone(resp)};return ok({id,revision:rev+1,state:'IN_PROGRESS'})},
 submit:async(id,rev,op,lang,u)=>{calls.push(['submit',id,rev,op,lang,u]);return ok({id:'receipt-1',state:'SUBMITTED',cycle:1,versionId:'v1',submittedAt:new Date().toISOString()})},
 editions:()=>ok([{id:'ed',title:'Edition'}]),adminEditions:()=>ok([]),documents:()=>ok([]),versions:()=>ok([{id:'v1',title:'Synthetic',version:1}]),assignments:()=>ok([]),assignmentOptions:()=>ok({roster:[{id:'a',displayName:'Alpha'},{id:'b',displayName:'Beta'}],events:[{id:'event',title:'Lesson',date:'2026-12-01'}]}),
 assign:(ed,v,p,u)=>{calls.push(['assign',ed,v,clone(p),u]);return ok({id:'a1'})},
 createDocument:(ed,draft,u)=>{calls.push(['create',ed,clone(draft),u]);document={id:'doc',draft:clone(draft),revision:1,state:'DRAFT',canEdit:true};return ok(document)},getDocument:()=>ok(document)};
 const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const ctx={h,btn:(label,fn,primary,ico,attrs)=>h('button',{onClick:fn,...attrs},label),stack:(...c)=>h('div',{},c),panel:(...c)=>h('section',{},c),actions:(...c)=>h('div',{},c),heading:n=>h('h1',{},n),goto:x=>{route=x;render()},icon:n=>h('i',{},n),readerHeader:(t,s)=>h('header',{},t,s),readerDocument:(head,body,attrs)=>h('article',attrs,head,body),readerStage:(...c)=>h('div',{},c),readerNavButton:(label,fn,side,disabled)=>h('button',{onClick:fn,disabled},label),course:()=>course,language:()=>'it',refresh:()=>render(),loc:x=>x?.it||String(x??''),createIcons:()=>{},storage,confirm:options.confirm||(()=>true)};
 const controls=createHomework(ctx);ui=createHomeworkCloudUI({...ctx,api,controls,enabled:()=>flag});
 function render(){const [p,id]=route.split('/');const routes={'homework-cloud':ui.learnerList,'homework-cloud-run':ui.learnerRun,'homework-cloud-studio':ui.studio,'homework-cloud-new':ui.newDocument,'homework-cloud-document':ui.documentPage,'homework-cloud-edition':ui.edition};view=routes[p](id);return view}
 render();return {ui,calls,map,view:()=>view,route:()=>route,identity:x=>identity=x};
}
test('cloud feature flag prevents identity or data request',async()=>{const s=setupCloud('homework-cloud-run/r1',false);await flush();assert.equal(s.calls.length,0);assert.ok(s.view().textContent.includes('non è abilitato'))});
test('cloud reader retains retry operation, confirms server receipt, redacts rubric',async()=>{const s=setupCloud();await flush();assert.ok(!s.view().textContent.includes('PRIVATE RUBRIC'));fill(find(s.view(),n=>n.tag==='textarea'),'answer');assert.ok(s.ui.pending());click(s.view(),'Salva risposte');await flush();assert.ok(!s.view().textContent.includes('Ricevuta server'));click(s.view(),'Riprova salvataggio');await flush();const saves=s.calls.filter(c=>c[0]==='save');assert.equal(saves.length,2);assert.deepEqual(saves[0],saves[1]);click(s.view(),'Riepilogo');click(s.view(),'Consegna');await flush();assert.ok(s.view().textContent.includes('receipt-1'));assert.equal(s.map.size,0)});
test('cloud reader conceals content and discards it when identity changes',async()=>{const s=setupCloud();await flush();s.ui.conceal();assert.ok(!s.view().textContent.includes('Question'));s.identity('other');await s.ui.revalidate();assert.ok(!s.view().textContent.includes('Question'));assert.ok(s.view().textContent.includes('Account cambiato'))});
test('cloud Builder saves incomplete draft with shared editor and no browser archive',async()=>{const s=setupCloud('homework-cloud-new/ed');await flush();const title=field(s.view(),'Titolo');assert.ok(title);fill(title,'Cloud draft');click(s.view(),'Salva bozza');await flush();assert.equal(s.route(),'homework-cloud-document/doc');assert.equal(s.calls.find(c=>c[0]==='create')[2].title,'Cloud draft');assert.equal(s.map.size,0)});
test('assignment UI sends only checked learners and selected session',async()=>{const s=setupCloud('homework-cloud-edition/ed');await flush();choose(field(s.view(),'Versione pubblicata'),'v1');choose(field(s.view(),'Incontro collegato'),'event');const beta=field(s.view(),'Beta');check(beta,false);click(s.view(),'Assegna');await flush();const a=s.calls.find(c=>c[0]==='assign');assert.ok(a);assert.deepEqual(a[3].recipients,['a']);assert.equal(a[3].event,'event');assert.equal(a[1],'ed')});

test('read-only loading can be left without a discard prompt; late reads are invalidated',async()=>{let release;const gate=new Promise(r=>release=r);let prompts=0;const s=setupCloud('homework-cloud-studio',true,{identityGate:gate,confirm:()=>{prompts++;return false}});assert.equal(s.ui.pending(),false);assert.equal(s.ui.canLeave('teacher/courses'),true);assert.equal(prompts,0);const original=s.view();s.ui.unmount();release();await flush();assert.equal(s.view(),original);assert.equal(s.ui.pending(),false)});
test('unsaved edits still require confirmation before leaving',async()=>{let prompts=0;const s=setupCloud('homework-cloud-run/r1',true,{confirm:()=>{prompts++;return false}});await flush();fill(find(s.view(),n=>n.tag==='textarea'),'answer');assert.equal(s.ui.pending(),true);assert.equal(s.ui.canLeave('teacher/courses'),false);assert.equal(prompts,1)});

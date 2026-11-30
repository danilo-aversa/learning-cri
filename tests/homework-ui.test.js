import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomework} from '../src/homework-ui.js';
import {createDocument,createBlock,publish,createAssignment,saveResponse,submit,prepareReview} from '../src/homework-core.js';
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
const storageKey='learning-cri-homework-v1:synthetic-course:1';
function setup(initial=null){
 const map=new Map();if(initial)map.set(storageKey,encodeArchive(initial,course.id));
 const flags={quota:false},storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>{if(flags.quota)throw Error('quota-exceeded');map.set(k,v)}};
 let route='homework-studio',view=null,hw;
 const ctx={h,btn:(label,fn,primary,ico,attrs)=>h('button',{onClick:fn,...attrs},label),stack:(...c)=>h('div',{},c),panel:(...c)=>h('section',{},c),actions:(...c)=>h('div',{},c),heading:n=>h('h1',{},n),goto:x=>{route=x;render()},icon:n=>h('i',{},n),readerHeader:(t,s)=>h('header',{},t,s),readerDocument:(head,body,attrs)=>h('article',attrs,head,body),readerStage:(...c)=>h('div',{},c),readerNavButton:(label,fn,side,disabled)=>h('button',{onClick:fn,disabled},label),course:()=>course,language:()=>'it',refresh:()=>render(),loc:x=>x?.it||String(x??''),createIcons:()=>{},storage,confirm:()=>true};
 function render(){const [p,id]=route.split('/');const routes={'homework-studio':hw.library,'homework-editor':hw.editor,'homework-assign':hw.assign,homework:hw.learnerList,'homework-run':hw.run,'homework-preview':hw.preview,'homework-reviews':hw.reviews,'homework-review':hw.review,'homework-history':hw.history,'homework-manage':hw.manage};view=routes[p](id);return view}
 hw=createHomework(ctx);render();
 return {hw,storage,map,flags,route:()=>route,view:()=>view,go:x=>{route=x;return render()},read:()=>decodeArchive(storage.getItem(storageKey),course.id)};
}
const byType=(root,type)=>all(root,n=>n.tag==='input'&&n.attrs.type===type);
function synthetic(types=['single','open']){
 const db=emptyArchive(),d=createDocument(course.id);d.title='Synthetic';d.steps[0].title='Section';d.steps[0].blocks=types.map(type=>{const b=createBlock(type);b.prompt='Prompt '+type;if(type==='single'){b.options[0].text='A';b.options[1].text='B';b.correct=[b.options[0].id]}if(type==='open')b.rubric='PRIVATE RUBRIC';if(type==='numeric'){b.expected=4.2;b.tolerance=.1;b.unit='kg'}if(type==='table-completion'){b.columns=['Term','Definition'];b.rows.forEach((r,i)=>{r.prompt='Term '+i;r.accepted={it:['SECRET'+i],en:['SECRET'+i]}})}return b});db.drafts.push(d);const v=publish(d,[],course.id);db.versions.push(v);const a=createAssignment(v,{label:'Synthetic learner',availableAt:Date.now()-1000,dueAt:Date.now()+3600000});db.assignments.push(a);return {db,d,v,a}
}
test('local authored five-section flow: publish, assign, resume, submit, manually grade, release',()=>{
 const s=setup();click(s.view(),'Esempio');assert.ok(s.route().startsWith('homework-editor/'));click(s.view(),'Pubblica versione demo');assert.equal(s.read().versions.length,1);s.go('homework-studio');click(s.view(),'Assegna (demo)');fill(field(s.view(),'Destinatario fittizio'),'Demo A');click(s.view(),'Assegna');click(s.view(),'Apri');check(byType(s.view(),'radio')[0]);click(s.view(),'Sezione 2');byType(s.view(),'checkbox').forEach(x=>check(x));click(s.view(),'Sezione 3');const selectors=all(s.view(),n=>n.tag==='select');selectors.forEach((el,i)=>choose(el,el.children[i+1].attrs.value));click(s.view(),'Sezione 4');const ordering=all(s.view(),n=>n.classes?.has('homework-order-row'));click(ordering[1],'Sposta sopra');click(s.view(),'Conferma ordine');click(s.view(),'Sezione 5');fill(find(s.view(),n=>n.tag==='textarea'),'Risposta');const route=s.route();const reopened=setup(s.read());reopened.go(route);assert.equal(find(reopened.view(),n=>n.tag==='textarea').value,'Risposta');click(reopened.view(),'Riepilogo');click(reopened.view(),'Consegna (demo)');assert.equal(reopened.read().assignments[0].status,'SUBMITTED');assert.ok(!reopened.view().textContent.includes('Valutare chiarezza'));reopened.go('homework-reviews');click(reopened.view(),'Apri');click(reopened.view(),'Avvia correzione');const open=all(reopened.view(),n=>n.classes?.has('homework-exercise')).at(-1);fill(find(open,n=>n.tag==='input'&&n.attrs.type==='number'),'1');click(open,'Salva valutazione');click(reopened.view(),'Rilascia valutazione');reopened.go('homework');click(reopened.view(),'Apri');assert.equal(reopened.read().assignments[0].status,'GRADED');assert.ok(reopened.view().textContent.includes('5 / 5'));
});
test('preview never persists learner responses or shows private solution',()=>{
 const {db,d}=synthetic();const s=setup(db);s.go('homework-editor/'+d.id);const before=s.storage.getItem(storageKey);click(s.view(),'Anteprima corsista');check(byType(s.view(),'radio')[0]);fill(find(s.view(),n=>n.tag==='textarea'),'preview');assert.equal(s.storage.getItem(storageKey),before);assert.ok(!s.view().textContent.includes('PRIVATE RUBRIC'));click(s.view(),'Riepilogo');assert.equal(button(s.view(),'Consegna (demo)'),null);assert.equal(s.read().assignments[0].status,'ASSIGNED');
});
test('quota failure during response and stale concurrent update do not falsely acknowledge a save',()=>{
 const {db,a}=synthetic();const s=setup(db);s.go('homework-run/'+a.id);s.flags.quota=true;check(byType(s.view(),'radio')[0]);assert.equal(s.read().assignments[0].status,'ASSIGNED');assert.ok(s.view().textContent.includes('Archivio bloccato'));assert.ok(button(s.view(),'Esporta recupero'));s.flags.quota=false;click(s.view(),'Ricarica archivio');const competing=s.read();competing.assignments[0].label='Other tab';s.storage.setItem(storageKey,encodeArchive(competing,course.id));check(byType(s.view(),'radio')[0]);assert.equal(s.read().assignments[0].label,'Other tab');assert.ok(s.view().textContent.includes('Archivio bloccato'));
});
test('failed submission remains a draft, invalid grade can be corrected without locking archive',()=>{
 const {db,d,a}=synthetic();const s=setup(db);s.go('homework-run/'+a.id);check(byType(s.view(),'radio')[0]);fill(find(s.view(),n=>n.tag==='textarea'),'Answer');click(s.view(),'Riepilogo');s.flags.quota=true;click(s.view(),'Consegna (demo)');assert.equal(s.read().assignments[0].status,'IN_PROGRESS');assert.ok(!s.view().textContent.includes('Ricevuta simulata'));s.flags.quota=false;click(s.view(),'Ricarica archivio');click(s.view(),'Consegna (demo)');s.go('homework-reviews');click(s.view(),'Apri');click(s.view(),'Avvia correzione');let open=all(s.view(),n=>n.classes?.has('homework-exercise')).at(-1),points=find(open,n=>n.tag==='input'&&n.attrs.type==='number');fill(points,'2');click(open,'Salva valutazione');assert.ok(!s.view().textContent.includes('Archivio bloccato'));fill(points,'1');click(open,'Salva valutazione');click(s.view(),'Rilascia valutazione');assert.equal(s.read().assignments[0].status,'GRADED');
});
test('numeric and table controls persist typed responses and redact keys until release',()=>{
 const {db,d,a}=synthetic(['numeric','table-completion']);const s=setup(db);s.go('homework-run/'+a.id);assert.ok(s.view().textContent.includes('kg'));assert.ok(!s.view().textContent.includes('4.2'));assert.ok(!s.view().textContent.includes('SECRET'));const numeric=find(s.view(),n=>n.attrs.inputmode==='decimal');fill(numeric,'4,2');const gaps=all(s.view(),n=>n.tag==='input'&&n.attrs['aria-label']?.startsWith('Definition'));assert.equal(gaps.length,2);gaps.forEach((el,i)=>fill(el,'SECRET'+i));click(s.view(),'Riepilogo');click(s.view(),'Consegna (demo)');s.go('homework-reviews');click(s.view(),'Apri');click(s.view(),'Avvia correzione');click(s.view(),'Rilascia valutazione');s.go('homework-run/'+a.id);assert.ok(s.view().textContent.includes('2 / 2'));assert.ok(s.view().textContent.includes('SECRET'));
});
test('deadline is derived; teacher extends without creating a calendar record; history is retained',()=>{
 const {db,d,a}=synthetic();const s=setup(db);const before=s.hw.calendarEvents();assert.equal(before.length,1);assert.equal(before[0].dueAt,a.dueAt);s.go('homework-manage/'+a.id);const date=new Date(Date.now()+86400000),pad=n=>String(n).padStart(2,'0');fill(field(s.view(),'Nuova scadenza'),date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())+'T'+pad(date.getHours())+':'+pad(date.getMinutes()));click(s.view(),'Proroga scadenza');assert.ok(s.hw.calendarEvents()[0].dueAt>before[0].dueAt);assert.equal(s.hw.calendarEvents()[0].id,before[0].id);assert.equal(s.read().assignments[0].policyHistory.length,1);click(s.view(),'Annulla assegnazione');assert.equal(s.hw.calendarEvents().length,0);
});

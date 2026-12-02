import test from 'node:test';
import assert from 'node:assert/strict';
import {createPersonalCourseView} from '../src/course-personal-ui.js';
// Small deterministic DOM adapter for view lifecycle tests. Real browser geometry
// and native input semantics remain covered by the separate Playwright fixture.
const flat=values=>values.flat(Infinity).filter(x=>x!=null&&x!==false);
const walk=node=>node instanceof Element?[node,...node.children.flatMap(walk)]:[];
class Element{
 constructor(tag,attrs={},...children){
  this.tag=tag;this.attrs={...attrs};this.children=[];this.parent=null;this.root=false;
  this.hidden=!!attrs.hidden;this.open=false;this.value=attrs.value??'';this.dataset={};
  this.listeners=new Map();const classes=new Set((attrs.class||'').split(' ').filter(Boolean));
  this.classList={add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),toggle:(k,on)=>{if(on)classes.add(k);else classes.delete(k)}};
  for(const [k,v] of Object.entries(attrs)){if(k.startsWith('on'))this.addEventListener(k.slice(2).toLowerCase(),v);if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,s)=>s.toUpperCase())]=v}
  this.append(...children);if(tag==='select')this.value=this.children.find(c=>c.attrs.selected)?.attrs.value??this.children[0]?.attrs.value??'';
 }
 get isConnected(){return this.root||!!this.parent?.isConnected}
 get textContent(){return this.children.map(c=>c instanceof Element?c.textContent:String(c)).join('')}
 set textContent(v){this.replaceChildren(String(v))}
 detach(){if(this.parent){const p=this.parent;this.parent=null;p.children=p.children.filter(c=>c!==this)}}
 append(...nodes){for(const c of flat(nodes)){if(c instanceof Element){c.detach();c.parent=this}this.children.push(c)}}
 prepend(...nodes){const old=[...this.children];this.replaceChildren(...nodes,...old)}
 replaceChildren(...nodes){for(const c of this.children)if(c instanceof Element)c.parent=null;this.children=[];this.append(...nodes)}
 before(...nodes){const p=this.parent;if(!p)throw Error('missing parent');let i=p.children.indexOf(this);for(const c of flat(nodes)){if(c instanceof Element){c.detach();c.parent=p}p.children.splice(i++,0,c)}}
 setAttribute(k,v){this.attrs[k]=String(v)}
 addEventListener(name,fn){const list=this.listeners.get(name)||[];list.push(fn);this.listeners.set(name,list)}
 emit(name,extra={}){for(const fn of this.listeners.get(name)||[])fn({target:this,preventDefault(){},stopPropagation(){},...extra})}
 focus(){}
 querySelector(selector){const [first,...rest]=selector.split(' ');const matches=walk(this).slice(1).filter(n=>first.startsWith('.')?n.classList.contains(first.slice(1)):n.tag===first);return rest.length?matches.map(n=>n.querySelector(rest.join(' '))).find(Boolean)||null:matches[0]||null}
}
const h=(tag,attrs,...children)=>new Element(tag,attrs,...children);
const btn=(label,fn,primary,icon,attrs)=>h('button',{onClick:fn,...attrs},label);
const button=(root,label)=>walk(root).find(n=>n.tag==='button'&&n.textContent===label);
const flush=async()=>{for(let i=0;i<24;i++)await Promise.resolve()};
const snapshot=(user='teacher',name='Private old course')=>({user,courses:[{id:'course',course_id:'old',staff:true,owner:true,archived:false,type_code:'other',organization_name:'Committee',teacher_name:'Teacher',versions:[],editions:[],draft:{title:{it:name}}}],study:[],invitations:[],collaborators:[],types:[{code:'other',label:'Unofficial'}],staffOrgs:[{id:'org',name:'Committee'}]});
function setup(service,current=()=>true){
 const view=createPersonalCourseView({h,btn,stack:(...c)=>h('div',{},c),actions:(...c)=>h('div',{},c),heading:s=>h('h1',{},s),sectionHead:s=>h('h2',{},s),readerHeader:s=>h('h2',{},s),readerDocument:(head,body)=>h('section',{},head,body),icon:x=>h('i',{},x),language:()=>'it',loc:x=>typeof x==='string'?x:x?.it,service,onOpen(){},onRefresh(){},onGoTeacher(){},canNavigate:()=>true,refreshIcons(){},current});
 view.root=true;return view;
}
function fillCreate(view,name){
 button(view,'Nuovo corso').emit('click');const input=view.querySelector('.personal-course-create input');input.value=name;input.emit('input');
 const picker=view.querySelector('.cri-type-picker');picker.open=true;picker.emit('toggle');
 view.querySelector('.cri-type-option').emit('click');const form=view.querySelector('form');form.emit('submit');
}
test('new course input and classification survive a refused write and valid refresh',async()=>{
 const calls=[];const view=setup({list:async()=>snapshot(),createDraft:async(...args)=>{calls.push(args);throw Error('denied')}});
 await flush();fillCreate(view,'New programme');await flush();
 assert.deepEqual(calls,[['teacher','org','New programme','other',null,'it']]);
 assert.equal(view.querySelector('.personal-course-create input').value,'New programme');
 assert.equal(view.querySelector('.cri-type-current').textContent,'Corso non ufficiale');
 assert.ok(view.textContent.includes('Operazione non riuscita.'));
});
test('failed access refresh removes previous private catalogue and exposes an explicit retry',async()=>{
 let reads=0;const view=setup({list:async()=>{reads++;if(reads===2)throw Error('login-required');return reads===1?snapshot():snapshot('another','New account course')},createDraft:async()=>({course_id:'new'})});
 await flush();assert.ok(view.textContent.includes('Private old course'));assert.ok(button(view,'Private old course'));assert.equal(button(view,'Gestisci'),undefined);fillCreate(view,'New programme');await flush();
 assert.ok(!view.textContent.includes('Private old course'));assert.ok(!view.textContent.includes('Modifica registrata'));assert.ok(view.textContent.includes('Accedi per consultare i tuoi corsi.'));assert.ok(view.textContent.includes('Accedi'));
 button(view,'Riprova').emit('click');await flush();assert.ok(view.textContent.includes('New account course'));assert.ok(!view.textContent.includes('Private old course'));
});
test('a late initial catalogue receipt cannot update a detached view',async()=>{
 let active=true,release;const gate=new Promise(r=>release=r),view=setup({list:()=>gate},()=>active);active=false;release(snapshot());await flush();assert.ok(!view.textContent.includes('Private old course'));
});

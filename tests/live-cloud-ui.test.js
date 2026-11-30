import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveCloud} from '../src/live-cloud-ui.js';

// Deterministic DOM/transport harness; not a browser or real Supabase HTTP test.
class Element {
 constructor(tag,attrs={},children=[]){this.tag=tag;this.attrs=attrs;this.className=attrs.class||'';this.children=children.flat(Infinity).filter(x=>x!=null&&x!==false);this.hidden=!!attrs.hidden;this.disabled=!!attrs.disabled;this.style={};this.classList={add:n=>this.className+=' '+n};}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 set textContent(v){this.children=[String(v)]}
 get textContent(){return this.children.map(x=>typeof x==='object'?x.textContent:String(x)).join('')}
 querySelector(sel){return this.all().find(e=>e.className.split(' ').includes(sel.slice(1)))||null}
 all(){return [this,...this.children.flatMap(x=>x instanceof Element?x.all():[])]}
}
const h=(tag,attrs,...children)=>new Element(tag,attrs,children);
async function settle(){for(let i=0;i<30;i++)await Promise.resolve()}
function harness(){
 const timers=new Map();let sequence=0,route='',network=true,stopRefresh=0;
 const schedule=(fn,delay)=>{const id=++sequence;timers.set(id,{fn,delay});return id};
 const clear=id=>timers.delete(id);
 const doc={head:h('head',{}),body:h('body',{}),documentElement:h('html',{}),createElement:tag=>h(tag,{}),importNode:node=>node,querySelector:sel=>doc.body.querySelector(sel)};
 const screen={document:doc,closed:false,focus(){},close(){this.closed=true}};
 const platform={window:{open:()=>screen,addEventListener(){}},location:{href:'https://danilo-aversa.github.io/learning-cri/'},confirm:()=>true,setTimeout:schedule,clearTimeout:clear,setInterval:()=>++sequence,clearInterval:clear};
 let state={id:'sid',index:0,count:2,revision:1,revealed:false,blank:false,phone:'none',timerSeconds:0,closed:false};
 const calls=[];
 const transport={teacherClient:async()=>({auth:{stopAutoRefresh:()=>{stopRefresh++}}}),teacherRequest:async(client,a,id,data={})=>{
   calls.push({a,id,data});
   if(!network)throw Error('offline');
   if(a==='organizations')return [{id:'org',name:'DEV'}];
   if(a==='start')return {...state};
   if(a==='pair'){state.phone='none';state.revision++}
   if(a==='approve'){assert.equal(state.phone,'pending');state.phone='approved';state.revision++}
   if(a==='revoke'){state.phone='none';state.revision++}
   if(a==='next'){state.index=1;state.revealed=false;state.revision++}
   if(a==='reveal'){state.revealed=!state.revealed;state.revision++}
   if(a==='blank'){state.blank=!state.blank;state.revision++}
   if(a==='end'){state.closed=true;state.revision++}
   return {...state};
 },liveToken:()=> 'ABCDEFGHIJKLMNOPQRSTUVWXYZ012345',timerText:()=> '00:00',qrElement:()=>h('svg',{class:'live-qr'})};
 const api=createLiveCloud({h,btn:(label,fn)=>{const b=h('button',{},label);b.click=()=>{if(!b.disabled)return fn()};return b},stack:(...c)=>h('div',{},c),actions:(...c)=>h('div',{},c),heading:name=>h('h1',{},name),goto:r=>route=r,language:()=> 'it',lesson:id=>({id,title:'Demo',count:2,frame:(i,reveal)=>h('div',{},'Frame '+i+(reveal?' answer':''))}),transport,platform});
 return {api,screen,calls,state,doc,timers,get route(){return route},get stopped(){return stopRefresh},setOnline:v=>network=v,poll:async()=>{const job=[...timers.entries()].sort((a,b)=>a[1].delay-b[1].delay)[0];assert.ok(job);timers.delete(job[0]);await job[1].fn();await settle()}};
}
test('Presenter pairing controls survive polling; projection, revocation and connection loss',async()=>{
 const x=harness();x.api.launch('l1');assert.equal(x.route,'live/l1');const view=x.api.render('l1');await settle();
 const button=label=>view.all().find(e=>e.tag==='button'&&e.textContent===label);
 const stage=()=>x.doc.querySelector('.live-screen-content');
 assert.ok(stage());assert.equal(stage().textContent,'Frame 0');assert.ok(view.querySelector('.live-qr'));
 assert.equal(button('Nuovo QR').disabled,false);
 x.state.phone='pending';x.state.revision++;await x.poll();assert.equal(button('Approva smartphone').hidden,false);assert.equal(button('Approva smartphone').disabled,false);
 await button('Approva smartphone').click();assert.equal(x.state.phone,'approved');assert.equal(button('Revoca').disabled,false);
 await button('Continua').click();assert.equal(stage().textContent,'Frame 1');
 await button('Mostra/nascondi risposta').click();assert.equal(stage().textContent,'Frame 1 answer');
 await button('Schermo nero').click();assert.equal(stage().textContent,'');await button('Schermo nero').click();assert.equal(stage().textContent,'Frame 1 answer');
 x.setOnline(false);await x.poll();assert.equal(stage().textContent,'');assert.equal(button('Continua').disabled,true);
 x.setOnline(true);await x.poll();assert.equal(stage().textContent,'Frame 1 answer');assert.equal(button('Continua').disabled,false);
 await button('Revoca').click();assert.equal(x.state.phone,'none');
 await button('Nuovo QR').click();assert.ok(view.querySelector('.live-qr'));
 await button('Revoca').click();assert.equal(view.querySelector('.live-qr'),null);assert.equal(button('Revoca').hidden,true);
 await button('Termina sessione').click();assert.equal(x.route,'lesson/l1');assert.equal(x.screen.closed,true);
 x.api.unmount();await settle();assert.equal(x.timers.size,0);assert.equal(x.stopped,1);
});

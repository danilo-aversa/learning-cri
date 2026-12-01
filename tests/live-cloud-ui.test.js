import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveCloud} from '../src/live-cloud-ui.js';
import {createPresentationPreferences} from '../src/presentation-themes.js';

class Element {
 constructor(tag,attrs={},children=[]){this.tag=tag;this.attrs={...attrs};this.className=attrs.class||'';this.children=children.flat(Infinity).filter(x=>x!=null&&x!==false);this.hidden=!!attrs.hidden;this.disabled=!!attrs.disabled;this.checked=!!attrs.checked;this.style={};this.dataset={};this.open=false;this.events={};this.classList={add:n=>this.className+=' '+n};}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(k,v){this.attrs[k]=String(v)}
 getAttribute(k){return Object.hasOwn(this.attrs,k)?String(this.attrs[k]):null}
 hasAttribute(k){return Object.hasOwn(this.attrs,k)}
 removeAttribute(k){delete this.attrs[k]}
 get title(){return this.getAttribute('title')||''}
 set title(v){this.setAttribute('title',v)}
 addEventListener(k,v){this.events[k]=v}
 showModal(){this.open=true}
 close(){this.open=false}
 click(){if(!this.disabled)return this.attrs.onClick?this.attrs.onClick():this.events.click?.({preventDefault(){}})}
 change(){return this.attrs.onChange?.()}
 set textContent(v){this.children=[String(v)]}
 get textContent(){return this.children.map(x=>typeof x==='object'?x.textContent:String(x)).join('')}
 get outerHTML(){return this.textContent}
 querySelector(sel){return this.all().find(e=>e.className.split(' ').includes(sel.slice(1)))||null}
 all(){return [this,...this.children.flatMap(x=>x instanceof Element?x.all():[])]}
}
const h=(tag,attrs,...children)=>new Element(tag,attrs,children);
async function settle(){for(let i=0;i<60;i++)await Promise.resolve()}
const button=(view,label)=>view.all().find(e=>e.tag==='button'&&(e.textContent===label||e.attrs['aria-label']===label));
async function startSession(view){await settle();const start=button(view,'Avvia Classroom');if(start){await start.click();await settle()}}
function harness({lessonScope={},organizations=[{id:'org',name:'DEV'}],user='teacher',themeEcho=false,themePreferences=createPresentationPreferences(null)}={}){
 const timers=new Map();let sequence=0,route='',network=true,stopRefresh=0,holdState=null,openCount=0;
 const schedule=(fn,delay)=>{const id=++sequence;timers.set(id,{fn,delay});return id};
 const clear=id=>timers.delete(id);
 const doc={head:h('head',{}),body:h('body',{}),documentElement:h('html',{}),createElement:tag=>h(tag,{}),querySelector:sel=>doc.body.querySelector(sel)};
 const screen={document:doc,closed:false,focus(){},close(){this.closed=true}};
 const platform={window:{open:()=>{openCount++;screen.closed=false;return screen},addEventListener(){}},location:{href:'https://danilo-aversa.github.io/learning-cri/'},confirm:()=>true,setTimeout:schedule,clearTimeout:clear,setInterval:()=>++sequence,clearInterval:clear};
 let state={id:'sid',index:0,count:3,revision:1,revealed:false,blank:false,phone:'none',timerSeconds:0,closed:false};
 const calls=[],publications=[];
 const transport={teacherClient:async()=>({auth:{getUser:async()=>({data:{user:{id:user}}}),stopAutoRefresh:()=>{stopRefresh++}}}),teacherRequest:async(client,a,id,data={})=>{
   calls.push({a,id,data});
   if(!network)throw Error('offline');
   if(a==='organizations')return organizations;
   if(a==='state'&&holdState)await holdState;
   if(a==='start')return {...state};
   if(a==='pair'){state.phone='none';state.revision++}
   if(a==='approve'){assert.equal(state.phone,'pending');state.phone='approved';state.revision++}
   if(a==='revoke'){state.phone='none';state.revision++}
   if(a==='next'){state.index=Math.min(2,state.index+1);state.revealed=false;state.revision++}
   if(a==='previous'){state.index=Math.max(0,state.index-1);state.revealed=false;state.revision++}
   if(a==='reveal'){state.revealed=!state.revealed;state.revision++}
   if(a==='blank'){state.blank=!state.blank;state.revision++}
   if(a==='timer'){state.timerStarted=state.timerStarted?null:new Date().toISOString();state.revision++}
   if(a==='reset-timer'){state.timerStarted=null;state.timerSeconds=0;state.revision++}
   if(a==='pause-duration'){state.pauseMinutes=data.minutes;state.revision++}
   if(a==='pause'){state.pauseUntil=state.pauseUntil?null:new Date(Date.now()+(state.pauseMinutes||5)*60000).toISOString();state.revision++}
   if(a==='end'){state.closed=true;state.revision++}
   return {...state};
 },liveToken:()=> 'ABCDEFGHIJKLMNOPQRSTUVWXYZ012345',timerText:()=> '00:00',qrElement:()=>h('svg',{class:'live-qr'}),publishPreview:async(client,sid,s,frames)=>{publications.push({sid,index:s.index,revealed:s.revealed,frames});return true}};
 const slides={sanitizeSlide:x=>x,makePreviewFrame:(host,markup)=>{host.replaceChildren(...(markup?[markup]:[]));return ()=>{}},previewKey:s=>s?.phone==='approved'?s.index+'/'+!!s.revealed:null};
 const api=createLiveCloud({h,btn:(label,fn)=>h('button',{onClick:fn},label),stack:(...c)=>h('div',{},c),actions:(...c)=>h('div',{},c),heading:(name,back)=>h('div',{class:'page-heading'},back?h('a',{class:'back-link',href:'#'+back},'Indietro'):null,h('h1',{},name)),goto:r=>route=r,language:()=> 'it',lesson:id=>({id,title:'Demo',count:3,...lessonScope,frame:(i,reveal,theme)=>h('div',{},'Frame '+i+(reveal?' answer':'')+(themeEcho?' · '+theme:''))}),themePreferences,transport,platform,slides});
 return {api,screen,calls,state,doc,timers,publications,get openCount(){return openCount},get route(){return route},get stopped(){return stopRefresh},setOnline:v=>network=v,holdPoll:()=>{let release;holdState=new Promise(r=>release=r);return ()=>{holdState=null;release()}},poll:async()=>{const job=[...timers.entries()].sort((a,b)=>a[1].delay-b[1].delay)[0];assert.ok(job);timers.delete(job[0]);await job[1].fn();await settle()}};
}
test('Presenter icon modal, no polling flicker, private preview scope, switch and cleanup',async()=>{
 const x=harness();x.api.launch('l1');assert.equal(x.route,'live/l1');const view=x.api.render('l1');await startSession(view);
 const button=label=>view.all().find(e=>e.tag==='button'&&(e.textContent===label||e.title===label||e.attrs['aria-label']===label));
 const stage=()=>x.doc.querySelector('.live-screen-content'),dialog=view.all().find(e=>e.tag==='dialog'),blank=view.all().find(e=>e.attrs['aria-label']==='Schermo nero'),phone=view.querySelector('.live-phone-icon');
 assert.equal(x.openCount,0);assert.equal(stage(),null);await button('Apri proiezione').click();assert.equal(x.openCount,1);assert.ok(stage());assert.equal(stage().textContent,'Frame 0');assert.equal(dialog.open,false);assert.equal(view.querySelector('.live-qr'),null);assert.equal(x.publications.length,0);
 await phone.click();await settle();assert.equal(dialog.open,true);assert.ok(view.querySelector('.live-qr'));
 x.state.phone='pending';x.state.revision++;await x.poll();assert.equal(button('Approva smartphone').hidden,false);assert.equal(x.publications.length,0);
 await button('Approva smartphone').click();await settle();assert.equal(x.state.phone,'approved');assert.equal(dialog.open,false);assert.equal(phone.dataset.connected,'true');assert.deepEqual(x.publications.at(-1).frames,{current:'Frame 0',previous:null,next:'Frame 1'});
 const release=x.holdPoll(),inFlight=x.poll();await settle();
 assert.equal(button('Continua').disabled,false);assert.equal(phone.disabled,false);await button('Continua').click();release();await inFlight;await settle();assert.equal(stage().textContent,'Frame 1');assert.equal(button('Continua').disabled,false);
 await button('Mostra elementi nascosti').click();await settle();assert.equal(stage().textContent,'Frame 1 answer');assert.deepEqual(x.publications.at(-1).frames,{current:'Frame 1 answer',previous:'Frame 0',next:'Frame 2'});
 await blank.click();await settle();assert.equal(blank.attrs['aria-pressed'],'true');assert.equal(stage().textContent,'');await blank.click();await settle();assert.equal(blank.attrs['aria-pressed'],'false');assert.equal(stage().textContent,'Frame 1 answer');
 x.setOnline(false);await x.poll();assert.equal(stage().textContent,'');assert.equal(button('Continua').disabled,true);
 x.setOnline(true);await x.poll();assert.equal(stage().textContent,'Frame 1 answer');assert.equal(button('Continua').disabled,false);
 await phone.click();await settle();assert.equal(x.state.phone,'none');assert.equal(phone.dataset.connected,'false');
 await phone.click();await settle();assert.equal(dialog.open,true);assert.ok(view.querySelector('.live-qr'));await button('Chiudi').click();await settle();assert.equal(dialog.open,false);assert.equal(view.querySelector('.live-qr'),null);assert.equal(x.calls.at(-1).a,'revoke');
 await button('Termina sessione').click();await settle();assert.equal(x.route,'lesson/l1');assert.equal(x.screen.closed,true);
 x.api.unmount();await settle();assert.equal(x.timers.size,0);assert.equal(x.stopped,1);
});

test('Desktop session header, expandable teaching rail, centered position, timer and break states',async()=>{
 const x=harness(),view=x.api.render('l1');await startSession(view);
 const nav=view.querySelector('.live-desktop-nav'),dock=view.querySelector('.live-desktop-dock'),cascade=view.querySelector('.live-desktop-cascade'),toggle=view.querySelector('.live-desktop-tool-toggle'),clock=view.querySelector('.live-desktop-clock'),status=view.all().find(e=>e.attrs.role==='status');
 assert.ok(nav&&dock&&cascade);assert.equal(nav.querySelector('.live-desktop-position').textContent,'1 / 3');assert.equal(cascade.hidden,true);assert.equal(clock.hidden,true);assert.equal(status.hidden,true);
 toggle.click();assert.equal(cascade.hidden,false);assert.equal(toggle.attrs['aria-expanded'],'true');
 const timer=view.querySelector('.live-desktop-timer'),timerOptions=view.all().find(e=>e.attrs.id==='live-timer-options');
 assert.equal(timerOptions.hidden,true);timer.click();assert.equal(timerOptions.hidden,false);
 await timerOptions.children[0].click();await settle();assert.equal(clock.hidden,false);assert.equal(timer.attrs['aria-pressed'],'true');assert.ok(timer.className.includes('nav-next'));
 await timerOptions.children[0].click();await settle();assert.equal(clock.hidden,true);
 await timerOptions.children[1].click();await settle();assert.equal(x.calls.at(-1).a,'reset-timer');
 const br=view.querySelector('.live-break-tool'),breakOptions=view.all().find(e=>e.attrs.id==='live-break-options');br.click();assert.equal(breakOptions.hidden,false);
 assert.deepEqual(breakOptions.children.slice(0,3).map(e=>e.textContent),['2 min','5 min','10 min']);
 await breakOptions.children[0].click();await settle();assert.equal(x.state.pauseMinutes,2);assert.equal(br.attrs['aria-pressed'],'true');assert.equal(nav.all().filter(e=>e.tag==='button').every(e=>e.disabled),true);
 assert.equal(breakOptions.children[0].hidden,true);assert.equal(breakOptions.children[3].hidden,false);br.click();await breakOptions.children[3].click();await settle();assert.equal(br.attrs['aria-pressed'],'false');
 toggle.click();assert.equal(cascade.hidden,true);
 x.api.unmount();await settle();assert.equal(x.timers.size,0);
});

test('Cloud projection starts only in the course organization under the loaded account',async()=>{const x=harness({lessonScope:{organization:'org',user:'teacher',version:'v3'},organizations:[{id:'other',name:'Other'},{id:'org',name:'DEV'}]});x.api.launch('l1');const view=x.api.render('l1');await startSession(view);assert.equal(x.calls.find(c=>c.a==='start').data.organization,'org');assert.equal(x.calls.find(c=>c.a==='start').data.course_version_id,'v3');assert.equal(x.openCount,0);assert.equal(x.doc.querySelector('.live-screen-content'),null);view.all().find(e=>e.attrs['aria-label']==='Apri proiezione').click();assert.equal(x.openCount,1);assert.equal(x.doc.querySelector('.live-screen-content').textContent,'Frame 0');assert.equal(x.api.render('l1'),view);x.api.unmount();await settle()});
test('Cloud projection rejects unrelated committee and changed account',async()=>{for(const options of [{lessonScope:{organization:'other',user:'teacher',version:'v3'}},{lessonScope:{organization:'org',user:'different',version:'v3'}}]){const x=harness(options);x.api.launch('l1');x.api.render('l1');await settle();assert.equal(x.calls.some(c=>c.a==='start'),false);assert.equal(x.openCount,0);x.api.unmount();await settle()}});

test('Opening Classroom from a lesson or calendar never opens a popup; manual projection uses the current slide',async()=>{const x=harness();x.api.launch('l1');assert.equal(x.openCount,0);assert.equal(x.route,'live/l1');const view=x.api.render('l1');await startSession(view);const button=label=>view.all().find(e=>e.tag==='button'&&(e.textContent===label||e.attrs['aria-label']===label));assert.equal(x.openCount,0);await button('Continua').click();await settle();assert.equal(x.openCount,0);await button('Apri proiezione').click();assert.equal(x.openCount,1);assert.equal(x.doc.querySelector('.live-screen-content').textContent,'Frame 1');await button('Apri proiezione').click();assert.equal(x.openCount,1);x.screen.close();await button('Apri proiezione').click();assert.equal(x.openCount,2);assert.equal(x.doc.querySelector('.live-screen-content').textContent,'Frame 1');x.api.unmount();await settle();assert.equal(x.screen.closed,true)});

test('Classroom header omits redundant back navigation and retains end-session action',async()=>{const x=harness();const view=x.api.render('l1');await startSession(view);assert.equal(view.querySelector('.back-link'),null);const end=view.all().find(e=>e.attrs['aria-label']==='Termina sessione');assert.ok(end);assert.equal(end.disabled,false);await end.click();await settle();assert.equal(x.route,'lesson/l1');assert.equal(x.calls.at(-1).a,'end');x.api.unmount();await settle()});

test('Theme tool changes the live presentation at the same index and reveal, and republishes to approved phone',async()=>{
 const prefs=createPresentationPreferences(null),x=harness({themeEcho:true,themePreferences:prefs,lessonScope:{organization:'org',user:'teacher',version:'v3'}}),view=x.api.render('l1');await startSession(view);
 assert.equal(x.calls.filter(c=>c.a==='start').length,1);assert.equal(x.openCount,0);
 button(view,'Apri proiezione').click();assert.equal(x.doc.querySelector('.live-screen-content').textContent,'Frame 0 · editorial');
 x.state.phone='approved';x.state.revision++;await x.poll();await button(view,'Continua').click();await settle();await button(view,'Mostra elementi nascosti').click();await settle();
 const position=view.querySelector('.live-desktop-position').textContent,rev=x.state.revision;
 button(view,'Strumenti').click();button(view,'Stile delle slide').click();assert.equal(view.querySelector('.live-theme-dialog').open,true);
 view.all().find(e=>e.attrs['data-theme-option']==='night').click();await settle();
 assert.equal(view.querySelector('.live-theme-dialog').open,false);assert.equal(view.querySelector('.live-desktop-position').textContent,position);assert.equal(x.state.revision,rev);assert.equal(x.state.revealed,true);
 assert.equal(x.doc.querySelector('.live-screen-content').textContent,'Frame 1 answer · night');
 assert.deepEqual(x.publications.at(-1).frames,{current:'Frame 1 answer · night',previous:'Frame 0 · night',next:'Frame 2 · night'});
 assert.equal(prefs.get('teacher'),'night');assert.equal(prefs.get('other'),'editorial');x.api.unmount();await settle();
 const second=harness({themeEcho:true,themePreferences:prefs}),next=second.api.render('l2');await startSession(next);button(next,'Apri proiezione').click();assert.equal(second.doc.querySelector('.live-screen-content').textContent,'Frame 0 · night');second.api.unmount();await settle();
});
test('Multiple committees retain organization choice, not a theme gate',async()=>{const x=harness({organizations:[{id:'one',name:'One'},{id:'two',name:'Two'}]}),view=x.api.render('l1');await settle();assert.equal(x.calls.some(c=>c.a==='start'),false);assert.equal(view.querySelector('.live-theme-dialog').open,false);button(view,'Annulla').click();assert.equal(x.route,'lesson/l1');x.api.unmount();await settle();assert.equal(x.calls.some(c=>['start','end'].includes(c.a)),false);assert.equal(x.timers.size,0)});

test('Question Bank manifest must pass before automatic or explicit Classroom start',async()=>{
 let verified=0;
 const good=harness({lessonScope:{organization:'org',user:'teacher',version:'v3',verifyQuestions:async()=>{verified++;return {status:'pinned',count:1}}}});
 const gv=good.api.render('l1');await startSession(gv);assert.equal(verified,1);assert.equal(good.calls.filter(c=>c.a==='start').length,1);good.api.unmount();await settle();
 let blocked=0;const bad=harness({lessonScope:{organization:'org',user:'teacher',version:'v3',verifyQuestions:async()=>{blocked++;throw Error('classroom-question-manifest-invalid')}}});
 const v=bad.api.render('l1');await settle();assert.equal(blocked,1);assert.equal(bad.calls.some(c=>c.a==='start'),false);assert.match(v.textContent,/Verifica delle revisioni non riuscita/);await startSession(v);assert.equal(blocked,2);assert.equal(bad.calls.some(c=>c.a==='start'),false);bad.api.unmount();await settle();
});

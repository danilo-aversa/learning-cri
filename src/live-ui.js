import {qrElement} from "./live-qr.js";
// Local-host client. Only the local host enables these routes.
export const liveEnabled=()=>document.querySelector('meta[name="live-classroom"]')?.content==='enabled';
export function createLive({h,btn,stack,panel,heading,actions,loc,lesson,course,language,frames,frame,render,goto}){
 let state=null,problem='',busy=false,timer=null,activePage='',activeId='',notes=new Map(),connectionKey='',lastRead=0,polling=false,serial=0;
 const tr=(a,b)=>language()==='en'?b:a;
 const time=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
 async function api(route,body){
  const res=await fetch('/api/live/'+route,{method:body===undefined?'GET':'POST',headers:{'X-Learning-Live':'v1',...(body===undefined?{}:{'Content-Type':'application/json'})},cache:'no-store',...(body===undefined?{}:{body:JSON.stringify(body)})});const data=await res.json();if(!res.ok)throw Error(data.error||'request-failed');return data
 }
 function key(){return JSON.stringify([state?.revision,state?.pair?.pin,state?.pair?.pending,state?.pair?.connected,problem])}
 function refreshDetails(){
  const s=state?.session;const timer=document.querySelector('#live-presenter-timer');if(timer&&s)timer.textContent=time(s.elapsed);
  const marker=document.querySelector('#live-pointer');if(marker){marker.hidden=!s?.pointer||s.blank;if(s?.pointer){marker.style.left=(s.pointer.x*100)+'%';marker.style.top=(s.pointer.y*100)+'%'}}
 }
 function update(force=false){const k=key();if(activePage&&(force||k!==connectionKey)){connectionKey=k;render(false)}refreshDetails()}
 async function poll(){if(busy||polling||!activePage)return;polling=true;const seq=++serial;try{const next=await api('state');if(seq!==serial)return;state=next;lastRead=Date.now();problem=''}catch{if(seq===serial)problem=tr('Host locale non raggiungibile.','Local host unavailable.')}finally{polling=false;if(seq===serial)update()}}
 function mount(page,id){if(!liveEnabled()){unmount();return}if(page!=='live'&&page!=='live-screen'){unmount();return}const changed=activePage!==page||activeId!==id;activePage=page;activeId=id;if(!timer){timer=setInterval(poll,250);queueMicrotask(poll)}if(changed)connectionKey='';}
 function unmount(){activePage='';activeId='';if(timer){clearInterval(timer);timer=null}}
 async function run(route,body){if(busy)return;busy=true;++serial;try{state=await api(route,body);lastRead=Date.now();problem=''}catch(e){problem=tr('Operazione non riuscita: ','Action failed: ')+e.message;try{state=await api('state');lastRead=Date.now()}catch{}}finally{busy=false;update(true)}}
 function command(type,extra={}){if(!state?.session)return;run('command',{type,sessionId:state.session.id,revision:state.revision,...extra})}
 const sameCourse=s=>s&&s.courseId===course().id&&s.courseVersion===course().version&&s.language===language()&&lesson(s.lessonId)&&frames(s.lessonId).length===s.count;
 function screen(){
  if(!liveEnabled())return stack(heading(tr('Proiezione locale','Local presentation'),'course'),h('p',{},tr('Avvia l’host locale.','Start the local host.')));
  const s=state?.session,valid=sameCourse(s)&&!problem;
  const body=!valid?h('p',{role:'status'},problem||tr(s?'Apri lo stesso corso e la stessa lingua nel browser del docente.':'In attesa della lezione…',s?'Open the same course and language in the presenter browser.':'Waiting for lesson…')):s.blank?null:h('section',{class:'live-frame'},frame(s.lessonId,s.index,s.revealed),h('span',{id:'live-pointer',class:'live-laser','aria-hidden':'true',hidden:''}));
  const full=()=>document.documentElement.requestFullscreen?.().catch(()=>{});
  return h('article',{class:'live-audience'+(valid&&s.blank?' is-blank':'')},body,(!valid||!s.blank)&&!document.fullscreenElement?btn(tr('Schermo intero','Fullscreen'),full):null)
 }
 function presenter(id){
  const l=lesson(id);if(!l)return stack(heading(tr('Live Classroom','Live Classroom'),'course'),h('p',{},tr('Seleziona una lezione.','Select a lesson.')));
  if(!liveEnabled())return stack(heading(tr('Live Classroom','Live Classroom'),'course'),h('p',{},tr('Avvia npm run serve:live e apri il sito sul PC.','Start npm run serve:live and open the site on the PC.')));
  const s=state?.session,p=state?.pair;
  const msg=problem?h('p',{role:'alert'},problem):null;
  if(!s)return stack(heading(loc(l.title),'course'),msg,panel(h('h2',{},tr('Live Classroom','Live Classroom')),h('p',{},tr('Proietta la lezione su un secondo schermo e controllala da qui.','Project the lesson on a second screen and control it here.')),btn(tr('Avvia sessione','Start session'),()=>run('start',{lessonId:id,count:frames(id).length,courseId:course().id,courseVersion:course().version,language:language()}),true,'presentation',{disabled:!state||!frames(id).length})));
  if(!sameCourse(s)||s.lessonId!==id)return stack(heading(tr('Live Classroom','Live Classroom'),'course'),msg,panel(h('p',{},tr('È già attiva un’altra sessione.','Another session is already running.')),sameCourse(s)?btn(tr('Apri sessione','Open session'),()=>goto('live/'+s.lessonId),true):null,btn(tr('Termina sessione','End session'),()=>{if(confirm(tr('Terminare la sessione?','End the session?')))command('end')})));
  const jump=h('select',{'aria-label':tr('Schermata','Frame'),onChange:e=>command('goto',{index:Number(e.target.value)})},frames(id).map((b,i)=>h('option',{value:i,selected:i===s.index},(i+1)+' · '+(loc(b.title||b.text)||tr('Schermata','Frame')) .slice(0,100))));
  const noteKey=s.id+'/'+s.index,area=h('textarea',{class:'live-notes','aria-label':tr('Note private del docente','Private presenter notes'),onInput:e=>notes.set(noteKey,e.target.value)});area.value=notes.get(noteKey)||'';
  const open=()=>window.open(location.pathname+'#live-screen','learning-cri-projection','popup');
  return stack(heading(loc(l.title),'course'),msg,panel(h('div',{class:'live-controls'},btn(tr('Apri proiezione','Open projection'),open,true,'presentation'),h('strong',{},(s.index+1)+' / '+s.count),jump,btn(tr('Indietro','Previous'),()=>command('previous'),false,'arrow-left',{disabled:s.index===0}),btn(tr('Avanti','Next'),()=>command('next'),true,'arrow-right',{disabled:s.index===s.count-1})),h('div',{class:'live-controls'},btn(s.revealed?tr('Nascondi risposta','Hide answer'):tr('Mostra risposta','Reveal answer'),()=>command('reveal')),btn(s.blank?tr('Riattiva schermo','Restore screen'):tr('Oscura schermo','Blank screen'),()=>command('blank')),h('strong',{id:'live-presenter-timer'},time(s.elapsed)),btn(s.timerStarted===null?tr('Avvia timer','Start timer'):tr('Pausa timer','Pause timer'),()=>command('timer')),btn(tr('Azzera','Reset'),()=>command('reset-timer')))),
   h('div',{class:'two-grid'},panel(h('h2',{},tr('Schermata attuale','Current frame')),h('div',{class:'live-frame'},frame(id,s.index,s.revealed))),panel(h('h2',{},tr('Schermata successiva','Next frame')),s.index+1<s.count?frame(id,s.index+1,false):h('p',{},tr('Fine lezione','End of lesson')))),
   panel(h('h2',{},tr('Note del docente','Presenter notes')),h('p',{class:'small muted'},tr('Note temporanee, visibili soltanto qui.','Temporary notes, visible only here.')),area),
   panel(h('h2',{},tr('Controllo da smartphone','Phone remote')),p?.enabled?stack(h('p',{class:'small muted'},tr('Usa solo una rete locale fidata. Il collegamento HTTP non è cifrato.','Use a trusted local network only. HTTP is not encrypted.')),p.urls.map(url=>h('div',{class:'live-pair-row'},p.pin?qrElement(url,tr('QR per collegare lo smartphone','QR to connect smartphone')):null,h('p',{class:'live-pair-url'},url))),p.pin?h('strong',{class:'live-phone-count'},p.pin):null,p.pending?h('p',{role:'status'},tr('Richiesta di associazione ricevuta.','Pairing request received.')):null,p.connected?h('p',{role:'status'},tr('Smartphone connesso','Phone connected')):null,actions(btn(tr('Genera codice','Generate code'),()=>run('pair-open',{})),p.pending?btn(tr('Conferma dispositivo','Approve device'),()=>run('approve',{}),true):null,(p.connected||p.pending||p.pin)?btn(tr('Revoca accesso','Revoke access'),()=>run('revoke',{})):null)):h('p',{},tr('Avvia l’host con CRI_LIVE_LAN=1 per abilitare il collegamento.','Start the host with CRI_LIVE_LAN=1 to enable remote control.'))),
   actions(btn(tr('Termina sessione','End session'),()=>{if(confirm(tr('Terminare la sessione?','End the session?'))){notes.clear();command('end')}})));
 }
 document.addEventListener('keydown',e=>{if(activePage==='live-screen'&&e.key.toLowerCase()==='f'){document.documentElement.requestFullscreen?.().catch(()=>{});return}if(activePage!=='live'||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('input,textarea,select,button,[contenteditable]'))return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();command(e.key==='ArrowRight'?'next':'previous')}});
 document.addEventListener('fullscreenchange',()=>{if(activePage==='live-screen')update(true)});
 return {mount,unmount,presenter,screen};
}

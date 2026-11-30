import {withBreakClock,breakText,attachBreakControl} from './live-cloud-break.js?v=0.5.80';
import {createInkModel,paintInk,inkKey,pinchViewport,clampViewport,slidePoint,connectionHealth} from './live-cloud-ink.js?v=0.5.80';
import {createLaserLink,LASER_INTERVAL} from './live-cloud-laser.js?v=0.5.80';
import {phoneRequest,liveToken,liveTokenPattern,timerText,fetchPreview,phoneLaserSignal} from './live-cloud-api.js?v=0.5.74';
import {makePreviewFrame,previewKey} from './live-cloud-slides.js';
const $=id=>document.getElementById(id);
const labels={it:{connecting:'Collegamento…',pending:'In attesa di approvazione dal computer.',approved:'Smartphone collegato.',disconnected:'Sessione terminata. Scansiona un nuovo QR.',error:'Connessione interrotta. Riconnessione…',invalid:'QR scaduto, non valido o già utilizzato. Richiedine uno nuovo.',previous:'Precedente',next:'Continua',reveal:'Risposta',blank:'Schermo nero',timer:'Timer',resetTimer:'Azzera timer',laser:'Puntatore',instructions:'Tocca o trascina per puntare. Nascondi per spegnerlo.',disconnect:'Disconnetti',hidePointer:'Nascondi',tools:'Strumenti',holdHint:'Tieni premuto per l’anteprima.',loadingPreview:'Caricamento anteprima…',noPreview:'Anteprima non disponibile',blankPreview:'Proiezione oscurata'},en:{connecting:'Connecting…',pending:'Waiting for computer approval.',approved:'Phone connected.',disconnected:'Session ended. Scan a new QR.',error:'Connection interrupted. Reconnecting…',invalid:'QR expired, invalid or already used. Request a new one.',previous:'Previous',next:'Next',reveal:'Answer',blank:'Blank screen',timer:'Timer',resetTimer:'Reset timer',laser:'Pointer',instructions:'Tap or drag to point. Hide to switch it off.',disconnect:'Disconnect',hidePointer:'Hide',tools:'Tools',holdHint:'Hold for a preview.',loadingPreview:'Loading preview…',noPreview:'Preview unavailable',blankPreview:'Projection blanked'}};
let lang=navigator.language?.startsWith('en')?'en':'it',status='connecting',state=null,token=null,busy=false,offline=true,pollTimer,stopped=false,pointerOn=false,pointerDirty=false,pointerAt=0,x=.5,y=.5,gesture=null,pending=null,pointerHide=false,blankIntent=null;
let lastUpdate=-Infinity,mode='pointer',viewport={z:1,x:0,y:0},pinch=null,multiTouch=false,timerHold=null;
const touches=new Map(),ink=createInkModel();
let preview=null,loadedKey=null,loadingKey=null,previewCleanup=null,holdCleanup=null,renderedKey=null,hold=null;
const key='learning-cri-live-phone-v1',buttons=[...document.querySelectorAll('[data-command]')],pad=$('laser-pad');
function tr(k){return labels[lang][k]||k}
const extra={it:{connection:'Connessione',close:'Chiudi',pen:'Penna',penUnavailable:'Penna — richiede WebRTC',undo:'Annulla tratto',clear:'Cancella disegno',preview:'Anteprima proiezione',timerStart:'Avvia timer',timerPause:'Pausa timer',timerReset:'Azzera timer'},en:{connection:'Connection',close:'Close',pen:'Pen',penUnavailable:'Pen — requires WebRTC',undo:'Undo stroke',clear:'Clear drawing',preview:'Projection preview',timerStart:'Start timer',timerPause:'Pause timer',timerReset:'Reset timer'}};
Object.assign(labels.it,extra.it);Object.assign(labels.en,extra.en);
const labelButton=(id,key)=>{const b=$(id),l=tr(key);b.title=l;b.setAttribute('aria-label',l)};
function translate(){document.documentElement.lang=lang;for(const e of document.querySelectorAll('[data-label]'))e.textContent=tr(e.dataset.label);$('lang').textContent=lang==='it'?'English':'Italiano';pad.setAttribute('aria-label',tr('preview'));for(const [id,k] of Object.entries({'connection':'connection','connection-close':'close','pointer-tool':'laser','pen-tool':'pen','tools-toggle':'tools','reveal-tool':'reveal','undo-ink':'undo','clear-ink':'clear'}))labelButton(id,k);message(status);renderPreview(true);updateTools()}
function message(k){
 const label=tr(k)+(k==='approved'?(laserLink.ready()?' · WebRTC':lang==='it'?' · Compatibilità HTTP':' · HTTP fallback'):'');
 status=k;if($('status').textContent!==label)$('status').textContent=label;
 $('initial-status').hidden=state?.phone==='approved';if(k!=='approved')$('initial-status').textContent=tr(k);
 updateHealth();
}
function updateHealth(){const health=connectionHealth({approved:state?.phone==='approved',stopped,age:performance.now()-lastUpdate});if($('connection').dataset.health!==health)$('connection').dataset.health=health}
function updateTools(){
 const enabled=active()&&laserLink.inkReady()&&!state.blank&&!state.pauseUntil;
 $('pen-tool').disabled=!enabled;labelButton('pen-tool',enabled?'pen':'penUnavailable');
 if(!enabled&&mode==='pen'){resetGesture();mode='pointer';ink.clear();redrawInk()}
 $('pointer-tool').setAttribute('aria-pressed',String(mode==='pointer'));$('pen-tool').setAttribute('aria-pressed',String(mode==='pen'));
 $('pointer-tool').disabled=!active()||!!state?.pauseUntil;$('ink-actions').hidden=mode!=='pen';
 $('undo-ink').disabled=!enabled||!ink.lines.length;$('clear-ink').disabled=!enabled||!ink.lines.length;
 const running=!!state?.timerStarted;document.querySelector('.live-timer-play').hidden=running;document.querySelector('.live-timer-pause').hidden=!running;
 $('timer-tool').setAttribute('aria-pressed',String(running));labelButton('timer-tool',running?'timerPause':'timerStart');
 $('reveal-tool').setAttribute('aria-pressed',String(!!state?.revealed));
 $('break-tool').setAttribute('aria-pressed',String(!!state?.pauseUntil));$('break-tool').disabled=!active();$('break-tool').title=state?.pauseUntil?(lang==='it'?'Termina pausa':'End break'):(lang==='it'?'Pausa':'Break')+' · '+(state?.pauseMinutes||5)+' min';$('break-tool').setAttribute('aria-label',$('break-tool').title);$('break-preset').textContent=state?.pauseUntil?breakText(state):(state?.pauseMinutes||5)+'′';
}
function remember(v){try{if(v)sessionStorage.setItem(key,v);else sessionStorage.removeItem(key)}catch{}}
function active(){return state?.phone==='approved'&&!stopped&&!offline}
const laserLink=createLaserLink({role:'phone',annotations:true,signal:(a,g,s)=>phoneLaserSignal(token,a,g,s)});
const directTimer=setInterval(()=>{if(active()){laserLink.send({on:pointerOn&&!document.hidden,x,y});if(!document.hidden)laserLink.sendInk(ink.lines,ink.version)}},LASER_INTERVAL);
function clearHold(){if(!hold)return;clearTimeout(hold.timer);holdCleanup?.();holdCleanup=null;$('hold-tooltip').hidden=true;$('hold-backdrop').hidden=true;$('hold-preview').replaceChildren();hold=null}
function renderPreview(force=false){
 const k=previewKey(state),show=active()&&!state.blank&&!state.pauseUntil&&loadedKey===k&&preview?.current;
 const renderKey=show?k:state?.pauseUntil?'break':state?.blank?'blank':'missing';
 if(force||renderedKey!==renderKey){previewCleanup?.();previewCleanup=null;$('current-preview').replaceChildren();if(show)previewCleanup=makePreviewFrame($('current-preview'),preview.current);renderedKey=renderKey}
 const msg=$('preview-message');msg.hidden=!!show;msg.dataset.break=String(!!state?.pauseUntil);msg.textContent=state?.pauseUntil?(lang==='it'?'Pausa':'Break')+'\n'+breakText(state):tr(state?.blank?'blankPreview':loadedKey===k?'noPreview':'loadingPreview');
}
function draw(){
 const approved=state?.phone==='approved';
 $('controller').hidden=!approved;$('disconnect').hidden=!token||stopped;
 // Polling and laser packets do not alter native disabled or repaint the controls.
 for(const b of buttons){const a=b.dataset.command,disabled=!active()||!!state?.pauseUntil||(a==='previous'&&state.index===0)||(a==='next'&&state.index>=state.count-1);if(b.disabled!==disabled)b.disabled=disabled}
 $('blank-switch').checked=blankIntent??!!state?.blank;$('blank-switch').disabled=!active()||!!state?.pauseUntil;
 updateTools();
 const ready=!!(active()&&!state.blank&&!state.pauseUntil&&preview?.current&&loadedKey===previewKey(state));
 pad.tabIndex=ready?0:-1;pad.dataset.disabled=String(!ready);
 $('position').textContent=approved?(state.index+1)+' / '+state.count:'—';$('timer').textContent=timerText(state);
 $('pad-dot').hidden=!pointerOn||!ready;renderPreview();
}
function resetPointer(sendHide=false){pointerOn=false;pointerDirty=false;gesture=null;pointerHide=sendHide;$('pad-dot').hidden=true;if(sendHide)laserLink.send({on:false,x,y})}
function stop(k){laserLink.close();clearInterval(directTimer);stopped=true;clearTimeout(pollTimer);token=null;remember(null);state=null;pending=null;blankIntent=null;resetPointer();resetGesture();ink.clear();redrawInk();clearHold();cancelTimerHold();breakControl.close();preview=null;loadedKey=null;offline=true;message(k);draw()}
function accept(s){
 const old=previewKey(state),oldBlank=state?.blank,oldPause=state?.pauseUntil,oldInk=inkKey(state);state=withBreakClock(s);offline=false;lastUpdate=performance.now();
 if(oldInk!==inkKey(s)){resetGesture();ink.clear();redrawInk();resetViewport()}
 if(old!==previewKey(state)||oldBlank!==s.blank||oldPause!==s.pauseUntil){resetPointer();resetGesture();clearHold();if(old!==previewKey(state)){preview=null;loadedKey=null}}
 laserLink.update(s);void laserLink.sync();message(s.phone==='approved'?'approved':'pending');draw();void updatePreview();
}
async function updatePreview(){
 const k=previewKey(state);if(!active()||!k||loadedKey===k||loadingKey)return;
 const requested=state;loadingKey=k;
 try{const frames=await fetchPreview(token,requested);if(!stopped&&previewKey(state)===k&&frames&&typeof frames.current==='string'){preview=frames;loadedKey=k;draw()}}
 catch(e){if(e.status===401||e.status===403)stop('disconnected')}
 finally{loadingKey=null}
}
function schedule(delay=700){clearTimeout(pollTimer);if(!stopped&&token)pollTimer=setTimeout(pump,delay)}
async function pump(){
 if(stopped||!token)return;
 if(busy){schedule(80);return}
 let a='state',data={};
 if(active()&&pending){({a,data}=pending);pending=null}
 else if(active()&&pointerHide){a='hide';pointerHide=false}
 else if(active()&&!laserLink.ready()&&pointerOn&&!state.blank&&!state.pauseUntil&&performance.now()-pointerAt>=(pointerDirty?220:650)){a='pointer';data={x,y};pointerDirty=false;pointerAt=performance.now()}
 if(a==='blank'&&state.blank===blankIntent){blankIntent=null;a='state'}
 busy=true;
 try{const result=await phoneRequest(a,token,a==='state'?{}:{revision:state.revision,...data});if(stopped)return;if(a==='blank')blankIntent=null;accept(result)}
 catch(e){if(stopped)return;if(a==='blank')blankIntent=null;if(e.status===401||e.status===403){stop('disconnected');return}
  // A stale revision can result from a simultaneous presenter command; refresh without flashing.
  if(e.status!==409&&e.status!==400){offline=true;laserLink.close();blankIntent=null;resetPointer();resetGesture();ink.clear();redrawInk();clearHold();cancelTimerHold();message('error')}draw()
 }
 finally{busy=false}
 schedule(pending||pointerHide?0:pointerOn&&!laserLink.ready()?Math.max(30,(pointerDirty?220:650)-(performance.now()-pointerAt)):700);
}
function send(a,data={}){if(!active()||(state.pauseUntil&&a!=='pause'))return;if(pending?.a==='blank'&&a!=='blank')return;if(a==='next'||a==='previous'||a==='blank'||a==='pause'){resetPointer(true);resetGesture()}pending={a,data};schedule(0)}
function showPointer(nx,ny){if(!active()||state.blank||state.pauseUntil||loadedKey!==previewKey(state)||!preview?.current)return;x=Math.max(0,Math.min(1,nx));y=Math.max(0,Math.min(1,ny));pointerOn=true;pointerDirty=true;pointerHide=false;const dot=$('pad-dot');dot.hidden=false;dot.style.left=x*100+'%';dot.style.top=y*100+'%';if(laserLink.ready()){laserLink.send({on:true,x,y})}else if(!busy)schedule(Math.max(0,220-(performance.now()-pointerAt)))}
function hide(){resetPointer(true);if(!laserLink.ready())schedule(0);else{pointerHide=false;for(const delay of [65,140,220])setTimeout(()=>{if(!pointerOn&&active())laserLink.send({on:false,x,y,repeat:true})},delay)}draw()}
function redrawInk(){paintInk($('phone-ink'),ink.lines);$('undo-ink').disabled=!ink.lines.length;$('clear-ink').disabled=!ink.lines.length}
function updateViewport(){const el=$('slide-viewport');el.style.transform='translate('+viewport.x+'px,'+viewport.y+'px) scale('+viewport.z+')'}
function resetViewport(){viewport={z:1,x:0,y:0};updateViewport()}
function local(e){const r=pad.getBoundingClientRect();return {x:e.clientX-r.left-pad.clientLeft,y:e.clientY-r.top-pad.clientTop}}
function slide(p){return slidePoint(p,viewport,pad.clientWidth,pad.clientHeight)}
function midpoint(a,b){return {x:(a.x+b.x)/2,y:(a.y+b.y)/2}}
function distance(a,b){return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
function resetGesture(){if(mode==='pen'){ink.cancel();redrawInk()}touches.clear();gesture=null;pinch=null;multiTouch=false}
function startPinch(){const [a,b]=[...touches.values()];pinch={viewport:{...viewport},center:midpoint(a,b),distance:distance(a,b)};multiTouch=true;hide();ink.cancel();redrawInk()}
pad.addEventListener('pointerdown',e=>{
 if(pad.dataset.disabled==='true'||e.button!==0)return;e.preventDefault();
 touches.set(e.pointerId,local(e));try{pad.setPointerCapture(e.pointerId)}catch{}
 if(touches.size===2){startPinch();return}if(touches.size!==1||multiTouch)return;
 gesture=e.pointerId;const p=slide(touches.get(e.pointerId));if(mode==='pen'&&laserLink.inkReady()){ink.begin(p);redrawInk()}else if(mode==='pointer')showPointer(p.x,p.y);
});
pad.addEventListener('pointermove',e=>{
 if(!touches.has(e.pointerId))return;touches.set(e.pointerId,local(e));
 if(touches.size>=2){if(!pinch)startPinch();const [a,b]=[...touches.values()];viewport=pinchViewport(pinch.viewport,pinch.center,midpoint(a,b),distance(a,b)/pinch.distance,pad.clientWidth,pad.clientHeight);updateViewport();return}
 if(multiTouch||gesture!==e.pointerId)return;
 const p=slide(touches.get(e.pointerId));if(mode==='pen'&&laserLink.inkReady()){ink.add(p);redrawInk()}else if(mode==='pointer')showPointer(p.x,p.y);
});
function endGesture(e){
 if(!touches.has(e.pointerId))return;touches.delete(e.pointerId);
 if(multiTouch){if(touches.size>=2)startPinch();else pinch=null;if(!touches.size)multiTouch=false;return}
 if(gesture!==e.pointerId)return;gesture=null;
 if(mode==='pen'){if(e.type==='pointerup')ink.end();else ink.cancel();redrawInk();laserLink.sendInk(ink.lines,ink.version)}
 else hide();
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(type,endGesture);
pad.addEventListener('keydown',e=>{if(pad.dataset.disabled==='true'||mode!=='pointer')return;if(e.key==='Escape'){e.preventDefault();hide();return}const d={ArrowLeft:[-.04,0],ArrowRight:[.04,0],ArrowUp:[0,-.04],ArrowDown:[0,.04]}[e.key];if(d){e.preventDefault();showPointer(x+d[0],y+d[1])}});
pad.addEventListener('keyup',e=>{if(e.key.startsWith('Arrow'))hide()});
new ResizeObserver(()=>{viewport=clampViewport(viewport,pad.clientWidth,pad.clientHeight);updateViewport()}).observe(pad);
function selectMode(next){if(next==='pen'&&!laserLink.inkReady())return;hide();resetGesture();mode=next;updateTools()}
$('pointer-tool').addEventListener('click',()=>selectMode('pointer'));$('pen-tool').addEventListener('click',()=>selectMode('pen'));
$('undo-ink').addEventListener('click',()=>{ink.undo();redrawInk();laserLink.sendInk(ink.lines,ink.version)});
$('clear-ink').addEventListener('click',()=>{ink.clear();redrawInk();laserLink.sendInk(ink.lines,ink.version)});
$('tools-toggle').addEventListener('click',()=>{const open=$('tool-cascade').hidden;$('tool-cascade').hidden=!open;$('tools-toggle').setAttribute('aria-expanded',String(open));if(!open&&timerHold){timerSuppress=true;cancelTimerHold()}});
$('blank-switch').addEventListener('change',()=>{if(!active()||blankIntent!==null){$('blank-switch').checked=blankIntent??!!state?.blank;return}blankIntent=$('blank-switch').checked;send('blank')});
for(const b of buttons){
 const a=b.dataset.command;
 if(a==='timer')continue;if(a!=='previous'&&a!=='next'){b.addEventListener('click',()=>send(a));continue}
 let suppressClick=false;
 b.addEventListener('pointerdown',e=>{
  if(b.disabled||!e.isPrimary||e.button!==0)return;clearHold();suppressClick=false;
  const entry={id:e.pointerId,button:b,a,fired:false};hold=entry;
  try{b.setPointerCapture(e.pointerId)}catch{}
  entry.timer=setTimeout(()=>{if(hold!==entry)return;entry.fired=true;suppressClick=true;const m=loadedKey===previewKey(state)?preview?.[a]:null;$('hold-title').textContent=tr(a);$('hold-tooltip').hidden=false;$('hold-backdrop').hidden=false;holdCleanup?.();holdCleanup=null;if(m)holdCleanup=makePreviewFrame($('hold-preview'),m);else $('hold-preview').textContent=tr('noPreview')},450);
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,e=>{if(hold?.button===b&&hold.id===e.pointerId){if(type!=='pointerup')suppressClick=true;clearHold()}});
 b.addEventListener('contextmenu',e=>e.preventDefault());
 b.addEventListener('click',e=>{if(suppressClick){suppressClick=false;e.preventDefault();return}send(a)});
 b.addEventListener('keydown',e=>{if(e.key==='Escape')clearHold()});
}
const breakControl=attachBreakControl($('break-tool'),{tr:(it,en)=>lang==='en'?en:it,state:()=>state,toggle:()=>send('pause'),select:minutes=>send('pause-duration',{minutes})});
const timerButton=$('timer-tool');
let timerSuppress=false;
function cancelTimerHold(){timerButton.classList.remove('reset-complete');if(!timerHold)return;clearTimeout(timerHold.timeout);timerHold=null;timerButton.classList.remove('holding')}
timerButton.addEventListener('pointerdown',e=>{
 if(timerButton.disabled||!e.isPrimary||e.button!==0)return;cancelTimerHold();timerSuppress=false;timerButton.classList.remove('reset-complete');timerButton.setPointerCapture(e.pointerId);
 const entry={id:e.pointerId};timerHold=entry;timerButton.classList.add('holding');entry.timeout=setTimeout(()=>{if(timerHold!==entry)return;timerSuppress=true;send('reset-timer');timerButton.classList.add('reset-complete');timerHold=null;timerButton.classList.remove('holding')},3000);
});
for(const type of ['pointerup','pointercancel','lostpointercapture'])timerButton.addEventListener(type,e=>{if(timerHold?.id===e.pointerId){if(type!=='pointerup')timerSuppress=true;cancelTimerHold()}else if(timerSuppress)timerButton.classList.remove('reset-complete')});
timerButton.addEventListener('contextmenu',e=>e.preventDefault());
timerButton.addEventListener('click',e=>{timerButton.classList.remove('reset-complete');if(timerSuppress){timerSuppress=false;e.preventDefault();return}send('timer')});
timerButton.addEventListener('keydown',e=>{if(e.key==='Escape'){timerSuppress=true;cancelTimerHold()}});
$('connection').addEventListener('click',()=>{if(!$('connection-dialog').open)$('connection-dialog').showModal()});
$('connection-close').addEventListener('click',()=>$('connection-dialog').close());
$('connection-dialog').addEventListener('click',e=>{if(e.target===$('connection-dialog'))$('connection-dialog').close()});
$('lang').addEventListener('click',()=>{lang=lang==='it'?'en':'it';translate()});
$('disconnect').addEventListener('click',async()=>{if(!token)return;$('connection-dialog').close();const t=token;stop('disconnected');try{await phoneRequest('disconnect',t)}catch{}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){resetPointer(true);resetGesture();clearHold();cancelTimerHold();schedule(0)}});
window.addEventListener('pagehide',()=>{laserLink.close();clearInterval(directTimer)});
setInterval(()=>{if(state)$('timer').textContent=timerText(state);if(active()){message('approved');updateTools();if(state?.pauseUntil)renderPreview()}else updateHealth()},200);
async function init(){
 translate();const pair=location.hash.slice(1);
 if(pair){
  history.replaceState(null,'',location.pathname);
  if(!liveTokenPattern.test(pair)){stop('invalid');return}
  token=liveToken();remember(token);busy=true;
  try{accept(await phoneRequest('claim',pair,{phoneToken:token}));schedule(250)}
  catch(e){if(e.status===401||e.status===403||e.status===400)stop('invalid');else{message('error');schedule(300)}}
  finally{busy=false;draw()}return;
 }
 try{token=sessionStorage.getItem(key)}catch{}
 if(!token||!liveTokenPattern.test(token)){stop('invalid');return}await pump();
}
init();

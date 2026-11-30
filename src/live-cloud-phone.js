import {createLaserLink,LASER_INTERVAL} from './live-cloud-laser.js?v=0.5.69';
import {phoneRequest,liveToken,liveTokenPattern,timerText,fetchPreview,phoneLaserSignal} from './live-cloud-api.js?v=0.5.69';
import {makePreviewFrame,previewKey} from './live-cloud-slides.js';
const $=id=>document.getElementById(id);
const labels={it:{connecting:'Collegamento…',pending:'In attesa di approvazione dal computer.',approved:'Smartphone collegato.',disconnected:'Sessione terminata. Scansiona un nuovo QR.',error:'Connessione interrotta. Riconnessione…',invalid:'QR scaduto, non valido o già utilizzato. Richiedine uno nuovo.',previous:'Precedente',next:'Continua',reveal:'Risposta',blank:'Schermo nero',timer:'Timer',resetTimer:'Azzera timer',laser:'Puntatore',instructions:'Tocca o trascina per puntare. Nascondi per spegnerlo.',disconnect:'Disconnetti',hidePointer:'Nascondi',tools:'Strumenti',holdHint:'Tieni premuto per l’anteprima.',loadingPreview:'Caricamento anteprima…',noPreview:'Anteprima non disponibile',blankPreview:'Proiezione oscurata'},en:{connecting:'Connecting…',pending:'Waiting for computer approval.',approved:'Phone connected.',disconnected:'Session ended. Scan a new QR.',error:'Connection interrupted. Reconnecting…',invalid:'QR expired, invalid or already used. Request a new one.',previous:'Previous',next:'Next',reveal:'Answer',blank:'Blank screen',timer:'Timer',resetTimer:'Reset timer',laser:'Pointer',instructions:'Tap or drag to point. Hide to switch it off.',disconnect:'Disconnect',hidePointer:'Hide',tools:'Tools',holdHint:'Hold for a preview.',loadingPreview:'Loading preview…',noPreview:'Preview unavailable',blankPreview:'Projection blanked'}};
let lang=navigator.language?.startsWith('en')?'en':'it',status='connecting',state=null,token=null,busy=false,offline=true,pollTimer,stopped=false,pointerOn=false,pointerDirty=false,pointerAt=0,x=.5,y=.5,gesture=null,pending=null,pointerHide=false,blankIntent=null;
let preview=null,loadedKey=null,loadingKey=null,previewCleanup=null,holdCleanup=null,renderedKey=null,hold=null;
const key='learning-cri-live-phone-v1',buttons=[...document.querySelectorAll('[data-command]')],pad=$('laser-pad');
function tr(k){return labels[lang][k]||k}
function translate(){document.documentElement.lang=lang;for(const e of document.querySelectorAll('[data-label]'))e.textContent=tr(e.dataset.label);$('lang').textContent=lang==='it'?'English':'Italiano';pad.setAttribute('aria-label',tr('laser'));message(status);renderPreview(true)}
function message(k){const label=tr(k)+(k==='approved'?(laserLink.ready()?' · WebRTC':lang==='it'?' · Compatibilità HTTP':' · HTTP fallback'):'');if(status===k&&$('status').textContent===label)return;status=k;$('status').textContent=label}
function remember(v){try{if(v)sessionStorage.setItem(key,v);else sessionStorage.removeItem(key)}catch{}}
function active(){return state?.phone==='approved'&&!stopped&&!offline}
const laserLink=createLaserLink({role:'phone',signal:(a,g,s)=>phoneLaserSignal(token,a,g,s)});
const directTimer=setInterval(()=>{if(active()){laserLink.send({on:pointerOn&&!document.hidden,x,y});message('approved')}},LASER_INTERVAL);
function clearHold(){if(!hold)return;clearTimeout(hold.timer);holdCleanup?.();holdCleanup=null;$('hold-tooltip').hidden=true;$('hold-preview').replaceChildren();hold=null}
function renderPreview(force=false){
 const k=previewKey(state),show=active()&&!state.blank&&loadedKey===k&&preview?.current;
 const renderKey=show?k:state?.blank?'blank':'missing';
 if(force||renderedKey!==renderKey){previewCleanup?.();previewCleanup=null;$('current-preview').replaceChildren();if(show)previewCleanup=makePreviewFrame($('current-preview'),preview.current);renderedKey=renderKey}
 const msg=$('preview-message');msg.hidden=!!show;msg.textContent=tr(state?.blank?'blankPreview':loadedKey===k?'noPreview':'loadingPreview');
}
function draw(){
 const approved=state?.phone==='approved';
 $('controller').hidden=!approved;$('disconnect').hidden=!token||stopped;
 // Polling and laser packets do not alter native disabled or repaint the controls.
 for(const b of buttons){const a=b.dataset.command,disabled=!active()||(a==='previous'&&state.index===0)||(a==='next'&&state.index>=state.count-1);if(b.disabled!==disabled)b.disabled=disabled}
 $('blank-switch').checked=blankIntent??!!state?.blank;$('blank-switch').disabled=!active();
 $('hide-pointer').disabled=!active()||!pointerOn;
 const ready=!!(active()&&!state.blank&&preview?.current&&loadedKey===previewKey(state));
 pad.tabIndex=ready?0:-1;pad.dataset.disabled=String(!ready);
 $('position').textContent=approved?(state.index+1)+' / '+state.count:'—';$('timer').textContent=timerText(state);
 $('pad-dot').hidden=!pointerOn||!ready;renderPreview();
}
function resetPointer(sendHide=false){pointerOn=false;pointerDirty=false;gesture=null;pointerHide=sendHide;$('pad-dot').hidden=true}
function stop(k){laserLink.close();clearInterval(directTimer);stopped=true;clearTimeout(pollTimer);token=null;remember(null);state=null;pending=null;blankIntent=null;resetPointer();clearHold();preview=null;loadedKey=null;offline=true;message(k);draw()}
function accept(s){
 const old=previewKey(state),oldBlank=state?.blank;state=s;offline=false;
 if(old!==previewKey(state)||oldBlank!==s.blank){resetPointer();clearHold();if(old!==previewKey(state)){preview=null;loadedKey=null}}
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
 else if(active()&&!laserLink.ready()&&pointerOn&&!state.blank&&performance.now()-pointerAt>=(pointerDirty?220:650)){a='pointer';data={x,y};pointerDirty=false;pointerAt=performance.now()}
 if(a==='blank'&&state.blank===blankIntent){blankIntent=null;a='state'}
 busy=true;
 try{const result=await phoneRequest(a,token,a==='state'?{}:{revision:state.revision,...data});if(stopped)return;if(a==='blank')blankIntent=null;accept(result)}
 catch(e){if(stopped)return;if(a==='blank')blankIntent=null;if(e.status===401||e.status===403){stop('disconnected');return}
  // A stale revision can result from a simultaneous presenter command; refresh without flashing.
  if(e.status!==409&&e.status!==400){offline=true;laserLink.close();blankIntent=null;resetPointer();clearHold();message('error')}draw()
 }
 finally{busy=false}
 schedule(pending||pointerHide?0:pointerOn&&!laserLink.ready()?Math.max(30,(pointerDirty?220:650)-(performance.now()-pointerAt)):700);
}
function send(a){if(!active())return;if(pending?.a==='blank'&&a!=='blank')return;if(a==='next'||a==='previous'||a==='blank')resetPointer();pending={a,data:{}};schedule(0)}
function showPointer(nx,ny){if(!active()||state.blank||loadedKey!==previewKey(state)||!preview?.current)return;x=Math.max(0,Math.min(1,nx));y=Math.max(0,Math.min(1,ny));pointerOn=true;pointerDirty=true;pointerHide=false;const dot=$('pad-dot');dot.hidden=false;dot.style.left=x*100+'%';dot.style.top=y*100+'%';$('hide-pointer').disabled=false;if(laserLink.ready()){laserLink.send({on:true,x,y})}else if(!busy)schedule(Math.max(0,220-(performance.now()-pointerAt)))}
function hide(){resetPointer(true);laserLink.send({on:false,x,y});draw();schedule(0)}
function position(e){const r=pad.getBoundingClientRect();showPointer((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}
pad.addEventListener('pointerdown',e=>{if(pad.dataset.disabled==='true')return;gesture=e.pointerId;pad.setPointerCapture(e.pointerId);position(e)});
pad.addEventListener('pointermove',e=>{if(gesture===e.pointerId)position(e)});
// Release stops dragging, not the laser. A heartbeat keeps the last coordinate visible.
for(const type of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(type,e=>{if(gesture===e.pointerId)gesture=null});
pad.addEventListener('keydown',e=>{if(pad.dataset.disabled==='true')return;if(e.key==='Escape'){e.preventDefault();hide();return}const d={ArrowLeft:[-.04,0],ArrowRight:[.04,0],ArrowUp:[0,-.04],ArrowDown:[0,.04]}[e.key];if(d){e.preventDefault();showPointer(x+d[0],y+d[1])}});
$('hide-pointer').addEventListener('click',hide);$('blank-switch').addEventListener('change',()=>{if(!active()||blankIntent!==null){$('blank-switch').checked=blankIntent??!!state?.blank;return}blankIntent=$('blank-switch').checked;send('blank')});
for(const b of buttons){
 const a=b.dataset.command;
 if(a!=='previous'&&a!=='next'){b.addEventListener('click',()=>send(a));continue}
 let suppressClick=false;
 b.addEventListener('pointerdown',e=>{
  if(b.disabled||!e.isPrimary||e.button!==0)return;clearHold();suppressClick=false;
  const entry={id:e.pointerId,button:b,a,fired:false};hold=entry;
  try{b.setPointerCapture(e.pointerId)}catch{}
  entry.timer=setTimeout(()=>{if(hold!==entry)return;entry.fired=true;suppressClick=true;const m=loadedKey===previewKey(state)?preview?.[a]:null;$('hold-title').textContent=tr(a);$('hold-tooltip').hidden=false;holdCleanup?.();holdCleanup=null;if(m)holdCleanup=makePreviewFrame($('hold-preview'),m);else $('hold-preview').textContent=tr('noPreview')},450);
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,e=>{if(hold?.button===b&&hold.id===e.pointerId){if(type!=='pointerup')suppressClick=true;clearHold()}});
 b.addEventListener('contextmenu',e=>e.preventDefault());
 b.addEventListener('click',e=>{if(suppressClick){suppressClick=false;e.preventDefault();return}send(a)});
 b.addEventListener('keydown',e=>{if(e.key==='Escape')clearHold()});
}
$('lang').addEventListener('click',()=>{lang=lang==='it'?'en':'it';translate()});
$('disconnect').addEventListener('click',async()=>{if(!token)return;const t=token;stop('disconnected');try{await phoneRequest('disconnect',t)}catch{}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){resetPointer(true);laserLink.send({on:false,x,y});clearHold();schedule(0)}});
window.addEventListener('pagehide',()=>{laserLink.close();clearInterval(directTimer)});
setInterval(()=>{if(state)$('timer').textContent=timerText(state)},500);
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

import {phoneRequest,liveToken,liveTokenPattern,timerText} from './live-cloud-api.js';
const $=id=>document.getElementById(id);
const labels={it:{connecting:'Collegamento…',pending:'In attesa di approvazione dal computer.',approved:'Smartphone collegato.',disconnected:'Sessione terminata. Scansiona un nuovo QR.',error:'Connessione interrotta. Riconnessione…',invalid:'QR scaduto, non valido o già utilizzato. Richiedine uno nuovo.',previous:'Precedente',next:'Continua',reveal:'Risposta',blank:'Schermo nero',timer:'Timer',resetTimer:'Azzera timer',laser:'Puntatore',instructions:'Tocca o trascina nell’area; usa le frecce da tastiera, Esc per nascondere.',disconnect:'Disconnetti'},en:{connecting:'Connecting…',pending:'Waiting for computer approval.',approved:'Phone connected.',disconnected:'Session ended. Scan a new QR.',error:'Connection interrupted. Reconnecting…',invalid:'QR expired, invalid or already used. Request a new one.',previous:'Previous',next:'Next',reveal:'Answer',blank:'Blank screen',timer:'Timer',resetTimer:'Reset timer',laser:'Pointer',instructions:'Tap or drag; use keyboard arrows, Esc to hide.',disconnect:'Disconnect'}};
let lang=navigator.language?.startsWith('en')?'en':'it',status='connecting',state=null,token=null,busy=false,offline=true,pollTimer,stopped=false,pointer=null,pointerAt=0,x=.5,y=.5,gesture=null;
const key='learning-cri-live-phone-v1',buttons=[...document.querySelectorAll('[data-command]')],pad=$('laser-pad');
function tr(k){return labels[lang][k]||k}
function translate(){document.documentElement.lang=lang;for(const e of document.querySelectorAll('[data-label]'))e.textContent=tr(e.dataset.label);$('lang').textContent=lang==='it'?'English':'Italiano';pad.setAttribute('aria-label',tr('laser'));$('status').textContent=tr(status)}
function message(k){if(status===k&&$('status').textContent===tr(k))return;status=k;$('status').textContent=tr(k)}
function remember(v){try{if(v)sessionStorage.setItem(key,v);else sessionStorage.removeItem(key)}catch{}}
function draw(){
 const active=state?.phone==='approved';
 $('controller').hidden=!active;$('disconnect').hidden=!token||stopped;
 for(const b of buttons)b.disabled=!active||offline||busy;
 pad.tabIndex=active&&!offline?0:-1;pad.dataset.disabled=String(!active||offline);
 $('position').textContent=active?(state.index+1)+' / '+state.count:'—';$('timer').textContent=timerText(state);
}
function stop(k){stopped=true;clearTimeout(pollTimer);token=null;remember(null);state=null;pointer=null;offline=true;$('pad-dot').hidden=true;message(k);draw()}
function schedule(delay=900){clearTimeout(pollTimer);if(!stopped&&token)pollTimer=setTimeout(poll,delay)}
async function poll(){
 if(stopped||!token)return;
 if(busy){schedule(200);return}
 busy=true;
 try{const s=await phoneRequest('state',token);if(stopped)return;state=s;offline=false;message(s.phone==='approved'?'approved':'pending')}
 catch(e){if(stopped)return;if(e.status===401||e.status===403){stop('disconnected');return}offline=true;message('error')}
 finally{busy=false;draw()}
 if(pointer&&!offline)flushPointer();else schedule();
}
async function send(a,data={}){
 if(stopped||!token||!state||state.phone!=='approved'||offline||busy)return;
 busy=true;draw();clearTimeout(pollTimer);
 try{const result=await phoneRequest(a,token,{revision:state.revision,...data});if(stopped)return;state=result;message('approved')}
 catch(e){if(stopped)return;if(e.status===401||e.status===403){stop('disconnected');return}offline=true;message('error')}
 finally{busy=false;draw()}
 if(pointer&&!offline)flushPointer();else schedule(300);
}
function flushPointer(){
 if(!pointer||busy||offline||stopped)return;
 const elapsed=performance.now()-pointerAt;if(elapsed<250){setTimeout(flushPointer,250-elapsed);return}
 const p=pointer;pointer=null;pointerAt=performance.now();send(p.hide?'hide':'pointer',p.hide?{}:{x:p.x,y:p.y});
}
function showPointer(nx,ny){x=Math.max(0,Math.min(1,nx));y=Math.max(0,Math.min(1,ny));const dot=$('pad-dot');dot.hidden=false;dot.style.left=x*100+'%';dot.style.top=y*100+'%';pointer={x,y};flushPointer()}
function hide(){gesture=null;$('pad-dot').hidden=true;pointer={hide:true};flushPointer()}
function position(e){const r=pad.getBoundingClientRect();showPointer((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}
pad.addEventListener('pointerdown',e=>{if(offline||!state||state.phone!=='approved')return;gesture=e.pointerId;pad.setPointerCapture(e.pointerId);position(e)});
pad.addEventListener('pointermove',e=>{if(gesture===e.pointerId)position(e)});
for(const type of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(type,e=>{if(gesture===e.pointerId)hide()});
pad.addEventListener('keydown',e=>{if(offline||state?.phone!=='approved')return;if(e.key==='Escape'){e.preventDefault();hide();return}const d={ArrowLeft:[-.04,0],ArrowRight:[.04,0],ArrowUp:[0,-.04],ArrowDown:[0,.04]}[e.key];if(d){e.preventDefault();showPointer(x+d[0],y+d[1])}});
for(const b of buttons)b.addEventListener('click',()=>send(b.dataset.command));
$('lang').addEventListener('click',()=>{lang=lang==='it'?'en':'it';translate()});
$('disconnect').addEventListener('click',async()=>{if(!token)return;const t=token;stop('disconnected');try{await phoneRequest('disconnect',t)}catch{}});
setInterval(()=>{if(state)$('timer').textContent=timerText(state)},500);
async function init(){
 translate();const pair=location.hash.slice(1);
 if(pair){
  history.replaceState(null,'',location.pathname);
  if(!liveTokenPattern.test(pair)){stop('invalid');return}
  token=liveToken();remember(token);busy=true;
  try{state=await phoneRequest('claim',pair,{phoneToken:token});offline=false;message('pending');draw();schedule(250)}
  catch(e){if(e.status===401||e.status===403||e.status===400)stop('invalid');else{message('error');schedule(300)}}
  finally{busy=false;draw()}
  return;
 }
 try{token=sessionStorage.getItem(key)}catch{}
 if(!token||!liveTokenPattern.test(token)){stop('invalid');return}
 await poll();
}
init();

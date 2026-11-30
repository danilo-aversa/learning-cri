import {withBreakClock,breakText,attachBreakControl} from './live-cloud-break.js?v=0.5.80';
import {projectionWindowFeatures,attachProjectionFullscreen} from './live-cloud-projection.js?v=0.5.77';
import {paintInk} from './live-cloud-ink.js?v=0.5.80';
import {createLaserLink,createLaserPainter} from './live-cloud-laser.js?v=0.5.80';
import {teacherClient,teacherRequest,liveToken,timerText,publishPreview,teacherLaserSignal} from './live-cloud-api.js?v=0.5.74';
import {qrElement} from './live-cloud-qr.js';
import {sanitizeSlide,makePreviewFrame,previewKey,measureSlide,LIVE_WIDTH,LIVE_HEIGHT} from './live-cloud-slides.js?v=0.5.75';
export function createLiveCloud({h,btn,stack,actions,heading,goto,language,lesson,mountContent=()=>()=>{},refreshIcons=()=>{},transport={teacherClient,teacherRequest,liveToken,timerText,qrElement,publishPreview,teacherLaserSignal},platform=globalThis,slides={sanitizeSlide,makePreviewFrame,previewKey}}){
 const {teacherClient,teacherRequest,liveToken,timerText,qrElement,publishPreview,teacherLaserSignal}=transport;
 const {window,location}=platform;
 const confirm=platform.confirm.bind(platform),setTimeout=platform.setTimeout.bind(platform),clearTimeout=platform.clearTimeout.bind(platform),setInterval=platform.setInterval.bind(platform),clearInterval=platform.clearInterval.bind(platform);
 const tr=(it,en)=>language()==='en'?en:it;let ctx=null,screen=null;
 function icon(name){return h('i',{'data-lucide':name,'aria-hidden':'true',class:'icon'})}
 function iconButton(name,label,fn,cls=''){return h('button',{type:'button',class:'btn live-icon-button '+cls,title:label,'aria-label':label,onClick:fn},icon(name))}
 function openScreen(){
  if(screen&&!screen.closed){screen.focus();return screen}
  try{
   screen=window.open('about:blank','_blank',projectionWindowFeatures(window.screen));if(!screen)return null;
   const d=screen.document;d.title='Learning CRI — Classroom';d.documentElement.lang=language();
   for(const name of ['tokens.css','app.css','diagram.css','live-cloud.css']){
    const l=d.createElement('link');l.rel='stylesheet';l.href=new URL('./styles/'+name+'?v=0.5.82',location.href).href;d.head.append(l);
   }
   d.body.className='live-screen-body';
   const stage=d.createElement('main');stage.className='live-screen-stage';
   const inner=d.createElement('div');inner.className='live-screen-content';stage.append(inner);
   const ink=d.createElement('canvas');ink.className='live-ink live-projected-ink';ink.width=1280;ink.height=720;ink.setAttribute('aria-hidden','true');stage.append(ink);
   const laser=d.createElement('div');laser.className='live-laser';laser.hidden=true;stage.append(laser);
   const full=d.createElement('button');full.className='live-fullscreen';attachProjectionFullscreen(screen,full,tr);
   d.body.replaceChildren(stage,full);if(ctx)drawScreen(ctx,true);return screen;
  }catch{screen=null;return null}
 }
 function clearScreen(c=ctx){c?.laserPainter?.close();if(c){c.laserPainter=null;c.laserElement=null}c?.screenCleanup?.();if(c){c.screenCleanup=null;c.inkElement=null;c.inkLines=null}try{if(screen&&!screen.closed){screen.document.querySelector('.live-screen-content')?.replaceChildren();const l=screen.document.querySelector('.live-laser');if(l)l.hidden=true;paintInk(screen.document.querySelector('.live-projected-ink'),[])}}catch{}}
 function closeScreen(c=ctx){clearScreen(c);try{screen?.close()}catch{}screen=null}
 function slide(c,index,reveal){
  if(index<0||index>=c.lesson.count)return null;
  const key=index+'/'+!!reveal;
  if(c.cache.has(key))return c.cache.get(key);
  const el=c.lesson.frame(index,!!reveal);refreshIcons(el);
  const doc=el.ownerDocument;measureSlide(el);
  const markup=slides.sanitizeSlide(el.outerHTML,doc);c.cache.set(key,markup);if(c.cache.size>18)c.cache.delete(c.cache.keys().next().value);return markup;
 }
 function drawScreen(c,force=false){
  if(!screen||screen.closed)return;
  try{
   const d=screen.document,inner=d.querySelector('.live-screen-content'),laser=d.querySelector('.live-laser'),s=c.state;
   if(!inner||!laser)return;
   const key=s&&!c.offline&&!s.closed?(s.pauseUntil?'break':s.blank?'blank':[s.index,s.revealed].join('/')):'blank';
   if(force||c.screenKey!==key){c.screenCleanup?.();inner.replaceChildren();if(key==='break'){c.screenCleanup=null;const panel=d.createElement('div');panel.className='live-break-screen';const label=d.createElement('strong');label.textContent=tr('Pausa','Break');const time=d.createElement('span');time.className='live-break-countdown';panel.append(label,time);inner.append(panel)}else if(key!=='blank')c.screenCleanup=slides.makePreviewFrame(inner,slide(c,s.index,s.revealed),location.href);else c.screenCleanup=null;c.screenKey=key}
   if(key==='break'){const time=d.querySelector('.live-break-countdown');if(time&&time.textContent!==breakText(s))time.textContent=breakText(s)}
   paintLaser(c,laser);paintAnnotation(c);
  }catch{clearScreen(c)}
 }
 function paintLaser(c,laser=null){
  if(ctx!==c||!screen||screen.closed)return;
  try{
   laser=laser||screen.document.querySelector('.live-laser');if(!laser)return;
   if(c.laserElement!==laser&&typeof screen.requestAnimationFrame==='function'){
    c.laserPainter?.close();c.laserElement=laser;c.laserPainter=createLaserPainter(laser,screen.requestAnimationFrame.bind(screen),screen.cancelAnimationFrame.bind(screen));
   }
   const s=c.state,direct=c.laserLink?.view(),p=s?.pointer;
   const point=!c.offline&&!s?.closed&&!s?.blank&&!s?.pauseUntil&&s?.phone==='approved'?(direct?.direct?direct.point:p&&Date.parse(p.until)>Date.now()?p:null):null;
   if(c.laserPainter)c.laserPainter.set(point,!!direct?.direct);else{laser.hidden=!point;if(point){laser.style.left=point.x*100+'%';laser.style.top=point.y*100+'%'}}
  }catch{}
 }
 function paintAnnotation(c){
  if(ctx!==c||!screen||screen.closed)return;
  try{const canvas=screen.document.querySelector('.live-projected-ink');if(!canvas)return;
   const s=c.state,lines=!c.offline&&!s?.blank&&!s?.pauseUntil&&!s?.closed&&s?.phone==='approved'?c.laserLink?.getInk():null;
   if(c.inkElement===canvas&&c.inkLines===lines)return;c.inkElement=canvas;c.inkLines=lines;paintInk(canvas,lines);
  }catch{}
 }
 function status(c,text){if(ctx!==c)return;const label=text===tr('Sessione attiva','Session active')?'':text;if(c.status.textContent!==label)c.status.textContent=label;c.status.hidden=!label}
 function controls(c){
  // Never toggle native disabled during background polling/preview transfer.
  const disabled=Boolean(c.offline||!c.state||c.state.closed);
  for(const b of [...c.commands,c.phoneButton,c.approve,c.breakButton,c.toolToggle])if(b){const locked=disabled||Boolean(c.state?.pauseUntil&&c.commands.includes(b)&&b!==c.endButton)||Boolean(c.state&&(b===c.previousButton&&c.state.index===0||b===c.nextButton&&c.state.index>=c.state.count-1));if(b.disabled!==locked)b.disabled=locked;}
 }
 function updateClocks(c){
  const s=c.state,running=!!s?.timerStarted,paused=!!s?.pauseUntil;
  c.time.hidden=!running;c.breakTime.hidden=!paused;
  if(running)c.time.textContent=timerText(s);
  if(paused)c.breakTime.textContent=tr('Pausa','Break')+' · '+breakText(s);
  c.timerButton.setAttribute('aria-pressed',String(running));
  const timerLabel=running?tr('Pausa timer','Pause timer'):tr('Avvia timer','Start timer');
  if(c.timerLabel.textContent!==timerLabel)c.timerLabel.textContent=timerLabel;
  c.timerButton.setAttribute('aria-label',timerLabel);c.timerButton.title=timerLabel+' — '+tr('tieni premuto 3 s per azzerare','hold 3 s to reset');
  c.breakButton.setAttribute('aria-pressed',String(paused));
  const label=paused?tr('Termina pausa','End break')+' · '+breakText(s):tr('Pausa','Break')+' · '+(s?.pauseMinutes||5)+' min';
  if(c.breakLabel.textContent!==label)c.breakLabel.textContent=label;
  c.breakButton.setAttribute('aria-label',label);c.breakButton.title=label;
 }
 function closeModal(c){if(c.dialog.open){c.suppressClose=true;c.dialog.close();c.suppressClose=false}}
 function draw(c){
  if(ctx!==c)return;const s=c.state;
  if(s){
   c.position.textContent=(s.index+1)+' / '+s.count;updateClocks(c);
   const key=s.index+'/'+s.revealed;
   if(c.previewKey!==key){c.previewCleanup?.();const a=slides.makePreviewFrame(c.current,slide(c,s.index,s.revealed),location.href),b=slides.makePreviewFrame(c.next,slide(c,s.index+1,false),location.href);c.previewCleanup=()=>{a();b()};c.previewKey=key}
   c.blank.setAttribute('aria-pressed',String(c.blankDesired??!!s.blank));c.revealButton.setAttribute('aria-pressed',String(!!s.revealed));
   c.phoneButton.dataset.connected=String(s.phone==='approved');c.phoneButton.title=s.phone==='approved'?tr('Revoca smartphone','Revoke phone'):tr('Collega smartphone','Connect phone');c.phoneButton.setAttribute('aria-label',c.phoneButton.title);
   c.phoneStatus.textContent=s.phone==='pending'?tr('Richiesta ricevuta. Approva il dispositivo.','Request received. Approve the device.'):s.phone==='approved'?tr('Smartphone collegato','Phone connected'):tr('Scansiona il QR con lo smartphone.','Scan the QR with your phone.');
   c.approve.hidden=s.phone!=='pending';c.qr.hidden=s.phone==='pending'||s.phone==='approved';
   if(s.phone==='approved'){c.pairUrl=null;c.qr.replaceChildren();closeModal(c)}
   if(s.phone==='none'&&c.pairUntil&&Date.now()>c.pairUntil){c.pairUrl=null;c.pairUntil=0;c.qr.replaceChildren(h('p',{},tr('QR scaduto. Chiudi e riapri per collegarti.','QR expired. Close and reopen to connect.')))}
   if(s.phone!=='approved')c.published=null;
  }
  controls(c);drawScreen(c);
 }
 async function publish(c){
  const key=slides.previewKey(c.state);if(!key||c.published===key||c.publishing||!publishPreview||ctx!==c)return;
  c.publishing=true;const s=c.state;
  try{const frames={current:slide(c,s.index,s.revealed),previous:slide(c,s.index-1,false),next:slide(c,s.index+1,false)};
   // Bound payloads even when an authored slide contains a very large embedded image.
   const bytes=new TextEncoder();for(const k of Object.keys(frames))if(frames[k]&&bytes.encode(JSON.stringify(frames[k])).length>375000)frames[k]=k==='current'?'<article class="live-slide"><p>Anteprima non disponibile / Preview unavailable</p></article>':null;
   if(await publishPreview(c.client,s.id,s,frames)&&ctx===c&&slides.previewKey(c.state)===key)c.published=key;
  }catch{}finally{c.publishing=false}
 }
 async function request(c,a,data={}){
  const value=await teacherRequest(c.client,a,c.state?.id??null,data);
  if(ctx!==c)return null;c.state=withBreakClock(value);c.offline=false;c.laserLink?.update(value);void c.laserLink?.sync();draw(c);if(a!=='end')void publish(c);return value;
 }
 function queue(c,delay){clearTimeout(c.poll);if(ctx===c&&c.state&&!c.state.closed)c.poll=setTimeout(()=>poll(c),delay)}
 function drain(c){if(ctx!==c||c.busy)return;const pending=c.pending;c.pending=null;if(pending){if(pending.a==='pair')void pair(c);else void act(c,pending.a,pending.data);return}queue(c,c.state?.phone==='approved'?(c.laserLink?.ready()?500:300):c.dialog.open?600:1100)}
 async function poll(c){
  if(ctx!==c)return;if(c.busy){queue(c,150);return}
  c.busy=true;
  try{await request(c,'state');status(c,tr('Sessione attiva','Session active'))}
  catch(e){if(ctx!==c)return;c.offline=true;c.laserLink?.close();draw(c);status(c,e.code==='42501'?tr('Sessione scaduta o revocata.','Session expired or revoked.'):tr('Connessione interrotta. Riconnessione…','Connection interrupted. Reconnecting…'));if(e.code==='42501'){c.state=null;c.pending=null;clearScreen(c);closeModal(c)}}
  finally{c.busy=false;controls(c);drain(c)}
 }
 async function act(c,a,data={}){
  if(ctx!==c||!c.state||c.offline)return;
  if(['revoke','end','pair'].includes(a))c.laserLink?.close();
  if(c.busy){if(!c.pending||['end','revoke'].includes(a)){if(c.pending?.a==='blank'&&a!=='blank')c.blankDesired=null;c.pending={a,data}}else if(a==='blank'){c.blankDesired=null;draw(c)}return}
  if(a==='blank'&&c.blankDesired===c.state.blank){c.blankDesired=null;draw(c);drain(c);return}
  c.busy=true;clearTimeout(c.poll);
  try{await request(c,a,{revision:c.state.revision,...data});if(a==='revoke'){c.pairUrl=null;c.pairUntil=0;c.qr.replaceChildren();c.published=null;closeModal(c)}status(c,tr('Sessione attiva','Session active'))}
  catch(e){status(c,tr('Comando non riuscito; aggiornamento stato.','Command failed; refreshing state.'));try{await request(c,'state')}catch{c.offline=true;c.laserLink?.close();draw(c)}}
  finally{if(a==='blank')c.blankDesired=null;c.busy=false;draw(c)}
  if(a==='end'&&c.state?.closed){closeScreen(c);goto('lesson/'+c.lesson.id);return}drain(c);
 }
 async function pair(c){
  if(ctx!==c||!c.state||c.offline)return;
  if(c.state.phone==='approved'){await act(c,'revoke');return}
  if(c.dialog.open)return;
  if(c.busy){c.pending={a:'pair'};return}
  c.busy=true;clearTimeout(c.poll);
  c.qr.replaceChildren(h('p',{},tr('Generazione QR…','Generating QR…')));c.dialog.showModal();c.cancelPair=false;
  try{
   const token=liveToken(),url=new URL('./live-phone.html',location.href);url.search='';url.hash=token;
   await request(c,'pair',{token});if(ctx!==c||c.cancelPair)return;c.pairUrl=url.href;c.pairUntil=Date.now()+120000;
   const link=h('a',{href:url.href,target:'_blank',rel:'noopener noreferrer'},tr('Apri collegamento','Open pairing link'));
   c.qr.replaceChildren();try{c.qr.append(qrElement(url.href,tr('QR di collegamento','Pairing QR')))}catch{}
   c.qr.append(link,h('p',{class:'small muted'},tr('Valido 2 minuti, un solo utilizzo.','Valid for 2 minutes, one use.')));
  }catch{c.qr.replaceChildren(h('p',{},tr('Impossibile creare il QR.','Unable to create QR.')))}
  finally{c.busy=false;draw(c);drain(c)}
 }
 async function start(c,org){
  if(ctx!==c||c.busy)return;c.busy=true;
  try{
   let s;const data={organization:org,count:c.lesson.count};
   try{s=await teacherRequest(c.client,'start',null,data)}catch(e){if(e.code!=='23505')throw e;if(!confirm(tr('Esiste già una sessione attiva. Sostituirla?','A session is already active. Replace it?'))){status(c,tr('Sessione precedente mantenuta.','Previous session preserved.'));return}s=await teacherRequest(c.client,'start',null,{...data,replace:true})}
   if(ctx!==c){await teacherRequest(c.client,'end',s.id,{}).catch(()=>{});return}
   c.state=withBreakClock(s);c.offline=false;c.orgs.replaceChildren();c.orgs.hidden=true;c.body.hidden=false;c.headerActions.hidden=false;status(c,tr('Sessione attiva','Session active'));draw(c);
  }catch{status(c,tr('Impossibile avviare la sessione.','Unable to start session.'))}
  finally{c.busy=false;draw(c);drain(c)}
 }
 async function init(c){
  try{c.client=await teacherClient();if(ctx!==c){c.client.auth.stopAutoRefresh();return}
   const orgs=await teacherRequest(c.client,'organizations');if(ctx!==c)return;
   if(!orgs.length){closeScreen(c);status(c,tr('Serve un ruolo docente o amministratore attivo.','An active teacher or admin role is required.'));return}
   if(orgs.length===1){await start(c,orgs[0].id);return}
   status(c,tr('Scegli il Comitato','Choose a committee'));for(const o of orgs)c.orgs.append(btn(o.name,()=>start(c,o.id),true));
  }catch(e){if(ctx!==c)return;closeScreen(c);status(c,e.message==='login'?tr('Accedi prima di avviare Classroom.','Sign in before starting Classroom.'):tr('Servizio Classroom non disponibile.','Classroom service unavailable.'));c.orgs.replaceChildren(h('a',{href:'./account.html',class:'btn'},tr('Account','Account')))}
 }
 function render(id){
  if(ctx?.lesson.id===id)return ctx.view;if(ctx)unmount();
  const l=lesson(id);if(!l)return stack(heading(tr('Classroom non disponibile','Classroom unavailable'),'course'));
  const c={lesson:l,state:null,busy:false,offline:false,commands:[],cache:new Map()};ctx=c;
  if(teacherLaserSignal&&platform.RTCPeerConnection)c.laserLink=createLaserLink({role:'teacher',annotations:true,onInk:()=>paintAnnotation(c),Peer:platform.RTCPeerConnection,signal:(a,g,s)=>teacherLaserSignal(c.client,c.state?.id,a,g,s),onChange:()=>{paintLaser(c);paintAnnotation(c);if(!c.offline&&c.state?.phone==='approved')status(c,tr('Sessione attiva','Session active'))}});
  c.status=h('p',{role:'status','aria-live':'polite'},tr('Avvio sessione…','Starting session…'));c.orgs=h('div',{class:'stack'});c.position=h('strong',{class:'live-desktop-position','aria-label':tr('Posizione slide','Slide position')},'—');c.time=h('strong',{class:'live-desktop-clock',hidden:true,'aria-label':tr('Timer','Timer')},'00:00');c.breakTime=h('strong',{class:'live-desktop-clock',hidden:true},'');c.phoneStatus=h('p',{});c.qr=h('div',{class:'live-pair stack'});c.current=h('div',{class:'live-preview'});c.next=h('div',{class:'live-preview'});
  const command=(it,en,a,primary=false,ico=null)=>{const b=btn(tr(it,en),()=>act(c,a),primary,ico);c.commands.push(b);return b};
  c.phoneButton=iconButton('smartphone',tr('Collega smartphone','Connect phone'),()=>pair(c),'live-phone-icon');c.phoneButton.append(h('span',{class:'live-phone-revoke','aria-hidden':'true'},icon('x')));
  const end=iconButton('power',tr('Termina sessione','End session'),()=>{if(confirm(tr('Terminare la sessione?','End session?')))act(c,'end')});c.commands.push(end);c.endButton=end;
  const tool=(name,label,fn,cls='')=>{
   const text=h('span',{class:'live-desktop-tool-label','aria-hidden':'true'},label);
   const button=h('button',{type:'button',class:'btn live-desktop-tool '+cls,'aria-label':label,title:label,onClick:fn},text,icon(name));
   return {button,text};
  };
  const reveal=tool('eye',tr('Risposta','Answer'),()=>act(c,'reveal'));c.revealButton=reveal.button;c.revealButton.setAttribute('aria-label',tr('Mostra/nascondi risposta','Reveal/hide answer'));c.commands.push(c.revealButton);
  const timer=tool('timer',tr('Avvia timer','Start timer'),null,'live-desktop-timer');c.timerButton=timer.button;c.timerLabel=timer.text;c.commands.push(c.timerButton);
  let hold=null,suppress=false;
  const cancelTimer=()=>{if(hold!==null)clearTimeout(hold);hold=null;c.timerButton.classList.remove?.('holding')};
  c.timerCleanup=cancelTimer;
  c.timerButton.append(h('span',{class:'live-timer-fill','aria-hidden':'true'}));
  c.timerButton.addEventListener('pointerdown',e=>{if(c.timerButton.disabled||!e.isPrimary||e.button!==0)return;cancelTimer();suppress=false;try{c.timerButton.setPointerCapture(e.pointerId)}catch{}c.timerButton.classList.add('holding');hold=setTimeout(()=>{hold=null;suppress=true;c.timerButton.classList.remove?.('holding');void act(c,'reset-timer')},3000)});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])c.timerButton.addEventListener(type,()=>{if(type!=='pointerup'&&hold!==null)suppress=true;cancelTimer()});
  c.timerButton.addEventListener('click',e=>{if(suppress){suppress=false;e.preventDefault();return}if(!c.timerButton.disabled)return act(c,'timer')});
  c.timerButton.addEventListener('keydown',e=>{if(e.shiftKey&&(e.key==='Enter'||e.key===' ')){e.preventDefault();void act(c,'reset-timer')}else if(e.key==='Escape'){suppress=true;cancelTimer()}});
  c.timerButton.addEventListener('contextmenu',e=>e.preventDefault());
  const pause=tool('coffee',tr('Pausa','Break'),null,'live-break-tool');c.breakButton=pause.button;c.breakLabel=pause.text;
  c.breakControl=attachBreakControl(c.breakButton,{tr,state:()=>c.state,toggle:()=>act(c,'pause'),select:minutes=>act(c,'pause-duration',{minutes}),win:platform});
  c.approve=btn(tr('Approva smartphone','Approve phone'),()=>act(c,'approve'),true);c.approve.hidden=true;
  const close=iconButton('x',tr('Chiudi','Close'),()=>{c.cancelPair=true;c.dialog.close();if(c.state?.phone!=='approved')act(c,'revoke')});
  c.dialog=h('dialog',{class:'live-pair-dialog','aria-label':tr('Collega smartphone','Connect phone')},h('div',{class:'live-modal-head'},h('h2',{},tr('Collega smartphone','Connect phone')),close),c.phoneStatus,c.qr,c.approve);
  c.dialog.addEventListener('cancel',e=>{e.preventDefault();c.cancelPair=true;c.dialog.close();if(c.state?.phone!=='approved')act(c,'revoke')});
  c.blank=tool('monitor-off',tr('Schermo nero','Blank screen'),()=>{if(c.blankDesired!=null||!c.state)return;c.blankDesired=!c.state.blank;c.blank.setAttribute('aria-pressed',String(c.blankDesired));return act(c,'blank')}).button;c.commands.push(c.blank);
  c.toolMenu=h('div',{class:'live-desktop-cascade',id:'live-desktop-cascade',hidden:true},c.revealButton,c.timerButton,c.breakButton,c.blank);
  c.toolToggle=tool('sliders-horizontal',tr('Strumenti','Tools'),()=>{const open=c.toolMenu.hidden;c.toolMenu.hidden=!open;c.toolToggle.setAttribute('aria-expanded',String(open));if(!open){cancelTimer();c.breakControl.cancel()}},'live-desktop-tool-toggle').button;
  c.toolToggle.setAttribute('aria-expanded','false');c.toolToggle.setAttribute('aria-controls','live-desktop-cascade');
  c.previousButton=command('Precedente','Previous','previous',false,'arrow-left');c.nextButton=command('Continua','Next','next',true,'arrow-right');
  c.headerActions=h('div',{class:'live-desktop-header-actions',hidden:true},h('div',{class:'live-session-status'},c.time,c.breakTime),h('div',{class:'live-session-icons'},iconButton('presentation',tr('Apri proiezione','Open projection'),()=>{if(!openScreen())status(c,tr('Consenti le finestre popup.','Allow popups.'))}),c.phoneButton,end));
  c.body=h('section',{class:'stack',hidden:true},
   h('aside',{class:'live-desktop-dock','aria-label':tr('Strumenti didattici','Teaching tools')},c.toolToggle,c.toolMenu),
   h('nav',{class:'live-desktop-nav','aria-label':tr('Navigazione','Navigation')},h('div',{class:'live-desktop-nav-inner'},c.previousButton,c.position,c.nextButton)),
   h('div',{class:'live-present-grid'},h('section',{class:'panel stack'},h('h2',{},tr('Corrente','Current')),c.current),h('section',{class:'panel stack'},h('h2',{},tr('Successiva','Next')),c.next)),
   h('label',{class:'field'},tr('Note docente (solo in questa finestra)','Presenter notes (this window only)'),h('textarea',{rows:3})),c.dialog);
  c.view=stack(h('div',{class:'live-desktop-heading'},heading('Classroom — '+l.title,'lesson/'+id),c.headerActions),c.status,c.orgs,c.body);c.view.classList.add('live-classroom');
  c.ticker=setInterval(()=>{if(ctx===c&&c.state){updateClocks(c);drawScreen(c);if(c.pairUntil&&Date.now()>c.pairUntil&&c.state.phone==='none')draw(c)}},250);
  controls(c);init(c);return c.view;
 }
 function launch(id){openScreen();goto('live/'+id)}
 function unmount(){
  const c=ctx;if(!c)return;ctx=null;c.timerCleanup?.();c.breakControl?.close();c.laserLink?.close();clearTimeout(c.poll);clearInterval(c.ticker);closeModal(c);c.previewCleanup?.();closeScreen(c);c.cache.clear();
  if(c.state&&!c.state.closed&&c.client)teacherRequest(c.client,'end',c.state.id,{}).catch(()=>{}).finally(()=>c.client.auth.stopAutoRefresh());else c.client?.auth.stopAutoRefresh();
 }
 window.addEventListener('pagehide',unmount);
 window.addEventListener('keydown',e=>{const c=ctx;if(!c||!c.state||c.dialog.open||e.altKey||e.ctrlKey||e.metaKey||e.target?.closest?.('input,textarea,select,button,a,[contenteditable]'))return;const a={ArrowRight:'next',ArrowLeft:'previous',b:'blank',r:'reveal'}[e.key];if(a){e.preventDefault();act(c,a)}});
 return {launch,render,unmount};
}

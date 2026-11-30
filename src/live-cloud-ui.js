import {teacherClient,teacherRequest,liveToken,timerText} from './live-cloud-api.js';
import {qrElement} from './live-cloud-qr.js';
export function createLiveCloud({h,btn,stack,actions,heading,goto,language,lesson,mountContent=()=>()=>{},refreshIcons=()=>{},transport={teacherClient,teacherRequest,liveToken,timerText,qrElement},platform=globalThis}){
 const {teacherClient,teacherRequest,liveToken,timerText,qrElement}=transport;
 const {window,location}=platform;
 const confirm=platform.confirm.bind(platform),setTimeout=platform.setTimeout.bind(platform),clearTimeout=platform.clearTimeout.bind(platform),setInterval=platform.setInterval.bind(platform),clearInterval=platform.clearInterval.bind(platform);
 const tr=(it,en)=>language()==='en'?en:it;
 let ctx=null,screen=null;
 function openScreen(){
  if(screen&&!screen.closed){screen.focus();return screen}
  try{
   screen=window.open('about:blank','_blank','popup');
   if(!screen)return null;
   const d=screen.document;d.title='Learning CRI — Classroom';d.documentElement.lang=language();
   for(const name of ['tokens.css','app.css','diagram.css','live-cloud.css']){
    const l=d.createElement('link');l.rel='stylesheet';l.href=new URL('./styles/'+name,location.href).href;d.head.append(l);
   }
   d.body.className='live-screen-body';
   const stage=d.createElement('main');stage.className='live-screen-stage';
   const inner=d.createElement('div');inner.className='live-screen-content';stage.append(inner);
   const laser=d.createElement('div');laser.className='live-laser';laser.hidden=true;stage.append(laser);
   const full=d.createElement('button');full.className='live-fullscreen';full.textContent=tr('Schermo intero','Fullscreen');full.onclick=()=>d.documentElement.requestFullscreen?.().catch(()=>{});
   d.body.replaceChildren(stage,full);if(ctx)drawScreen(ctx,true);return screen;
  }catch{screen=null;return null}
 }
 function clearScreen(){try{if(screen&&!screen.closed){screen.document.querySelector('.live-screen-content')?.replaceChildren();const l=screen.document.querySelector('.live-laser');if(l)l.hidden=true}}catch{}}
 function closeScreen(){clearScreen();try{screen?.close()}catch{}screen=null}
 function drawScreen(c,force=false){
  if(!screen||screen.closed)return;
  try{
   const d=screen.document,inner=d.querySelector('.live-screen-content'),laser=d.querySelector('.live-laser'),s=c.state;
   if(!inner||!laser)return;
   const key=s&&!c.offline&&!s.closed?[s.index,s.revealed,s.blank].join('/'):'blank';
   if(force||c.screenKey!==key){
    c.screenCleanup?.();inner.replaceChildren();if(s&&!s.blank&&!c.offline&&!s.closed){inner.append(d.importNode(c.lesson.frame(s.index,s.revealed),true));refreshIcons(inner);c.screenCleanup=mountContent(inner)}
    c.screenKey=key;
   }
   const p=s?.pointer,show=!c.offline&&!s?.closed&&!s?.blank&&p&&Date.parse(p.until)>Date.now();
   laser.hidden=!show;if(show){laser.style.left=(p.x*100)+'%';laser.style.top=(p.y*100)+'%'}
  }catch{screen=null}
 }
 function status(c,text){if(ctx===c&&c.status.textContent!==text)c.status.textContent=text}
 function controls(c){const disabled=Boolean(c.busy||c.offline||!c.state||c.state.closed);for(const b of [...c.commands,c.pair,c.approve,c.revoke])if(b)b.disabled=disabled}
 function draw(c){
  if(ctx!==c)return;
  const s=c.state;
  if(s){
   c.position.textContent=(s.index+1)+' / '+s.count;c.time.textContent=timerText(s);
   const key=[s.index,s.revealed].join('/');
   if(c.previewKey!==key){
    c.previewCleanup?.();c.current.replaceChildren(c.lesson.frame(s.index,true));c.next.replaceChildren(...(s.index+1<s.count?[c.lesson.frame(s.index+1,false)]:[h('p',{},tr('Ultima schermata','Last frame'))]));refreshIcons(c.current);refreshIcons(c.next);const a=mountContent(c.current),b=mountContent(c.next);c.previewCleanup=()=>{a();b()};c.previewKey=key;
   }
   const p=s.phone;
   c.phone.textContent=p==='pending'?tr('Richiesta di collegamento','Pairing request'):p==='approved'?tr('Smartphone collegato','Phone connected'):tr('Nessuno smartphone collegato','No phone connected');
   c.approve.hidden=p!=='pending';c.revoke.hidden=p==='none'&&!c.pairUrl;
   if(p!=='none'||(c.pairUntil&&Date.now()>c.pairUntil)){c.pairUrl=null;c.qr.replaceChildren()}

  }
  controls(c);drawScreen(c);
 }
 async function request(c,a,data={}){
  const value=await teacherRequest(c.client,a,c.state?.id??null,data);
  if(ctx!==c)return null;
  c.state=value;c.offline=false;draw(c);return value;
 }
 function queue(c,delay){clearTimeout(c.poll);if(ctx===c&&!c.state?.closed)c.poll=setTimeout(()=>poll(c),delay)}
 async function poll(c){
  if(ctx!==c)return;if(c.busy){queue(c,250);return}
  c.busy=true;controls(c);
  try{await request(c,'state');status(c,tr('Sessione attiva','Session active'))}
  catch(e){if(ctx!==c)return;c.offline=true;draw(c);status(c,e.code==='42501'?tr('Sessione scaduta o revocata.','Session expired or revoked.'):tr('Connessione interrotta. Riconnessione…','Connection interrupted. Reconnecting…'));if(e.code==='42501'){c.state=null;clearScreen();c.busy=false;controls(c);return}}
  finally{c.busy=false;controls(c)}
  queue(c,c.state?.phone==='approved'?450:1100);
 }
 async function act(c,a,data={}){
  if(ctx!==c||c.busy||!c.state||c.offline)return;
  c.busy=true;controls(c);clearTimeout(c.poll);
  try{await request(c,a,{revision:c.state.revision,...data});if(a==='revoke'){c.pairUrl=null;c.pairUntil=0;c.qr.replaceChildren()}status(c,tr('Sessione attiva','Session active'))}
  catch(e){status(c,tr('Comando non riuscito; aggiornamento stato.','Command failed; refreshing state.'));try{await request(c,'state')}catch{c.offline=true;draw(c)}}
  finally{c.busy=false;draw(c)}
  if(a==='end'&&c.state?.closed){closeScreen();goto('lesson/'+c.lesson.id);return}
  queue(c,250);
 }
 async function pair(c){
  if(ctx!==c||c.busy||!c.state||c.offline)return;
  if(c.state.phone!=='none'&&!confirm(tr('Sostituire il telecomando già associato?','Replace the existing phone controller?')))return;
  c.busy=true;controls(c);clearTimeout(c.poll);
  try{
   const token=liveToken(),url=new URL('./live-phone.html',location.href);url.search='';url.hash=token;
   await request(c,'pair',{token});if(ctx!==c)return;c.pairUrl=url.href;c.pairUntil=Date.now()+120000;
   const link=h('a',{href:url.href,target:'_blank',rel:'noopener noreferrer'},tr('Apri collegamento','Open pairing link'));
   c.qr.replaceChildren();try{c.qr.append(qrElement(url.href,tr('QR di collegamento','Pairing QR')))}catch{}
   c.qr.append(link,h('p',{class:'small muted'},tr('Valido 2 minuti, un solo utilizzo.','Valid for 2 minutes, one use.')));
  }catch{status(c,tr('Impossibile creare il QR.','Unable to create QR.'))}
  finally{c.busy=false;draw(c);queue(c,250)}
 }
 async function start(c,org){
  if(ctx!==c||c.busy)return;c.busy=true;
  try{
   let s;const data={organization:org,count:c.lesson.count};
   try{s=await teacherRequest(c.client,'start',null,data)}catch(e){if(e.code!=='23505')throw e;if(!confirm(tr('Esiste già una sessione attiva. Sostituirla?','A session is already active. Replace it?'))){status(c,tr('Sessione precedente mantenuta.','Previous session preserved.'));return}s=await teacherRequest(c.client,'start',null,{...data,replace:true})}
   if(ctx!==c){await teacherRequest(c.client,'end',s.id,{}).catch(()=>{});return}
   c.state=s;c.offline=false;c.orgs.replaceChildren();c.body.hidden=false;status(c,tr('Sessione attiva','Session active'));draw(c);
  }catch{status(c,tr('Impossibile avviare la sessione.','Unable to start session.'))}
  finally{c.busy=false;draw(c)}
  if(c.state)await pair(c);
 }
 async function init(c){
  try{
   c.client=await teacherClient();if(ctx!==c){c.client.auth.stopAutoRefresh();return}
   const orgs=await teacherRequest(c.client,'organizations');
   if(ctx!==c)return;
   if(!orgs.length){closeScreen();status(c,tr('Serve un ruolo docente o amministratore attivo.','An active teacher or admin role is required.'));return}
   if(orgs.length===1){await start(c,orgs[0].id);return}
   status(c,tr('Scegli il Comitato','Choose a committee'));for(const o of orgs)c.orgs.append(btn(o.name,()=>start(c,o.id),true));
  }catch(e){if(ctx!==c)return;closeScreen();status(c,e.message==='login'?tr('Accedi prima di avviare Classroom.','Sign in before starting Classroom.'):tr('Servizio Classroom non disponibile.','Classroom service unavailable.'));c.orgs.replaceChildren(h('a',{href:'./account.html',class:'btn'},tr('Account','Account')))}
 }
 function render(id){
  if(ctx?.lesson.id===id)return ctx.view;
  if(ctx)unmount();
  const l=lesson(id);if(!l)return stack(heading(tr('Classroom non disponibile','Classroom unavailable'),'course'));
  const c={lesson:l,state:null,busy:false,offline:false,commands:[]};ctx=c;
  c.status=h('p',{role:'status','aria-live':'polite'},tr('Avvio sessione…','Starting session…'));
  c.orgs=h('div',{class:'stack'});c.position=h('strong',{},'—');c.time=h('strong',{},'00:00');c.phone=h('p',{});c.qr=h('div',{class:'live-pair stack'});c.current=h('div',{class:'live-preview stack'});c.next=h('div',{class:'live-preview stack'});
  const command=(it,en,a,primary=false)=>{const b=btn(tr(it,en),()=>act(c,a),primary);c.commands.push(b);return b};
  c.pair=btn(tr('Nuovo QR','New QR'),()=>pair(c));c.approve=btn(tr('Approva smartphone','Approve phone'),()=>act(c,'approve'),true);c.revoke=btn(tr('Revoca','Revoke'),()=>act(c,'revoke'));c.approve.hidden=true;c.revoke.hidden=true;
  c.body=h('section',{class:'stack',hidden:true},actions(btn(tr('Apri proiezione','Open projection'),()=>{if(!openScreen())status(c,tr('Consenti le finestre popup.','Allow popups.'))},true,'presentation'),command('Termina sessione','End session','end')),h('div',{class:'live-toolbar'},c.position,c.time,command('Precedente','Previous','previous'),command('Continua','Next','next',true),command('Mostra/nascondi risposta','Reveal/hide answer','reveal'),command('Schermo nero','Blank screen','blank'),command('Avvia/pausa timer','Start/pause timer','timer'),command('Azzera timer','Reset timer','reset-timer')),h('div',{class:'live-present-grid'},h('section',{class:'panel stack'},h('h2',{},tr('Corrente','Current')),c.current),h('section',{class:'panel stack'},h('h2',{},tr('Successiva','Next')),c.next)),h('section',{class:'panel stack'},h('h2',{},tr('Smartphone','Smartphone')),c.phone,actions(c.pair,c.approve,c.revoke),c.qr),h('label',{class:'field'},tr('Note docente (solo in questa finestra)','Presenter notes (this window only)'),h('textarea',{rows:3})));
  c.view=stack(heading('Classroom — '+l.title,'lesson/'+id),c.status,c.orgs,c.body);c.view.classList.add('live-classroom');
  c.ticker=setInterval(()=>{if(ctx===c&&c.state){c.time.textContent=timerText(c.state);drawScreen(c)}},250);
  controls(c);init(c);return c.view;
 }
 function launch(id){openScreen();goto('live/'+id)}
 function unmount(){
  const c=ctx;if(!c)return;ctx=null;clearTimeout(c.poll);clearInterval(c.ticker);c.previewCleanup?.();c.screenCleanup?.();closeScreen();
  if(c.state&&!c.state.closed&&c.client)teacherRequest(c.client,'end',c.state.id,{}).catch(()=>{}).finally(()=>c.client.auth.stopAutoRefresh());else c.client?.auth.stopAutoRefresh();
 }
 window.addEventListener('pagehide',unmount);
 window.addEventListener('keydown',e=>{const c=ctx;if(!c||!c.state||e.altKey||e.ctrlKey||e.metaKey||e.target?.closest?.('input,textarea,select,button,a,[contenteditable]'))return;const a={ArrowRight:'next',ArrowLeft:'previous',b:'blank',r:'reveal'}[e.key];if(a){e.preventDefault();act(c,a)}});
 return {launch,render,unmount};
}

// Cloud shared practice; no browser-side grading or local answer-key persistence.
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const fail=code=>{throw Object.assign(Error(code),{code})};
const local=x=>x&&typeof x.it==='string'&&typeof x.en==='string';
export function validateSharedAttempt(a){
 if(!a||!uuid(a.id)||!['active','finished','expired'].includes(a.status)||!['training','exam'].includes(a.mode)||!Number.isInteger(a.requestedCount)||a.requestedCount<1||a.requestedCount>100||!Number.isInteger(a.itemCount)||a.itemCount<1||a.itemCount>a.requestedCount||a.shortfall!==a.requestedCount-a.itemCount||!Array.isArray(a.items)||a.items.length!==a.itemCount)fail('invalid-attempt');
 const finished=a.status==='finished',ids=new Set();
 if(finished&&(!Number.isInteger(a.correctCount)||a.correctCount<0||a.correctCount>a.itemCount)||!finished&&Object.hasOwn(a,'correctCount'))fail('invalid-attempt');
 for(const [i,q] of a.items.entries()){
  if(!q||q.position!==i+1||!uuid(q.questionId)||ids.has(q.questionId)||!uuid(q.revisionId)||!local(q.prompt)||!Array.isArray(q.options)||q.options.length<2||q.options.length>8||!q.options.every(local)||q.selectedIndex!==null&&(!Number.isInteger(q.selectedIndex)||q.selectedIndex<0||q.selectedIndex>=q.options.length))fail('invalid-attempt');
  ids.add(q.questionId);
  if(finished){if(typeof q.isCorrect!=='boolean'||!Number.isInteger(q.correctIndex)||q.correctIndex<0||q.correctIndex>=q.options.length||q.isCorrect!==(q.selectedIndex===q.correctIndex))fail('invalid-attempt')}
  else if(['isCorrect','correctIndex','correct','explanation','answer_key','solution'].some(k=>Object.hasOwn(q,k)))fail('answer-key-exposed');
 }
 if(finished&&a.items.filter(q=>q.isCorrect).length!==a.correctCount)fail('invalid-attempt');
 return a;
}
export function createSharedPracticeService({clientFactory}){
 const result=r=>{if(r?.error)fail(['question_pool_empty','question_attempt_active','question_attempt_closed','question_attempt_rate_limit','question_pool_capacity'].includes(r.error.message)?r.error.message:r.error.code==='42501'?'forbidden':'request-failed');return r?.data};
 async function call(user,name,args){
  if(!uuid(user))fail('forbidden');
  const c=await clientFactory();
  const identity=async()=>{const r=await c.auth.getUser();if(r?.error||r?.data?.user?.id!==user||r.data.user.is_anonymous===true||!r.data.user.email_confirmed_at)fail('account-changed')};
  try{await identity();const data=result(await c.rpc(name,args));await identity();return data}finally{await c.auth.stopAutoRefresh?.()}
 }
 return {
  async latest(user,edition){if(!uuid(edition))fail('forbidden');const a=await call(user,'cri_qb_latest_practice',{p_edition:edition});return a===null?null:validateSharedAttempt(a)},
  async start(user,edition,request,mode,count){if(!uuid(edition)||!uuid(request)||!['training','exam'].includes(mode)||!Number.isInteger(count)||count<1||count>100)fail('invalid-attempt');return validateSharedAttempt(await call(user,'cri_qb_start_practice',{p_edition:edition,p_request:request,p_mode:mode,p_count:count}))},
  async answer(user,id,position,selected){if(!uuid(id)||!Number.isInteger(position)||position<1||position>100||!Number.isInteger(selected)||selected<0||selected>7)fail('invalid-answer');if(await call(user,'cri_qb_answer_practice',{p_attempt:id,p_position:position,p_selected:selected})!==true)fail('request-failed');return validateSharedAttempt(await call(user,'cri_qb_attempt',{p_attempt:id}))},
  async finish(user,id){if(!uuid(id))fail('invalid-attempt');return validateSharedAttempt(await call(user,'cri_qb_finish_practice',{p_attempt:id}))}
 };
}
export function createSharedPracticeView({h,btn,stack,actions,heading,icon,language,scope,routeActive,service,questionChoice,questionPresentation,feedbackPresentation,refreshIcons}){
 let generation=0,active=null;
 const tr=(it,en)=>language()==='en'?en:it,loc=v=>v?.[language()]||v?.it||'';
 function leave(){generation++;active?.replaceChildren();active=null}
 function render(mode=''){
  leave();const captured=scope(),g=generation,body=h('div',{class:'stack compact'});active=body;
  const root=stack(heading(tr('Esercitazioni condivise','Shared practice'),'course'),body);
  const current=()=>g===generation&&active===body&&scope()===captured&&routeActive();
  const paint=(...nodes)=>{if(current()){body.replaceChildren(...nodes.flat(Infinity).filter(x=>x!=null&&x!==false));refreshIcons(root)}};
  const notice=(message,error=false)=>h('p',{class:'small muted',role:error?'alert':'status'},message);
  if(!captured?.edition||!service){body.append(notice(tr('Apri un corso con iscrizione attiva.','Open a course with an active enrollment.')));return root}
  let attempt=null,index=0,busy=false,pending=null,problem='';
  const msg=e=>e?.code==='question_pool_empty'?tr('Non ci sono ancora domande condivise approvate per questo tipo di corso.','There are no approved shared questions for this course type yet.'):e?.code==='question_attempt_active'?tr('È già presente una sessione in corso. Riprendila.','A session is already active. Resume it.'):e?.code==='question_attempt_closed'?tr('La sessione è scaduta o conclusa. Ricarica.','The session expired or ended. Reload.'):e?.code==='forbidden'||e?.code==='account-changed'?tr('Accesso non disponibile.','Access unavailable.'):tr('Operazione non riuscita. Riprova.','Operation failed. Retry.');
  const perform=async(fn,reset=false)=>{if(busy||!current())return;busy=true;problem='';draw();try{const next=await fn();if(current()){attempt=next;if(reset)index=0;pending=null}}catch(e){if(current())problem=msg(e)}finally{busy=false;if(current())draw()}};
  const load=()=>perform(()=>service.latest(captured.user,captured.edition),true);
  function start(kind){
   const count=kind==='exam'?30:10;
   if(!pending||pending.kind!==kind)pending={kind,id:globalThis.crypto.randomUUID()};
   perform(()=>service.start(captured.user,captured.edition,pending.id,kind,count),true);
  }
  function draw(){
   const limitation=mode==='topic'||mode==='recovery'?notice(tr('Il filtro specifico per argomento o recupero non è ancora disponibile nella banca condivisa. Puoi avviare un test generale, oppure tornare a una lezione.','The shared bank does not yet support topic or recovery filtering. You may start a general test or return to a lesson.')):null;
   const info=notice(tr('Solo domande condivise e approvate da docenti, dello stesso tipo di corso. Correzione finale sul server. Non è un esame ufficiale.','Only approved shared teacher questions of the same course type. Server-side final grading. Not an official exam.'));
   const feedback=problem?notice(problem,true):busy?notice(tr('Sincronizzazione…','Syncing…')):null;
   const reload=btn(tr('Ricarica','Reload'),load,false,'refresh-cw',{disabled:busy});
   const startControls=actions(btn(tr('Esercitazione (10)','Practice (10)'),()=>start('training'),mode!=='exam','clipboard-check',{disabled:busy}),btn(tr('Simulazione (30)','Simulation (30)'),()=>start('exam'),mode==='exam','list-checks',{disabled:busy}),reload);
   if(!attempt||attempt.status==='expired'){paint(info,limitation,attempt?notice(tr('Sessione precedente scaduta.','Previous session expired.')):null,feedback,startControls);return}
   const finished=attempt.status==='finished',q=attempt.items[index]||attempt.items[0];
   const rows=q.options.map((o,i)=>questionChoice({name:'shared-practice-'+q.position,value:i,checked:q.selectedIndex===i,disabled:busy||finished,onChange:()=>perform(()=>service.answer(captured.user,attempt.id,q.position,i)),label:loc(o)}));
   const summary=finished?h('div',{class:'panel stack compact'},h('h2',{},tr('Risultato','Result')),h('strong',{},attempt.correctCount+' / '+attempt.itemCount+' · '+Math.round(100*attempt.correctCount/attempt.itemCount)+'%')):null;
   const shortfall=attempt.shortfall?notice(tr('Domande disponibili senza ripetizioni: ','Available non-duplicate questions: ')+attempt.itemCount+' / '+attempt.requestedCount):null;
   const finish=()=>{const left=attempt.items.filter(x=>x.selectedIndex===null).length;if(left&&!confirm(tr('Concludere anche con '+left+' domande senza risposta?','Finish with '+left+' unanswered questions?')))return;perform(()=>service.finish(captured.user,attempt.id))};
   paint(info,limitation,summary,shortfall,feedback,h('section',{class:'panel stack compact'},h('p',{class:'small muted'},tr('Domanda ','Question ')+(index+1)+' / '+attempt.itemCount),questionPresentation({id:q.questionId,prompt:loc(q.prompt),rows,outcome:finished?(q.isCorrect?'success':'failure'):null}),
    finished?feedbackPresentation({ok:q.isCorrect,correction:loc(q.options[q.correctIndex]),explanation:loc(q.explanation),sourceId:null,summary:true}):null,
    actions(btn(tr('Indietro','Previous'),()=>{index--;draw()},false,'chevron-left',{disabled:busy||index===0}),btn(tr('Avanti','Next'),()=>{index++;draw()},false,'chevron-right',{disabled:busy||index===attempt.itemCount-1}),!finished?btn(tr('Concludi','Finish'),finish,true,'check',{disabled:busy}):null)),
    finished?startControls:actions(reload));
  }
  load();return root;
 }
 return {render,leave};
}

// Cloud shared practice; no browser-side grading or local answer-key persistence.
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const fail=code=>{throw Object.assign(Error(code),{code})};
const local=x=>x&&typeof x.it==='string'&&typeof x.en==='string';
export function canonicalPracticeFilters(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['minDifficulty','maxDifficulty','includeUnclassified','objectives','topics','recoveryFrom'].includes(k)))fail('question_filter_invalid');
 const f={minDifficulty:1,maxDifficulty:5,includeUnclassified:true,objectives:[],topics:[],recoveryFrom:null,...input};
 if(!Number.isInteger(f.minDifficulty)||!Number.isInteger(f.maxDifficulty)||f.minDifficulty<1||f.maxDifficulty>5||f.minDifficulty>f.maxDifficulty||typeof f.includeUnclassified!=='boolean'||f.recoveryFrom!==null&&!uuid(f.recoveryFrom))fail('question_filter_invalid');
 for(const k of ['objectives','topics']){
  if(!Array.isArray(f[k])||f[k].length>50||!f[k].every(uuid))fail('question_filter_invalid');
  f[k]=[...new Set(f[k].map(x=>x.toLowerCase()))].sort();
 }
 if(f.recoveryFrom!==null)f.recoveryFrom=f.recoveryFrom.toLowerCase();
 return f;
}
export function validatePracticeFacets(value){
 if(!value||!Number.isSafeInteger(value.total)||value.total<0||value.total>5000||Object.keys(value).some(k=>!['total','objectives','topics','difficulty'].includes(k)))fail('invalid-facets');
 for(const k of ['objectives','topics']){
  const rows=value[k],seen=new Set();
  if(!Array.isArray(rows)||rows.length>5000||!rows.every(r=>{if(!r||!uuid(r.id)||seen.has(r.id)||!local(r.title)||!Number.isSafeInteger(r.count)||r.count<1||r.count>value.total||Object.keys(r).some(k=>!['id','title','count'].includes(k)))return false;seen.add(r.id);return true}))fail('invalid-facets');
 }
 const levels=new Set();
 if(!Array.isArray(value.difficulty)||value.difficulty.length>6||!value.difficulty.every(r=>{if(!r||r.level!==null&&(!Number.isInteger(r.level)||r.level<1||r.level>5)||levels.has(r.level)||!Number.isInteger(r.count)||r.count<1||r.count>value.total||Object.keys(r).some(k=>!['level','count'].includes(k)))return false;levels.add(r.level);return true})||value.difficulty.reduce((n,r)=>n+r.count,0)!==value.total)fail('invalid-facets');
 return value;
}
export function validateSharedAttempt(a){
 if(!a||!uuid(a.id)||!['active','finished','expired'].includes(a.status)||!['training','exam'].includes(a.mode)||!Number.isInteger(a.requestedCount)||a.requestedCount<1||a.requestedCount>100||!Number.isInteger(a.itemCount)||a.itemCount<1||a.itemCount>a.requestedCount||a.shortfall!==a.requestedCount-a.itemCount||!Array.isArray(a.items)||a.items.length!==a.itemCount)fail('invalid-attempt');
 if(Object.hasOwn(a,'filters')){const f=canonicalPracticeFilters(a.filters);if(f.recoveryFrom!==null&&a.mode!=='training')fail('invalid-attempt');a={...a,filters:f}}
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
 const result=r=>{if(r?.error)fail(['question_pool_empty','question_attempt_active','question_attempt_closed','question_attempt_rate_limit','question_pool_capacity','question_filter_invalid','question_filter_unavailable','question_filter_empty','question_recovery_invalid','question_recovery_empty','question_attempt_conflict'].includes(r.error.message)?r.error.message:r.error.code==='42501'?'forbidden':'request-failed');return r?.data};
 async function call(user,name,args){
  if(!uuid(user))fail('forbidden');
  const c=await clientFactory();
  const identity=async()=>{const r=await c.auth.getUser();if(r?.error||r?.data?.user?.id!==user||r.data.user.is_anonymous===true||!r.data.user.email_confirmed_at)fail('account-changed')};
  try{await identity();const data=result(await c.rpc(name,args));await identity();return data}finally{await c.auth.stopAutoRefresh?.()}
 }
 return {
  async facets(user,edition){if(!uuid(edition))fail('forbidden');return validatePracticeFacets(await call(user,'cri_qb_practice_facets',{p_edition:edition}))},
  async latest(user,edition){if(!uuid(edition))fail('forbidden');const a=await call(user,'cri_qb_latest_practice',{p_edition:edition});return a===null?null:validateSharedAttempt(a)},
  async start(user,edition,request,mode,count){if(!uuid(edition)||!uuid(request)||!['training','exam'].includes(mode)||!Number.isInteger(count)||count<1||count>100)fail('invalid-attempt');return validateSharedAttempt(await call(user,'cri_qb_start_practice',{p_edition:edition,p_request:request,p_mode:mode,p_count:count}))},
  async startFiltered(user,edition,request,mode,count,input){
   if(!uuid(edition)||!uuid(request)||!['training','exam'].includes(mode)||!Number.isInteger(count)||count<1||count>100)fail('invalid-attempt');
   const filters=canonicalPracticeFilters(input);if(filters.recoveryFrom!==null&&mode!=='training')fail('question_recovery_invalid');
   const a=validateSharedAttempt(await call(user,'cri_qb_start_filtered_practice',{p_edition:edition,p_request:request,p_mode:mode,p_count:count,p_filters:filters}));
   if(a.mode!==mode||a.requestedCount!==count||!a.filters||JSON.stringify(a.filters)!==JSON.stringify(filters))fail('invalid-attempt');
   return a;
  },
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
  let attempt=null,index=0,busy=false,pending=null,problem='',facets=null,facetsError='',configured=mode==='topic'||mode==='recovery',draft=canonicalPracticeFilters(),requested=mode==='exam'?30:10,kind=mode==='exam'?'exam':'training',search={objectives:'',topics:''},limit={objectives:20,topics:20};
  const msg=e=>e?.code==='question_pool_empty'?tr('Non ci sono ancora domande condivise approvate per questo tipo di corso.','There are no approved shared questions for this course type yet.'):e?.code==='question_filter_empty'?tr('Nessuna domanda condivisa corrisponde ai filtri scelti.','No approved shared question matches these filters.'):e?.code==='question_filter_unavailable'?tr('Alcuni argomenti o obiettivi non sono più disponibili. Ricarica i filtri.','Some topics or objectives are no longer available. Reload the filters.'):e?.code==='question_recovery_empty'?tr('Non ci sono errori recuperabili o domande condivise compatibili.','There are no recoverable errors or compatible shared questions.'):e?.code==='question_recovery_invalid'||e?.code==='question_filter_invalid'?tr('Configurazione non valida. Controlla i filtri.','Invalid configuration. Check your filters.'):e?.code==='question_attempt_conflict'?tr('Richiesta già usata con parametri diversi. Ricarica.','Request already used with different parameters. Reload.'):e?.code==='question_attempt_active'?tr('È già presente una sessione in corso. Riprendila.','A session is already active. Resume it.'):e?.code==='question_attempt_closed'?tr('La sessione è scaduta o conclusa. Ricarica.','The session expired or ended. Reload.'):e?.code==='forbidden'||e?.code==='account-changed'?tr('Accesso non disponibile.','Access unavailable.'):tr('Operazione non riuscita. Riprova.','Operation failed. Retry.');
  const perform=async(fn,reset=false)=>{if(busy||!current())return;busy=true;problem='';draw();try{const next=await fn();if(current()){attempt=next;if(reset){index=0;draft={...draft,recoveryFrom:null}}pending=null}}catch(e){if(current()){if(e.code==='account-changed'||e.code==='forbidden'){attempt=null;facets=null;pending=null;draft=canonicalPracticeFilters()}problem=msg(e)}}finally{busy=false;if(current())draw()}};
  async function load(){
   if(busy||!current())return;busy=true;problem='';draw();
   try{const a=await service.latest(captured.user,captured.edition);if(!current())return;attempt=a;index=0;pending=null;
    try{facets=await service.facets(captured.user,captured.edition);facetsError=''}catch(e){if(e.code==='account-changed'||e.code==='forbidden')throw e;facets=null;facetsError=msg(e)}
   }catch(e){if(current()){attempt=null;facets=null;problem=msg(e)}}finally{busy=false;if(current())draw()}
  }
  function start(mode,count,filters){
   if(!facets||busy)return;
   let canonical;try{canonical=canonicalPracticeFilters(filters)}catch(e){problem=msg(e);draw();return}
   const signature=JSON.stringify([mode,count,canonical]);
   if(!pending||pending.signature!==signature)pending={signature,id:globalThis.crypto.randomUUID()};
   const id=pending.id;
   perform(()=>service.startFiltered(captured.user,captured.edition,id,mode,count,canonical),true);
  }
  const missed=()=>attempt?.status==='finished'&&attempt.correctCount<attempt.itemCount;
  function choicesFor(k,title){
   const selected=draft[k],rows=facets?.[k]||[],needle=search[k].trim().toLocaleLowerCase(language()==='en'?'en':'it');
   const matching=rows.filter(r=>selected.includes(r.id)||!needle||loc(r.title).toLocaleLowerCase(language()==='en'?'en':'it').includes(needle));
   const visible=[...matching.filter(r=>selected.includes(r.id)),...matching.filter(r=>!selected.includes(r.id)).slice(0,limit[k])];
   const input=h('input',{type:'search',value:search[k],placeholder:tr('Cerca','Search'),'aria-label':title+' — '+tr('Cerca','Search'),onChange:e=>{search[k]=e.target.value;limit[k]=20;draw()}});
   return h('fieldset',{class:'stack compact'},h('legend',{},title+' ('+selected.length+')'),input,
    visible.length?visible.map(r=>h('label',{class:'choice'},h('input',{type:'checkbox',checked:selected.includes(r.id),disabled:busy||selected.length>=50&&!selected.includes(r.id),onChange:e=>{draft={...draft,[k]:e.target.checked?[...selected,r.id]:selected.filter(id=>id!==r.id)};draw()}}),h('span',{},loc(r.title)+' · '+r.count))):notice(tr('Nessuna voce disponibile.','No entries available.')),
    matching.filter(r=>!selected.includes(r.id)).length>limit[k]?btn(tr('Mostra altre voci','Show more'),()=>{limit[k]+=20;draw()},false,'plus',{disabled:busy}):null);
  }
  function configuration(){
   if(!configured||!facets)return null;
   const numeric=(label,key,min,max)=>h('label',{class:'field'},label,h('input',{type:'number',min,max,step:1,value:draft[key],disabled:busy,onChange:e=>{draft={...draft,[key]:Number(e.target.value)};draw()}}));
   const canStart=!busy&&facets.total>0&&Number.isInteger(requested)&&requested>=1&&requested<=100&&draft.minDifficulty>=1&&draft.maxDifficulty<=5&&draft.minDifficulty<=draft.maxDifficulty;
   return h('section',{class:'panel stack compact'},h('h2',{},tr('Configura esercitazione','Configure practice')),
    h('label',{class:'field'},tr('Modalità','Mode'),h('select',{disabled:busy,onChange:e=>{kind=e.target.value;if(kind==='exam')draft={...draft,recoveryFrom:null};draw()}},h('option',{value:'training',selected:kind==='training'},tr('Esercitazione','Practice')),h('option',{value:'exam',selected:kind==='exam'},tr('Simulazione','Simulation')))),
    h('label',{class:'field'},tr('Numero domande','Number of questions'),h('input',{type:'number',value:requested,min:1,max:100,step:1,disabled:busy,onChange:e=>{requested=Number(e.target.value);draw()}})),
    h('div',{class:'two-grid'},numeric(tr('Difficoltà minima','Minimum difficulty'),'minDifficulty',1,5),numeric(tr('Difficoltà massima','Maximum difficulty'),'maxDifficulty',1,5)),
    h('p',{class:'small muted'},facets.difficulty.map(d=>(d.level===null?tr('Non classificate','Unclassified'):String(d.level))+': '+d.count).join(' · ')),
    h('label',{class:'choice'},h('input',{type:'checkbox',checked:draft.includeUnclassified,disabled:busy,onChange:e=>{draft={...draft,includeUnclassified:e.target.checked};draw()}}),tr('Includi domande non classificate','Include unclassified questions')),
    choicesFor('objectives',tr('Obiettivi didattici','Learning objectives')),facets.topics.length?choicesFor('topics',tr('Argomenti','Topics')):notice(tr('Nessun argomento classificato nel pool approvato. Puoi scegliere gli obiettivi didattici.','No classified topics in the approved pool. You can select learning objectives.')),
    kind==='training'&&missed()?h('label',{class:'choice'},h('input',{type:'checkbox',checked:draft.recoveryFrom===attempt.id,disabled:busy,onChange:e=>{draft={...draft,recoveryFrom:e.target.checked?attempt.id:null};draw()}}),tr('Recupera gli errori dell’ultimo tentativo concluso','Recover missed items from the last finished attempt')):null,
    notice(tr('Più obiettivi o argomenti selezionati ampliano la scelta all’interno del gruppo; i gruppi di filtri si combinano. Le quantità disponibili precedono la deduplicazione.','Multiple objectives or topics broaden each filter group; filter groups combine. Availability counts precede deduplication.')),
    actions(btn(tr('Avvia test configurato','Start configured test'),()=>start(kind,requested,draft),true,'clipboard-check',{disabled:!canStart}),btn(tr('Azzera filtri','Reset filters'),()=>{draft=canonicalPracticeFilters();search={objectives:'',topics:''};limit={objectives:20,topics:20};draw()},false,'rotate-ccw',{disabled:busy})));
  }
  function draw(){
   const limitation=mode==='topic'?notice(tr('Seleziona uno o più obiettivi o argomenti approvati. Gli identificativi locali delle lezioni non sono automaticamente equivalenti tra docenti.','Select approved objectives or topics. Local lesson identifiers are not automatically equivalent across teachers.')):mode==='recovery'&&!missed()?notice(tr('Il recupero richiede un tentativo condiviso concluso con errori.','Recovery requires a finished shared attempt with missed items.')):null;
   const info=notice(tr('Solo domande condivise e approvate da docenti, dello stesso tipo di corso. Correzione finale sul server. Non è un esame ufficiale.','Only approved shared teacher questions of the same course type. Server-side final grading. Not an official exam.'));
   const feedback=problem?notice(problem,true):busy?notice(tr('Sincronizzazione…','Syncing…')):null;
   const reload=btn(tr('Ricarica','Reload'),load,false,'refresh-cw',{disabled:busy});
   const unavailable=busy||!facets||facets.total===0;
   const startControls=stack(facets?notice(tr('Domande approvate disponibili: ','Approved questions available: ')+facets.total):facetsError?notice(facetsError,true):null,facets?.total===0?notice(tr('Non ci sono ancora domande condivise approvate per questo tipo di corso. Le domande private non saranno utilizzate.','No approved shared questions exist for this course type yet. Private questions will not be used.')):null,actions(btn(tr('Esercitazione (10)','Practice (10)'),()=>start('training',10,{}),mode!=='exam','clipboard-check',{disabled:unavailable}),btn(tr('Simulazione (30)','Simulation (30)'),()=>start('exam',30,{}),mode==='exam','list-checks',{disabled:unavailable}),missed()?btn(tr('Recupero mirato','Targeted recovery'),()=>start('training',10,{recoveryFrom:attempt.id}),false,'rotate-ccw',{disabled:unavailable}):null,btn(configured?tr('Nascondi configurazione','Hide configuration'):tr('Personalizza','Customize'),()=>{configured=!configured;draw()},false,'sliders-horizontal',{disabled:busy||!facets}),reload),configuration());
   if(!attempt||attempt.status==='expired'){paint(info,limitation,attempt?notice(tr('Sessione precedente scaduta.','Previous session expired.')):null,feedback,startControls);return}
   const finished=attempt.status==='finished',q=attempt.items[index]||attempt.items[0];
   const rows=q.options.map((o,i)=>questionChoice({name:'shared-practice-'+q.position,value:i,checked:q.selectedIndex===i,disabled:busy||finished,onChange:()=>perform(()=>service.answer(captured.user,attempt.id,q.position,i)),label:loc(o)}));
   const selection=attempt.filters?.recoveryFrom?notice(tr('Recupero mirato · tentativo collegato','Targeted recovery · linked attempt')):null;
   const summary=finished?h('div',{class:'panel stack compact'},h('h2',{},tr('Risultato','Result')),h('strong',{},attempt.correctCount+' / '+attempt.itemCount+' · '+Math.round(100*attempt.correctCount/attempt.itemCount)+'%')):null;
   const shortfall=attempt.shortfall?notice(tr('Domande disponibili senza ripetizioni: ','Available non-duplicate questions: ')+attempt.itemCount+' / '+attempt.requestedCount):null;
   const finish=()=>{const left=attempt.items.filter(x=>x.selectedIndex===null).length;if(left&&!confirm(tr('Concludere anche con '+left+' domande senza risposta?','Finish with '+left+' unanswered questions?')))return;perform(()=>service.finish(captured.user,attempt.id))};
   paint(info,limitation,selection,summary,shortfall,feedback,h('section',{class:'panel stack compact'},h('p',{class:'small muted'},tr('Domanda ','Question ')+(index+1)+' / '+attempt.itemCount),questionPresentation({id:q.questionId,prompt:loc(q.prompt),rows,outcome:finished?(q.isCorrect?'success':'failure'):null}),
    finished?feedbackPresentation({ok:q.isCorrect,correction:loc(q.options[q.correctIndex]),explanation:loc(q.explanation),sourceId:null,summary:true}):null,
    actions(btn(tr('Indietro','Previous'),()=>{index--;draw()},false,'chevron-left',{disabled:busy||index===0}),btn(tr('Avanti','Next'),()=>{index++;draw()},false,'chevron-right',{disabled:busy||index===attempt.itemCount-1}),!finished?btn(tr('Concludi','Finish'),finish,true,'check',{disabled:busy}):null)),
    finished?startControls:actions(reload));
  }
  load();return root;
 }
 return {render,leave};
}

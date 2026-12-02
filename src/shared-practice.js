import {createApplicationUI} from './application-ui.js?v=6';
// Cloud shared practice; no browser-side grading or local answer-key persistence.
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const fail=code=>{throw Object.assign(Error(code),{code})};
const local=x=>x&&typeof x.it==='string'&&typeof x.en==='string';
export const PRACTICE_TYPES=Object.freeze(['single','multiple','boolean','matching','ordering','completion']);
const typed=['multiple','boolean','matching','ordering','completion'];
const labels=(tr,type)=>({single:tr('Scelta singola','Single choice'),multiple:tr('Scelta multipla','Multiple choice'),boolean:tr('Vero / falso','True / false'),matching:tr('Associazioni','Matching'),ordering:tr('Ordinamento','Ordering'),completion:tr('Completamento','Completion')})[type];
const plainBi=x=>local(x)&&Object.keys(x).length===2;
const strictBi=x=>plainBi(x)&&x.it.trim()&&x.en.trim();
const sameResponse=(q,a,b)=>q.type==='completion'?a?.language===b?.language&&a?.text===b?.text:q.type==='multiple'?Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every(v=>b.includes(v)):Array.isArray(b)?Array.isArray(a)&&a.length===b.length&&a.every((v,i)=>v===b[i]):a===b;
export const answeredPracticeItem=q=>q.type===undefined?q.selectedIndex!==null:q.response!==null;
export function practiceResumeIndex(a){if(a?.status!=='active')return 0;const next=a.items.findIndex(q=>!answeredPracticeItem(q));return next<0?a.items.length-1:next}
const indices=(v,n,min=1,max=n)=>Array.isArray(v)&&v.length>=min&&v.length<=max&&new Set(v).size===v.length&&v.every(i=>Number.isInteger(i)&&i>=0&&i<n);
const textNorm=v=>v.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const typedResponse=(q,v)=>q.type==='completion'?!!(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===2&&['it','en'].includes(v.language)&&typeof v.text==='string'&&textNorm(v.text).length>=1&&textNorm(v.text).length<=500&&v.text.length<=2000):q.type==='boolean'?Number.isInteger(v)&&v>=0&&v<2:q.type==='multiple'?indices(v,q.options.length):indices(v,q.options.length,q.options.length);
function validateTypedItem(q,finished){
 const allowed=['position','questionId','revisionId','prompt','type','response',...(q.type==='completion'?[]:['options']),...(q.type==='matching'?['left']:[]),...(finished?['isCorrect','correctResponse','explanation']:[])];
 if(!typed.includes(q.type)||!strictBi(q.prompt)||Object.keys(q).some(k=>!allowed.includes(k))||!Object.hasOwn(q,'response'))fail('invalid-attempt');
 if(q.type!=='completion'&&(!Array.isArray(q.options)||q.options.length<2||q.options.length>8||!q.options.every(strictBi)))fail('invalid-attempt');
 if(q.type==='boolean'&&q.options.length!==2||q.type==='matching'&&(!Array.isArray(q.left)||q.left.length!==q.options.length||!q.left.every(strictBi)))fail('invalid-attempt');
 if(q.response!==null&&!typedResponse(q,q.response))fail('invalid-attempt');
 if(finished){
  if(typeof q.isCorrect!=='boolean'||!strictBi(q.explanation))fail('invalid-attempt');
  if(q.type==='completion'){
   const v=q.correctResponse;if(!v||Object.keys(v).length!==2||!['it','en'].every(k=>Array.isArray(v[k])&&v[k].length>=1&&v[k].length<=10&&v[k].every(x=>typeof x==='string'&&textNorm(x).length>=1&&textNorm(x).length<=500)))fail('invalid-attempt');
   // The server decides correctness; avoid duplicating locale-sensitive grading.
  }else if(!typedResponse(q,q.correctResponse)||q.type==='multiple'&&!indices(q.correctResponse,q.options.length,2,q.options.length-1))fail('invalid-attempt');
  if(q.response===null&&q.isCorrect||q.type!=='completion'&&q.response!==null&&q.isCorrect!==sameResponse(q,q.response,q.correctResponse))fail('invalid-attempt');
 }
}
export function canonicalPracticeFilters(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['minDifficulty','maxDifficulty','includeUnclassified','objectives','topics','recoveryFrom','types'].includes(k)))fail('question_filter_invalid');
 const f={minDifficulty:1,maxDifficulty:5,includeUnclassified:true,objectives:[],topics:[],recoveryFrom:null,...input};
 if(!Number.isInteger(f.minDifficulty)||!Number.isInteger(f.maxDifficulty)||f.minDifficulty<1||f.maxDifficulty>5||f.minDifficulty>f.maxDifficulty||typeof f.includeUnclassified!=='boolean'||f.recoveryFrom!==null&&!uuid(f.recoveryFrom))fail('question_filter_invalid');
 for(const k of ['objectives','topics']){
  if(!Array.isArray(f[k])||f[k].length>50||!f[k].every(uuid))fail('question_filter_invalid');
  f[k]=[...new Set(f[k].map(x=>x.toLowerCase()))].sort();
 }
 if(f.recoveryFrom!==null)f.recoveryFrom=f.recoveryFrom.toLowerCase();
 if(Object.hasOwn(f,'types')){if(!Array.isArray(f.types)||!f.types.length||f.types.length>6||!f.types.every(x=>PRACTICE_TYPES.includes(x)))fail('question_filter_invalid');f.types=[...new Set(f.types)].sort()}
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
 const finished=a.status==='finished',ids=new Set(),revisions=new Set();
 if(Object.keys(a).some(k=>!['id','mode','status','filters','requestedCount','itemCount','shortfall','expiresAt','items',...(finished?['correctCount','finishedAt']:[])].includes(k)))fail('invalid-attempt');
 if(finished&&(!Number.isInteger(a.correctCount)||a.correctCount<0||a.correctCount>a.itemCount)||!finished&&Object.hasOwn(a,'correctCount'))fail('invalid-attempt');
 for(const [i,q] of a.items.entries()){
  if(!q||q.position!==i+1||!uuid(q.questionId)||ids.has(q.questionId.toLowerCase())||!uuid(q.revisionId)||revisions.has(q.revisionId.toLowerCase())||!plainBi(q.prompt))fail('invalid-attempt');
  ids.add(q.questionId.toLowerCase());revisions.add(q.revisionId.toLowerCase());
  if(!finished&&['isCorrect','correctIndex','correct','explanation','answer_key','solution','correctResponse','accepted'].some(k=>Object.hasOwn(q,k)))fail('answer-key-exposed');
  if(q.type!==undefined){validateTypedItem(q,finished);if(a.filters?.types&&!a.filters.types.includes(q.type))fail('invalid-attempt');continue}
  if(Object.keys(q).some(k=>!['position','questionId','revisionId','prompt','options','selectedIndex',...(finished?['isCorrect','correctIndex','explanation']:[])].includes(k))||a.filters?.types&&!a.filters.types.includes('single')||!Array.isArray(q.options)||q.options.length<2||q.options.length>8||!q.options.every(plainBi)||q.selectedIndex!==null&&(!Number.isInteger(q.selectedIndex)||q.selectedIndex<0||q.selectedIndex>=q.options.length))fail('invalid-attempt');
  if(finished){if(q.explanation!=null&&!plainBi(q.explanation)||typeof q.isCorrect!=='boolean'||!Number.isInteger(q.correctIndex)||q.correctIndex<0||q.correctIndex>=q.options.length||q.isCorrect!==(q.selectedIndex===q.correctIndex))fail('invalid-attempt')}
  else if(['isCorrect','correctIndex','correct','explanation','answer_key','solution'].some(k=>Object.hasOwn(q,k)))fail('answer-key-exposed');
 }
 if(finished&&a.items.filter(q=>q.isCorrect).length!==a.correctCount)fail('invalid-attempt');
 return a;
}
export function validatePracticeHistory(rows){
 if(!Array.isArray(rows)||rows.length>20)fail('invalid-history');
 const ids=new Set();
 for(const r of rows){
  if(!r||!uuid(r.id)||ids.has(r.id)||!['training','exam'].includes(r.mode)||typeof r.finishedAt!=='string'||!Number.isFinite(Date.parse(r.finishedAt))||!Number.isInteger(r.itemCount)||r.itemCount<1||r.itemCount>100||!Number.isInteger(r.correctCount)||r.correctCount<0||r.correctCount>r.itemCount||Object.keys(r).some(k=>!['id','mode','finishedAt','itemCount','correctCount'].includes(k)))fail('invalid-history');
  ids.add(r.id);
 }
 return rows;
}
export function createSharedPracticeService({clientFactory}){
 const result=r=>{if(r?.error)fail(['question_pool_empty','question_attempt_active','question_attempt_closed','question_attempt_rate_limit','question_pool_capacity','question_filter_invalid','question_filter_unavailable','question_filter_empty','question_recovery_invalid','question_recovery_empty','question_attempt_conflict'].includes(r.error.message)?r.error.message:r.error.code==='42501'?'forbidden':'request-failed');return r?.data};
 async function call(user,name,args){
  if(!uuid(user))fail('forbidden');
  const c=await clientFactory();
  const identity=async()=>{const r=await c.auth.getUser();if(r?.error||r?.data?.user?.id!==user||r.data.user.is_anonymous===true||!r.data.user.email_confirmed_at)fail('account-changed')};
  try{await identity();const data=result(await c.rpc(name,args));await identity();return data}finally{await c.auth.stopAutoRefresh?.()}
 }
 const scopedAttempt=async(user,id)=>{const a=validateSharedAttempt(await call(user,'cri_qb_attempt',{p_attempt:id}));if(a.id!==id)fail('invalid-attempt');return a};
 const recoverable=e=>!e?.code||e.code==='request-failed';
 // A failed acknowledgement may follow a committed mutation. Read only;
 // accept the receipt if its identity and recorded response match exactly.
 async function record(user,id,name,args,verify){
  let uncertain=null;
  try{if(await call(user,name,args)!==true)fail('request-failed')}catch(e){if(!recoverable(e))throw e;uncertain=e}
  const a=await scopedAttempt(user,id);
  if(!verify(a)){if(uncertain)throw uncertain;fail('invalid-attempt')}
  return a;
 }
 return {
  async facets(user,edition){if(!uuid(edition))fail('forbidden');return validatePracticeFacets(await call(user,'cri_qb_practice_facets',{p_edition:edition}))},
  async history(user,edition,before=null){
   if(!uuid(edition)||before!==null&&(!uuid(before.id)||typeof before.finishedAt!=='string'||!Number.isFinite(Date.parse(before.finishedAt))))fail('invalid-history');
   return validatePracticeHistory(await call(user,'cri_qb_practice_history',{p_edition:edition,p_before:before?.finishedAt??null,p_before_id:before?.id??null,p_limit:20}));
  },
  async historyDetail(user,id){
   if(!uuid(id))fail('invalid-history');
   const a=validateSharedAttempt(await call(user,'cri_qb_attempt',{p_attempt:id}));
   if(a.id!==id||a.status!=='finished')fail('invalid-history');
   return a;
  },
  async latest(user,edition){if(!uuid(edition))fail('forbidden');const a=await call(user,'cri_qb_latest_practice',{p_edition:edition});return a===null?null:validateSharedAttempt(a)},
  async start(user,edition,request,mode,count){if(!uuid(edition)||!uuid(request)||!['training','exam'].includes(mode)||!Number.isInteger(count)||count<1||count>100)fail('invalid-attempt');const a=validateSharedAttempt(await call(user,'cri_qb_start_practice',{p_edition:edition,p_request:request,p_mode:mode,p_count:count}));if(a.mode!==mode||a.requestedCount!==count)fail('invalid-attempt');return a},
  async startFiltered(user,edition,request,mode,count,input){
   if(!uuid(edition)||!uuid(request)||!['training','exam'].includes(mode)||!Number.isInteger(count)||count<1||count>100)fail('invalid-attempt');
   const filters=canonicalPracticeFilters(input);if(filters.recoveryFrom!==null&&mode!=='training')fail('question_recovery_invalid');
   const a=validateSharedAttempt(await call(user,'cri_qb_start_filtered_practice',{p_edition:edition,p_request:request,p_mode:mode,p_count:count,p_filters:filters}));
   if(a.mode!==mode||a.requestedCount!==count||!a.filters||JSON.stringify(a.filters)!==JSON.stringify(filters))fail('invalid-attempt');
   return a;
  },
  async answer(user,id,position,selected){if(!uuid(id)||!Number.isInteger(position)||position<1||position>100||!Number.isInteger(selected)||selected<0||selected>7)fail('invalid-answer');return record(user,id,'cri_qb_answer_practice',{p_attempt:id,p_position:position,p_selected:selected},a=>{const q=a.items[position-1];return q?.type===undefined&&q?.selectedIndex===selected})},
  async answerTyped(user,id,question,response){if(!uuid(id)||!question||!Number.isInteger(question.position)||question.position<1||question.position>100||!typed.includes(question.type)||!typedResponse(question,response))fail('invalid-answer');return record(user,id,'cri_qb_answer_typed_practice',{p_attempt:id,p_position:question.position,p_response:response},a=>{const q=a.items[question.position-1];return q?.questionId===question.questionId&&q?.revisionId===question.revisionId&&q?.type===question.type&&sameResponse(q,q.response,response)})},
  async finish(user,id){if(!uuid(id))fail('invalid-attempt');let a;try{a=validateSharedAttempt(await call(user,'cri_qb_finish_practice',{p_attempt:id}))}catch(e){if(!recoverable(e))throw e;a=await scopedAttempt(user,id);if(a.status!=='finished')throw e}if(a.id!==id||a.status!=='finished')fail('invalid-attempt');return a}
 };
}
export function createSharedPracticeView({h,btn,stack,actions,heading,icon,language,scope,routeActive,service,questionChoice,questionPresentation,feedbackPresentation,refreshIcons}){
 const {notice}=createApplicationUI({h,icon});
 let generation=0,active=null;
 const tr=(it,en)=>language()==='en'?en:it,loc=v=>v?.[language()]||v?.it||'';
 function leave(){generation++;active?.replaceChildren();active=null}
 function render(mode=''){
  leave();const captured=scope(),g=generation,body=h('div',{class:'stack compact'});active=body;
  const root=stack(heading(tr('Esercitazioni condivise','Shared practice'),'course'),body);
  const current=()=>g===generation&&active===body&&scope()===captured&&routeActive();
  const paint=(...nodes)=>{if(current()){body.replaceChildren(...nodes.flat(Infinity).filter(x=>x!=null&&x!==false));refreshIcons(root)}};
  if(!captured?.edition||!service){body.append(notice(tr('Apri un corso con iscrizione attiva.','Open a course with an active enrollment.')));return root}
  let attempt=null,index=0,busy=false,pending=null,problem='',facets=null,facetsError='',configured=mode==='topic'||mode==='recovery',draft=canonicalPracticeFilters({types:PRACTICE_TYPES}),requested=mode==='exam'?30:10,kind=mode==='exam'?'exam':'training',search={objectives:'',topics:''},limit={objectives:20,topics:20};
  let historyOpen=false,historical=false,historyRows=[],historyMore=false;
  const drafts=new Map();const keyFor=q=>attempt.id+'/'+q.position;
  const resetDrafts=()=>drafts.clear();
  const msg=e=>e?.code==='question_pool_empty'?tr('Non ci sono ancora domande condivise per questo tipo di corso.','There are no shared questions for this course type yet.'):e?.code==='question_filter_empty'?tr('Nessuna domanda condivisa corrisponde ai filtri scelti.','No approved shared question matches these filters.'):e?.code==='question_filter_unavailable'?tr('Alcuni argomenti o obiettivi non sono più disponibili. Ricarica i filtri.','Some topics or objectives are no longer available. Reload the filters.'):e?.code==='question_recovery_empty'?tr('Non ci sono errori recuperabili o domande condivise compatibili.','There are no recoverable errors or compatible shared questions.'):e?.code==='question_recovery_invalid'||e?.code==='question_filter_invalid'?tr('Configurazione non valida. Controlla i filtri.','Invalid configuration. Check your filters.'):e?.code==='question_attempt_conflict'?tr('Richiesta già usata con parametri diversi. Ricarica.','Request already used with different parameters. Reload.'):e?.code==='question_attempt_active'?tr('È già presente una sessione in corso. Riprendila.','A session is already active. Resume it.'):e?.code==='question_attempt_closed'?tr('La sessione è scaduta o conclusa. Ricarica.','The session expired or ended. Reload.'):e?.code==='forbidden'||e?.code==='account-changed'?tr('Accesso non disponibile.','Access unavailable.'):tr('Operazione non riuscita. Riprova.','Operation failed. Retry.');
  const perform=async(fn,reset=false)=>{if(busy||!current())return;busy=true;problem='';draw();try{const next=await fn();if(current()){attempt=next;if(reset){index=0;resetDrafts();draft={...draft,recoveryFrom:null}}pending=null}}catch(e){if(current()){if(e.code==='account-changed'||e.code==='forbidden'){attempt=null;facets=null;pending=null;draft=canonicalPracticeFilters({types:PRACTICE_TYPES});resetDrafts()}problem=msg(e)}}finally{busy=false;if(current())draw()}};
  async function load(){
   if(busy||!current())return;if(drafts.size&&!confirm(tr('Ricaricare perdendo le modifiche non registrate?','Reload and discard unsaved responses?')))return;historyOpen=false;historical=false;historyRows=[];historyMore=false;busy=true;problem='';draw();
   try{const a=await service.latest(captured.user,captured.edition);if(!current())return;attempt=a;index=practiceResumeIndex(a);pending=null;resetDrafts();
    try{facets=await service.facets(captured.user,captured.edition);facetsError=''}catch(e){if(e.code==='account-changed'||e.code==='forbidden')throw e;facets=null;facetsError=msg(e)}
   }catch(e){if(current()){attempt=null;facets=null;problem=msg(e)}}finally{busy=false;if(current())draw()}
  }
  const historyFailure=e=>{if(e.code==='account-changed'||e.code==='forbidden'){historyRows=[];historyOpen=false;historical=false;attempt=null;facets=null;resetDrafts()}problem=msg(e)};
  async function loadHistory(more=false){
   if(busy||!current()||attempt?.status==='active')return;
   historyOpen=true;historical=false;busy=true;problem='';if(!more){historyRows=[];historyMore=false}draw();
   try{const rows=await service.history(captured.user,captured.edition,more?historyRows.at(-1):null);if(current()){const known=new Set(historyRows.map(r=>r.id));historyRows.push(...rows.filter(r=>!known.has(r.id)));historyMore=rows.length===20}}
   catch(e){if(current())historyFailure(e)}finally{busy=false;if(current())draw()}
  }
  async function openHistoryDetail(row){
   if(busy||!current()||!historyOpen)return;busy=true;problem='';draw();
   try{const a=await service.historyDetail(captured.user,row.id);if(current()){attempt=a;index=0;resetDrafts();historyOpen=false;historical=true}}
   catch(e){if(current())historyFailure(e)}finally{busy=false;if(current())draw()}
  }
  function historyPanel(){
   const date=v=>new Intl.DateTimeFormat(language()==='en'?'en-GB':'it-IT',{dateStyle:'medium',timeStyle:'short'}).format(new Date(v));
   return h('section',{class:'panel stack compact'},h('h2',{},tr('Storico esercitazioni','Practice history')),historyRows.length?historyRows.map(row=>h('div',{class:'list-row'},h('div',{class:'stack compact'},h('strong',{},row.mode==='exam'?tr('Simulazione','Simulation'):tr('Esercitazione','Practice')),h('span',{class:'small muted'},date(row.finishedAt)),h('strong',{},row.correctCount+' / '+row.itemCount+' · '+Math.round(100*row.correctCount/row.itemCount)+'%')),btn(tr('Dettagli','Details'),()=>openHistoryDetail(row),false,'eye',{disabled:busy}))):!busy?notice(tr('Nessun tentativo concluso.','No completed attempts.')):null,
    actions(historyMore?btn(tr('Mostra altri','Show more'),()=>loadHistory(true),false,'plus',{disabled:busy}):null,btn(tr('Torna alle esercitazioni','Back to practice'),load,false,'chevron-left',{disabled:busy})));
  }
  function start(mode,count,filters){
   if(!facets||busy)return;
   let canonical;try{canonical=canonicalPracticeFilters({types:PRACTICE_TYPES,...filters})}catch(e){problem=msg(e);draw();return}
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
   const canStart=!busy&&facets.total>0&&Number.isInteger(requested)&&requested>=1&&requested<=100&&draft.minDifficulty>=1&&draft.maxDifficulty<=5&&draft.minDifficulty<=draft.maxDifficulty&&draft.types.length>0;
   return h('section',{class:'panel stack compact'},h('h2',{},tr('Configura esercitazione','Configure practice')),
    h('label',{class:'field'},tr('Modalità','Mode'),h('select',{disabled:busy,onChange:e=>{kind=e.target.value;if(kind==='exam')draft={...draft,recoveryFrom:null};draw()}},h('option',{value:'training',selected:kind==='training'},tr('Esercitazione','Practice')),h('option',{value:'exam',selected:kind==='exam'},tr('Simulazione','Simulation')))),
    h('label',{class:'field'},tr('Numero domande','Number of questions'),h('input',{type:'number',value:requested,min:1,max:100,step:1,disabled:busy,onChange:e=>{requested=Number(e.target.value);draw()}})),
    h('div',{class:'two-grid'},numeric(tr('Difficoltà minima','Minimum difficulty'),'minDifficulty',1,5),numeric(tr('Difficoltà massima','Maximum difficulty'),'maxDifficulty',1,5)),
    h('p',{class:'small muted'},facets.difficulty.map(d=>(d.level===null?tr('Non classificate','Unclassified'):String(d.level))+': '+d.count).join(' · ')),
    h('label',{class:'choice'},h('input',{type:'checkbox',checked:draft.includeUnclassified,disabled:busy,onChange:e=>{draft={...draft,includeUnclassified:e.target.checked};draw()}}),tr('Includi domande non classificate','Include unclassified questions')),
    h('fieldset',{class:'stack compact'},h('legend',{},tr('Tipologie di domanda','Question types')),PRACTICE_TYPES.map(type=>h('label',{class:'choice'},h('input',{type:'checkbox',checked:draft.types.includes(type),disabled:busy,onChange:e=>{draft={...draft,types:e.target.checked?[...draft.types,type]:draft.types.filter(t=>t!==type)};draw()}}),labels(tr,type)))),
    choicesFor('objectives',tr('Obiettivi didattici','Learning objectives')),facets.topics.length?choicesFor('topics',tr('Argomenti','Topics')):notice(tr('Nessun argomento classificato nel pool condiviso. Puoi scegliere gli obiettivi didattici.','No classified topics in the shared pool. You can select learning objectives.')),
    kind==='training'&&missed()?h('label',{class:'choice'},h('input',{type:'checkbox',checked:draft.recoveryFrom===attempt.id,disabled:busy,onChange:e=>{draft={...draft,recoveryFrom:e.target.checked?attempt.id:null};draw()}}),tr('Recupera gli errori dell’ultimo tentativo concluso','Recover missed items from the last finished attempt')):null,
    notice(tr('Più obiettivi o argomenti selezionati ampliano la scelta all’interno del gruppo; i gruppi di filtri si combinano. Le quantità disponibili precedono la deduplicazione.','Multiple objectives or topics broaden each filter group; filter groups combine. Availability counts precede deduplication.')),
    actions(btn(tr('Avvia test configurato','Start configured test'),()=>start(kind,requested,draft),true,'clipboard-check',{disabled:!canStart}),btn(tr('Azzera filtri','Reset filters'),()=>{draft=canonicalPracticeFilters({types:PRACTICE_TYPES});search={objectives:'',topics:''};limit={objectives:20,topics:20};draw()},false,'rotate-ccw',{disabled:busy})));
  }
  const answered=answeredPracticeItem;
  function responseText(q,v){
   if(v===null)return tr('Nessuna risposta','No answer');
   if(q.type==='completion')return v.text;
   if(q.type==='boolean')return loc(q.options[v]);
   if(q.type==='matching')return q.left.map((l,i)=>loc(l)+' → '+loc(q.options[v[i]])).join(' · ');
   return v.map(i=>loc(q.options[i])).join(q.type==='ordering'?' → ':' · ');
  }
  function correctionText(q){
   if(q.type===undefined)return loc(q.options[q.correctIndex]);
   if(q.type==='completion')return (q.correctResponse[q.response?.language||language()]||q.correctResponse.it).join(' / ');
   return responseText(q,q.correctResponse);
  }
  function typedRows(q,finished){
   if(finished)return [h('p',{class:'small'},tr('Risposta registrata: ','Recorded answer: ')+responseText(q,q.response))];
   const k=keyFor(q),saved=q.response,blocked=busy;
   if(q.type==='boolean')return q.options.map((o,i)=>questionChoice({name:'shared-practice-'+q.position,value:i,checked:saved===i,disabled:blocked,onChange:()=>perform(()=>service.answerTyped(captured.user,attempt.id,q,i)),label:loc(o)}));
   let value=drafts.has(k)?drafts.get(k):saved;
   if(value===null)value=q.type==='completion'?{language:language()==='en'?'en':'it',text:''}:q.type==='multiple'?[]:q.type==='matching'?Array(q.left.length).fill(null):[];
   const set=v=>{drafts.set(k,v);draw()};
   const save=()=>{if(!typedResponse(q,value))return;perform(async()=>{const result=await service.answerTyped(captured.user,attempt.id,q,value);drafts.delete(k);return result})};
   const dirty=drafts.has(k),valid=typedResponse(q,value);
   const saveButton=btn(tr('Registra risposta','Save answer'),save,true,'check',{disabled:blocked||!valid||!dirty});
   let content;
   if(q.type==='completion'){
    const input=h('input',{type:'text',maxlength:500,value:value.text,disabled:blocked,'aria-label':tr('Completa la risposta','Complete the answer'),onInput:e=>{value={...value,text:e.target.value};drafts.set(k,value);saveButton.disabled=blocked||!typedResponse(q,value)}});
    content=h('div',{class:'stack compact'},h('label',{class:'field'},tr('Lingua della risposta','Answer language'),h('select',{disabled:blocked,onChange:e=>set({...value,language:e.target.value})},h('option',{value:'it',selected:value.language==='it'},'Italiano'),h('option',{value:'en',selected:value.language==='en'},'English'))),input);
   }else if(q.type==='multiple'){
    content=h('fieldset',{class:'stack compact'},h('legend',{},tr('Seleziona tutte le risposte corrette','Select all correct answers')),q.options.map((o,i)=>h('label',{class:'choice'},h('input',{type:'checkbox',checked:value.includes(i),disabled:blocked,onChange:e=>set(e.target.checked?[...value,i]:value.filter(x=>x!==i))}),loc(o))));
   }else if(q.type==='matching'){
    content=h('div',{class:'stack compact'},q.left.map((l,i)=>h('label',{class:'field'},loc(l),h('select',{'aria-label':loc(l),disabled:blocked,onChange:e=>{const next=[...value];next[i]=e.target.value===''?null:Number(e.target.value);set(next)}},h('option',{value:'',selected:value[i]===null},tr('Seleziona associazione','Select match')),q.options.map((o,j)=>h('option',{value:String(j),selected:value[i]===j,disabled:value.some((x,p)=>p!==i&&x===j)},loc(o)))))));
   }else{
    content=h('div',{class:'stack compact'},notice(tr('Seleziona gli elementi nell’ordine corretto.','Select items in the correct order.')),h('ol',{class:'content-list'},value.map(i=>h('li',{},loc(q.options[i])))),actions(q.options.map((o,i)=>btn(loc(o),()=>set([...value,i]),false,'plus',{disabled:blocked||value.includes(i)}))),actions(btn(tr('Rimuovi ultimo','Undo last'),()=>set(value.slice(0,-1)),false,'undo-2',{disabled:blocked||!value.length}),btn(tr('Azzera ordine','Reset order'),()=>set([]),false,'rotate-ccw',{disabled:blocked})));
   }
   return [content,actions(saveButton,dirty?btn(tr('Ripristina risposta registrata','Restore recorded answer'),()=>{drafts.delete(k);draw()},false,'rotate-ccw',{disabled:blocked}):null),dirty?notice(tr('Modifiche non registrate.','Unsaved response.')):saved!==null?notice(tr('Risposta registrata.','Answer saved.')):null];
  }
  function move(delta){if(busy||!current()||!attempt||index+delta<0||index+delta>=attempt.items.length)return;const q=attempt.items[index];if(drafts.has(keyFor(q))){problem=tr('Registra o ripristina la risposta prima di cambiare domanda.','Save or restore the response before moving to another item.');draw();return}problem='';index+=delta;draw()}
  function draw(){
   const limitation=mode==='topic'?notice(tr('Seleziona uno o più obiettivi o argomenti condivisi. Gli identificativi locali delle lezioni non sono automaticamente equivalenti tra docenti.','Select shared objectives or topics. Local lesson identifiers are not automatically equivalent across teachers.')):mode==='recovery'&&!missed()?notice(tr('Il recupero richiede un tentativo condiviso concluso con errori.','Recovery requires a finished shared attempt with missed items.')):null;
   const info=notice(tr('Domande condivise dai docenti dello stesso tipo di corso. Correzione finale sul server. Non è un esame ufficiale.','Shared teacher questions of the same course type. Server-side final grading. Not an official exam.'));
   const feedback=problem?notice(problem,true):busy?notice(tr('Sincronizzazione…','Syncing…')):null;
   const reload=btn(tr('Ricarica','Reload'),load,false,'refresh-cw',{disabled:busy});
   if(historyOpen){paint(feedback,historyPanel());return}
   const unavailable=busy||!facets||facets.total===0;
   const startControls=stack(facets?notice(tr('Domande condivise disponibili: ','Shared questions available: ')+facets.total):facetsError?notice(facetsError,true):null,facets?.total===0?notice(tr('Non ci sono ancora domande condivise per questo tipo di corso. Le domande private non saranno utilizzate.','No shared questions exist for this course type yet. Private questions will not be used.')):null,actions(btn(tr('Esercitazione (10)','Practice (10)'),()=>start('training',10,{}),mode!=='exam','clipboard-check',{disabled:unavailable}),btn(tr('Simulazione (30)','Simulation (30)'),()=>start('exam',30,{}),mode==='exam','list-checks',{disabled:unavailable}),missed()?btn(tr('Recupero mirato','Targeted recovery'),()=>start('training',10,{recoveryFrom:attempt.id}),false,'rotate-ccw',{disabled:unavailable}):null,btn(configured?tr('Nascondi configurazione','Hide configuration'):tr('Personalizza','Customize'),()=>{configured=!configured;draw()},false,'sliders-horizontal',{disabled:busy||!facets}),service.history?btn(tr('Storico','History'),()=>loadHistory(),false,'history',{disabled:busy}):null,reload),configuration());
   if(!attempt||attempt.status==='expired'){paint(info,limitation,attempt?notice(tr('Sessione precedente scaduta.','Previous session expired.')):null,feedback,startControls);return}
   const finished=attempt.status==='finished',q=attempt.items[index]||attempt.items[0];
   const rows=q.type===undefined?q.options.map((o,i)=>questionChoice({name:'shared-practice-'+q.position,value:i,checked:q.selectedIndex===i,disabled:busy||finished,onChange:()=>perform(()=>service.answer(captured.user,attempt.id,q.position,i)),label:loc(o)})):typedRows(q,finished);
   const selection=attempt.filters?.recoveryFrom?notice(tr('Recupero mirato · tentativo collegato','Targeted recovery · linked attempt')):null;
   const summary=finished?h('div',{class:'panel stack compact'},h('h2',{},tr('Risultato','Result')),h('strong',{},attempt.correctCount+' / '+attempt.itemCount+' · '+Math.round(100*attempt.correctCount/attempt.itemCount)+'%')):null;
   const progress=finished?null:h('p',{class:'small muted',role:'status'},attempt.items.filter(answered).length+' / '+attempt.itemCount+' '+tr('risposte registrate','answers saved'));
   const shortfall=attempt.shortfall?notice(tr('Domande disponibili senza ripetizioni: ','Available non-duplicate questions: ')+attempt.itemCount+' / '+attempt.requestedCount):null;
   const finish=()=>{if(busy||!current()||attempt.status!=='active')return;if(drafts.size){problem=tr('Registra o ripristina le risposte non salvate prima di concludere.','Save or restore unsaved responses before finishing.');draw();return}const left=attempt.items.filter(x=>!answered(x)).length;if(left&&!confirm(tr('Concludere anche con '+left+' domande senza risposta?','Finish with '+left+' unanswered questions?')))return;perform(()=>service.finish(captured.user,attempt.id))};
   paint(info,limitation,selection,summary,shortfall,feedback,progress,h('section',{class:'panel stack compact'},h('p',{class:'small muted'},tr('Domanda ','Question ')+(index+1)+' / '+attempt.itemCount+' · '+labels(tr,q.type||'single')),questionPresentation({id:q.questionId,prompt:loc(q.prompt),rows,outcome:finished?(q.isCorrect?'success':'failure'):null}),
    finished?feedbackPresentation({ok:q.isCorrect,correction:correctionText(q),explanation:loc(q.explanation),sourceId:null,summary:true,given:answered(q)?(q.type===undefined?loc(q.options[q.selectedIndex]):responseText(q,q.response)):tr('Nessuna risposta','No answer'),outcomeLabel:answered(q)?null:tr('Non risposta','Unanswered')}):null,
    actions(btn(tr('Indietro','Previous'),()=>move(-1),false,'chevron-left',{disabled:busy||index===0}),btn(tr('Avanti','Next'),()=>move(1),false,'chevron-right',{disabled:busy||index===attempt.itemCount-1}),!finished?btn(tr('Concludi','Finish'),finish,true,'check',{disabled:busy}):null)),
    historical?actions(btn(tr('Torna allo storico','Back to history'),()=>{historyOpen=true;historical=false;draw()},false,'chevron-left')):finished?startControls:actions(reload));
  }
  load();return root;
 }
 return {render,leave};
}

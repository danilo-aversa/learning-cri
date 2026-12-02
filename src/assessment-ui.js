import {MODES,TYPES,COGNITIVE,IMPORTANCE,PROFILES,bankFor,questionErrors,generate,createSession,enter,remaining,draft,hint,submit,move,finish,manualGrade,summary,allowedErrors,mastery,questionAnalytics,localize,legacyObservation,profileMetrics,validSession,guidedConfig,generateGuided,markSkipped,questionProgress,canMove,nextUnanswered,resultDetails,learnerTests,comparableTests,generateRecovery,recoveryCandidates,questionTopics,validResponse,totalExpired} from './assessment-core.js?v=0.7.18';
import {writeSnapshot} from './storage.js';
const labels={
 it:{training:'Allenamento',verification:'Verifica',exam:'Simulazione',recovery:'Recupero',review:'Ripasso',adaptive:'Adattiva',challenge:'Sfida',diagnostic:'Valutazione iniziale',easy:'Facile',normal:'Intermedio',hard:'Difficile',expert:'Esperto',extreme:'Sfida',single:'Scelta singola',multiple:'Scelta multipla',boolean:'Vero/Falso',ordering:'Ordinamento',matching:'Associazione',completion:'Completamento',scenario:'Scenario decisionale',visual:'Riconoscimento visivo',open:'Risposta aperta',recall:'Memorizzazione',understand:'Comprensione',apply:'Applicazione',analyse:'Analisi',evaluate:'Valutazione',create:'Creazione',secondary:'Secondaria',ordinary:'Ordinaria',fundamental:'Fondamentale',critical:'Critica',draft:'Bozza',published:'Pubblicata',archived:'Archiviata',insufficient:'Dati insufficienti',consolidated:'Consolidato',developing:'In sviluppo',weak:'Da recuperare',graded:'Valutata',pending:'In attesa di correzione',timeout:'Tempo scaduto',skipped:'Non risposta'},
 en:{training:'Practice',verification:'Assessment',exam:'Exam simulation',recovery:'Recovery',review:'Review',adaptive:'Adaptive',challenge:'Challenge',diagnostic:'Diagnostic',easy:'Easy',normal:'Intermediate',hard:'Hard',expert:'Expert',extreme:'Challenge',single:'Single choice',multiple:'Multiple choice',boolean:'True/false',ordering:'Ordering',matching:'Matching',completion:'Completion',scenario:'Decision scenario',visual:'Visual recognition',open:'Open answer',recall:'Recall',understand:'Understand',apply:'Apply',analyse:'Analyse',evaluate:'Evaluate',create:'Create',secondary:'Secondary',ordinary:'Ordinary',fundamental:'Fundamental',critical:'Critical',draft:'Draft',published:'Published',archived:'Archived',insufficient:'Insufficient evidence',consolidated:'Consolidated',developing:'Developing',weak:'Needs practice',graded:'Graded',pending:'Pending grading',timeout:'Timed out',skipped:'Unanswered'}
};
const copy=x=>JSON.parse(JSON.stringify(x));
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const blank=()=>({version:1,overrides:[],sessions:[],profiles:{},definitions:[],drafts:[],classResults:[],active:null});
const validData=x=>x&&x.version===1&&Array.isArray(x.overrides)&&Array.isArray(x.sessions)&&x.profiles&&Array.isArray(x.definitions);
export function createAssessment({h,btn,panel,stack,actions,heading,goto,icon,ring,readerHeader,readerNavButton,questionChoice,questionPresentation,feedbackPresentation,sourceDisclosure,course,language,refresh,storage=localStorage,scopeKey=()=> 'local'}){
 let key=null,raw=null,data=blank(),failure='',timer=null,settings=null,preset='easy',edit=null,search='',scope='',viewId=null,freshAnswer=null,freshResultId=null,resultFrame=null,runEpoch=0;
 const lang=()=>language()==='en'?'en':'it',tr=(it,en)=>lang()==='en'?en:it,L=x=>labels[lang()][x]||x,loc=v=>localize(v,lang());
 const opt=(v,label)=>h('option',{value:v},label);
 const field=(label,control)=>h('label',{class:'field'},label,control);
 const button=(it,en,fn,primary=false)=>btn(tr(it,en),fn,primary);
 const message=(it,en)=>h('p',{class:'muted small'},tr(it,en));
 const select=(value,options,change)=>{const e=h('select',{onChange:e=>change(e.target.value)},options.map(([v,label])=>opt(v,label)));e.value=String(value);return e};
 const input=(value,change,type='text',extra={})=>h('input',{type,value,onInput:e=>change(type==='number'?Number(e.target.value):e.target.value),...extra});
 const area=(value,change)=>{const el=h('textarea',{rows:3,onInput:e=>change(e.target.value)});el.value=value||'';return el};
 const check=(name,value,change)=>h('label',{class:'field'},h('span',{},h('input',{type:'checkbox',checked:value,onChange:e=>change(e.target.checked)}),' '+name));
 const num=(name,v,change,min,max)=>field(name,input(v,change,'number',{min,max,step:1}));
 const persist=()=>{try{const next=JSON.stringify(data),r=writeSnapshot(storage,key,raw,next);if(!r.ok)throw Error(r.reason);raw=next;failure='';return true}catch{failure=tr('Salvataggio locale non riuscito: esporta il backup prima di ricaricare.','Local save failed: export a backup before reloading.');document.getElementById('assessment-error')?.replaceChildren(failure);return false}};
 const load=()=>{const c=course(),scopeId=scopeKey(),k=(scopeId==='local'?'learning-cri-assessment/v1/':'learning-cri-assessment/'+scopeId+'/')+c.id+'/'+c.version;if(k===key)return;key=k;data=blank();settings=null;edit=null;scope='';failure='';try{raw=storage.getItem(key);if(raw){const parsed=JSON.parse(raw);if(!validData(parsed))throw Error();data={...blank(),...parsed}}}catch{failure=tr('Archivio locale non leggibile. Nessuna sovrascrittura automatica.','Unreadable local archive. No automatic overwrite.');raw=undefined}};
 const cloud=()=>scopeKey()!=='local';
 const bank=()=>bankFor(course(),cloud()?[]:data.overrides);
 const session=()=>data.sessions.find(s=>s.id===data.active);
 const objectiveName=id=>loc(course().concepts.find(c=>c.id===id)?.title)||id;
 const currentSettings=()=>settings||=( {mode:'training',count:10,...PROFILES.easy,confidence:false,strictOptions:false,criticalGate:false,stopOnErrors:false,moduleId:'',lessonId:scope,topics:[],types:[...TYPES],quotas:{}} );
 const update=()=>{persist();refresh()};
 const error=(msg)=>{failure=msg;document.getElementById('assessment-error')?.replaceChildren(msg)};
 const fileInput=handler=>h('input',{type:'file',accept:'application/json,.json',onChange:async e=>{const f=e.target.files[0];if(!f)return;const openedKey=key;try{if(f.size>8000000)throw Error('file-too-large');const obj=JSON.parse(await f.text());if(openedKey!==key)return;handler(obj)}catch(err){error(tr('Importazione non riuscita: ','Import failed: ')+err.message)}finally{e.target.value=''}}});
 const exportJson=(obj,name)=>{const u=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));const a=h('a',{href:u,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)};
 const navigation=()=>actions(button('Configura test','Configure test',()=>goto('assessment')),button('Banca domande','Question bank',()=>goto('assessment-bank')),button('Preparazione','Mastery',()=>goto('assessment-mastery')),button('Risultati','Results',()=>goto('assessment-history')),button('Analisi domande','Item analytics',()=>goto('assessment-analytics')),button('Classe locale','Local classroom',()=>goto('assessment-class')));
 const shell=(title,...body)=>stack(heading(title,'practice'),navigation(),h('p',{id:'assessment-error',role:'alert'},failure),...body,message('Prototipo locale: non è un esame ufficiale. Nessun dato trasmesso a un docente.','Local prototype: not an official exam. No data sent to a teacher.'));
 const learnerShell=(title,...body)=>h('section',{class:'reading stack guided-quiz'},heading(title,'practice'),h('p',{id:'assessment-error',role:'alert'},failure),body);
 const guidedTitle=mode=>mode==='exam'?tr('Simulazione','Exam simulation'):mode==='recovery'?tr('Recupero mirato','Targeted recovery'):tr('Esercitazione','Practice');
 const testTitle=s=>(s.config.guided?guidedTitle(s.config.mode):L(s.config.mode))+(s.config.guidedProfile?' · '+L(s.config.guidedProfile):'');
 function startGenerated(g,confirmShortfall=true){
  if(cloud()&&(!g.config.lessonId||!course().lessons.some(l=>l.id===g.config.lessonId)||g.items.some(q=>q.lessonId!==g.config.lessonId))){error(tr('I test autonomi cloud usano la banca condivisa. Seleziona una lezione per esercitarti sulle sue domande.','Autonomous cloud tests use the shared bank. Select a lesson to practise its questions.'));return false}
  if(g.shortfall&&confirmShortfall&&!confirm(tr('Disponibili solo ','Only available: ')+g.items.length+'. '+tr('Continuare?','Continue?')))return false;
  const active=session();
  if(active&&active.status!=='finished'&&!confirm(tr('Archiviare la sessione precedente come incompleta?','Archive the previous session as incomplete?')))return false;
  if(active&&active.status==='ready')enter(active);
  if(active&&active.status==='active')finish(active,Date.now(),'replaced');
  const a=createSession(g,uid());data.sessions.push(a);data.active=a.id;persist();goto('assessment-run');return true;
 }
 function parseGuided(id){
  const [mode,lessonId]=String(id||'training').split('~');
  return {mode:mode==='exam'?'exam':'training',lessonId:course().lessons.some(l=>l.id===lessonId)?lessonId:''};
 }
 function levels(id){
  const {mode,lessonId}=parseGuided(id),label=guidedTitle(mode),profiles=Object.keys(PROFILES);
  const selectionScope={lessonId};
  const items=bank(),completed=data.sessions.filter(x=>x.status==='finished');
  const available=profiles.map(p=>{try{return generateGuided(items,mode,p,completed,()=>.5,Date.now(),selectionScope).items.length>0}catch{return false}});
  const caption=lessonId?loc(course().lessons.find(l=>l.id===lessonId)?.title):'';
  return h('section',{class:'stack guided-level-page'},heading(label,'practice'),
   h('div',{class:'guided-level-intro stack'},h('h2',{},tr('Scegli la difficoltà','Choose your difficulty')),caption?h('p',{class:'muted'},caption):null),
   h('p',{id:'assessment-error',role:'alert'},failure),
   h('div',{class:'guided-levels',role:'group','aria-label':tr('Livelli di difficoltà','Difficulty levels')},profiles.map((p,i)=>h('button',{type:'button',class:'guided-level-button',disabled:!available[i],onClick:()=>{try{startGenerated(generateGuided(bank(),mode,p,data.sessions.filter(x=>x.status==='finished'),Math.random,Date.now(),selectionScope),false)}catch{error(tr('Non ci sono domande disponibili per questo livello.','No questions are available for this level.'))}}},h('span',{class:'guided-level-disc','aria-hidden':'true'},h('span',{class:'guided-level-bars'},Array.from({length:5},(_,j)=>h('span',{class:'guided-level-bar'+(j<=i?' filled':''),'data-height':j+1})))),h('span',{class:'guided-level-label'},L(p))))),
   available.some(x=>!x)?h('p',{class:'muted small guided-level-notice'},tr('I livelli non disponibili richiedono altre domande nella banca.','Unavailable levels need more items in the bank.')):null,
   h('div',{class:'guided-custom'},h('button',{type:'button',class:'guided-custom-button',onClick:()=>{preset='normal';settings={...guidedConfig(mode,preset),guided:false,guidedProfile:null,lessonId};scope=lessonId;goto('assessment')}},h('i',{'data-lucide':'sliders-horizontal','aria-hidden':'true',class:'icon'}),tr('Personalizza','Customize'))));
 }
 function guidedNotice(s){
  if(!s.config.guided)return null;
  if(s.config.guidedFallback)return message('La banca non ha ancora domande classificate a questo livello: si applicano tempo, opzioni e regole del preset alle domande disponibili.','The bank has no items classified at this level yet: the preset timing, options and rules apply to the available items.');
  return s.shortfall?message('Il quiz usa tutte le domande disponibili per il livello scelto.','This quiz uses all available items for the chosen level.'):null;
 }
 function configure(lessonId){
  if(lessonId&&course().lessons.some(l=>l.id===lessonId)&&lessonId!==scope){scope=lessonId;settings=null}
  const s=currentSettings(),set=(k,v)=>s[k]=v;
  const profiles={...PROFILES,...data.profiles};
  const topics=[...new Set(bank().flatMap(questionTopics))];
  const definitions=data.definitions;
  const active=session();
  return shell(tr('Quiz e test','Quizzes and tests'),active&&active.status!=='finished'?panel(h('h2',{},tr('Sessione in corso','Session in progress')),button('Riprendi','Resume',()=>goto('assessment-run'),true)):null,
   panel(h('h2',{},tr('Configurazione','Configuration')),
    field(tr('Modalità','Mode'),select(s.mode,MODES.map(x=>[x,L(x)]),v=>set('mode',v))),
    field(tr('Profilo di difficoltà','Difficulty profile'),select(preset,Object.keys(profiles).map(x=>[x,L(x)]),v=>{preset=v;Object.assign(s,profiles[v]);refresh()})),
    h('div',{class:'two-grid'},num(tr('Domande','Questions'),s.count,v=>set('count',v),1,200),num(tr('Difficoltà minima','Minimum difficulty'),s.min,v=>set('min',v),1,5),num(tr('Difficoltà massima','Maximum difficulty'),s.max,v=>set('max',v),1,5),num(tr('Numero opzioni','Options'),s.options,v=>set('options',v),2,12),num(tr('Secondi per domanda (0 = nessun limite)','Seconds per item (0 = unlimited)'),s.seconds,v=>set('seconds',v),0,3600),num(tr('Secondi complessivi (0 = nessun limite)','Total seconds (0 = unlimited)'),s.totalSeconds,v=>set('totalSeconds',v),0,14400),num(tr('Errori massimi (%)','Maximum errors (%)'),s.errorPercent,v=>set('errorPercent',v),0,100)),
    field(tr('Modulo','Module'),select(s.moduleId,[['',tr('Tutti','All')],...(course().modules||[]).map(m=>[m.id,loc(m.title)])],v=>set('moduleId',v))),
    field(tr('Lezione','Lesson'),select(s.lessonId,[['',tr('Tutte','All')],...course().lessons.map(l=>[l.id,loc(l.title)])],v=>set('lessonId',v))),
    h('details',{},h('summary',{},tr('Filtri e regole avanzate','Advanced filters and rules')),
     h('div',{class:'stack'},h('h3',{},tr('Argomenti (nessuna selezione = tutti)','Topics (none = all)')),topics.map(x=>check(objectiveName(x),s.topics.includes(x),v=>s.topics=v?[...s.topics,x]:s.topics.filter(y=>y!==x))),
      h('h3',{},tr('Tipi di domanda','Item types')),TYPES.map(x=>check(L(x),s.types.includes(x),v=>s.types=v?[...s.types,x]:s.types.filter(y=>y!==x))),
      h('h3',{},tr('Quote minime per obiettivo (0 = libera)','Minimum objective quotas (0 = unrestricted)')),[...new Set(bank().map(q=>q.objective))].map(x=>num(objectiveName(x),s.quotas[x]||0,v=>{if(v)s.quotas[x]=v;else delete s.quotas[x]},0,200)),
      check(tr('Numero di opzioni rigoroso','Strict option count'),s.strictOptions,v=>set('strictOptions',v)),
      check(tr('Suggerimenti','Hints'),s.hints,v=>set('hints',v)),
      check(tr('Rivedi risposte','Revisit answers'),s.revisit,v=>set('revisit',v)),
      check(tr('Salta domande','Skip items'),s.skip,v=>set('skip',v)),
      check(tr('Interrompi al superamento degli errori','Stop on excess errors'),s.stopOnErrors,v=>set('stopOnErrors',v)),
      check(tr('Richiedi correttezza delle domande critiche','Require all critical items correct'),s.criticalGate,v=>set('criticalGate',v)),
      check(tr('Sicurezza percepita facoltativa','Optional confidence'),s.confidence,v=>set('confidence',v)),
      message('Verifica, simulazione e valutazione iniziale non mostrano soluzioni fino alla fine. Il feedback immediato blocca la modifica delle risposte valutate, non la consultazione delle domande.','Assessment, exam and diagnostic hide solutions until completion. Immediate feedback locks graded answers, not question navigation.'))),
    cloud()?message('Per i test autonomi apri la banca condivisa. Qui puoi configurare soltanto esercitazioni legate a una lezione.','For autonomous tests open the shared bank. Here you can only configure lesson-scoped practice.'):null,
    actions(cloud()?button('Esercitazioni condivise','Shared practice',()=>goto('shared-practice')):null,button('Avvia','Start',()=>{
     if(cloud()&&!s.lessonId){error(tr('Seleziona una lezione o apri le esercitazioni condivise.','Select a lesson or open shared practice.'));return}
     try{startGenerated(generate(bank(),s,data.sessions.filter(x=>x.status==='finished')))}catch(e){error(tr('Impossibile generare il test: controlla filtri, quote e disponibilità.','Cannot generate test: check filters, quotas and availability.')+' ('+e.message+')')}
    },true),button('Salva profilo','Save profile',()=>{const name=prompt(tr('Nome profilo','Profile name'));if(!name?.trim()||Object.hasOwn(PROFILES,name)||['__proto__','constructor','prototype'].includes(name))return;const {min,max,options,seconds,totalSeconds,errorPercent,hints,revisit,skip}=s;data.profiles[name]={min,max,options,seconds,totalSeconds,errorPercent,hints,revisit,skip};preset=name;update()}),
    button('Salva modello test','Save test template',()=>{const name=prompt(tr('Nome test','Test name'));if(!name?.trim())return;data.definitions.push({id:uid(),name,config:copy(s)});update()}))),
   definitions.length?panel(h('h2',{},tr('Modelli salvati','Saved templates')),definitions.map(d=>actions(h('span',{},d.name),button('Carica','Load',()=>{settings=copy(d.config);refresh()}),button('Elimina','Delete',()=>{if(confirm(tr('Eliminare il modello?','Delete template?'))){data.definitions=data.definitions.filter(x=>x.id!==d.id);update()}})))):null);
 }
 function newQuestion(){return {id:'q-'+uid(),revision:1,type:'single',prompt:{it:'',en:''},options:[{id:'o1',label:{it:'',en:''}},{id:'o2',label:{it:'',en:''}}],correct:['o1'],objective:course().concepts[0]?.id||'objective',topic:course().concepts[0]?.id||'topic',moduleId:'',lessonId:'',difficulty:2,cognitive:'recall',importance:'ordinary',weight:1,expectedSeconds:30,source:'',explanation:{it:'',en:''},hint:{it:'',en:''},status:'draft',accepted:{it:[],en:[]},pairs:[],rubric:{it:'',en:''},alt:{it:'',en:''},image:''}}
 function bankView(){
  if(edit)return editor();
  const all=bank(),combined=[...data.drafts,...all.filter(q=>!data.drafts.some(d=>d.id===q.id))],filtered=combined.filter(q=>(loc(q.prompt)+' '+q.topic+' '+q.id).toLowerCase().includes(search.toLowerCase()));
  const searchInput=input(search,v=>{search=v},'search',{placeholder:tr('Cerca domanda','Search items')});
  return shell(tr('Banca delle domande','Question bank'),panel(h('div',{class:'actions'},searchInput,button('Cerca','Search',refresh),button('Nuova domanda','New item',()=>{edit=newQuestion();refresh()},true),button('Esporta banca','Export bank',()=>exportJson({version:1,courseId:course().id,courseVersion:course().version,questions:all},'question-bank.json')),field(tr('Importa banca JSON','Import JSON bank'),fileInput(obj=>{if(obj.version!==1||obj.courseId!==course().id||obj.courseVersion!==course().version||!Array.isArray(obj.questions)||obj.questions.length>2000||obj.questions.some(q=>questionErrors(q).length)||new Set(obj.questions.map(q=>q.id)).size!==obj.questions.length)throw Error('invalid-bank');if(!confirm(tr('Importare revisioni nuove?','Import new revisions?')))return;const existing=new Map(bank().map(q=>[q.id,q]));for(const q of obj.questions)if(!existing.has(q.id)||q.revision>existing.get(q.id).revision){data.overrides=data.overrides.filter(x=>x.id!==q.id);data.overrides.push(q)}update()}))),message('Le domande originali del corso sono ereditate; le revisioni qui restano locali e separate.','Original course items are inherited; revisions here are local and separate.'),
   h('p',{},filtered.length+' / '+combined.length),filtered.map(q=>h('div',{class:'list-row'},stack(h('strong',{},loc(q.prompt)),h('span',{class:'small muted'},L(q.type)+' · '+objectiveName(q.objective)+' · '+L(q.status)+' · '+q.difficulty+'/5 · r'+q.revision+(q.estimated?' · '+tr('metadati stimati','estimated metadata'):''))),button('Modifica','Edit',()=>{edit=copy(q);refresh()})))));
 }
 function editor(){
  const q=edit,bi=(key,label)=>h('div',{class:'two-grid'},...['it','en'].map(l=>field(label+' · '+l.toUpperCase(),area(q[key]?.[l]||'',v=>{q[key]||={it:'',en:''};q[key][l]=v}))));
  const typesWithOptions=['single','multiple','boolean','ordering','matching','scenario','visual'];
  const hasOptions=typesWithOptions.includes(q.type);
  const old=bank().find(x=>x.id===q.id);
  return shell(tr('Editor domanda','Item editor'),panel(h('h2',{},q.id),
   field(tr('Tipo','Type'),select(q.type,TYPES.map(x=>[x,L(x)]),v=>{q.type=v;q.options||=[];q.correct||=[];q.pairs||=[];q.accepted||={it:[],en:[]};if(v==='boolean'){q.options=[{id:'true',label:{it:'Vero',en:'True'}},{id:'false',label:{it:'Falso',en:'False'}}];q.correct=['true']}refresh()})),
   bi('prompt',tr('Domanda','Question')),
   hasOptions?h('div',{class:'stack'},h('h3',{},tr('Opzioni e soluzione','Options and key')),q.options.map((o,i)=>stack(h('div',{class:'two-grid'},...['it','en'].map(l=>field(l.toUpperCase(),input(o.label[l],v=>o.label[l]=v)))),
    actions(q.type==='ordering'?button('Sposta su','Move up',()=>{if(i>0){[q.options[i-1],q.options[i]]=[q.options[i],q.options[i-1]];q.correct=q.options.map(x=>x.id);refresh()}}):q.type==='matching'?null:check(tr('Corretta','Correct'),q.correct.includes(o.id),v=>{if(q.type==='multiple')q.correct=v?[...q.correct,o.id]:q.correct.filter(x=>x!==o.id);else {q.correct=v?[o.id]:[];refresh()}}),q.type!=='boolean'?button('Rimuovi','Remove',()=>{q.options=q.options.filter(x=>x.id!==o.id);q.correct=q.correct.filter(x=>x!==o.id);refresh()}):null))),
    q.type!=='boolean'?button('Aggiungi opzione','Add option',()=>{if(q.options.length<12){q.options.push({id:'o-'+uid(),label:{it:'',en:''}});refresh()}}):null,
    q.type==='ordering'?message('L’ordine nell’editor è la soluzione.','Editor order is the answer.'):null,
    q.type==='matching'?stack(h('h3',{},tr('Elementi da associare','Matching prompts')),q.pairs.map((p,i)=>stack(h('div',{class:'two-grid'},...['it','en'].map(l=>field(l.toUpperCase(),input(p.label[l],v=>p.label[l]=v)))),field(tr('Associazione corretta','Correct match'),select(p.answer,[['','—'],...q.options.map(o=>[o.id,loc(o.label)])],v=>p.answer=v)),button('Rimuovi coppia','Remove pair',()=>{q.pairs.splice(i,1);refresh()}))),button('Aggiungi coppia','Add pair',()=>{q.pairs.push({id:'p-'+uid(),label:{it:'',en:''},answer:''});refresh()})):null):null,
   q.type==='completion'?h('div',{class:'two-grid'},...['it','en'].map(l=>field(tr('Risposte ammesse, una per riga','Accepted answers, one per line')+' '+l.toUpperCase(),area((q.accepted?.[l]||[]).join('\n'),v=>{q.accepted||={};q.accepted[l]=v.split('\n').map(s=>s.trim()).filter(Boolean)})))):null,
   q.type==='open'?bi('rubric',tr('Criteri di correzione','Grading rubric')):null,
   q.type==='visual'?stack(bi('alt',tr('Testo alternativo','Alternative text')),field(tr('Immagine PNG/JPEG/WebP locale','Local PNG/JPEG/WebP image'),h('input',{type:'file',accept:'image/png,image/jpeg,image/webp',onChange:e=>{const f=e.target.files[0];if(!f||f.size>250000){error(tr('Immagine troppo grande','Image too large'));return}const r=new FileReader();r.onload=()=>{if(edit===q){q.image=String(r.result);refresh()}};r.readAsDataURL(f)}})),q.image?h('img',{src:q.image,alt:loc(q.alt),class:'assessment-image'}):null):null,
   h('h3',{},tr('Metadati didattici','Learning metadata')),
   h('div',{class:'two-grid'},field(tr('Obiettivo (ID)','Objective (ID)'),input(q.objective,v=>q.objective=v)),field(tr('Argomento','Topic'),input(q.topic,v=>q.topic=v)),
   field(tr('Modulo','Module'),select(q.moduleId,[['','—'],...(course().modules||[]).map(m=>[m.id,loc(m.title)])],v=>q.moduleId=v)),
   field(tr('Lezione','Lesson'),select(q.lessonId,[['','—'],...course().lessons.map(l=>[l.id,loc(l.title)])],v=>{q.lessonId=v;const l=course().lessons.find(x=>x.id===v);if(l?.moduleId)q.moduleId=l.moduleId;refresh()})),
   num(tr('Difficoltà 1–5','Difficulty 1–5'),q.difficulty,v=>q.difficulty=v,1,5),field(tr('Livello cognitivo','Cognitive level'),select(q.cognitive,COGNITIVE.map(x=>[x,L(x)]),v=>q.cognitive=v)),field(tr('Importanza','Importance'),select(q.importance,IMPORTANCE.map(x=>[x,L(x)]),v=>q.importance=v)),num(tr('Peso','Weight'),q.weight,v=>q.weight=v,1,100),num(tr('Tempo atteso','Expected seconds'),q.expectedSeconds,v=>q.expectedSeconds=v,0,3600),field(tr('Fonte','Source'),input(q.source,v=>q.source=v))),
   bi('explanation',tr('Spiegazione','Explanation')),bi('hint',tr('Suggerimento facoltativo','Optional hint')),
   actions(...['draft','published','archived'].map(status=>button(status==='draft'?'Salva bozza':status==='published'?'Pubblica localmente':'Archivia',status==='draft'?'Save draft':status==='published'?'Publish locally':'Archive',()=>{const next=copy(q);next.status=status;next.revision=old?old.revision+1:1;next.estimated=false;if(next.type==='ordering')next.correct=next.options.map(o=>o.id);if(status==='draft'){data.drafts=data.drafts.filter(x=>x.id!==next.id);data.drafts.push(next);edit=null;update();return}const errors=questionErrors(next);if(errors.length){error(tr('Campi non validi: ','Invalid fields: ')+errors.join(', '));return}data.overrides=data.overrides.filter(x=>x.id!==next.id);data.overrides.push(next);data.drafts=data.drafts.filter(x=>x.id!==next.id);edit=null;update()},status==='published')),button('Annulla','Cancel',()=>{edit=null;refresh()}))));
 }
 function renderAnswer(s,q,disabled,current){
  const i=s.index,initial=s.drafts[i]??s.answers[i]?.value;
  const set=v=>{if(current()){draft(s,v);persist()}};
  if(q.type==='open'||q.type==='completion'){const el=area(initial||'',set);el.disabled=disabled;return field(tr('Risposta','Answer'),el)}
  if(q.type==='ordering'){
   let order=Array.isArray(initial)?[...initial]:q.options.map(x=>x.id);const box=h('ol',{class:'stack'});const draw=()=>box.replaceChildren(...order.map((id,j)=>h('li',{class:'list-row'},loc(q.options.find(x=>x.id===id)?.label),actions(button('Su','Up',()=>{if(!disabled&&j>0){[order[j-1],order[j]]=[order[j],order[j-1]];set(order);draw()}}),button('Giù','Down',()=>{if(!disabled&&j<order.length-1){[order[j+1],order[j]]=[order[j],order[j+1]];set(order);draw()}})))));draw();if(initial===undefined&&!disabled)set(order);return box;
  }
  if(q.type==='matching'){
   let value=initial||{};return stack(q.pairs.map(p=>{const el=select(value[p.id]||'',[['','—'],...q.options.map(o=>[o.id,loc(o.label)])],v=>{value={...value,[p.id]:v};set(value)});el.disabled=disabled;return field(loc(p.label),el)}));
  }
  return q.options.map(o=>{
   const multi=q.type==='multiple';return questionChoice({name:'assessment-choice',value:o.id,checked:multi?initial?.includes(o.id):initial===o.id,disabled,multiple:multi,label:loc(o.label),onChange:e=>{if(multi){const a=s.drafts[i]||initial||[];set(e.target.checked?[...a,o.id]:a.filter(x=>x!==o.id))}else set(o.id)}});
  });
 }
 function answerText(q,value){
  if(value===null||value===undefined)return '—';
  if(q.type==='matching')return q.pairs.map(p=>loc(p.label)+' → '+loc(q.options.find(o=>o.id===value[p.id])?.label)).join('; ');
  if(q.type==='open'||q.type==='completion')return String(value);
  return (Array.isArray(value)?value:[value]).map(id=>loc(q.options?.find(o=>o.id===id)?.label)||id).join('; ');
 }
 function solution(q){if(q.type==='open')return loc(q.rubric);if(q.type==='completion')return q.accepted[lang()].join(' / ');if(q.type==='matching')return answerText(q,Object.fromEntries(q.pairs.map(p=>[p.id,p.answer])));return answerText(q,q.correct)}
 function feedback(q,a,recap=false){
  if(a.status==='pending')return h('p',{class:'muted'},L(a.status));
  return stack(feedbackPresentation({ok:a.credit===1,correction:solution(q),explanation:loc(q.explanation),sourceId:q.source,summary:recap,given:a.value==null?tr('Nessuna risposta','No answer'):answerText(q,a.value),outcomeLabel:reviewState(a).label}),recap&&course().lessons.some(l=>l.id===q.lessonId)?btn(tr('Ripassa la lezione','Review lesson'),()=>goto('lesson/'+q.lessonId)):null);
 }
 function segmentedProgress(s,navigate){
  const names={current:tr('In corso','Current'),unanswered:tr('Da rispondere','Unanswered'),correct:tr('Corretta','Correct'),incorrect:tr('Errata','Incorrect'),skipped:tr('Saltata','Skipped'),recorded:tr('Registrata','Recorded')};
  return h('nav',{class:'quiz-segments','aria-label':tr('Navigazione domande','Question navigation')},s.items.map((_,j)=>{
   const status=questionProgress(s,j),current=j===s.index,label=tr('Domanda ','Question ')+(j+1)+': '+names[status];
   return h('button',{type:'button',class:'quiz-segment is-'+status+(current&&status!=='current'?' is-current':''),'aria-label':label,title:label,'aria-current':current?'step':null,disabled:!current&&!canMove(s,j),onClick:()=>{if(!current)navigate(j)}},h('span',{class:'quiz-segment-fill','aria-hidden':'true'}));
  }));
 }
 function run(){
  const s=session();if(!s)return configure();if(s.status==='finished')return results(s.id);
  enter(s);if(totalExpired(s)){submit(s,null,{timeout:true});persist();return results(s.id)}persist();
  const i=s.index,q=s.items[i],a=s.answers[i],locked=!!a&&(!s.config.revisit||a.status==='timeout'),viewKey=key,epoch=++runEpoch;
  const current=()=>key===viewKey&&session()===s&&s.status==='active'&&s.index===i&&epoch===runEpoch;
  const expire=()=>{if(!totalExpired(s))return false;submit(s,null,{timeout:true});after();return true};
  const immediate=!!a&&s.config.feedback==='immediate',outcome=immediate?(a.status==='pending'?'recorded':a.credit===1?'success':'failure'):null;
  const fresh=freshAnswer===s.id+':'+i;freshAnswer=null;
  const timed=Number.isFinite(remaining(s)),clock=timed?h('span',{class:'small quiz-clock',role:'timer','aria-live':'off'}):null;let certainty=a?.confidence||'';
  const after=()=>{if(s.status==='finished'){freshResultId=s.id;persist();goto('assessment-result/'+s.id)}else update()};
  const navigate=j=>{if(!current()||expire())return false;if(move(s,j)){after();document.querySelector('.quiz-segment[aria-current="step"]')?.focus({preventScroll:true});return true}return false};
  const complete=()=>{if(!current()||expire())return;const incomplete=Object.keys(s.answers).length<s.items.length;if(incomplete&&!confirm(tr('Terminare lasciando domande senza risposta?','Finish with unanswered questions?')))return;if(!current()||expire())return;finish(s,Date.now(),incomplete?'manual':'completed');after()};
  const next=()=>{if(!current()||expire())return;const j=nextUnanswered(s);if(j!==null){if(move(s,j))after()}else if(i+1<s.items.length&&canMove(s,i+1)&&!s.config.skip){if(move(s,i+1))after()}else complete()};
  const skip=()=>{if(!current()||expire()||!markSkipped(s))return;const j=nextUnanswered(s);if(j!==null){if(move(s,j))after()}else{persist();complete()}};

  const submitNow=(timeout=false)=>{if(!current()||expire())return;const v=s.drafts[i]??a?.value;if(!timeout&&!validResponse(q,v)){error(tr('Completa la risposta.','Complete the answer.'));return}if(!submit(s,v??null,{lang:lang(),confidence:Number(certainty)||null,timeout}))return;if(s.config.feedback==='immediate'&&!timeout&&s.status==='active'){freshAnswer=s.id+':'+i;after();document.getElementById('assessment-feedback')?.focus({preventScroll:true})}else if(s.status==='active')next();else after()};
  const tick=()=>{if(!clock?.isConnected){clearInterval(timer);timer=null;return}const left=remaining(s);clock.textContent=Number.isFinite(left)?tr('Tempo: ','Time: ')+Math.ceil(left/1000)+' s':'';clock.hidden=!Number.isFinite(left);if(left<=0&&s.status==='active'){clearInterval(timer);timer=null;if(!expire())submitNow(true)}};
  if(clock){clock.textContent=tr('Tempo: ','Time: ')+Math.ceil(remaining(s)/1000)+' s';timer=setInterval(tick,250)}
  const finishLabel=tr('Termina test','Finish test');
  const close=()=>{if(!current()||expire())return;if(confirm(tr('Terminare il test?','Finish the test?'))){if(!current()||expire())return;finish(s,Date.now(),'manual');after()}};
  const outcomeNavigation=immediate&&locked?{previous:i>0&&canMove(s,i-1)?readerNavButton(tr('Precedente','Previous'),()=>navigate(i-1),'prev',false,'quiz-outcome-nav'):null,next:readerNavButton(tr('Continua','Continue'),next,'next',false,'quiz-outcome-nav')}:null;
  const primary=locked?button('Continua','Continue',next,true):button('Conferma','Submit',()=>submitNow(),true);
  const skipButton=s.config.skip&&!a?button('Salta','Skip',skip):null;
  const rows=[q.type==='visual'?h('img',{src:q.image,alt:loc(q.alt),class:'assessment-image'}):null,q.type==='multiple'?h('p',{class:'small muted'},tr('Seleziona tutte le risposte corrette','Select all correct answers')):null,renderAnswer(s,q,locked,current)];
  return (s.config.guided?learnerShell:shell)(testTitle(s),i===0?guidedNotice(s):null,h('section',{class:'panel stack question-panel assessment-question-panel'},
   h('button',{type:'button',class:'quiz-close','aria-label':finishLabel,title:finishLabel,onClick:close},icon('x')),
   h('div',{class:'quiz-progress-meta'},h('strong',{},(i+1)+' / '+s.items.length),clock),segmentedProgress(s,navigate),
   questionPresentation({id:q.id,prompt:loc(q.prompt),rows,outcome,fresh,navigation:outcomeNavigation}),
   s.config.confidence&&!locked?field(tr('Sicurezza percepita (facoltativa)','Confidence (optional)'),select(String(certainty),[['','—'],...Array.from({length:5},(_,i)=>[i+1,String(i+1)])],v=>certainty=v)):null,
   s.config.hints&&loc(q.hint)&&!locked?button('Mostra suggerimento','Show hint',()=>{if(current()&&!expire()&&hint(s)){persist();document.getElementById('assessment-hint').textContent=loc(q.hint)}}):null,h('p',{id:'assessment-hint',role:'status'},s.hints[i]?loc(q.hint):''),
   immediate?h('div',{id:'assessment-feedback',tabindex:'-1'},feedback(q,a)):null,
   !outcomeNavigation?h('div',{class:'quiz-action-row screen-only'},skipButton||h('span',{'aria-hidden':'true'}),primary):null));
 }
 const duration=ms=>{if(ms===null||!Number.isFinite(ms))return '—';const sec=Math.round(ms/1000);return Math.floor(sec/60)?Math.floor(sec/60)+' min '+sec%60+' s':sec+' s'};
 const metric=(label,value,kind='')=>h('div',{class:'quiz-result-metric '+kind},h('strong',{},String(value)),h('span',{class:'small muted'},label));
 const outcomeTitle=(s,d)=>d.pending?tr('Correzione in sospeso','Grading pending'):['replaced','time-limit','error-limit'].includes(s.reason)?tr('Test interrotto','Test interrupted'):s.reason==='manual'||s.reason==='completed'&&d.skipped?tr('Test terminato','Test ended'):['exam','verification','diagnostic','challenge'].includes(s.config.mode)?d.passed?tr('Test superato','Test passed'):tr('Test non superato','Test not passed'):tr('Esercitazione completata','Practice completed');
 const newTest=s=>goto(s.config.guided?'practice-level/'+(s.config.mode==='exam'?'exam':'training')+(s.config.lessonId?'~'+s.config.lessonId:''):'assessment');
 const topicRows=d=>d.topics.map(g=>h('div',{class:'quiz-topic-row'},h('div',{class:'quiz-topic-label'},h('span',{class:'quiz-topic-name'},objectiveName(g.topic)),h('span',{class:'small'},g.correct+' / '+g.total)),h('div',{class:'quiz-topic-track',role:'img','aria-label':g.correct+' '+tr('corrette','correct')+', '+g.incorrect+' '+tr('errate','incorrect')+', '+g.skipped+' '+tr('saltate','skipped')+', '+g.pending+' '+tr('in attesa','pending')},[['correct',g.correct],['incorrect',g.incorrect],['skipped',g.skipped],['pending',g.pending]].filter(x=>x[1]).map(([kind,n])=>{const el=h('span',{class:'quiz-topic-fill is-'+kind});el.style.flexGrow=String(n);return el}))));
 function recovery(s){
  try{startGenerated(generateRecovery(bank(),s,learnerTests(data.sessions)),false)}catch(e){error(tr('Non ci sono domande disponibili per il recupero mirato.','No items available for targeted recovery.'))}
 }
 // Prevent a primary mouse press on a disclosure from initiating a text-selection gesture.
 // Preserve focus and the native summary click/keyboard activation; content remains selectable.
 function disclosureMouseDown(e){
  if(e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  e.preventDefault();e.currentTarget.focus({preventScroll:true});
 }
 // A mouse click must not programmatically focus the review disclosure.
 // Native keyboard focus and summary activation remain available.
 function reviewHeaderMouseDown(e){
  if(e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  e.preventDefault();
  if(document.activeElement===e.currentTarget)e.currentTarget.blur();
 }
 function reviewTopic(g){
  const lessons=[...new Set(g.lessons)].map(id=>course().lessons.find(l=>l.id===id)).filter(Boolean);
  const title=objectiveName(g.topic),count=(g.incorrect+g.skipped)+' / '+g.total+' '+tr('da recuperare','to review');
  const content=()=>[icon('book-open'),h('span',{class:'quiz-review-topic-copy'},h('span',{class:'quiz-topic-name'},title),h('span',{class:'small muted'},count))];
  if(lessons.length===1)return h('li',{class:'quiz-review-topic'},h('button',{type:'button',class:'quiz-review-topic-row',onClick:()=>goto('lesson/'+lessons[0].id)},content(),icon('chevron-right')));
  if(lessons.length>1)return h('li',{class:'quiz-review-topic'},h('details',{class:'quiz-review-topic-details'},h('summary',{class:'quiz-review-topic-row',onMousedown:disclosureMouseDown},content(),icon('chevron-down')),h('ul',{class:'quiz-review-lessons'},lessons.map(l=>h('li',{},h('button',{type:'button',class:'quiz-review-lesson',onClick:()=>goto('lesson/'+l.id)},icon('book-open'),h('span',{},loc(l.title)),icon('chevron-right')))))));
  return h('li',{class:'quiz-review-topic'},h('div',{class:'quiz-review-topic-row is-static'},content(),h('span',{class:'small muted'},tr('Nessuna lezione collegata','No linked lesson'))));
 }
 function didactic(s,d){
  const weak=d.topics.filter(g=>g.incorrect||g.skipped);
  return h('details',{class:'quiz-didactic'},h('summary',{onMousedown:disclosureMouseDown},h('span',{},tr('Riepilogo didattico','Learning summary')),icon('chevron-down')),
   h('div',{class:'quiz-didactic-body stack'},h('h3',{class:'quiz-didactic-heading'},tr('Risultati per argomento','Results by topic')),topicRows(d),
    h('h3',{class:'quiz-didactic-heading'},tr('Argomenti da ripassare','Topics to review')),
    weak.length?h('ul',{class:'quiz-review-topics'},weak.map(reviewTopic)):message('Nessun errore o domanda saltata.','No errors or skipped items.'),
    weak.length?(recoveryCandidates(bank(),s).length?button('Esercitati sui tuoi errori','Practice your mistakes',()=>recovery(s),true):message('Non ci sono ancora domande disponibili per questi argomenti. Puoi ripassare le lezioni collegate.','No questions are available for these topics yet. You can review the linked lessons.')):null,
    s.config.guided?guidedNotice(s):s.shortfall?message('Il test contiene meno domande del richiesto.','The test contains fewer questions than requested.'):null,
    message('I risultati descrivono questo tentativo, non certificano la preparazione complessiva.','These results describe this attempt, not overall readiness.')));
 }
 // The review filter follows the same mutually exclusive groups as the result counters.
 function reviewState(a){
  if(!a||a.status==='skipped')return {group:'skipped',kind:'skipped',label:tr('Saltata','Skipped')};
  if(a.status==='pending')return {group:'pending',kind:'pending',label:tr('Da valutare','Pending')};
  if(a.status==='timeout')return {group:'incorrect',kind:'timeout',label:tr('Tempo scaduto','Timed out')};
  if(a.credit===1)return {group:'correct',kind:'correct',label:tr('Corretta','Correct')};
  if(a.credit>0&&a.credit<1)return {group:'incorrect',kind:'partial',label:tr('Parzialmente corretta','Partially correct')};
  return {group:'incorrect',kind:'incorrect',label:tr('Errata','Incorrect')};
 }
 function reviewValue(q,value){
  if(value==null)return tr('Nessuna risposta','No answer');
  if(q.type==='matching')return h('ul',{class:'quiz-answer-values'},q.pairs.map(p=>h('li',{},loc(p.label)+' → '+(loc(q.options.find(o=>o.id===value[p.id])?.label)||'—'))));
  if(q.type==='ordering'||q.type==='multiple')return Array.isArray(value)&&value.length?h(q.type==='ordering'?'ol':'ul',{class:'quiz-answer-values'},value.map(id=>h('li',{},loc(q.options.find(o=>o.id===id)?.label)||id))):tr('Nessuna risposta','No answer');
  return answerText(q,value);
 }
 function reviewSolution(q){
  if(q.type==='matching')return reviewValue(q,Object.fromEntries(q.pairs.map(p=>[p.id,p.answer])));
  if(q.type==='ordering'||q.type==='multiple')return reviewValue(q,q.correct);
  return solution(q);
 }
 function reviewLine(kind,label,value,ico){
  return h('div',{class:'quiz-answer-line is-'+kind},h('span',{class:'quiz-answer-line-icon'},icon(ico)),h('div',{class:'quiz-answer-line-copy'},h('span',{class:'quiz-answer-line-label'},label),h('div',{class:'quiz-answer-line-value'},value)));
 }
 function answerCard(s,q,i){
  const a=s.answers[i],status=reviewState(a),hasAnswer=a?.value!=null,correct=status.kind==='correct',pending=status.kind==='pending';
  const userLabel=tr('La tua risposta','Your answer'),solutionLabel=q.type==='open'?tr('Criteri di valutazione','Grading rubric'):tr('Risposta corretta','Correct answer');
  const source=sourceDisclosure(q.source),lesson=course().lessons.some(l=>l.id===q.lessonId);
  const time=Number.isFinite(a?.ms)?(a.ms/1000).toLocaleString(lang(),{maximumFractionDigits:1})+' s':'—';
  const primaryIcon=correct?'check':['incorrect','timeout'].includes(status.kind)?'x':status.kind==='skipped'?'minus':'circle-help';
  const meta=h('span',{class:'quiz-answer-header-meta'},h('span',{class:'quiz-answer-status'},icon(primaryIcon),status.label),h('span',{class:'quiz-answer-time'},h('span',{'aria-hidden':'true'},'·'),h('span',{class:'visually-hidden'},tr('Tempo: ','Time: ')),time),a?.hints?h('span',{class:'quiz-answer-hints'},icon('lightbulb'),a.hints+' '+tr(a.hints===1?'suggerimento':'suggerimenti',a.hints===1?'hint':'hints')):null);
  const footer=source||lesson?h('div',{class:'quiz-answer-footer'},source,lesson?h('button',{type:'button',class:'quiz-answer-review-link','aria-label':tr('Ripassa la lezione','Review lesson'),title:tr('Ripassa la lezione','Review lesson'),onClick:()=>goto('lesson/'+q.lessonId)},icon('book-open'),tr('Ripassa','Review')):null):null;
  const manual=q.type==='open'&&a&&['pending','graded'].includes(a.status)?field(tr('Valutazione locale (non autenticata)','Local grading (not authenticated)'),select(a.credit===null?'':String(a.credit),[['','—'],['0','0'],['0.5','0.5'],['1','1']],v=>{if(v!==''){manualGrade(s,i,Number(v));update()}})):null;
  const prompt=h('span',{class:'quiz-answer-heading'},h('span',{class:'quiz-answer-prompt'},loc(q.prompt)),meta);
  const explanation=!pending&&loc(q.explanation)?h('div',{class:'quiz-answer-explanation-block'},h('span',{class:'quiz-answer-section-label'},tr('Spiegazione','Explanation')),h('p',{class:'quiz-answer-explanation'},loc(q.explanation))):null;
  const body=h('div',{class:'quiz-answer-body'},
   q.type==='visual'&&q.image?h('img',{src:q.image,alt:loc(q.alt),class:'assessment-image'}):null,
   h('div',{class:'quiz-answer-comparison'},
    status.kind!=='skipped'?reviewLine(status.kind,userLabel,hasAnswer?reviewValue(q,a.value):tr('Nessuna risposta','No answer'),primaryIcon):null,
    !correct&&!pending?reviewLine(q.type==='open'?'rubric':'solution',solutionLabel,reviewSolution(q),q.type==='open'?'file-text':'check'):null),
   status.kind==='partial'?h('p',{class:'small muted'},tr('Credito assegnato: ','Credit awarded: ')+(a.credit*100)+'%'):null,
   explanation,
   a?.manualFeedback?h('p',{class:'quiz-answer-explanation'},a.manualFeedback):null,
   manual,footer);
  return h('details',{class:'quiz-answer-card is-'+status.kind,'data-outcome':status.group,open:!correct},
   h('summary',{class:'quiz-answer-toggle',onMousedown:reviewHeaderMouseDown},h('span',{class:'quiz-answer-index','aria-label':tr('Domanda ','Question ')+(i+1)},String(i+1).padStart(2,'0')),prompt,icon('chevron-down')),body);
 }
 function answerReview(s){
  const cards=s.items.map((q,i)=>answerCard(s,q,i)),states=s.items.map((_,i)=>reviewState(s.answers[i]).group);
  const counts=states.reduce((m,k)=>(m[k]++,m),{correct:0,incorrect:0,skipped:0,pending:0});
  const options=[['all',tr('Tutte','All'),cards.length],['correct',tr('Corrette','Correct'),counts.correct],['incorrect',tr('Errate','Incorrect'),counts.incorrect],['skipped',tr('Saltate','Skipped'),counts.skipped],...(counts.pending?[['pending',tr('Da valutare','Pending'),counts.pending]]:[])];
  const empty=h('p',{class:'muted small quiz-answer-empty',hidden:true,role:'status'},tr('Nessuna domanda in questa categoria.','No questions in this category.'));
  const filters=[];
  const apply=k=>{filters.forEach(([key,el])=>el.setAttribute('aria-pressed',String(key===k)));cards.forEach((card,i)=>card.hidden=k!=='all'&&states[i]!==k);empty.hidden=cards.some(card=>!card.hidden)};
  for(const [k,label,count] of options){const el=h('button',{type:'button',class:'quiz-answer-filter','aria-pressed':String(k==='all'),onClick:()=>apply(k)},label,h('span',{class:'quiz-answer-filter-count'},String(count)));filters.push([k,el])}
  return h('section',{id:'quiz-answer-review',class:'quiz-answer-review'},h('h2',{tabindex:'-1'},tr('Revisione delle risposte','Answer review')),h('div',{class:'quiz-answer-filters',role:'group','aria-label':tr('Filtra per esito','Filter by outcome')},filters.map(x=>x[1])),h('div',{class:'quiz-answer-cards'},cards),empty);
 }
 // The opening animation is presentation-only; the recorded score never changes.
 const cancelResultAnimation=()=>{if(resultFrame!==null){cancelAnimationFrame(resultFrame);resultFrame=null}};
 const reducedResultMotion=()=>document.documentElement.dataset.motion==='reduce'||matchMedia('(prefers-reduced-motion: reduce)').matches;
 function resultEncouragement(s,d){
  if(d.pending)return tr('Il risultato sarà completo dopo la valutazione delle risposte aperte.','Your result will be complete after the open answers are graded.');
  if(s.reason!=='completed'||d.skipped)return d.incorrect||d.skipped?tr('Continua ad allenarti: puoi ripartire dagli argomenti da recuperare.','Keep practising: start with the topics you need to review.'):tr('Hai concluso il test. Continua ad allenarti!','You finished the test. Keep practising!');
  const exam=['exam','verification','diagnostic','challenge'].includes(s.config.mode);
  if(exam?d.passed:d.percent>=80)return tr('Complimenti! Ottimo lavoro.','Congratulations! Great work.');
  return tr('Ogni errore è un’occasione per migliorare. Continua così!','Every mistake is a chance to improve. Keep practising!');
 }
 function animateResult(page,ringView,metrics,headingBlock,more,review,exportActions,d){
  const ringEl=ringView.querySelector('.metric-ring'),number=ringView.querySelector('.ring-center strong');
  const targets=metrics.map(([el,value])=>[el.querySelector('strong'),value]);
  const paint=p=>{const n=Math.round(d.percent*p);ringEl.style.setProperty('--completion',(p===1?d.percent:Number((d.percent*p).toFixed(3)))+'%');number.textContent=String(n);for(const [el,value] of targets)el.textContent=String(Math.round(value*p))};
  const revealHeading=()=>{headingBlock.classList.remove('is-waiting');headingBlock.classList.add('quiz-result-reveal')};
  const revealRest=()=>{for(const el of [more,review,exportActions]){el.hidden=false;el.classList.add('quiz-result-reveal')}page.dataset.resultPhase='complete'};
  const finish=()=>{paint(1);revealHeading();revealRest();resultFrame=null};
  const ms=(name,fallback)=>{const v=getComputedStyle(document.documentElement).getPropertyValue(name).trim();return /^\d+(?:\.\d+)?ms$/.test(v)?Number.parseFloat(v):fallback};
  const countMs=ms('--quiz-result-count-duration',1250),pauseMs=ms('--quiz-result-reveal-delay',320);
  paint(0);headingBlock.classList.add('is-waiting');for(const el of [more,review,exportActions])el.hidden=true;page.dataset.resultPhase='counting';
  let started=null,announced=false;
  const frame=now=>{
   if(!page.isConnected){resultFrame=null;return}
   if(reducedResultMotion()||countMs===0){finish();return}
   if(started===null)started=now;
   const elapsed=now-started,p=Math.min(1,elapsed/countMs);
   paint(1-Math.pow(1-p,3));
   if(p===1&&!announced){announced=true;paint(1);revealHeading();page.dataset.resultPhase='message'}
   if(elapsed>=countMs+pauseMs){finish();return}
   resultFrame=requestAnimationFrame(frame);
  };
  resultFrame=requestAnimationFrame(frame);
 }
 function results(id){
  const s=data.sessions.find(x=>x.id===id);if(!s||s.status!=='finished')return history();const d=resultDetails(s);
  const fresh=freshResultId===id;freshResultId=null;
  const review=()=>{const el=document.getElementById('quiz-answer-review');el?.scrollIntoView({block:'start'});el?.querySelector('h2')?.focus({preventScroll:true})};
  const exportResult=()=>exportJson({version:1,courseId:course().id,courseVersion:course().version,session:s},'assessment-result.json');
  const ringView=ring(d.percent,tr('Punteggio','Score'));
  const metrics=[[metric(tr('Corrette','Correct'),d.correct,'is-correct'),d.correct],[metric(tr('Errate','Incorrect'),d.incorrect,'is-incorrect'),d.incorrect],[metric(tr('Saltate','Skipped'),d.skipped,'is-skipped'),d.skipped],...(d.pending?[[metric(tr('Da valutare','Pending'),d.pending,'is-pending'),d.pending]]:[])];
  const headingBlock=h('div',{class:'quiz-result-outcome',role:'status'},h('h2',{},outcomeTitle(s,d)),h('p',{class:'quiz-result-encouragement'},resultEncouragement(s,d)),
      d.total!==d.questions||d.partial?h('p',{class:'small muted'},tr('Punteggio ponderato: ','Weighted score: ')+d.score+' / '+d.total):null);
  const more=h('div',{class:'quiz-result-more stack'},
    h('div',{class:'quiz-result-time'},h('span',{class:'muted'},tr('Tempo impiegato','Elapsed time')),h('strong',{},duration(d.elapsedMs))),
    h('div',{class:'quiz-result-actions'},button('Rivedi le risposte','Review answers',review,true),button('Nuovo test','New test',()=>newTest(s)),
     s.reason!=='reader'?button('Analisi dettagliata','Detailed analysis',()=>goto('assessment-report/'+s.id)):null,button('Torna alle esercitazioni','Back to practice',()=>goto('practice'))),
    didactic(s,d));
  const reviewView=answerReview(s),exportActions=actions(button('Esporta risultato','Export result',exportResult));
  const page=h('section',{class:'reading stack quiz-result-page','data-result-phase':'complete'},heading(tr('Risultato test','Test result'),'practice'),h('p',{id:'assessment-error',role:'alert'},failure),
   h('section',{class:'lesson-document quiz-result-summary'},readerHeader(testTitle(s).replace(' · ',' • ')),h('div',{class:'quiz-result-content stack'},
    h('div',{class:'quiz-result-hero stack'},
      h('div',{class:'quiz-result-ring'+(d.pending?' is-pending':['exam','verification','diagnostic','challenge'].includes(s.config.mode)&&s.reason==='completed'?(d.passed?' is-pass':' is-fail'):' is-neutral')},ringView),
      headingBlock),
    h('div',{class:'quiz-result-counts'},metrics.map(([el])=>el)),
    more)),
   reviewView,exportActions);
  if(fresh&&!reducedResultMotion()&&typeof requestAnimationFrame==='function')animateResult(page,ringView,metrics,headingBlock,more,reviewView,exportActions,d);
  return page;
 }
 function distribution(d){
  return h('div',{class:'quiz-topic-track quiz-distribution',role:'img','aria-label':d.correct+' '+tr('corrette','correct')+', '+d.incorrect+' '+tr('errate','incorrect')+', '+d.skipped+' '+tr('saltate','skipped')+', '+d.pending+' '+tr('in attesa','pending')},[['correct',d.correct],['incorrect',d.incorrect],['skipped',d.skipped],['pending',d.pending]].filter(x=>x[1]).map(([kind,n])=>{const el=h('span',{class:'quiz-topic-fill is-'+kind});el.style.flexGrow=String(n);return el}));
 }
 function report(id){
  const tests=learnerTests(data.sessions),selected=id?tests.find(s=>s.id===id):null;
  if(id&&!selected)return history();
  const recent=selected?comparableTests(tests,selected).slice(-10):[];
  const d=selected?resultDetails(selected):null;
  const completed=tests.filter(s=>s.reason==='completed'&&!summary(s).pending&&!resultDetails(s).skipped);
  const totals=tests.map(resultDetails).reduce((a,d)=>({correct:a.correct+d.correct,incorrect:a.incorrect+d.incorrect,skipped:a.skipped+d.skipped,pending:a.pending+d.pending,questions:a.questions+d.questions}),{correct:0,incorrect:0,skipped:0,pending:0,questions:0});
  const grouped=new Map();
  for(const s of completed){const label=testTitle(s);if(!grouped.has(label))grouped.set(label,[]);grouped.get(label).push(s)}
  const trend=rows=>h('div',{class:'quiz-trend stack'},rows.map(s=>{const m=summary(s);return h('div',{class:'quiz-trend-row'},h('span',{class:'small muted'},new Date(s.finishedAt).toLocaleDateString(lang())),h('progress',{class:'progress',max:100,value:m.percent,'aria-label':testTitle(s)+' '+m.percent+'%'}),h('strong',{},m.percent+'%'))}));
  return h('section',{class:'reading stack quiz-report-page'},heading(tr('Analisi dettagliata','Detailed analysis'),selected?'assessment-result/'+selected.id:'profile'),
   selected?panel(h('h2',{},testTitle(selected)),h('div',{class:'quiz-report-metrics'},metric(tr('Punteggio','Score'),d.percent+'%'),metric(tr('Tempo impiegato','Elapsed time'),duration(d.elapsedMs)),metric(tr('Corrette','Correct'),d.correct+' / '+d.questions),metric(tr('Tempo medio per risposta','Mean time per answer'),duration(d.meanMs))),distribution(d),
    h('p',{class:'small muted'},d.correct+' '+tr('corrette','correct')+' · '+d.incorrect+' '+tr('errate','incorrect')+' · '+d.skipped+' '+tr('saltate','skipped')+' · '+d.pending+' '+tr('da valutare','pending')),
    h('p',{class:'small'},tr('Errori rispetto alla soglia: ','Errors against threshold: ')+d.errors+' / '+allowedErrors(selected)+' · '+tr('Errori critici: ','Critical errors: ')+d.critical),h('p',{class:'small'},tr('Risposte parziali: ','Partial answers: ')+d.partial+' · '+tr('Tempo scaduto: ','Timed out: ')+d.timeout),
    h('h3',{},tr('Risultati per argomento','Results by topic')),topicRows(d),selected.config.guided?guidedNotice(selected):selected.shortfall?message('Il test contiene meno domande del richiesto.','The test contains fewer questions than requested.'):null,
    h('h3',{},tr('Ultimi tentativi comparabili','Recent comparable attempts')),recent.length>1?trend(recent):message('Non ci sono ancora abbastanza tentativi comparabili.','Not enough comparable attempts yet.'),
    message('Il confronto include solo tentativi completati con le stesse impostazioni e numero di domande.','Comparison includes only completed attempts with the same settings and question count.')):
   panel(h('h2',{},tr('Panoramica dei test','Test overview')),h('div',{class:'quiz-report-metrics'},metric(tr('Tentativi','Attempts'),tests.length),metric(tr('Completati','Completed'),completed.length),metric(tr('Risposte corrette','Correct answers'),totals.correct+' / '+totals.questions)),tests.length?h('div',{class:'stack'},distribution(totals),h('p',{class:'small muted'},totals.correct+' '+tr('corrette','correct')+' · '+totals.incorrect+' '+tr('errate','incorrect')+' · '+totals.skipped+' '+tr('saltate','skipped')+' · '+totals.pending+' '+tr('da valutare','pending')),[...grouped].map(([label,rows])=>h('div',{class:'quiz-analysis-group'},h('strong',{},label),h('p',{class:'small muted'},rows.length+' '+tr('tentativi completati','completed attempts')+' · '+tr('Ultimo punteggio: ','Latest score: ')+summary(rows.at(-1)).percent+'%'),btn(tr('Analizza ultimo','Analyse latest'),()=>goto('assessment-report/'+rows.at(-1).id)))),h('h3',{},tr('Test recenti','Recent tests')),tests.slice(-10).reverse().map(s=>h('div',{class:'list-row'},h('span',{},testTitle(s)+' · '+summary(s).percent+'%'),button('Apri','Open',()=>goto('assessment-report/'+s.id))))):message('Completa un test per visualizzare le statistiche.','Complete a test to view statistics.')),
   actions(button('Profilo di preparazione','Mastery profile',()=>goto('assessment-mastery')),button('Storico dei test','Test history',()=>goto('assessment-history'))));
 }
 function history(){return shell(tr('Storico dei test','Test history'),panel(data.sessions.length?data.sessions.slice().reverse().map(s=>h('div',{class:'list-row'},stack(h('strong',{},L(s.config.mode)),h('span',{class:'small muted'},new Date(s.createdAt).toLocaleString(lang())+' · '+(s.status==='finished'?summary(s).percent+'%':tr('In corso','In progress')))),s.status==='finished'?button('Apri','Open',()=>goto('assessment-result/'+s.id)):s.id===data.active?button('Riprendi','Resume',()=>goto('assessment-run')):null)):message('Nessun test registrato.','No tests recorded.'),button('Esporta backup locale','Export local backup',()=>exportJson(data,'assessment-backup.json'))))}
 const pct=v=>v===null?'—':Math.round(v*100)+'%';
 function metricPanel(){
  const m=profileMetrics(data.sessions.filter(s=>s.status==='finished'),bank());
  const pairs=[[tr('Accuratezza','Accuracy'),pct(m.accuracy)],[tr('Autonomia','Autonomy'),pct(m.autonomy)],[tr('Copertura','Coverage'),pct(m.coverage)],[tr('Mantenimento','Retention'),pct(m.retention)],[tr('Tempo mediano','Median time'),m.medianMs===null?'—':(m.medianMs/1000).toFixed(1)+' s'],[tr('Sicurezza percepita','Confidence'),m.confidence===null?'—':m.confidence.toFixed(1)+'/5'],[tr('Errori con sicurezza alta','High-confidence errors'),m.highConfidenceErrors],[tr('Risposte valutate','Graded answers'),m.graded]];
  const breakdown=(title,rows)=>stack(h('h3',{},title),rows.map(x=>h('p',{},L(x.value)+' · '+pct(x.accuracy)+' · n='+x.n)));
  return panel(h('h2',{},tr('Metriche complessive','Overall metrics')),h('div',{class:'two-grid'},pairs.map(([label,v])=>stack(h('span',{class:'muted small'},label),h('strong',{},v)))),breakdown(tr('Livelli cognitivi','Cognitive levels'),m.byCognitive),breakdown(tr('Difficoltà','Difficulty'),m.byDifficulty),breakdown(tr('Tipologie','Item types'),m.byType));
 }
 function masteryView(){
  const rows=mastery(data.sessions.filter(s=>s.status==='finished'),bank()),covered=rows.filter(r=>r.n>0).length;
  return shell(tr('Profilo di preparazione','Mastery profile'),panel(h('h2',{},tr('Copertura obiettivi','Objective coverage')),h('strong',{},covered+' / '+rows.length),message('Solo risposte valutate e senza suggerimenti; almeno tre domande distinte per una stima. Le percentuali non certificano la preparazione operativa.','Only graded, unassisted answers; at least three distinct items for an estimate. Percentages do not certify operational readiness.')),
  metricPanel(),rows.map(r=>panel(h('h3',{},objectiveName(r.objective)),h('p',{},L(r.state)+' · '+r.n+' '+tr('evidenze distinte','distinct observations')),h('progress',{class:'progress',max:100,value:Math.round((r.accuracy||0)*100),'aria-label':tr('Accuratezza','Accuracy')}),h('p',{},tr('Accuratezza: ','Accuracy: ')+(r.accuracy===null?'—':Math.round(r.accuracy*100)+'%')+' · '+tr('Primo tentativo: ','First attempt: ')+(r.firstAccuracy===null?'—':Math.round(r.firstAccuracy*100)+'%')+' · '+tr('Mantenimento: ','Retention: ')+(r.retention===null?'—':Math.round(r.retention*100)+'%')),r.due?message('Ripasso consigliato.','Review due.'):null)),actions(button('Recupero mirato','Targeted recovery',()=>{currentSettings().mode='recovery';goto('assessment')},true),button('Ripasso','Review',()=>{currentSettings().mode='review';goto('assessment')})));
 }
 function analytics(){const rows=questionAnalytics(data.sessions.filter(s=>s.status==='finished'));return shell(tr('Analisi delle domande','Item analytics'),panel(message('Statistiche del solo archivio locale, separate per revisione, modalità e numero di opzioni. Non sono una calibrazione ufficiale.','Local archive statistics, separated by revision, mode and option count. Not an official calibration.'),rows.length?rows.map(r=>h('div',{class:'list-row'},stack(h('strong',{},loc(bank().find(q=>q.id===r.id)?.prompt)||r.id),h('p',{class:'small muted'},'r'+r.revision+' · '+L(r.mode)+' · '+r.options+' '+tr('opzioni','options')+' · n='+r.n),h('p',{},Math.round(r.accuracy*100)+'% · '+(r.meanMs===null?'—':(r.meanMs/1000).toFixed(1)+' s')),h('p',{class:'small'},Object.entries(r.choices).map(([k,v])=>k+': '+v).join(' · ')),r.review?message('Da revisionare','Review suggested'):null))):message('Dati insufficienti.','Insufficient data.')))}
 let learnerCode='';
 function classView(){
  const codes=[...new Set(data.classResults.map(x=>x.code))],objectives=[...new Set(bank().map(q=>q.objective))];
  const rows=codes.map(code=>({code,results:data.classResults.filter(x=>x.code===code).map(x=>x.session)}));
  const importer=fileInput(obj=>{
   if(!/^[A-Za-z0-9_-]{1,32}$/.test(learnerCode)||obj.version!==1||obj.courseId!==course().id||obj.courseVersion!==course().version||!validSession(obj.session))throw Error('invalid-result');
   if(data.classResults.some(x=>x.session.id===obj.session.id))throw Error('duplicate-result');
   data.classResults.push({code:learnerCode,session:obj.session});update();
  });
  const matrix=h('table',{},h('caption',{},tr('Evidenze non autenticate','Unauthenticated evidence')),h('thead',{},h('tr',{},h('th',{scope:'col'},tr('Codice','Code')),objectives.map(o=>h('th',{scope:'col'},objectiveName(o))))),h('tbody',{},rows.map(r=>{
   const m=mastery(r.results,bank());
   return h('tr',{},h('th',{scope:'row'},r.code),objectives.map(o=>{const x=m.find(y=>y.objective===o);return h('td',{},!x||x.n<3?'— (n='+(x?.n||0)+')':Math.round(x.accuracy*100)+'% · n='+x.n)}));
  })));
  const records=rows.map(r=>stack(h('h3',{},r.code),r.results.map(s=>h('div',{class:'list-row'},h('span',{},L(s.config.mode)+' · '+summary(s).percent+'%'),button('Rimuovi','Remove',()=>{if(confirm(tr('Rimuovere il risultato importato?','Remove imported result?'))){data.classResults=data.classResults.filter(x=>x.session.id!==s.id);update()}})))));
  const analytics=questionAnalytics(rows.flatMap(r=>r.results)).map(x=>h('p',{},x.id+' · r'+x.revision+' · '+L(x.mode)+' · '+x.options+' '+tr('opzioni','options')+' · n='+x.n+' · '+Math.round(x.accuracy*100)+'%'));
  return shell(tr('Dashboard docente — classe locale','Teacher dashboard — local classroom'),
   panel(message('Importa risultati volontariamente esportati dagli allievi, usando solo codici pseudonimi. I file possono essere alterati: non sono risultati autenticati.','Import results voluntarily exported by learners, using pseudonymous codes only. Files can be altered: these are not authenticated results.'),field(tr('Codice allievo (senza nomi)','Learner code (no names)'),input(learnerCode,v=>learnerCode=v)),field(tr('Importa risultato','Import result'),importer),button('Esporta aggregati','Export aggregates',()=>exportJson(rows.map(r=>({code:r.code,mastery:mastery(r.results,bank()),metrics:profileMetrics(r.results,bank())})),'class-summary.json'))),
   panel(h('h2',{},tr('Preparazione per obiettivo','Mastery by objective')),rows.length?h('div',{class:'assessment-table-wrap'},matrix):message('Nessun risultato importato.','No imported results.'),records),
   panel(h('h2',{},tr('Analisi aggregata delle domande','Aggregate item analytics')),analytics));
 }
 return {reviewTopic(id){load();if(!course().concepts.some(c=>c.id===id))return;if(cloud()){goto('shared-practice/topic');return}scope='';settings=null;currentSettings().topics=[id];goto('assessment')},overview(){load();const a=session(),latest=data.sessions.slice().reverse().find(s=>s.status==='finished'&&s.reason!=='reader');const active=!!a&&a.status!=='finished';let recovery=null;if(!cloud()&&!active&&latest&&!summary(latest).pending){try{if(generateRecovery(bank(),latest,learnerTests(data.sessions),()=>.5).items.length)recovery=latest.id}catch{}}return {active,activeDetail:active?{index:Math.min(a.items.length,(a.index||0)+1),total:a.items.length}:null,latest:latest?{...summary(latest),at:new Date(latest.finishedAt).toISOString()}:null,count:bank().filter(q=>q.status==='published').length,recovery}},resumeRecovery(id){load();if(cloud()){goto('shared-practice/recovery');return}const s=data.sessions.find(x=>x.id===id&&x.status==='finished');if(!s){goto('practice');return}try{startGenerated(generateRecovery(bank(),s,learnerTests(data.sessions)),false)}catch{goto('assessment-result/'+id)}},recordReader(q,index,meta={}){load();const observation=legacyObservation(course(),q,index,{...meta,id:uid(),lang:lang()});if(observation){data.sessions.push(observation);persist()}},render(page,id){runEpoch++;cancelResultAnimation();if(page!=='assessment-result')freshResultId=null;if(timer){clearInterval(timer);timer=null}load();return ({'practice-level':()=>levels(id),assessment:()=>configure(id),'assessment-bank':bankView,'assessment-run':run,'assessment-result':()=>results(id),'assessment-report':()=>report(id),'assessment-history':history,'assessment-mastery':masteryView,'assessment-analytics':analytics,'assessment-class':classView}[page]||configure)()},unmount(){runEpoch++;cancelResultAnimation();freshResultId=null;if(timer){clearInterval(timer);timer=null}}};
}

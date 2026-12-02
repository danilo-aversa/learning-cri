import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{
 const p=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
 if(p==='/qa-question-bank'){res.setHeader('content-type','text/html');res.end('<!doctype html><html lang="it"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main id="qa"></main></body></html>');return}
 const target=resolve(root,'.'+p);if(!target.startsWith(root+sep))throw Error('path');res.setHeader('content-type',mime[extname(target)]||'application/octet-stream');res.end(await readFile(target))
 }catch{res.statusCode=404;res.end('Not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:800},locale:'it-IT'}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('dialog',d=>d.accept());
 await page.goto(base+'/qa-question-bank');
 await page.evaluate(async()=>{
  const {createQuestionBankPanel}=await import('/src/question-bank-view.js');
  const h=(tag,attrs={},...children)=>{const el=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(v==null||v===false)continue;if(k.startsWith('on')&&typeof v==='function')el.addEventListener(k.slice(2).toLowerCase(),v);else if(k==='class')el.className=v;else if(['checked','disabled','selected'].includes(k))el[k]=Boolean(v);else if(k==='value')el.value=v;else el.setAttribute(k,String(v))}for(const c of children.flat(Infinity))if(c!=null&&c!==false)el.append(c instanceof Node?c:document.createTextNode(String(c)));return el};
  const icon=n=>h('i',{'data-lucide':n,'aria-hidden':'true'}),btn=(label,fn,primary=false,ico=null,attrs={})=>h('button',{type:'button',onClick:fn,...attrs},ico?icon(ico):null,label),actions=(...c)=>h('div',{class:'actions'},c),stack=(...c)=>h('div',{class:'stack'},c);
  const bi=x=>({it:x,en:x}),uuid=n=>'aa000000-0000-4000-8000-'+String(n).padStart(12,'0'),org=uuid(1),course=uuid(2),question=uuid(3),revision=uuid(4),objective=uuid(5),group=uuid(6),adoption=uuid(7);
  const calls=[],rows=[],groups=[],objectives=[{id:objective,title:bi('Concetto QA')}];let dirty=false;
  const service={
   listBankCourses:async()=>[{id:course,courseId:'qa',type:'opem',owner:true}],listVersions:async()=>[{course_id:'qa',title:bi('Corso QA')}],listDrafts:async()=>[],
   questionBank:async(o,c,after,query='')=>{calls.push(['bank-search',query]);return rows.filter(r=>!query||r.payload.prompt.it.toLowerCase().includes(query.toLowerCase()))},bankMetadata:async()=>({objectives,groups}),duplicateCandidates:async(...a)=>{calls.push(['duplicates',...a]);return []},
   saveQuestion:async(o,c,v)=>{calls.push(['save',o,c,v]);const row={id:question,revisionId:revision,revision:1,format:'legacy-single',visibility:'private',authorId:uuid(8),canAuthorize:true,groupId:null,objectiveId:v.objective,difficulty:v.difficulty,source:{reference:v.source},payload:v.payload};rows.splice(0,rows.length,row);return {id:question,revisionId:revision,revision:1}},
   setQuestionGroup:async(...a)=>{calls.push(['group',...a]);groups.push({id:group,label:a[5]});rows[0].groupId=group;return group},
   shareQuestionDirect:async(o,q,r,rights)=>{calls.push(['share-direct',o,q,r,rights]);rows[0].sharedRevisionId=r;return uuid(10)},
   equivalenceCandidates:async()=>[{id:uuid(11),revisionId:uuid(12),prompt:bi('Numero dei principi?'),own:false,linked:calls.some(c=>c[0]==='equivalence'&&c[4]),exact:false}],
   setQuestionEquivalence:async(o,c,r,p,linked)=>{calls.push(['equivalence',c,r,p,linked]);return true}
  };
  const host=document.getElementById('qa');host.append(createQuestionBankPanel({h,btn,icon,actions,language:()=> 'it',service,org,role:'teacher',current:()=>true,refreshIcons:()=>{},setBusy:()=>{},setDirty:v=>{dirty=v}}));
  globalThis.__qb={h,icon,btn,actions,stack,bi,uuid,calls,rows,group,adoption,course,question,revision,objective,dirty:()=>dirty};
 });
 await page.getByRole('button',{name:'Nuova domanda',exact:true}).click();
 await page.getByLabel('Domanda (IT)',{exact:true}).fill('Quanti principi?');
 assert.equal(await page.getByLabel('Domanda (EN)',{exact:true}).isVisible(),false);
 await page.getByLabel('Lingua del contenuto',{exact:true}).selectOption('en');
 await page.getByLabel('Domanda (EN)',{exact:true}).fill('How many principles?');
 assert.equal(await page.evaluate(()=>__qb.dirty()),true);
 assert.equal(await page.getByRole('button',{name:'Verifica duplicati',exact:true}).isVisible(),false);
 await page.getByText('Opzioni avanzate',{exact:true}).click();
 await page.getByRole('button',{name:'Verifica duplicati',exact:true}).click();
 await page.getByText('Nessuna corrispondenza testuale esatta.',{exact:true}).waitFor();
 for(const [label,value] of [['Risposta 1 (IT)','Sette'],['Risposta 1 (EN)','Seven'],['Risposta 2 (IT)','Otto'],['Risposta 2 (EN)','Eight'],['Spiegazione (IT)','Sono sette.'],['Spiegazione (EN)','There are seven.'],['Riferimento alla fonte','Fonte QA']]){if(label.endsWith('(IT)')||label.endsWith('(EN)'))await page.getByLabel('Lingua del contenuto',{exact:true}).selectOption(label.endsWith('(IT)')?'it':'en');await page.getByLabel(label,{exact:true}).fill(value)}
 await page.getByLabel('Obiettivo didattico',{exact:true}).selectOption(await page.evaluate(()=>__qb.objective));
 await page.getByLabel('Difficoltà',{exact:true}).selectOption('3');
 await page.getByText('Nuovo argomento',{exact:true}).click();
 await page.getByLabel('Nuovo argomento (IT)',{exact:true}).fill('Principi QA');
 await page.getByLabel('Nuovo argomento (EN)',{exact:true}).fill('QA principles');
 await page.getByRole('button',{name:'Aggiungi argomento',exact:true}).click();
 await page.getByRole('button',{name:'Salva domanda',exact:true}).click();
 await page.getByText('Quanti principi?',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>__qb.dirty()),false);
 await page.getByRole('searchbox',{name:'Cerca nella banca domande'}).fill('non trovato');await page.getByRole('button',{name:'Cerca',exact:true}).click();await page.getByText('Nessuna domanda trovata.',{exact:true}).waitFor();
 await page.getByRole('searchbox',{name:'Cerca nella banca domande'}).fill('principi');await page.getByRole('button',{name:'Cerca',exact:true}).click();await page.getByText('Quanti principi?',{exact:true}).waitFor();
 await page.getByRole('searchbox',{name:'Cerca nella banca domande'}).fill('');await page.getByRole('button',{name:'Cerca',exact:true}).click();await page.getByText('Quanti principi?',{exact:true}).waitFor();
 await page.locator('details').filter({hasText:'Quanti principi?'}).locator('summary').click();
 assert.equal(await page.getByRole('button',{name:'Equivalenza',exact:true}).isVisible(),false);
 await page.getByRole('button',{name:'Altre azioni',exact:true}).click();
 await page.getByRole('button',{name:'Equivalenza',exact:true}).click();
 await page.getByLabel('Gruppo di equivalenza',{exact:true}).selectOption('new');
 await page.getByLabel('Nome del nuovo gruppo',{exact:true}).fill('Numero principi');
 await page.getByRole('button',{name:'Salva gruppo',exact:true}).click();
 await page.waitForFunction(()=>__qb.rows[0].groupId===__qb.group);
 assert.equal(await page.evaluate(()=>__qb.calls.find(c=>c[0]==='save')[3].payload.correct),0);
 assert.deepEqual(await page.evaluate(()=>__qb.calls.find(c=>c[0]==='save')[3].newTopics),[{it:'Principi QA',en:'QA principles'}]);
 await page.locator('details').filter({hasText:'Quanti principi?'}).locator('summary').click();
 await page.getByRole('button',{name:'Condividi',exact:true}).click();
 await page.waitForFunction(()=>__qb.calls.some(c=>c[0]==='share-direct'&&c[4]===true));
 assert.equal(await page.getByRole('button',{name:'Richiedi condivisione',exact:true}).count(),0);
 await page.locator('details').filter({hasText:'Quanti principi?'}).locator('summary').click();
 await page.getByRole('button',{name:'Altre azioni',exact:true}).click();
 await page.getByRole('button',{name:'Equivalenze tra corsi',exact:true}).click();
 await page.getByRole('button',{name:'Conferma equivalenza',exact:true}).click();
 await page.waitForFunction(()=>__qb.calls.some(c=>c[0]==='equivalence'&&c[4]===true));
 await page.getByText('Condivisa · Equivalenza confermata',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Chiudi',exact:true}).click();
 // Actual Studio module; an exact shared receipt is consumed through its injected cloud service.
 await page.evaluate(async()=>{
  const {createStudio}=await import('/src/studio.js');const {createDraft}=await import('/src/studio-core.js');
  const {h,btn,icon,stack,actions,bi,calls,question,revision,adoption}=__qb;
  const course={schemaVersion:1,id:'qa',version:1,title:bi('QA'),description:bi('QA'),modules:[{id:'m1',title:bi('Modulo QA')}],sources:{s1:{title:bi('Fonte'),file:'fixture',pages:'1'}},concepts:[{id:'c1',title:bi('Concetto QA'),text:bi('Testo QA'),source:'s1'}],questions:[],lessons:[]};
  const d=createDraft(course,null,'blank');d.moduleId='m1';d.title=bi('Lezione QA');
  const state={language:'it',studioDrafts:{[d.id]:d}};
  let studio;const draw=()=>document.getElementById('qa').replaceChildren(studio.editor(d.id));
  studio=createStudio({h,btn,icon,stack,actions,heading:name=>h('h1',{},name),loc:v=>v?.it||'',t:k=>k,goto:()=>{},save:()=>true,render:draw,getState:()=>state,getCourse:()=>course,saveStatus:()=>({error:false,message:'QA'}),notify:()=>{},cloudMode:true,cloudWikiEnabled:false,commit:()=>{},preview:()=>{},
   bankCatalog:async()=>[{id:question,revisionId:revision,revision:1,prompt:bi('Domanda condivisa QA'),courseType:'opem',similar:false}],
   adoptBankQuestion:async(q,r,concept,module)=>{calls.push(['adopt',q,r,concept,module]);return {adoptionId:adoption,questionId:q,revisionId:r,revision:1,payload:{id:'question-'+adoption,prompt:bi('Domanda condivisa QA'),options:[bi('A'),bi('B')],correct:1,explanation:bi('QA'),concept,moduleId:module}}}});
  globalThis.__qb.studioState=state;globalThis.__qb.lesson=d.id;draw();
 });
 await page.getByRole('button',{name:'Azioni',exact:true}).click();
 await page.getByRole('button',{name:'Banca domande',exact:true}).click();
 await page.getByRole('button',{name:'Importa domanda',exact:true}).click();
 await page.getByRole('button',{name:'Cerca',exact:true}).click();
 await page.getByRole('button',{name:/Domanda condivisa QA.*OPEM/}).click();
 await page.getByLabel('Concetto della lezione',{exact:true}).selectOption('c1');
 await page.getByRole('button',{name:'Importa',exact:true}).click();
 await page.getByText(/Domanda importata\. Puoi modificarla/).waitFor();
 const adopted=await page.evaluate(()=>__qb.studioState.studioDrafts[__qb.lesson].questions[0]);
 assert.equal(adopted.concept,'c1');assert.equal(adopted.moduleId,'m1');assert.equal(adopted.correct,1);assert.match(adopted.id,/^question-/);
 assert.equal(await page.getByRole('button',{name:'Duplica per modificare',exact:true}).count(),0);
 assert.ok(await page.getByRole('textbox',{name:'Domanda',exact:true}).isEditable());
 // Actual Homework Builder controls and cloud author workspace, mock transport.
 await page.evaluate(async()=>{
  const {createHomework}=await import('/src/homework-ui.js'),{createHomeworkCloudUI}=await import('/src/homework-cloud-ui.js');
  const {h,btn,icon,stack,actions,bi,calls,question,revision,uuid}=__qb;
  const panel=(...c)=>h('section',{class:'panel'},c),heading=name=>h('h1',{},name),edition=uuid(20),adoption=uuid(21),id='qb-hw-'+adoption,userId=uuid(22);
  const localCourse={id:'demo',version:1,modules:[]};
  const common={h,btn,icon,stack,actions,panel,heading,goto:()=>{},language:()=> 'it',loc:v=>v?.it||'',confirm:()=>true,createIcons:()=>{}};
  let cloud;const refresh=()=>document.getElementById('qa').replaceChildren(cloud.newDocument(edition));
  const controls=createHomework({...common,course:()=>localCourse,refresh});
  const ack=data=>({userId,data});
  const block={id,type:'single',prompt:'Domanda compito QA',required:true,points:1,options:[{id:id+'-o1',text:'A'},{id:id+'-o2',text:'B'}],correct:[id+'-o2']};
  const api={identity:async()=>ack(true),editions:async()=>ack([{id:edition,courseId:'qa-personal'}]),bankCatalog:async()=>ack([{id:question,revisionId:revision,revision:1,own:true,prompt:bi('Domanda compito QA')}]),adoptBankQuestion:async(ed,doc,key,q,r,lang)=>{calls.push(['hw-adopt',ed,doc,key,q,r,lang]);return ack({adoptionId:adoption,questionId:q,revisionId:r,revision:1,language:lang,block})},createDocument:async(ed,d)=>{calls.push(['hw-save',ed,d]);return ack({id:uuid(23),revision:1,state:'DRAFT'})}};
  cloud=createHomeworkCloudUI({...common,course:()=>({id:null,version:null}),refresh,api,controls,enabled:()=>true});refresh();
 });
 await page.getByLabel('Titolo',{exact:true}).fill('Compito QA');
 await page.getByLabel('Titolo sezione',{exact:true}).fill('Sezione QA');
 await page.getByRole('button',{name:'Cerca',exact:true}).click();
 await page.getByRole('button',{name:'Seleziona',exact:true}).click();
 await page.getByRole('button',{name:'Adotta revisione',exact:true}).click();
 await page.getByText('Domanda adottata. Salva la bozza.',{exact:true}).waitFor();
 assert.equal(await page.getByLabel('Consegna / testo',{exact:true}).count(),0,'pinned prompt must not be editable');
 await page.getByLabel('Punti',{exact:true}).fill('3');
 await page.getByLabel('Punti',{exact:true}).blur();
 await page.getByRole('button',{name:'Salva bozza',exact:true}).click();
 await page.waitForFunction(()=>__qb.calls.some(c=>c[0]==='hw-save'));
 const hwSaved=await page.evaluate(()=>__qb.calls.find(c=>c[0]==='hw-save')[2]);
 assert.equal(hwSaved.courseId,'qa-personal');assert.equal(hwSaved.steps[0].blocks[0].points,3);assert.equal(hwSaved.steps[0].blocks[0].correct[0],hwSaved.steps[0].blocks[0].options[1].id);
 // Actual shared-practice view, mocked transport, not browser-side grading.
 await page.evaluate(async()=>{
  const {createSharedPracticeView}=await import('/src/shared-practice.js');
  const {h,btn,icon,stack,actions,bi,calls,question,revision,uuid,objective}=__qb;
  const topic=uuid(30),scope={user:uuid(31),edition:uuid(32)},attempt=uuid(33);
  let current=null;
  const service={latest:async()=>current,history:async()=>[{id:attempt,mode:'training',finishedAt:'2026-11-30T12:00:00Z',itemCount:1,correctCount:0}],historyDetail:async()=>current,facets:async()=>({total:2,objectives:[{id:objective,title:bi('Obiettivo QA'),count:2}],topics:[{id:topic,title:bi('Argomento QA'),count:1}],difficulty:[{level:3,count:1},{level:null,count:1}]}),
   startFiltered:async(user,edition,request,mode,count,filters)=>{calls.push(['filtered-start',user,edition,request,mode,count,structuredClone(filters)]);current={id:attempt,mode,status:'active',requestedCount:count,itemCount:1,shortfall:count-1,filters,items:[{position:1,questionId:question,revisionId:revision,prompt:bi('Test filtro QA'),options:[bi('A'),bi('B')],selectedIndex:null}]};return current},
   answer:async(user,id,pos,selected)=>{current.items[0].selectedIndex=selected;return current},
   finish:async()=>{current={...current,status:'finished',correctCount:0,items:current.items.map(q=>({...q,isCorrect:false,correctIndex:1,explanation:bi('QA explanation')}))};return current}};
  const view=createSharedPracticeView({h,btn,icon,stack,actions,heading:name=>h('h1',{},name),language:()=> 'it',scope:()=>scope,routeActive:()=>true,service,questionChoice:({name,value,checked,disabled,onChange,label})=>h('label',{},h('input',{type:'radio',name,value,checked,disabled,onChange}),label),questionPresentation:({prompt,rows})=>stack(h('h3',{},prompt),rows),feedbackPresentation:({explanation})=>h('p',{},explanation),refreshIcons:()=>{}});
  document.getElementById('qa').replaceChildren(view.render('training'));
 });
 await page.getByText('Domande condivise disponibili: 2',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Personalizza',exact:true}).click();
 await page.getByLabel('Numero domande',{exact:true}).fill('5');await page.getByLabel('Numero domande',{exact:true}).blur();
 await page.getByLabel('Difficoltà minima',{exact:true}).fill('3');await page.getByLabel('Difficoltà minima',{exact:true}).blur();
 await page.getByLabel('Difficoltà massima',{exact:true}).fill('3');await page.getByLabel('Difficoltà massima',{exact:true}).blur();
 await page.getByLabel('Includi domande non classificate',{exact:true}).uncheck();
 await page.getByLabel('Obiettivo QA · 2',{exact:true}).check();
 await page.getByLabel('Argomento QA · 1',{exact:true}).check();
 await page.getByRole('button',{name:'Avvia test configurato',exact:true}).click();
 await page.getByText('Test filtro QA',{exact:true}).waitFor();
 const filtered=await page.evaluate(()=>__qb.calls.filter(c=>c[0]==='filtered-start').at(-1));
 assert.equal(filtered[5],5);assert.equal(filtered[6].minDifficulty,3);assert.equal(filtered[6].maxDifficulty,3);assert.equal(filtered[6].includeUnclassified,false);assert.equal(filtered[6].objectives.length,1);assert.equal(filtered[6].topics.length,1);
 await page.getByRole('button',{name:'Concludi',exact:true}).click();
 await page.getByText('0 / 1 · 0%',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Storico',exact:true}).click();await page.getByRole('heading',{name:'Storico esercitazioni',exact:true}).waitFor();await page.getByRole('button',{name:'Dettagli',exact:true}).click();await page.getByText('0 / 1 · 0%',{exact:true}).waitFor();await page.getByRole('button',{name:'Torna allo storico',exact:true}).click();await page.getByRole('button',{name:'Torna alle esercitazioni',exact:true}).click();await page.getByText('0 / 1 · 0%',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Recupero mirato',exact:true}).click();
 await page.waitForFunction(()=>__qb.calls.filter(c=>c[0]==='filtered-start').length===2);
 assert.ok(await page.evaluate(()=>__qb.calls.filter(c=>c[0]==='filtered-start').at(-1)[6].recoveryFrom));
 // Typed author UI: exercise each structured editor, no raw JSON entry.
 await page.evaluate(async()=>{
  const {createQuestionBankPanel}=await import('/src/question-bank-view.js');
  const {h,btn,icon,actions,bi,uuid,calls,course,objective}=__qb;
  const rows=[];const service={listBankCourses:async()=>[{id:course,courseId:'qa',type:'opem',owner:true}],listVersions:async()=>[{course_id:'qa',title:bi('Corso QA')}],listDrafts:async()=>[],questionBank:async()=>rows,bankMetadata:async()=>({objectives:[{id:objective,title:bi('Obiettivo QA')}],groups:[],topics:[]}),duplicateCandidates:async()=>[],
   saveQuestion:async(o,c,v)=>{calls.push(['typed-save',structuredClone(v.payload)]);const id=uuid(80+rows.length),revisionId=uuid(90+rows.length);rows.push({id,revisionId,revision:1,format:'assessment-v1',visibility:'private',authorId:uuid(8),canAuthorize:true,groupId:null,objectiveId:v.objective,difficulty:v.difficulty,source:{reference:v.source},payload:v.payload});return {id,revisionId,revision:1}}};
  document.getElementById('qa').replaceChildren(createQuestionBankPanel({h,btn,icon,actions,language:()=> 'it',service,org:uuid(1),role:'teacher',current:()=>true,refreshIcons:()=>{},setBusy:()=>{},setDirty:()=>{},courseUid:course}));
 });
 const fillPair=async(label,value)=>{await page.getByLabel('Lingua del contenuto',{exact:true}).selectOption('it');await page.getByLabel(label+' (IT)',{exact:true}).fill(value+' IT');await page.getByLabel('Lingua del contenuto',{exact:true}).selectOption('en');await page.getByLabel(label+' (EN)',{exact:true}).fill(value+' EN')};
 for(const type of ['multiple','boolean','matching','ordering','completion']){
  await page.getByRole('button',{name:'Nuova domanda',exact:true}).click();
  await page.getByLabel('Tipo di domanda',{exact:true}).selectOption(type);
  await fillPair('Domanda','QA autore '+type);await fillPair('Spiegazione','QA');
  await page.getByLabel('Obiettivo didattico',{exact:true}).selectOption(await page.evaluate(()=>__qb.objective));
  await page.getByLabel('Riferimento alla fonte',{exact:true}).fill('Fonte QA');
  if(type==='multiple'){
   for(let i=1;i<=3;i++)await fillPair('Risposta '+i,'Opzione '+i);
   await page.getByLabel('Risposta corretta',{exact:true}).nth(0).check();await page.getByLabel('Risposta corretta',{exact:true}).nth(2).check();
  }else if(type==='boolean')await page.getByLabel('Falso',{exact:true}).check();
  else if(type==='matching')for(let i=1;i<=2;i++){await fillPair('Termine '+i,'Termine '+i);await fillPair('Abbinamento '+i,'Abbinamento '+i)}
  else if(type==='ordering'){for(let i=1;i<=2;i++)await fillPair('Elemento '+i,'Elemento '+i);await page.getByRole('button',{name:'Sposta giù',exact:true}).first().click()}
  else {await page.getByLabel('Lingua del contenuto',{exact:true}).selectOption('it');await page.getByLabel('Varianti accettate (IT)',{exact:true}).fill('Croce Rossa\nCRI');await page.getByLabel('Lingua del contenuto',{exact:true}).selectOption('en');await page.getByLabel('Varianti accettate (EN)',{exact:true}).fill('Red Cross')}
  await page.getByRole('button',{name:'Salva domanda',exact:true}).click();
  await page.getByText('QA autore '+type+' IT',{exact:true}).waitFor();
 }
 const typedSaved=await page.evaluate(()=>__qb.calls.filter(c=>c[0]==='typed-save').map(c=>c[1]));
 assert.deepEqual(typedSaved.map(x=>x.type),['multiple','boolean','matching','ordering','completion']);
 assert.deepEqual(typedSaved[0].correct,[0,2]);assert.equal(typedSaved[1].correct,1);assert.deepEqual(typedSaved[2].correct,[0,1]);assert.equal(typedSaved[2].left.length,2);assert.equal(typedSaved[3].options[0].it,'Elemento 2 IT');assert.deepEqual(typedSaved[4].accepted.it,['Croce Rossa','CRI']);
 // Typed learner UI: each control sends only a displayed answer to the mock server.
 await page.evaluate(async()=>{
  const {createSharedPracticeView}=await import('/src/shared-practice.js');
  const {h,btn,icon,stack,actions,bi,calls,uuid}=__qb;
  const scope={user:uuid(41),edition:uuid(42)},attempt=uuid(43),types=['multiple','boolean','matching','ordering','completion'];
  const item=(type,i,more={})=>({position:i+1,questionId:uuid(50+i),revisionId:uuid(60+i),prompt:bi('QA '+type),type,response:null,...more});
  const options=[bi('A'),bi('B'),bi('C')];
  let state={id:attempt,mode:'training',status:'active',requestedCount:5,itemCount:5,shortfall:0,items:[item('multiple',0,{options}),item('boolean',1,{options:[bi('Vero'),bi('Falso')]}),item('matching',2,{options,left:[bi('X'),bi('Y'),bi('Z')]}),item('ordering',3,{options}),item('completion',4)]};
  const service={latest:async()=>structuredClone(state),facets:async()=>({total:5,objectives:[],topics:[],difficulty:[{level:3,count:5}]}),answerTyped:async(user,id,q,v)=>{calls.push(['typed-answer',q.type,structuredClone(v)]);state.items[q.position-1].response=structuredClone(v);return structuredClone(state)},finish:async()=>{const keys=[[0,2],1,[1,2,0],[2,1,0],{it:['Croce Rossa'],en:['Red Cross']}];state={...state,status:'finished',correctCount:5,items:state.items.map((q,i)=>({...q,isCorrect:true,correctResponse:keys[i],explanation:bi('Correzione '+q.type)}))};return structuredClone(state)}};
  const view=createSharedPracticeView({h,btn,icon,stack,actions,heading:name=>h('h1',{},name),language:()=> 'it',scope:()=>scope,routeActive:()=>true,service,questionChoice:({name,value,checked,disabled,onChange,label})=>h('label',{},h('input',{type:'radio',name,value,checked,disabled,onChange}),label),questionPresentation:({prompt,rows})=>stack(h('h3',{},prompt),rows),feedbackPresentation:({correction,explanation})=>stack(h('p',{},correction),h('p',{},explanation)),refreshIcons:()=>{}});
  document.getElementById('qa').replaceChildren(view.render('training'));
 });
 await page.getByText('QA multiple',{exact:true}).waitFor();
 await page.getByLabel('A',{exact:true}).check();
 await page.getByLabel('C',{exact:true}).check();
 await page.getByRole('button',{name:'Avanti',exact:true}).click();
 await page.getByText(/Registra o ripristina la risposta prima di cambiare domanda/).waitFor();
 await page.getByRole('button',{name:'Registra risposta',exact:true}).click();
 await page.getByText('Risposta registrata.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Avanti',exact:true}).click();
 await page.getByLabel('Falso',{exact:true}).check();
 await page.waitForFunction(()=>__qb.calls.some(c=>c[0]==='typed-answer'&&c[1]==='boolean'));
 await page.getByText('2 / 5 risposte registrate',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Avanti',exact:true}).click();
 await page.getByLabel('X',{exact:true}).selectOption('1');
 await page.getByLabel('Y',{exact:true}).selectOption('2');
 await page.getByLabel('Z',{exact:true}).selectOption('0');
 await page.getByRole('button',{name:'Registra risposta',exact:true}).click();
 await page.getByText('Risposta registrata.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Avanti',exact:true}).click();
 for(const label of ['C','B','A'])await page.getByRole('button',{name:label,exact:true}).click();
 await page.getByRole('button',{name:'Registra risposta',exact:true}).click();
 await page.getByText('Risposta registrata.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Avanti',exact:true}).click();
 await page.getByLabel('Completa la risposta',{exact:true}).fill('Croce Rossa');
 await page.getByRole('button',{name:'Registra risposta',exact:true}).click();
 await page.getByText('Risposta registrata.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Concludi',exact:true}).click();
 await page.getByText('5 / 5 · 100%',{exact:true}).waitFor();
 await page.getByText('Correzione completion',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>__qb.calls.filter(c=>c[0]==='typed-answer').map(c=>c.slice(1))),[['multiple',[0,2]],['boolean',1],['matching',[1,2,0]],['ordering',[2,1,0]],['completion',{language:'it',text:'Croce Rossa'}]]);
 assert.deepEqual(errors,[]);
 console.log('PASS Question Bank authoring, duplicate search, equivalence and editable Lesson Studio import and pinned Homework Builder in Chromium (mock service; SQL security separately tested)');
}finally{await browser?.close();await new Promise(r=>server.close(r))}

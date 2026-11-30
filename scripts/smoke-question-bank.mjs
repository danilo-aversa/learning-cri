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
   questionBank:async()=>rows,bankMetadata:async()=>({objectives,groups}),duplicateCandidates:async(...a)=>{calls.push(['duplicates',...a]);return []},
   saveQuestion:async(o,c,v)=>{calls.push(['save',o,c,v]);const row={id:question,revisionId:revision,revision:1,format:'legacy-single',visibility:'private',authorId:uuid(8),canAuthorize:true,groupId:null,objectiveId:v.objective,difficulty:v.difficulty,source:{reference:v.source},payload:v.payload};rows.splice(0,rows.length,row);return {id:question,revisionId:revision,revision:1}},
   setQuestionGroup:async(...a)=>{calls.push(['group',...a]);groups.push({id:group,label:a[5]});rows[0].groupId=group;return group}
  };
  const host=document.getElementById('qa');host.append(createQuestionBankPanel({h,btn,icon,actions,language:()=> 'it',service,org,role:'teacher',current:()=>true,refreshIcons:()=>{},setBusy:()=>{},setDirty:v=>{dirty=v}}));
  globalThis.__qb={h,icon,btn,actions,stack,bi,uuid,calls,rows,group,adoption,course,question,revision,objective,dirty:()=>dirty};
 });
 await page.getByRole('button',{name:'Nuova domanda',exact:true}).click();
 await page.getByLabel('Domanda (IT)',{exact:true}).fill('Quanti principi?');
 await page.getByLabel('Domanda (EN)',{exact:true}).fill('How many principles?');
 assert.equal(await page.evaluate(()=>__qb.dirty()),true);
 await page.getByRole('button',{name:'Verifica duplicati',exact:true}).click();
 await page.getByText('Nessuna corrispondenza testuale esatta.',{exact:true}).waitFor();
 for(const [label,value] of [['Risposta 1 (IT)','Sette'],['Risposta 1 (EN)','Seven'],['Risposta 2 (IT)','Otto'],['Risposta 2 (EN)','Eight'],['Spiegazione (IT)','Sono sette.'],['Spiegazione (EN)','There are seven.'],['Riferimento alla fonte','Fonte QA']])await page.getByLabel(label,{exact:true}).fill(value);
 await page.getByLabel('Obiettivo didattico',{exact:true}).selectOption(await page.evaluate(()=>__qb.objective));
 await page.getByLabel('Difficoltà',{exact:true}).selectOption('3');
 await page.getByRole('button',{name:'Salva revisione',exact:true}).click();
 await page.getByText('Quanti principi?',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>__qb.dirty()),false);
 await page.locator('details').filter({hasText:'Quanti principi?'}).locator('summary').click();
 await page.getByRole('button',{name:'Equivalenza',exact:true}).click();
 await page.getByLabel('Gruppo di equivalenza',{exact:true}).selectOption('new');
 await page.getByLabel('Nome del nuovo gruppo',{exact:true}).fill('Numero principi');
 await page.getByRole('button',{name:'Salva gruppo',exact:true}).click();
 await page.waitForFunction(()=>__qb.rows[0].groupId===__qb.group);
 assert.equal(await page.evaluate(()=>__qb.calls.find(c=>c[0]==='save')[3].payload.correct),0);
 // Actual Studio module; an exact approved receipt is consumed through its injected cloud service.
 await page.evaluate(async()=>{
  const {createStudio}=await import('/src/studio.js');const {createDraft}=await import('/src/studio-core.js');
  const {h,btn,icon,stack,actions,bi,calls,question,revision,adoption}=__qb;
  const course={schemaVersion:1,id:'qa',version:1,title:bi('QA'),description:bi('QA'),modules:[{id:'m1',title:bi('Modulo QA')}],sources:{s1:{title:bi('Fonte'),file:'fixture',pages:'1'}},concepts:[{id:'c1',title:bi('Concetto QA'),text:bi('Testo QA'),source:'s1'}],questions:[],lessons:[]};
  const d=createDraft(course,null,'blank');d.moduleId='m1';d.title=bi('Lezione QA');
  const state={language:'it',studioDrafts:{[d.id]:d}};
  let studio;const draw=()=>document.getElementById('qa').replaceChildren(studio.editor(d.id));
  studio=createStudio({h,btn,icon,stack,actions,heading:name=>h('h1',{},name),loc:v=>v?.it||'',t:k=>k,goto:()=>{},save:()=>true,render:draw,getState:()=>state,getCourse:()=>course,saveStatus:()=>({error:false,message:'QA'}),notify:()=>{},cloudMode:true,cloudWikiEnabled:false,commit:()=>{},preview:()=>{},
   bankCatalog:async()=>[{id:question,revisionId:revision,revision:1,prompt:bi('Domanda condivisa QA'),own:false}],
   adoptBankQuestion:async(q,r,concept,module)=>{calls.push(['adopt',q,r,concept,module]);return {adoptionId:adoption,questionId:q,revisionId:r,revision:1,payload:{id:'qb-adopt-'+adoption,prompt:bi('Domanda condivisa QA'),options:[bi('A'),bi('B')],correct:1,explanation:bi('QA'),concept,moduleId:module}}}});
  globalThis.__qb.studioState=state;globalThis.__qb.lesson=d.id;draw();
 });
 await page.getByRole('button',{name:'Azioni',exact:true}).click();
 await page.getByRole('button',{name:'Banca domande',exact:true}).click();
 await page.getByRole('button',{name:'Cerca',exact:true}).click();
 await page.getByRole('button',{name:/Domanda condivisa QA.*Condivisa/}).click();
 await page.getByLabel('Concetto della lezione',{exact:true}).selectOption('c1');
 await page.getByRole('button',{name:'Adotta revisione',exact:true}).click();
 await page.getByText(/Revisione adottata: testo, soluzione/).waitFor();
 const adopted=await page.evaluate(()=>__qb.studioState.studioDrafts[__qb.lesson].questions[0]);
 assert.equal(adopted.concept,'c1');assert.equal(adopted.moduleId,'m1');assert.equal(adopted.correct,1);assert.match(adopted.id,/^qb-adopt-/);
 assert.equal(await page.getByRole('button',{name:'Duplica per modificare',exact:true}).count(),1);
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
 assert.deepEqual(errors,[]);
 console.log('PASS Question Bank authoring, duplicate search, equivalence exact Lesson Studio adoption and pinned Homework Builder in Chromium (mock service; SQL security separately tested)');
}finally{await browser?.close();await new Promise(r=>server.close(r))}

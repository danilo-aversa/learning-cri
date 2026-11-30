// Course-owned cloud Homework; no persistent browser cache or fallback.
import {createCloudWorkspace} from './homework-cloud.js?v=qb7';
import {exercises,missing,parseDocument,parseDraft,createDocument,learnerDocument,clone} from './homework-core.js?v=homework-dev4';
export function createHomeworkCloudUI(ctx){
 const {h,btn,stack,panel,actions,heading,goto,icon,readerHeader,readerDocument,readerStage,readerNavButton,course,language,refresh,api,controls,enabled}=ctx;
 const tr=(it,en)=>language()==='en'?en:it;
 const row=(...c)=>h('div',{class:'list-row homework-row'},c);
 const teacherSection=(title,...content)=>readerDocument(readerHeader(title),content,{class:'teacher-reader-section'});
 const teacherRow=(glyph,title,description,control)=>h('div',{class:'list-row teacher-action-row'},h('span',{class:'symbol'},icon(glyph)),h('div',{class:'stack compact teacher-overview-copy'},h('strong',{},title),description?h('small',{class:'muted'},description):null),control);
 const date=x=>x?new Intl.DateTimeFormat(language()==='en'?'en-GB':'it-IT',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Rome'}).format(new Date(x))+' (Roma)':tr('Nessuna scadenza','No deadline');
 const field=(title,el)=>h('label',{class:'homework-field'},h('span',{class:'small'},title),el);
 const input=(attrs={})=>h('input',{type:'text',...attrs});
 const area=(v='',attrs={})=>{const el=h('textarea',{rows:3,...attrs});el.value=v;return el};
 const choice=(items)=>h('select',{},items.map(([v,t])=>h('option',{value:v},t)));
 const stateName=x=>({ASSIGNED:tr('Da svolgere','To do'),IN_PROGRESS:tr('In corso','In progress'),SUBMITTED:tr('Consegnato','Submitted'),IN_REVIEW:tr('In correzione','In review'),GRADED:tr('Valutato','Graded'),RETURNED_FOR_REVISION:tr('Da rivedere','Returned'),CANCELLED:tr('Annullato','Cancelled'),WITHDRAWN:tr('Ritirato','Withdrawn'),REVOKED:tr('Revocato','Revoked')})[x]||x;
 const errorText=e=>({login:tr('Accedi con un account confermato.','Sign in with a confirmed account.'),'account-changed':tr('Account cambiato. Ricarica la pagina.','Account changed. Reload the page.'),'40001':tr('Conflitto di revisione. Ricarica prima di modificare.','Revision conflict. Reload before editing.'),'42501':tr('Accesso non autorizzato.','Not authorized.'),'22023':tr('Operazione non valida o non disponibile.','Invalid or unavailable operation.')})[e?.message]||tr('Richiesta non riuscita. Nessun salvataggio confermato.','Request failed. No save confirmed.');
 let route='',generation=0,model=null,user=null,error=null,busy=false,workspace=null,step=0,reviewDraft=null,assignmentRequest=null,verifying=false,serverOffset=0,author=null,activeFetch=null;
 function clear(){generation++;workspace?.dispose();workspace=null;route='';model=null;user=null;error=null;busy=false;reviewDraft=null;assignmentRequest=null;step=0;verifying=false;serverOffset=0;author=null;activeFetch=null}
 const pending=()=>!!(busy||workspace&&(workspace.state().dirty||workspace.state().pending)||reviewDraft?.dirty||assignmentRequest||author?.dirty||author?.pending);
 const canLeave=target=>target===route||!pending()||ctx.confirm(tr('Uscire senza confermare le modifiche?','Leave without confirming changes?'));
 async function revalidate(){if(!route||!enabled())return;if(!user){verifying=false;refresh();return}const token=generation,key=route,expected=user;verifying=true;refresh();try{const identity=await api.identity();if(!valid(token,key))return;if(identity.userId!==expected)throw Error('account-changed');if(activeFetch)await activeFetch(expected);if(!valid(token,key))return;verifying=false;refresh()}catch(e){if(valid(token,key)){workspace?.dispose();workspace=null;model=null;reviewDraft=null;assignmentRequest=null;author=null;user=null;error=e;verifying=false;refresh()}}}
 function conceal(){if(route){verifying=true;refresh()}}
 function valid(token,key){return token===generation&&route===key&&enabled()}
 async function load(key,fetch){
  const token=++generation;activeFetch=fetch;busy=true;error=null;model=null;user=null;
  try{
   const identity=await api.identity();if(!valid(token,key))return;
   const data=await fetch(identity.userId);if(!valid(token,key))return;
   user=identity.userId;model=data;
   if(key.startsWith('homework-cloud-run/')&&data.detail?.document){workspace=createCloudWorkspace(api,data.detail,user);serverOffset=Number.isFinite(Date.parse(data.detail.serverNow))?Date.parse(data.detail.serverNow)-Date.now():0}
  }catch(e){if(valid(token,key))error=e}
  finally{if(valid(token,key)){busy=false;refresh()}}
 }
 function enter(key,fetch){if(route!==key){clear();route=key;void load(key,fetch)}}
 function reload(fetch){const key=route;if(pending()&&!ctx.confirm(tr('Ricaricare? Le modifiche non confermate saranno perse.','Reload? Unconfirmed changes will be lost.')))return;workspace?.dispose();workspace=null;reviewDraft=null;assignmentRequest=null;author=null;void load(key,fetch);refresh()}
 const guardedGo=target=>goto(target);
 function shell(title,back,fetch,body){
  if(!enabled())return stack(heading(title,back),panel(h('p',{},tr('Il pilota cloud non è abilitato.','Cloud pilot is not enabled.'))));
  if(verifying)return stack(heading(title,back),h('p',{class:'muted',role:'status'},tr('Verifica account…','Verifying account…')));
  const message=error?h('p',{class:'homework-error',role:'alert'},errorText(error)):busy?h('p',{class:'muted',role:'status'},tr('Caricamento…','Loading…')):null;
  return stack(heading(title,back),message,!busy&&error?actions(btn(tr('Ricarica','Reload'),()=>reload(fetch),false,'rotate-ccw')):null,model?body():null);
 }
 async function mutate(fn,apply){
  if(busy||!user)return;const token=generation,key=route;busy=true;error=null;refresh();
  try{const res=await fn(user);if(!valid(token,key))return;if(res.userId!==user)throw Error('account-changed');apply?.(res.data)}
  catch(e){if(valid(token,key)){error=e;if(['account-changed','login','42501'].includes(e.message)){workspace?.dispose();workspace=null;model=null;reviewDraft=null;assignmentRequest=null;author=null}}}
  finally{if(valid(token,key)){busy=false;refresh()}}
 }
 const button=(title,fn,primary=false,ico='chevron-right',disabled=false)=>btn(title,fn,primary,ico,{disabled:busy||disabled});
 const get=async (promise,u)=>{const r=await promise;if(r.userId!==u)throw Error('account-changed');return r.data};
 function learnerList(){
  const key='homework-cloud',fetch=u=>get(api.learnerList(course(),u),u);if(enabled())enter(key,fetch);
  return shell(tr('Compiti','Homework'),'courses',fetch,()=>panel(model.length?model.map(a=>row(stack(h('strong',{},a.title),h('small',{class:'muted'},a.editionTitle+' · '+date(a.dueAt)+' · '+stateName(a.state))),button(tr('Apri','Open'),()=>guardedGo('homework-cloud-run/'+a.id)))):h('p',{class:'muted'},tr('Nessun compito assegnato.','No assigned homework.'))));
 }
 function historyView(doc,history){
  const entries=history.map(s=>{
   const grades=s.review?s.review.items.map(i=>{
    const b=doc&&exercises(doc).find(x=>x.id===i.id);
    return row(h('span',{},b?.prompt||i.id),h('strong',{},i.points+' / '+i.max),i.feedback?h('p',{},i.feedback):null);
   }):[];
   const review=s.review?stack(h('p',{},s.review.feedback),grades):h('p',{class:'small muted'},tr('Valutazione non rilasciata','Review not released'));
   return h('div',{class:'homework-exercise stack compact'},h('strong',{},tr('Consegna ','Submission ')+s.receipt.cycle+' · '+date(s.receipt.submittedAt)),h('small',{class:'muted'},s.receipt.id),review);
  });
  return panel(h('h2',{},tr('Storico consegne','Submission history')),entries.length?entries:h('p',{class:'muted'},tr('Nessuna consegna','No submissions')));
 }
 function learnerRun(id){
  const key='homework-cloud-run/'+id,fetch=async u=>({detail:await get(api.learnerGet(id,u),u),history:await get(api.history(id,u),u)});if(enabled())enter(key,fetch);
  return shell(tr('Compito','Homework'),'homework-cloud',fetch,()=>{
   const state=workspace?.state(),d=state?.detail||model.detail,doc=d.document;
   const done=!['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION'].includes(d.state);
   if(!doc||done)return stack(panel(h('h2',{},stateName(d.state)),d.receipt?h('p',{},tr('Ricevuta server: ','Server receipt: ')+d.receipt.id):null),historyView(doc,model.history));
   const now=Date.now()+serverOffset,open=now>=Date.parse(d.availableAt)&&(!d.dueAt||now<=Date.parse(d.dueAt)||d.allowLate&&(!d.lateUntil||now<=Date.parse(d.lateUntil)));
   const current=doc.steps[step],disabled=busy||!open||!!state.pending;
   const status=h('p',{class:'small muted',role:'status'},state.pending?tr('Operazione non confermata','Unconfirmed operation'):state.dirty?tr('Modifiche da salvare','Unsaved changes'):tr('Risposte salvate sul server','Responses saved on server'));
   const send=kind=>mutate(async()=>({userId:user,data:kind==='save'?await workspace.save():await workspace.submit(language()==='en'?'en':'it')}),v=>{
    if(kind==='submit'){model.detail=v.detail;model.history=[...model.history,{receipt:v.detail.receipt,responses:v.responses,review:null}]}
   });
   const nav=i=>{if(i>=0&&i<=doc.steps.length){step=i;refresh()}};
   const saveButton=button(state.pending==='save'?tr('Riprova salvataggio','Retry save'):tr('Salva risposte','Save responses'),()=>send('save'),true,'check',(!open&&state.pending!=='save')||!state.dirty&&state.pending!=='save'||state.pending==='submit');
   const submitButton=step===doc.steps.length?button(state.pending==='submit'?tr('Riprova consegna','Retry submission'):tr('Consegna','Submit'),()=>{if(ctx.confirm(tr('Confermare la consegna?','Confirm submission?')))send('submit')},true,'clipboard-check',(!open&&state.pending!=='submit')||state.dirty||state.pending==='save'||missing(doc,{responses:state.responses}).length>0):null;
   const change=(b,v)=>{try{workspace.edit(b.id,v);status.textContent=tr('Modifiche da salvare','Unsaved changes');saveButton.disabled=false;if(submitButton)submitButton.disabled=true}catch(e){error=e;refresh()}};
   const blocks=current?current.blocks.map(b=>b.type==='text'?controls.responseControl(b):h('section',{class:'homework-exercise stack compact'},h('h3',{},b.prompt),b.required?h('small',{class:'muted'},tr('Obbligatorio','Required')):null,controls.responseControl(b,state.responses[b.id],v=>change(b,v),disabled))):[];
   const summary=stack(h('p',{},missing(doc,{responses:state.responses}).length+' '+tr('obbligatori mancanti','required missing')),doc.steps.map((s,i)=>row(h('span',{},s.title),button(tr('Rivedi','Review'),()=>nav(i)))));
   const reader=readerDocument(readerHeader(doc.title,current?.title||tr('Riepilogo','Review')),current?stack(blocks):summary,{'data-reader-step':current?.id||'review'});
   const navs=h('nav',{class:'homework-stepper','aria-label':tr('Sezioni','Sections')},[...doc.steps.map(s=>s.title),tr('Riepilogo','Review')].map((s,i)=>h('button',{type:'button',class:'homework-step '+(i===step?'current':''),'aria-current':i===step?'step':null,'aria-label':s,title:s,onClick:()=>nav(i)},String(i+1))));
   return stack(h('p',{class:'small muted'},date(d.dueAt)+' · '+stateName(d.state)),d.revisionReason?panel(h('strong',{},tr('Richiesta di revisione','Revision requested')),h('p',{},d.revisionReason)):null,doc.instructions?h('p',{class:'homework-text'},doc.instructions):null,navs,status,readerStage(reader,readerNavButton(tr('Indietro','Back'),()=>nav(step-1),'prev',step===0),readerNavButton(tr('Continua','Continue'),()=>nav(step+1),'next',step===doc.steps.length)),actions(saveButton,submitButton,button(tr('Ricarica','Reload'),()=>reload(fetch),false,'rotate-ccw')),model.history.length?historyView(doc,model.history):null);
  });
 }
 function studio(){
  const key='homework-cloud-studio',fetch=async u=>({editions:await get(api.editions(course(),u),u),documents:await get(api.documents(course(),u),u)});if(enabled())enter(key,fetch);
  return shell(tr('Compiti — Area docente','Homework — Teacher workspace'),'courses',fetch,()=>{
   const docs=model.documents.map(d=>teacherRow('file-text',d.title,stateName(d.state),button(tr('Apri','Open'),()=>guardedGo('homework-cloud-document/'+d.id))));
   const editions=model.editions.map(e=>teacherRow('users',e.title,null,button(tr('Apri','Open'),()=>guardedGo('homework-cloud-edition/'+e.id))));
   return stack(teacherSection(tr('Documenti','Documents'),docs.length?docs:h('p',{class:'muted'},tr('Nessun documento disponibile.','No documents available.'))),teacherSection(tr('Edizioni autorizzate','Authorized editions'),editions.length?editions:h('p',{class:'muted'},tr('Crea e pubblica un’edizione da I miei corsi.','Publish a course and create an edition in My courses.'))));
  });
 }
 function authorEditor(id,edition=null){
  if(!author){
   author={draft:edition?createDocument(model.courseId||course().id):clone(model.draft),history:{past:[],future:[]},dirty:!!edition,pending:null,preview:null,bank:{query:'',after:null,back:[],rows:null,selected:null,section:null,language:language()==='en'?'en':'it',error:''}};
  }
  const a=author,d=a.draft;
  if(a.preview){
   const p=a.preview,current=p.document.steps[p.step],nav=i=>{p.step=i;refresh()};
   const elements=current.blocks.map(b=>b.type==='text'?controls.responseControl(b):h('section',{class:'homework-exercise stack compact'},h('h3',{},b.prompt),controls.responseControl(b,p.responses[b.id],v=>{p.responses[b.id]=clone(v)},false)));
   return stack(h('p',{class:'muted'},tr('Anteprima: nessuna risposta registrata.','Preview: no responses are recorded.')),actions(button(tr('Torna al Builder','Back to Builder'),()=>{a.preview=null;refresh()},false,'arrow-left')),readerStage(readerDocument(readerHeader(p.document.title,current.title),stack(elements)),readerNavButton(tr('Indietro','Back'),()=>nav(p.step-1),'prev',p.step===0),readerNavButton(tr('Continua','Continue'),()=>nav(p.step+1),'next',p.step===p.document.steps.length-1)));
  }
  const status=h('p',{class:'small muted',role:'status'},a.pending?tr('Salvataggio non confermato','Unconfirmed save'):a.dirty?tr('Modifiche da salvare','Unsaved changes'):tr('Bozza salvata sul server','Draft saved on server'));
  let saveBtn,reviewBtn;
  const commit=fn=>{if(busy||a.pending)return false;fn();a.dirty=true;status.textContent=tr('Modifiche da salvare','Unsaved changes');if(saveBtn)saveBtn.disabled=false;if(reviewBtn)reviewBtn.disabled=true;return true};
  function save(){
   if(!a.pending){try{a.pending={draft:parseDraft(JSON.stringify(a.draft),a.draft.courseId),revision:model.revision}}catch(e){error=e;refresh();return}}
   const p=a.pending;
   void mutate(u=>edition?api.createDocument(edition,p.draft,u):api.saveDocument(id,p.revision,p.draft,u),v=>{
    a.pending=null;a.dirty=false;model={...model,...v,draft:clone(p.draft)};a.draft=clone(p.draft);
    if(edition)goto('homework-cloud-document/'+v.id);
   });
  }
  function exportDraft(){
   if(!ctx.confirm(tr('Esportare una bozza riservata contenente le soluzioni?','Export a private draft containing the answer keys?')))return;
   const url=URL.createObjectURL(new Blob([JSON.stringify(a.draft,null,2)],{type:'application/json'}));const link=h('a',{href:url,download:'homework-private-draft.json'});link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function bankPanel(){
   if(!api.bankCatalog||!api.adoptBankQuestion)return null;
   const b=a.bank,local=v=>v?.[language()]||v?.it||'',typeName=type=>({single:tr('Scelta singola','Single choice'),multiple:tr('Scelta multipla','Multiple choice'),boolean:tr('Vero / falso','True / false'),matching:tr('Associazioni','Matching'),ordering:tr('Ordinamento','Ordering'),completion:tr('Completamento','Completion')})[type||'single'];
   const destination=edition?{edition,document:null}:{edition:null,document:id};
   const live=()=>author===a&&!a.pending&&a.draft===d;
   async function run(fn,apply){
    if(busy||!user||!live())return;
    const token=generation,key=route,expected=user;
    busy=true;b.error='';refresh();
    try{
     const res=await fn(expected);
     if(!valid(token,key)||!live())return;
     if(res.userId!==expected)throw Error('account-changed');
     apply(res.data);
    }catch(e){
     if(!valid(token,key)||!live())return;
     let denied=['account-changed','login'].includes(e.message);
     if(e.message==='42501'){
      try{await activeFetch(expected)}catch{denied=true}
     }
     if(!valid(token,key)||!live())return;
     if(denied){author=null;model=null;user=null;error=e}
     else b.error=e.message==='42501'?tr('Revisione non più disponibile. Ricarica la banca.','Revision no longer available. Reload the bank.'):errorText(e);
    }finally{if(valid(token,key)){busy=false;refresh()}}
   }
   function search(after=null,back=[]){
    const query=b.query.trim();b.selected=null;
    void run(u=>api.bankCatalog(destination.edition,destination.document,d.id,query,after,u),rows=>{b.rows=rows;b.after=after;b.back=back});
   }
   function adopt(){
    const chosen=b.selected,section=d.steps.find(s=>s.id===b.section);
    if(!chosen||!section||section.blocks.length>=100||busy)return;
    const selectedLanguage=b.language;
    if(!ctx.confirm(tr('Inserire una revisione immutabile della domanda nel compito? Il testo e la soluzione resteranno vincolati.','Insert an immutable question revision into the homework? Its text and key remain pinned.')))return;
    void run(u=>api.adoptBankQuestion(destination.edition,destination.document,d.id,chosen.id,chosen.revisionId,selectedLanguage,u),receipt=>{
     if(d.steps.flatMap(s=>s.blocks).some(x=>x.id===receipt.block.id)){b.error=tr('Questa revisione è già presente nel compito.','This revision is already in the homework.');return}
     // The database also rejects same question/hash/equivalence collisions.
     const before=clone(d);section.blocks.push(clone(receipt.block));a.dirty=true;a.history.past.push(before);
     while(a.history.past.length>25||a.history.past.reduce((n,x)=>n+JSON.stringify(x).length,0)>3000000)a.history.past.shift();
     a.history.future=[];b.selected=null;b.error=tr('Domanda adottata. Salva la bozza.','Question adopted. Save the draft.');
    });
   }
   if(!d.steps.some(s=>s.id===b.section))b.section=d.steps[0]?.id||null;
   const query=input({type:'search',maxlength:200,value:b.query,'aria-label':tr('Cerca nella banca domande','Search question bank'),placeholder:tr('Cerca domanda','Search question'),onInput:e=>{b.query=e.target.value}});
   const sections=choice(d.steps.map((s,i)=>[s.id,s.title||tr('Sezione ','Section ')+(i+1)]));sections.value=b.section||'';sections.setAttribute('aria-label',tr('Sezione di destinazione','Destination section'));sections.addEventListener('change',()=>{b.section=sections.value;refresh()});
   const lang=choice([['it','Italiano'],['en','English']]);lang.value=b.language;lang.setAttribute('aria-label',tr('Lingua della domanda','Question language'));lang.addEventListener('change',()=>{b.language=lang.value;refresh()});
   const rows=b.rows||[];
   return panel(h('h2',{},tr('Banca domande cloud','Cloud question bank')),h('p',{class:'small muted'},tr('Usa revisioni di esercitazione del tuo corso o condivise e approvate. Questo percorso non è destinato alle domande riservate di un esame ufficiale.','Use practice revisions from your course or approved shared revisions. This path is not for confidential official exam questions.')),actions(query,button(tr('Cerca','Search'),()=>search(),false,'search')),
    b.error?h('p',{role:'status',class:'small muted'},b.error):null,
    b.rows?stack(rows.length?rows.map(r=>row(h('span',{},local(r.prompt)+' · '+typeName(r.type)+' · '+(r.own?tr('Personale','Own'):tr('Condivisa','Shared'))+' · rev. '+r.revision),button(b.selected?.id===r.id?tr('Selezionata','Selected'):tr('Seleziona','Select'),()=>{b.selected=r;refresh()},b.selected?.id===r.id,'check'))):h('p',{class:'small muted'},tr('Nessuna domanda disponibile.','No questions available.')),actions(b.back.length?button(tr('Indietro','Previous'),()=>search(b.back.at(-1),b.back.slice(0,-1)),false,'chevron-left'):null,rows.length===30?button(tr('Avanti','Next'),()=>search(rows.at(-1).id,[...b.back,b.after]),false,'chevron-right'):null)):null,
    b.selected?stack(h('strong',{},local(b.selected.prompt)),field(tr('Sezione di destinazione','Destination section'),sections),field(tr('Lingua della domanda','Question language'),lang),button(tr('Adotta revisione','Adopt revision'),adopt,true,'clipboard-check',!b.section||d.steps.find(s=>s.id===b.section)?.blocks.length>=100)):null);
  }
  const footer=diagnostic=>{
   saveBtn=button(a.pending?tr('Riprova salvataggio','Retry save'):tr('Salva bozza','Save draft'),save,true,'check',!a.dirty&&!a.pending);
   reviewBtn=!edition&&model.state==='DRAFT'?button(tr('Invia in revisione','Request review'),()=>{if(!a.dirty&&!a.pending&&diagnostic())void mutate(u=>api.requestReview(id,model.revision,u),v=>{model={...model,...v};author=null})},true,'clipboard-check',a.dirty||!!a.pending):null;
   return actions(button(tr('Anteprima corsista','Learner preview'),()=>{if(diagnostic()){a.preview={document:learnerDocument(a.draft),responses:{},step:0};refresh()}},false,'eye',!!a.pending),button(tr('Esporta bozza','Export draft'),exportDraft,false,'download'),saveBtn,reviewBtn);
  };
  if(busy||a.pending)return stack(status,h('p',{class:'small muted'},tr('Le modifiche sono bloccate finché il salvataggio non è confermato.','Editing is locked until the save is confirmed.')),footer(()=>false));
  return controls.draftEditor(d,{status,history:a.history,commit,replaceDraft:next=>a.draft=next,onDiagnostic:errors=>{status.textContent=errors.map(e=>e.path+': '+e.message).join('\n');status.classList.add('homework-error')},header:h('h2',{},d.title||tr('Nuovo compito','New homework')),info:model.reviewNote?h('p',{class:'homework-text'},model.reviewNote):null,extra:bankPanel(),courseContext:{id:d.courseId,modules:course().id===d.courseId?course().modules:null},footer});
 }
 function newDocument(edition){
  const key='homework-cloud-new/'+edition,fetch=async u=>{const editions=await get(api.editions(course(),u),u);const e=editions.find(e=>e.id===edition);if(!e)throw Error('42501');return {revision:0,state:'DRAFT',courseId:e.courseId||course().id}};
  if(enabled())enter(key,fetch);
  return shell(tr('Nuovo compito','New homework'),'homework-cloud-edition/'+edition,fetch,()=>authorEditor(null,edition));
 }
 function documentPage(id){
  const key='homework-cloud-document/'+id,fetch=u=>get(api.getDocument(id,u),u);if(enabled())enter(key,fetch);
  return shell(tr('Documento','Document'),'homework-cloud-studio',fetch,()=>{
   if(model.canEdit&&['DRAFT','PUBLISHED'].includes(model.state))return authorEditor(id);
   const d=model.draft,note=area('',{maxlength:2000});
   const decision=approve=>{const text=note.value;void mutate(u=>api.decide(id,model.revision,approve,text,u),()=>guardedGo('homework-cloud-studio'))};
   const blocks=d.steps.map(s=>h('div',{class:'homework-exercise stack compact'},h('h3',{},s.title),s.blocks.map(b=>stack(h('p',{class:'homework-text'},b.prompt),b.type==='text'?null:h('p',{class:'small muted homework-text'},controls.solutionText(b,language()==='en'?'en':'it'))))));
   const request=model.canEdit&&model.state==='DRAFT'?button(tr('Invia in revisione','Request review'),()=>mutate(u=>api.requestReview(id,model.revision,u),v=>model={...model,...v}),true,'check'):null;
   const decide=model.canReview&&model.state==='IN_REVIEW'?panel(field(tr('Nota revisore','Reviewer note'),note),actions(button(tr('Approva e pubblica','Approve and publish'),()=>{if(ctx.confirm(tr('Pubblicare la revisione?','Publish this version?')))decision(true)},true,'check'),button(tr('Respingi','Reject'),()=>decision(false),false,'x'))):null;
   return stack(teacherSection(d.title,h('small',{class:'muted'},model.state+' · r'+model.revision),blocks,model.reviewNote?h('p',{},model.reviewNote):null),actions(request),decide);
  });
 }
 function edition(id){
  const key='homework-cloud-edition/'+id,fetch=async u=>{const e=(await get(api.editions(course(),u),u)).find(e=>e.id===id);if(!e)throw Error('42501');return {courseId:e.courseId||course().id,versions:await get(api.versions(id,u),u),assignments:await get(api.assignments(id,u),u),options:await get(api.assignmentOptions(id,u),u)}};if(enabled())enter(key,fetch);
  return shell(tr('Edizione — Compiti','Edition — Homework'),'homework-cloud-studio',fetch,()=>{
   const file=input({type:'file',accept:'.json,application/json'}),version=choice(model.versions.map(v=>[v.id,v.title+' · v'+v.version])),due=input({type:'datetime-local'}),available=input({type:'datetime-local'}),late=input({type:'checkbox'}),event=choice([['',tr('Nessun incontro','No session')],...model.options.events.map(e=>[e.id,e.date+' · '+e.title])]);
   const chosen=new Set(model.options.roster.map(r=>r.id));
   async function upload(){
    if(!file.files?.[0]||file.files[0].size>500000)return;
    const token=generation,k=route;
    try{const d=parseDocument(await file.files[0].text(),model.courseId);if(!valid(token,k))return;if(!ctx.confirm(tr('Caricare il documento riservato nel corso?','Upload the private document into this course?')))return;await mutate(u=>api.createDocument(id,d,u),v=>guardedGo('homework-cloud-document/'+v.id))}
    catch(e){if(valid(token,k)){error=e;refresh()}}
   }
   function assign(){
    if(!assignmentRequest){
     const dt=due.value?new Date(due.value):null,start=available.value?new Date(available.value):null;
     if(!version.value||!chosen.size||dt&&!Number.isFinite(dt.getTime())||start&&!Number.isFinite(start.getTime())||dt&&start&&dt<=start){error=Error('22023');refresh();return}
     if(!ctx.confirm(tr('Assegnare il compito ai corsisti selezionati?','Assign homework to selected learners?')))return;
     assignmentRequest={version:version.value,policy:{event:event.value||null,recipients:[...chosen].sort(),available:start?.toISOString()??null,due:dt?.toISOString()??null,allowLate:late.checked,request:globalThis.crypto.randomUUID()}}
    }
    const p=assignmentRequest;void mutate(u=>api.assign(id,p.version,p.policy,u),()=>{assignmentRequest=null;void load(key,fetch)});
   }
   const list=model.assignments.map(a=>row(stack(h('strong',{},a.title),h('small',{class:'muted'},a.cancelled?tr('Annullato','Cancelled'):a.submittedCount+' / '+a.recipientCount)),actions(button(tr('Apri','Open'),()=>guardedGo('homework-cloud-assignment/'+a.id)),!a.cancelled?button(tr('Annulla assegnazione','Cancel assignment'),()=>{if(ctx.confirm(tr('Annullare l’assegnazione? Le ricevute restano nello storico.','Cancel this assignment? Receipts remain in history.')))void mutate(u=>api.cancel(a.id,a.revision,u),()=>{void load(key,fetch)})},false,'x'):null)));
   const importPanel=teacherSection(tr('Documenti','Documents'),actions(button(tr('Nuovo compito','New homework'),()=>guardedGo('homework-cloud-new/'+id),true,'plus')),h('h3',{},tr('Importa documento validato','Import validated document')),field(tr('JSON esportato dal Builder','JSON exported from Builder'),file),button(tr('Importa','Import'),upload,true,'upload'));
   const form=assignmentRequest?h('p',{class:'homework-text'},tr('Richiesta non confermata: ','Unconfirmed request: ')+(model.versions.find(v=>v.id===assignmentRequest.version)?.title||'—')+' · '+date(assignmentRequest.policy.due)):stack(field(tr('Versione pubblicata','Published version'),version),field(tr('Incontro collegato','Linked session'),event),field(tr('Disponibile da (fuso del dispositivo)','Available from (device timezone)'),available),field(tr('Scadenza (fuso del dispositivo)','Deadline (device timezone)'),due),h('fieldset',{class:'stack compact'},h('legend',{},tr('Destinatari','Recipients')),model.options.roster.length?model.options.roster.map(r=>h('label',{class:'homework-check'},input({type:'checkbox',checked:true,onChange:e=>e.target.checked?chosen.add(r.id):chosen.delete(r.id)}),r.displayName)):h('p',{},tr('Nessun corsista iscritto.','No enrolled learners.'))),h('label',{class:'homework-check'},late,tr('Consenti ritardo','Allow late')));
   const assignPanel=teacherSection(tr('Assegna alla classe','Assign to class'),form,button(assignmentRequest?tr('Riprova assegnazione','Retry assignment'):tr('Assegna','Assign'),assign,true,'clipboard-check',(!model.versions.length||!model.options.roster.length)&&!assignmentRequest));
   return stack(importPanel,assignPanel,teacherSection(tr('Assegnazioni','Assignments'),list.length?list:h('p',{class:'muted'},tr('Nessuna assegnazione.','No assignments.'))));
  });
 }
 function assignment(id){
  const key='homework-cloud-assignment/'+id,fetch=u=>get(api.recipients(id,u),u);if(enabled())enter(key,fetch);
  return shell(tr('Destinatari','Recipients'),'homework-cloud-studio',fetch,()=>teacherSection(tr('Corsisti assegnati','Assigned learners'),model.map(r=>teacherRow('user-round',r.displayName,stateName(r.state)+' · '+date(r.dueAt),button(tr('Apri','Open'),()=>guardedGo('homework-cloud-review/'+r.id))))));
 }
 function review(id){
  const key='homework-cloud-review/'+id,fetch=u=>get(api.staffRecipient(id,u),u);if(enabled())enter(key,fetch);
  return shell(tr('Correzione','Review'),'homework-cloud-studio',fetch,()=>{
   const d=model,r=d.review,reason=area('',{maxlength:12000}),due=input({type:'datetime-local'}),blocked=d.cancelled||d.withdrawn;
   if(r&&!reviewDraft)reviewDraft={items:r.items.map(i=>({...i})),feedback:r.feedback,dirty:false};
   const rd=reviewDraft,edit=()=>{rd.dirty=true;if(releaseButton)releaseButton.disabled=true};
   let releaseButton;
   const apply=v=>{model=v;reviewDraft=null};
   const start=()=>{const text=reason.value;void mutate(u=>api.startReview(id,d.revision,d.state==='GRADED'?text:null,u),apply)};
   const save=()=>mutate(u=>api.saveReview(id,r.id,r.revision,rd.items,rd.feedback,u),apply);
   const release=()=>{if(!rd.dirty&&ctx.confirm(tr('Rilasciare la valutazione?','Release review?')))mutate(u=>api.release(id,r.id,r.revision,u),apply)};
   const returnWork=()=>{const dt=new Date(due.value),text=reason.value;if(!Number.isFinite(dt.getTime())||rd?.dirty)return;void mutate(u=>api.returnWork(id,d.revision,text,dt.toISOString(),u),()=>{reviewDraft=null;void load(key,fetch)})};
   const locked=busy||blocked||!!r?.releasedAt;
   const items=d.submission&&d.document?exercises(d.document).map(b=>{
    const item=rd?.items.find(i=>i.id===b.id);
    const grading=item?stack(field(tr('Punti','Points')+' / '+item.max,input({type:'number',min:0,max:item.max,step:'any',value:item.points??'',disabled:locked,onInput:e=>{item.points=e.target.value===''?null:Number(e.target.value);edit()}})),field(tr('Feedback','Feedback'),area(item.feedback,{disabled:locked,onInput:e=>{item.feedback=e.target.value;edit()}})),item.manual?null:field(tr('Motivo rettifica','Override reason'),input({value:item.overrideReason,disabled:locked,onInput:e=>{item.overrideReason=e.target.value;edit()}}))):null;
    return h('section',{class:'homework-exercise stack compact'},h('h3',{},b.prompt),h('p',{class:'homework-text'},controls.responseText(b,d.submission.responses[b.id])),h('p',{class:'small homework-text'},controls.solutionText(b,d.submission.language)),grading);
   }):[];
   const toolbar=actions(d.state==='SUBMITTED'?button(tr('Avvia correzione','Start review'),start,true,'check',blocked):null,r&&!r.releasedAt?button(tr('Salva valutazione','Save review'),save,true,'check',blocked):null,r&&!r.releasedAt?(releaseButton=button(tr('Rilascia valutazione','Release review'),release,true,'clipboard-check',blocked||rd.dirty)):null);
   const main=teacherSection(tr('Valutazione','Assessment'),h('strong',{},stateName(d.state)),h('small',{class:'muted'},tr('Ciclo ','Cycle ')+d.cycle),items,rd?field(tr('Feedback generale','General feedback'),area(rd.feedback,{disabled:locked,onInput:e=>{rd.feedback=e.target.value;edit()}})):null,toolbar);
   const revision=['SUBMITTED','IN_REVIEW','GRADED'].includes(d.state)?teacherSection(tr('Revisione e restituzione','Review and return'),field(tr('Motivazione','Reason'),reason),field(tr('Nuova scadenza','New due date'),due),actions(d.state==='GRADED'?button(tr('Rettifica','Correct review'),start,false,'pencil',blocked):null,button(tr('Restituisci','Return'),returnWork,false,'arrow-left',blocked||rd?.dirty))):null;
   const extension=!blocked&&d.dueAt&&['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION'].includes(d.state)?teacherSection(tr('Scadenza','Deadline'),field(tr('Proroga scadenza','Extend deadline'),due),button(tr('Proroga','Extend'),()=>{const dt=new Date(due.value);if(Number.isFinite(dt.getTime()))void mutate(u=>api.extend(id,d.revision,dt.toISOString(),u),()=>{void load(key,fetch)})},false,'calendar-days')):null;
   return stack(main,revision,extension);
  });
 }
 return {learnerList,learnerRun,studio,documentPage,newDocument,edition,assignment,review,unmount:clear,pending,canLeave,revalidate,conceal};
}

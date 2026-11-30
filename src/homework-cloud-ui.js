// S19 cloud candidate. Deliberately gated; no persistent browser cache or fallback.
import {createCloudWorkspace} from './homework-cloud.js?v=homework-dev5';
import {exercises,missing,parseDocument} from './homework-core.js?v=homework-dev4';
export function createHomeworkCloudUI(ctx){
 const {h,btn,stack,panel,actions,heading,goto,readerHeader,readerDocument,readerStage,readerNavButton,course,language,refresh,api,controls,enabled}=ctx;
 const tr=(it,en)=>language()==='en'?en:it;
 const row=(...c)=>h('div',{class:'list-row homework-row'},c);
 const date=x=>x?new Intl.DateTimeFormat(language()==='en'?'en-GB':'it-IT',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Rome'}).format(new Date(x))+' (Roma)':tr('Nessuna scadenza','No deadline');
 const field=(title,el)=>h('label',{class:'homework-field'},h('span',{class:'small'},title),el);
 const input=(attrs={})=>h('input',{type:'text',...attrs});
 const area=(v='',attrs={})=>{const el=h('textarea',{rows:3,...attrs});el.value=v;return el};
 const choice=(items)=>h('select',{},items.map(([v,t])=>h('option',{value:v},t)));
 const stateName=x=>({ASSIGNED:tr('Da svolgere','To do'),IN_PROGRESS:tr('In corso','In progress'),SUBMITTED:tr('Consegnato','Submitted'),IN_REVIEW:tr('In correzione','In review'),GRADED:tr('Valutato','Graded'),RETURNED_FOR_REVISION:tr('Da rivedere','Returned'),CANCELLED:tr('Annullato','Cancelled'),WITHDRAWN:tr('Ritirato','Withdrawn'),REVOKED:tr('Revocato','Revoked')})[x]||x;
 const errorText=e=>({login:tr('Accedi con un account confermato.','Sign in with a confirmed account.'),'account-changed':tr('Account cambiato. Ricarica la pagina.','Account changed. Reload the page.'),'40001':tr('Conflitto di revisione. Ricarica prima di modificare.','Revision conflict. Reload before editing.'),'42501':tr('Accesso non autorizzato.','Not authorized.'),'22023':tr('Operazione non valida o non disponibile.','Invalid or unavailable operation.')})[e?.message]||tr('Richiesta non riuscita. Nessun salvataggio confermato.','Request failed. No save confirmed.');
 let route='',generation=0,model=null,user=null,error=null,busy=false,workspace=null,step=0,reviewDraft=null,assignmentRequest=null,verifying=false,serverOffset=0;
 function clear(){generation++;workspace?.dispose();workspace=null;route='';model=null;user=null;error=null;busy=false;reviewDraft=null;assignmentRequest=null;step=0;verifying=false;serverOffset=0}
 const pending=()=>!!(busy||workspace&&(workspace.state().dirty||workspace.state().pending)||reviewDraft?.dirty||assignmentRequest);
 const canLeave=target=>target===route||!pending()||ctx.confirm(tr('Uscire senza confermare le modifiche?','Leave without confirming changes?'));
 async function revalidate(){if(!route||!enabled()||!user)return;const token=generation,key=route,expected=user;verifying=true;refresh();try{const identity=await api.identity();if(!valid(token,key))return;if(identity.userId!==expected)throw Error('account-changed');verifying=false;refresh()}catch(e){if(valid(token,key)){workspace?.dispose();workspace=null;model=null;reviewDraft=null;assignmentRequest=null;user=null;error=e;verifying=false;refresh()}}}
 function conceal(){if(route&&user){verifying=true;refresh()}}
 function valid(token,key){return token===generation&&route===key&&enabled()}
 async function load(key,fetch){
  const token=++generation;busy=true;error=null;model=null;user=null;
  try{
   const identity=await api.identity();if(!valid(token,key))return;
   const data=await fetch(identity.userId);if(!valid(token,key))return;
   user=identity.userId;model=data;
   if(key.startsWith('homework-cloud-run/')&&data.detail?.document){workspace=createCloudWorkspace(api,data.detail,user);serverOffset=Number.isFinite(Date.parse(data.detail.serverNow))?Date.parse(data.detail.serverNow)-Date.now():0}
  }catch(e){if(valid(token,key))error=e}
  finally{if(valid(token,key)){busy=false;refresh()}}
 }
 function enter(key,fetch){if(route!==key){clear();route=key;void load(key,fetch)}}
 function reload(fetch){const key=route;if(pending()&&!ctx.confirm(tr('Ricaricare? Le modifiche non confermate saranno perse.','Reload? Unconfirmed changes will be lost.')))return;workspace?.dispose();workspace=null;reviewDraft=null;assignmentRequest=null;void load(key,fetch);refresh()}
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
  catch(e){if(valid(token,key)){error=e;if(['account-changed','login','42501'].includes(e.message)){workspace?.dispose();workspace=null;model=null;reviewDraft=null;assignmentRequest=null}}}
  finally{if(valid(token,key)){busy=false;refresh()}}
 }
 const button=(title,fn,primary=false,ico='chevron-right',disabled=false)=>btn(title,fn,primary,ico,{disabled:busy||disabled});
 const get=async (promise,u)=>{const r=await promise;if(r.userId!==u)throw Error('account-changed');return r.data};
 function learnerList(){
  const key='homework-cloud',fetch=u=>get(api.learnerList(course(),u),u);if(enabled())enter(key,fetch);
  return shell(tr('Compiti','Homework'),'profile',fetch,()=>panel(model.length?model.map(a=>row(stack(h('strong',{},a.title),h('small',{class:'muted'},a.editionTitle+' · '+date(a.dueAt)+' · '+stateName(a.state))),button(tr('Apri','Open'),()=>guardedGo('homework-cloud-run/'+a.id)))):h('p',{class:'muted'},tr('Nessun compito assegnato.','No assigned homework.'))));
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
  return shell(tr('Teaching Studio — Compiti cloud','Teaching Studio — Cloud homework'),'studio',fetch,()=>{
   const docs=model.documents.map(d=>row(h('strong',{},d.title),h('small',{class:'muted'},d.state),button(tr('Apri','Open'),()=>guardedGo('homework-cloud-document/'+d.id))));
   const editions=model.editions.map(e=>row(h('strong',{},e.title),button(tr('Apri','Open'),()=>guardedGo('homework-cloud-edition/'+e.id))));
   return stack(panel(h('h2',{},tr('Documenti','Documents')),docs,button(tr('Editor locale (demo)','Local editor (demo)'),()=>guardedGo('homework-studio'),false,'pencil')),panel(h('h2',{},tr('Edizioni autorizzate','Authorized editions')),editions));
  });
 }
 function documentPage(id){
  const key='homework-cloud-document/'+id,fetch=u=>get(api.getDocument(id,u),u);if(enabled())enter(key,fetch);
  return shell(tr('Documento','Document'),'homework-cloud-studio',fetch,()=>{
   const d=model.draft,note=area('',{maxlength:2000}),replacement=input({type:'file',accept:'.json,application/json'});
   const replaceDraft=async()=>{if(!replacement.files?.[0]||replacement.files[0].size>500000)return;const token=generation,k=route;try{const next=parseDocument(await replacement.files[0].text(),course().id);if(!valid(token,k))return;if(next.id!==d.id)throw Error('document-identity');if(ctx.confirm(tr('Sostituire la bozza cloud con questo documento?','Replace the cloud draft with this document?')))await mutate(u=>api.saveDocument(id,model.revision,next,u),v=>{model={...model,...v,draft:next}})}catch(e){if(valid(token,k)){error=e;refresh()}}};
   const downloadDraft=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));const a=h('a',{href:url,download:'homework-private-draft.json'});a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
   const decision=approve=>{const text=note.value;void mutate(u=>api.decide(id,model.revision,approve,text,u),()=>guardedGo('homework-cloud-studio'))};
   const blocks=d.steps.map(s=>h('div',{class:'homework-exercise stack compact'},h('h3',{},s.title),s.blocks.map(b=>stack(h('p',{class:'homework-text'},b.prompt),b.type==='text'?null:h('p',{class:'small muted homework-text'},controls.solutionText(b,language()==='en'?'en':'it'))))));
   const request=model.canEdit&&model.state==='DRAFT'?button(tr('Invia in revisione','Request review'),()=>mutate(u=>api.requestReview(id,model.revision,u),v=>model={...model,...v}),true,'check'):null;
   const decide=model.canReview&&model.state==='IN_REVIEW'?panel(field(tr('Nota revisore','Reviewer note'),note),actions(button(tr('Approva e pubblica','Approve and publish'),()=>{if(ctx.confirm(tr('Pubblicare la revisione?','Publish this version?')))decision(true)},true,'check'),button(tr('Respingi','Reject'),()=>decision(false),false,'x'))):null;
   const replacePanel=model.canEdit&&['DRAFT','PUBLISHED'].includes(model.state)?panel(h('h2',{},tr('Aggiorna bozza','Update draft')),button(tr('Esporta bozza riservata','Export private draft'),downloadDraft,false,'download'),field(tr('Importa revisione dello stesso documento','Import revision of the same document'),replacement),button(tr('Salva revisione','Save revision'),replaceDraft,true,'check')):null;
   return stack(panel(h('h2',{},d.title),h('small',{class:'muted'},model.state+' · r'+model.revision),blocks,model.reviewNote?h('p',{},model.reviewNote):null),actions(request),replacePanel,decide);
  });
 }
 function edition(id){
  const key='homework-cloud-edition/'+id,fetch=async u=>({versions:await get(api.versions(id,u),u),assignments:await get(api.assignments(id,u),u)});if(enabled())enter(key,fetch);
  return shell(tr('Edizione — Compiti','Edition — Homework'),'homework-cloud-studio',fetch,()=>{
   const file=input({type:'file',accept:'.json,application/json'}),version=choice(model.versions.map(v=>[v.id,v.title+' · v'+v.version])),due=input({type:'datetime-local'}),late=input({type:'checkbox'});
   async function upload(){
    if(!file.files?.[0]||file.files[0].size>500000)return;
    const token=generation,k=route;
    try{const d=parseDocument(await file.files[0].text(),course().id);if(!valid(token,k))return;if(!ctx.confirm(tr('Caricare questo documento sintetico nel pilota cloud?','Upload this synthetic document to the cloud pilot?')))return;await mutate(u=>api.createDocument(id,d,u),v=>guardedGo('homework-cloud-document/'+v.id))}
    catch(e){if(valid(token,k)){error=e;refresh()}}
   }
   function assign(){
    if(!assignmentRequest){const dt=due.value?new Date(due.value):null;if(dt&&!Number.isFinite(dt.getTime()))return;assignmentRequest={version:version.value,policy:{due:dt?.toISOString()??null,allowLate:late.checked,request:globalThis.crypto.randomUUID()}}}
    const p=assignmentRequest;void mutate(u=>api.assign(id,p.version,p.policy,u),()=>{assignmentRequest=null;void load(key,fetch)});
   }
   const list=model.assignments.map(a=>row(stack(h('strong',{},a.title),h('small',{class:'muted'},a.submittedCount+' / '+a.recipientCount)),button(tr('Apri','Open'),()=>guardedGo('homework-cloud-assignment/'+a.id))));
   const importPanel=panel(h('h2',{},tr('Importa documento validato','Import validated document')),field(tr('JSON esportato dal Builder','JSON exported from Builder'),file),button(tr('Importa','Import'),upload,true,'upload'));
   const form=assignmentRequest?h('p',{class:'homework-text'},tr('Richiesta non confermata: ','Unconfirmed request: ')+(model.versions.find(v=>v.id===assignmentRequest.version)?.title||'—')+' · '+date(assignmentRequest.policy.due)):stack(field(tr('Versione pubblicata','Published version'),version),field(tr('Scadenza (fuso del dispositivo)','Deadline (device timezone)'),due),h('label',{class:'homework-check'},late,tr('Consenti ritardo','Allow late')));
   const assignPanel=panel(h('h2',{},tr('Assegna alla classe','Assign to class')),form,button(assignmentRequest?tr('Riprova assegnazione','Retry assignment'):tr('Assegna','Assign'),assign,true,'clipboard-check',!model.versions.length&&!assignmentRequest));
   return stack(importPanel,assignPanel,panel(h('h2',{},tr('Assegnazioni','Assignments')),list));
  });
 }
 function assignment(id){
  const key='homework-cloud-assignment/'+id,fetch=u=>get(api.recipients(id,u),u);if(enabled())enter(key,fetch);
  return shell(tr('Destinatari','Recipients'),'homework-cloud-studio',fetch,()=>panel(model.map(r=>row(stack(h('strong',{},r.displayName),h('small',{class:'muted'},stateName(r.state)+' · '+date(r.dueAt))),button(tr('Apri','Open'),()=>guardedGo('homework-cloud-review/'+r.id))))));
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
   const main=panel(h('strong',{},stateName(d.state)),h('small',{class:'muted'},tr('Ciclo ','Cycle ')+d.cycle),items,rd?field(tr('Feedback generale','General feedback'),area(rd.feedback,{disabled:locked,onInput:e=>{rd.feedback=e.target.value;edit()}})):null,toolbar);
   const revision=['SUBMITTED','IN_REVIEW','GRADED'].includes(d.state)?panel(field(tr('Motivazione','Reason'),reason),field(tr('Nuova scadenza','New due date'),due),actions(d.state==='GRADED'?button(tr('Rettifica','Correct review'),start,false,'pencil',blocked):null,button(tr('Restituisci','Return'),returnWork,false,'arrow-left',blocked||rd?.dirty))):null;
   return stack(main,revision);
  });
 }
 return {learnerList,learnerRun,studio,documentPage,edition,assignment,review,unmount:clear,pending,canLeave,revalidate,conceal};
}

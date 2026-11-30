// Uses the existing Teacher Workspace components and auth-scoped service.
export function createQuestionBankPanel({h,btn,icon,actions,language,service,org,role,current,refreshIcons,setBusy}){
 const tr=(it,en)=>language()==='en'?en:it,loc=v=>typeof v==='string'?v:v?.[language()]||v?.it||'';
 const root=h('div',{class:'stack compact'}),courses=h('div',{class:'stack compact'}),list=h('div',{class:'teacher-list'}),queue=h('div',{class:'teacher-list'});
 let selected=null,request=0,reviewRequest=0,locked=false,cursors=[null],reviewCursors=[null];
 const notice=(v,error=false)=>h('p',{class:'small muted',role:error?'alert':'status'},v);
 const error=e=>e?.code==='forbidden'?tr('Accesso non autorizzato.','Access denied.'):e?.code==='revision-conflict'?tr('La revisione è cambiata. Ricarica la banca.','The revision changed. Reload the bank.'):tr('Operazione non riuscita. Riprova.','Operation failed. Retry.');
 const replace=(el,...nodes)=>{if(current()){el.replaceChildren(...nodes.flat(Infinity).filter(x=>x!=null&&x!==false));refreshIcons(root)}};
 const editable=role==='admin'||role==='teacher',reviewer=role==='admin'||role==='reviewer';
 const textFor=row=>loc(row.payload?.prompt)||tr('Domanda senza titolo','Untitled question');
 function questionDetails(row){
  const payload=row.payload||{},options=Array.isArray(payload.options)?payload.options:[];
  const correct=payload.correct;
  return h('div',{class:'stack compact'},h('ol',{class:'content-list'},options.map((o,i)=>h('li',{},loc(o.label||o),typeof correct==='number'&&i===correct||Array.isArray(correct)&&correct.includes(o.id)?h('strong',{class:'small'},' · '+tr('Corretta','Correct')):null))),
   payload.explanation?h('p',{class:'small'},loc(payload.explanation)):null,
   row.source?.source?h('p',{class:'small muted'},tr('Fonte: ','Source: ')+loc(row.source.source.title)):null,
   row.source?.concept?h('p',{class:'small muted'},tr('Obiettivo: ','Objective: ')+loc(row.source.concept.title)):null,
   row.authorId===null?h('p',{class:'small muted'},tr('Autore storico non documentato.','Historical author not documented.')):null);
 }
 async function mutate(fn,reload,feedback){
  if(locked||!current())return;locked=true;setBusy(true);
  try{await fn();if(current())await reload()}
  catch(e){if(current())replace(feedback,notice(error(e),true))}
  finally{locked=false;if(current())setBusy(false)}
 }
 function pageButtons(rows,history,load){
  return actions(history.length>1?btn(tr('Indietro','Previous'),()=>{if(!locked){history.pop();load()}},false,'chevron-left'):null,
   rows.length===50?btn(tr('Avanti','Next'),()=>{if(!locked){history.push(rows.at(-1).id);load()}},false,'chevron-right'):null);
 }
 function card(row){
  const feedback=h('div',{role:'status'}),visibility=row.visibility==='reserved'?tr('Riservata','Reserved'):row.sharedRevisionId?tr('Condivisa','Shared'):row.pendingRequestId?tr('In revisione','In review'):tr('Privata','Private');
  const reload=()=>loadQuestions(),control=row.canAuthorize?(row.pendingRequestId?btn(tr('Ritira richiesta','Withdraw request'),()=>{if(confirm(tr('Ritirare la richiesta di condivisione?','Withdraw this sharing request?')))mutate(()=>service.decideQuestionShare(org,row.pendingRequestId,'withdrawn'),reload,feedback)},false,'x'):
    row.sharedRevisionId?btn(tr('Revoca condivisione','Revoke sharing'),()=>{if(confirm(tr('Escludere questa revisione dai nuovi quiz condivisi?','Exclude this revision from new shared quizzes?')))mutate(()=>service.revokeQuestionShare(org,row.id,row.sharedRevisionId),reload,feedback)},false,'lock'):
    row.format==='legacy-single'?btn(tr('Proponi condivisione','Propose sharing'),()=>{if(confirm(tr('Confermi di avere il diritto di condividere questa domanda e che è materiale di esercitazione, non una domanda riservata?','Confirm that you have permission to share this practice question and that it is not confidential assessment material.')))mutate(()=>service.requestQuestionShare(org,row.id,row.revisionId,true),reload,feedback)},false,'globe'):null):null;
  return h('details',{class:'panel stack compact'},h('summary',{},h('strong',{},textFor(row)),h('span',{class:'small muted'},' · '+visibility+' · '+tr('Rev. ','Rev. ')+row.revision)),questionDetails(row),
    row.sharedRevisionId&&row.sharedRevisionId!==row.revisionId?notice(tr('È condivisa una revisione precedente.','An older revision is shared.')):null,
    control,feedback);
 }
 async function loadQuestions(){
  if(!selected||!current())return;const token=++request,course=selected;
  replace(list,notice(tr('Caricamento domande…','Loading questions…')));
  try{
   const rows=await service.questionBank(org,course.id,cursors.at(-1));if(!current()||request!==token||selected!==course)return;
   const cards=rows.map(card),search=h('input',{type:'search',class:'search-input',placeholder:tr('Cerca in questa pagina','Search this page'),'aria-label':tr('Cerca in questa pagina','Search this page'),onInput:e=>{const value=e.target.value.trim().toLocaleLowerCase();cards.forEach((card,i)=>{card.hidden=!textFor(rows[i]).toLocaleLowerCase().includes(value)})}});
   replace(list,h('h3',{},course.label),rows.length?search:null,rows.length?cards:notice(tr('Nessuna domanda in questa pagina.','No questions on this page.')),pageButtons(rows,cursors,loadQuestions));
  }catch(e){if(current()&&request===token)replace(list,notice(error(e),true),btn(tr('Riprova','Retry'),loadQuestions))}
 }
 async function loadCourses(){
  replace(courses,notice(tr('Caricamento corsi…','Loading courses…')));
  try{
   const rows=await service.listBankCourses(org);if(!current())return;
   const versions=await service.listVersions(org,0).catch(()=>[]);if(!current())return;
   const drafts=await service.listDrafts(org,0).catch(()=>[]);if(!current())return;
   const names=new Map();for(const v of versions)if(!names.has(v.course_id))names.set(v.course_id,loc(v.title));for(const d of drafts)if(!names.has(d.course_id))names.set(d.course_id,loc(d.title));
   const records=rows.map(c=>({...c,label:names.get(c.courseId)||c.courseId}));
   const buttons=records.map(c=>btn(c.label+' · '+c.type,()=>{if(locked||!current())return;selected=c;cursors=[null];loadQuestions()},false,'book-open'));
   const search=h('input',{type:'search',class:'search-input',placeholder:tr('Cerca un corso','Search a course'),'aria-label':tr('Cerca un corso','Search a course'),onInput:e=>{const v=e.target.value.trim().toLocaleLowerCase();buttons.forEach((b,i)=>b.hidden=!(records[i].label+' '+records[i].type).toLocaleLowerCase().includes(v))}});
   replace(courses,records.length?search:null,records.length?h('div',{class:'actions flex flex-wrap'},buttons):notice(tr('Nessun corso personale attivo.','No active personal courses.')));
   if(records.length===1){selected=records[0];cursors=[null];loadQuestions()}
  }catch(e){if(current())replace(courses,notice(error(e),true),btn(tr('Riprova','Retry'),loadCourses))}
 }
 function reviewCard(row){
  const feedback=h('div',{role:'status'}),note=h('textarea',{maxlength:2000,rows:2,'aria-label':tr('Nota di revisione','Review note')});
  return h('details',{class:'panel stack compact'},h('summary',{},h('strong',{},textFor(row)),h('span',{class:'small muted'},' · '+row.courseType+' · '+tr('Rev. ','Rev. ')+row.revision)),questionDetails(row),
   row.canDecide?h('label',{class:'field'},tr('Nota di revisione','Review note'),note):null,
   row.canDecide?actions(btn(tr('Approva condivisione','Approve sharing'),()=>{if(confirm(tr('Approvare la diffusione di questa revisione come materiale di esercitazione condiviso?','Approve this revision for shared practice?')))mutate(()=>service.decideQuestionShare(org,row.id,'approved',note.value),loadQueue,feedback)},true,'check'),btn(tr('Rifiuta','Reject'),()=>mutate(()=>service.decideQuestionShare(org,row.id,'rejected',note.value),loadQueue,feedback),false,'x')):notice(tr('Serve un revisore indipendente.','An independent reviewer is required.')),feedback);
 }
 async function loadQueue(){
  if(!current())return;const token=++reviewRequest;replace(queue,notice(tr('Caricamento richieste…','Loading requests…')));
  try{const rows=await service.questionShareQueue(org,reviewCursors.at(-1));if(current()&&token===reviewRequest)replace(queue,rows.length?rows.map(reviewCard):notice(tr('Nessuna richiesta da revisionare.','No requests to review.')),pageButtons(rows,reviewCursors,loadQueue))}
  catch(e){if(current()&&token===reviewRequest)replace(queue,notice(error(e),true),btn(tr('Riprova','Retry'),loadQueue))}
 }
 root.append(...[editable?h('section',{class:'stack compact'},h('h3',{},tr('Le domande dei miei corsi','Questions from my courses')),notice(tr('Seleziona un corso. Le revisioni e le soluzioni sono custodite nell’archivio cloud.','Select a course. Revisions and solutions are held in the cloud archive.')),courses,list):null,
  reviewer?h('section',{class:'stack compact'},h('h3',{},tr('Richieste di condivisione','Sharing requests')),queue):null].filter(Boolean));
 if(editable)loadCourses();if(reviewer)loadQueue();return root;
}

import {createCategoryStepper} from './category-stepper.js?v=1';

/** Personal roster: invitations are not course access; the server decides every mutation. */
export function createPersonalCourseView({h,btn,stack,actions,heading,sectionHead,icon,language,loc,service,onOpen,onEdit,onRefresh,canNavigate,refreshIcons,current,teacherMode=false,onVersions,onQuestions,onHomework,onCalendar,initialCourseId=null,initialTab=null,onCourseSelected,onGoTeacher,readerHeader,readerDocument}){
 const tr=(it,en)=>language()==='en'?en:it;
 const view=stack(heading(tr('I miei corsi','My courses'),teacherMode?'teacher':'home'));
 const notice=h('p',{class:'small muted',role:'status'},tr('Caricamento…','Loading…'));
 const teacherSection=(title,content,subtitle=null)=>readerDocument(readerHeader(title,subtitle),content,{class:'teacher-reader-section'});
 const body=stack(notice);view.append(body);
 let snapshot=null,busy=false,selected=initialCourseId,showArchived=false,create=false,loadGeneration=0,managedRoster=null,courseTab=initialTab||'program',search='',report=null,questionData=null,metricRows=null,detailTicket=0;
 const alive=()=>current(view);
 const message=(it,en)=>{notice.textContent=tr(it,en);if(!notice.isConnected)body.prepend(notice)};
 const label=c=>loc(c.versions[0]?.title||c.draft?.title)||c.course_id;
 const field=(title,input)=>h('label',{class:'field'},title,input);
 const action=(title,fn,primary=false,ico=null)=>btn(title,fn,primary,ico,{disabled:busy,...(ico==='arrow-left'?{class:'btn teacher-command back-link'}:{})});
 const choice=(options,value)=>h('select',{},options.map(([id,text])=>h('option',{value:id,selected:id===value},text)));
 const typeName=code=>{const type=snapshot.types.find(t=>t.code===code);return code==='other'?tr('Corso non ufficiale','Unofficial course'):type?.label||code||tr('Non classificato','Unclassified')};
 const typeTag=code=>h('span',{class:'personal-course-tag','data-unofficial':String(code==='other'),title:typeName(code)},typeName(code).split(' — ')[0]);
 function typePicker(value=''){
  const all=snapshot.types.slice().sort((a,b)=>a.code==='other'?-1:b.code==='other'?1:a.label.localeCompare(b.label,'it'));
  const searchInput=h('input',{type:'search',placeholder:tr('Cerca per sigla o nome…','Search by code or name…'),'aria-label':tr('Cerca nel catalogo CRI','Search CRI catalogue')});
  const select=h('select',{required:true,'aria-label':tr('Corso di riferimento CRI','CRI reference course')});
  function draw(){
   const selected=select.value||value,normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[-_]/g,' ');
   const needle=normalize(searchInput.value.trim()),matches=all.filter(t=>t.code===selected||!needle||normalize(t.code+' '+typeName(t.code)).includes(needle));
   select.replaceChildren(h('option',{value:'',disabled:true},tr('Seleziona un corso CRI o Corso non ufficiale','Select a CRI course or Unofficial course')),...matches.map(t=>h('option',{value:t.code},typeName(t.code))));
   select.value=matches.some(t=>t.code===selected)?selected:'';
  }
  searchInput.addEventListener('input',draw);select.addEventListener('change',()=>{value=select.value});draw();
  return {select,node:h('div',{class:'field personal-course-type-picker'},h('span',{},tr('Corso di riferimento CRI','CRI reference course')),searchInput,select,h('p',{class:'small muted'},tr('Il codice identifica il corso di riferimento; non certifica il programma del docente.','The code identifies the reference course; it does not certify the teacher’s programme.')))};
 }
 function formRow(fields,submit,handler){return h('form',{class:'stack compact',onSubmit:e=>{e.preventDefault();if(!busy&&alive())handler()}},fields,h('div',{class:'actions'},h('button',{type:'submit',class:'btn primary',disabled:busy},submit)))}
 async function reload(){const seq=++loadGeneration;try{const next=await service.list();if(!alive()||seq!==loadGeneration)return;if(snapshot&&snapshot.user!==next.user){onRefresh();return}snapshot=next;render();if(teacherMode&&selected){const c=next.courses.find(x=>x.id===selected&&x.staff);if(c&&courseTab==='results'&&!report&&!c.archived&&c.editions.length)void readReport(c,c.editions[0].id);if(c&&courseTab==='questions'&&!questionData&&onQuestions)void readQuestions(c)}if(teacherMode){try{const m=await service.editionMetrics(next.user);if(alive()&&seq===loadGeneration){metricRows=m;if(!selected&&!create)render()}}catch{if(alive()&&seq===loadGeneration)metricRows=null}}}catch{if(alive()&&seq===loadGeneration){message('Accesso non disponibile. Verifica account e connessione.','Access unavailable. Check your account and connection.');body.append(h('a',{href:'./account.html',class:'btn'},tr('Account','Account')))}}}
 async function mutate(fn,success=null){if(busy||!snapshot||!alive())return;busy=true;render();let failed=false;try{await fn(snapshot.user);if(alive()&&success)success()}catch{failed=true}finally{busy=false;if(alive()){await reload();if(failed)message('Operazione non riuscita. Controlla autorizzazioni e dati. Per accettare serve un ruolo attivo nel Comitato indicato.','Operation failed. Check permissions and input. Acceptance requires an active role in the named committee.');else if(success===null)message('Modifica registrata.','Change saved.')}}}
 const confirmed=(it,en)=>globalThis.confirm(tr(it,en));
 function invitations(){const rows=snapshot.invitations.filter(i=>i.invited_by!==snapshot.user&&(!teacherMode||i.kind==='collaborator')&&i.status==='pending'&&Date.parse(i.expires_at)>Date.now());if(!rows.length)return null;
 const contents=rows.map(i=>h('div',{class:'list-row'},h('div',{class:'stack compact'},h('strong',{},i.course_label),h('span',{class:'small muted'},[i.organization_label,i.teacher_label,i.edition_label,i.kind==='collaborator'?tr('Collaborazione','Collaboration'):null].filter(Boolean).join(' · ')),h('span',{class:'small muted'},tr('Scadenza: ','Expires: ')+new Date(i.expires_at).toLocaleDateString(language()==='en'?'en-GB':'it-IT'))),actions(action(tr('Accetta','Accept'),()=>mutate(u=>service.accept(u,i.id)),true,'check'),action(tr('Rifiuta','Decline'),()=>mutate(u=>service.revoke(u,i.id)),false,'x'))));
 return teacherMode?teacherSection(tr('Inviti ricevuti','Received invitations'),contents):h('section',{class:'panel stack'},sectionHead(tr('Inviti ricevuti','Received invitations'),'mail'),contents);
 }
 function courseRow(c){const latest=c.versions[0],editable=c.staff&&!c.archived;
 if(teacherMode){
  const published=c.versions.some(v=>v.status==='published'),m=metricRows?.filter(x=>c.editions.some(e=>e.id===x.edition_id));
  const open=()=>{if(busy)return;selected=c.id;courseTab='program';onCourseSelected?.(selected,courseTab);managedRoster=null;report=null;questionData=null;detailTicket++;render()};
  return h('article',{class:'list-row teacher-action-row personal-course-row'},h('span',{class:'symbol','aria-hidden':'true'},icon('book-open')),
   h('div',{class:'teacher-overview-copy personal-course-copy'},h('h3',{},label(c)),
    h('div',{class:'personal-course-tags'},typeTag(c.type_code),h('span',{class:'teacher-status-chip','data-tone':c.archived?'neutral':published?'success':'draft'},c.archived?tr('Archiviato','Archived'):published?tr('Pubblicato','Published'):tr('Bozza','Draft'),published&&c.draft?' · '+tr('Bozza presente','Draft exists'):'')),
    h('p',{class:'small muted'},[c.organization_name,c.owner?tr('Titolare','Owner'):tr('Collaboratore','Collaborator'),latest?latest.unit_count+' '+tr('lezioni','lessons'):null,c.editions.length+' '+tr('edizioni','editions'),m?m.reduce((n,r)=>n+Number(r.enrolled||0),0)+' '+tr('iscrizioni','enrollments'):null].filter(Boolean).join(' · '))),
   h('div',{class:'personal-course-row-action'},action(tr('Gestisci','Manage'),open,true,'arrow-right')));
 }
 const row=h('section',{class:'panel stack catalog-card'},sectionHead(label(c),'book-open'),h('div',{class:'personal-course-tags'},typeTag(c.type_code)),h('p',{class:'small muted'},[c.organization_name,c.teacher_name,c.owner?tr('Titolare','Owner'):c.staff?tr('Collaboratore','Collaborator'):null,c.archived?tr('Archiviato','Archived'):null].filter(Boolean).join(' · ')));
 for(const e of c.editions){const v=c.versions.find(v=>v.course_version===e.course_version);if(!v)continue;row.append(h('div',{class:'list-row'},h('div',{class:'stack compact'},h('strong',{},e.title),h('span',{class:'small muted'},'v'+v.course_version+' · '+v.unit_count+' '+tr('lezioni','lessons'))),action(tr('Apri','Open'),()=>onOpen(v,e.id,snapshot.user),true,'arrow-right')))}
 if(c.staff){row.append(actions(latest?action(tr('Anteprima','Preview'),()=>onOpen(latest,null,snapshot.user),!c.editions.length,'eye'):null,onGoTeacher?action(tr('Area docente','Teacher workspace'),()=>onGoTeacher(c),false,'graduation-cap'):null))}
 return row}
 function createPanel(){const title=h('input',{type:'text',required:true,maxLength:160,placeholder:tr('Nome del corso','Course name')});const org=choice(snapshot.staffOrgs.map(o=>[o.id,o.name]),snapshot.staffOrgs[0]?.id);const type=typePicker();
 const content=[formRow([field(tr('Nome','Name'),title),type.node,snapshot.staffOrgs.length>1||!teacherMode?field(tr('Comitato','Committee'),org):null],tr('Crea bozza','Create draft'),()=>{const name=title.value.trim();if(name&&snapshot.types.some(t=>t.code===type.select.value))mutate(u=>service.createDraft(u,org.value,name,type.select.value),()=>{create=false})}),actions(action(tr('Annulla','Cancel'),()=>{create=false;render()},false,'x'))];return teacherMode?teacherSection(tr('Nuovo corso personale','New personal course'),content):h('section',{class:'panel stack'},sectionHead(tr('Nuovo corso personale','New personal course'),'plus'),content)}
 async function openRoster(c,e){const ticket=++loadGeneration;managedRoster={edition:e.id,title:e.title,loading:true,rows:[]};render();try{const rows=await service.roster(snapshot.user,e.id);if(alive()&&ticket===loadGeneration&&selected===c.id){managedRoster={edition:e.id,title:e.title,rows,loading:false};render()}}catch{if(alive()&&selected===c.id){managedRoster=null;message('Iscritti non disponibili.','Enrollments unavailable.')}}}
 function manage(c){let parts=[teacherMode?null:sectionHead(label(c),'settings'),h('div',{class:'personal-course-tags'},typeTag(c.type_code)),h('p',{class:'small muted'},c.organization_name+' · '+c.teacher_name),actions(action(tr('Indietro','Back'),()=>{selected=null;managedRoster=null;onCourseSelected?.(null);render()},false,'arrow-left'))];
 const published=c.versions.filter(v=>v.status==='published'),latest=c.versions[0];
 const header=parts,settingsParts=[],editionParts=[],collaboratorParts=[];if(teacherMode)parts=settingsParts;
 if(c.owner){const type=typePicker(c.type_code);parts.push(type.node,action(tr('Salva classificazione','Save classification'),()=>{if(snapshot.types.some(t=>t.code===type.select.value))mutate(u=>service.setType(u,c.id,type.select.value))},false,'check'));
 parts.push(action(c.archived?tr('Ripristina','Restore'):tr('Archivia','Archive'),()=>{if(confirmed(c.archived?'Ripristinare il corso?':'Archiviare il corso? Gli studenti già iscritti mantengono lo storico; gli inviti pendenti saranno revocati.',c.archived?'Restore the course?':'Archive the course? Existing learners keep their history; pending invitations will be revoked.'))mutate(u=>service.archive(u,c.id,!c.archived))},false,'archive'));
 if(latest&&!c.archived){const title=h('input',{required:true,maxLength:160,value:label(c)+' — '+tr('copia','copy')});parts.push(h('h3',{},tr('Duplica','Duplicate')),formRow([field(tr('Nome del nuovo corso','New course name'),title)],tr('Crea copia indipendente','Create independent copy'),()=>{const value=title.value.trim();if(value)mutate(u=>service.createDraft(u,c.organization_id,value,c.type_code,latest.id),()=>{selected=null})}))}}
 if(teacherMode)parts=editionParts;
 if(!c.archived&&published.length){const title=h('input',{required:true,maxLength:160}),version=choice(published.map(v=>[v.id,'v'+v.course_version+' · '+loc(v.title)]),published[0].id);parts.push(h('h3',{},tr('Nuova edizione','New edition')),formRow([field(tr('Nome edizione','Edition name'),title),field(tr('Versione','Version'),version)],tr('Crea edizione','Create edition'),()=>{const v=published.find(v=>v.id===version.value);if(v&&title.value.trim())mutate(u=>service.createEdition(u,c,v,title.value))}))}
 if(teacherMode&&c.editions.length){parts.push(h('h3',{},tr('Edizioni disponibili','Available editions')));for(const e of c.editions){const v=c.versions.find(v=>v.course_version===e.course_version);if(v)parts.push(h('div',{class:'list-row'},h('div',{class:'stack compact'},h('strong',{},e.title),h('span',{class:'small muted'},'v'+e.course_version)),actions(action(tr('Apri lezioni','Open lessons'),()=>onOpen(v,e.id,snapshot.user),false,'book-open'),onCalendar&&!c.archived?action(tr('Calendario','Calendar'),()=>onCalendar(c,v,e.id,snapshot.user),false,'calendar-days'):null)))}}
 if(c.owner){if(c.editions.length){parts.push(h('h3',{},tr('Studenti','Students')));for(const e of c.editions)parts.push(h('div',{class:'list-row'},h('strong',{},e.title),action(tr('Iscritti','Enrollments'),()=>openRoster(c,e),false,'users')))}
 if(managedRoster){const r=managedRoster;parts.push(h('h4',{},r.title),r.loading?h('p',{role:'status'},tr('Caricamento…','Loading…')):r.rows.length?r.rows.map(row=>h('div',{class:'list-row'},h('span',{},row.display_name),action(tr('Rimuovi','Remove'),()=>{if(confirmed('Revocare l’accesso a questo studente?','Revoke this learner’s access?'))mutate(u=>service.removeEnrollment(u,r.edition,row.user_id),()=>{managedRoster=null})},false,'x'))):h('p',{class:'small muted'},tr('Nessuno studente iscritto.','No learners enrolled.')))}
 if(!c.archived){const inviteForm=kind=>{const email=h('input',{type:'email',required:true,maxLength:254}),edition=kind==='learner'?choice(c.editions.map(e=>[e.id,e.title]),c.editions[0]?.id):null;return formRow([field(tr('E-mail account','Account email'),email),edition?field(tr('Edizione','Edition'),edition):null],kind==='learner'?tr('Invita studente','Invite learner'):tr('Invita collaboratore','Invite collaborator'),()=>{const value=email.value.trim();if(value)mutate(u=>service.invite(u,c.id,edition?.value||null,value,kind))})};
 parts.push(h('h3',{},tr('Inviti','Invitations')),h('p',{class:'small muted'},tr('Gli inviti compaiono nell’account del destinatario e scadono dopo 7 giorni. Non viene inviata un’e-mail automatica.','Invitations appear in the recipient’s account and expire after 7 days. No automated email is sent.')),c.editions.length?inviteForm('learner'):h('p',{class:'small muted'},tr('Pubblica una versione e crea un’edizione per invitare studenti.','Publish a version and create an edition to invite learners.')),teacherMode?null:inviteForm('collaborator'));if(teacherMode)collaboratorParts.push(h('h3',{},tr('Invita collaboratore','Invite collaborator')),inviteForm('collaborator'))}
 const pending=snapshot.invitations.filter(i=>i.course_uid===c.id&&i.invited_by===snapshot.user&&i.status==='pending'&&Date.parse(i.expires_at)>Date.now());for(const i of pending)(teacherMode&&i.kind==='collaborator'?collaboratorParts:parts).push(h('div',{class:'list-row'},h('div',{class:'stack compact'},h('strong',{},i.recipient_email),h('span',{class:'small muted'},i.edition_label||tr('Collaboratore','Collaborator'))),action(tr('Revoca','Revoke'),()=>mutate(u=>service.revoke(u,i.id)),false,'x')));
 if(teacherMode)parts=collaboratorParts;
 parts.push(h('h3',{},tr('Collaboratori','Collaborators')));const collabs=snapshot.collaborators.filter(a=>a.course_uid===c.id);if(!collabs.length)parts.push(h('p',{class:'small muted'},tr('Nessun collaboratore.','No collaborators.')));for(const a of collabs){const i=snapshot.invitations.find(i=>i.course_uid===c.id&&i.kind==='collaborator'&&i.accepted_by===a.user_id);parts.push(h('div',{class:'list-row'},h('span',{},i?.recipient_email||a.user_id),action(tr('Rimuovi','Remove'),()=>{if(confirmed('Revocare l’accesso del collaboratore?','Revoke collaborator access?'))mutate(u=>service.removeCollaborator(u,c.id,a.user_id))},false,'x')))}}
 return teacherMode?teacherDetails(c,header,settingsParts,editionParts,collaboratorParts):h('section',{class:'panel stack'},parts)}

 const sections=[['program','Programma','Programme','list-tree'],['editions','Edizioni','Editions','users'],['questions','Banca domande','Question bank','list-checks'],['homework','Compiti','Homework','clipboard-check'],['results','Risultati','Results','chart-no-axes-column'],['versions','Versioni e revisioni','Versions and reviews','history'],['settings','Impostazioni','Settings','settings']];
 async function readReport(c,edition){const ticket=++detailTicket;report={edition,loading:true};render();try{const rows=await service.editionResults(snapshot.user,edition);if(alive()&&ticket===detailTicket&&selected===c.id){report={edition,rows};render()}}catch{if(alive()&&ticket===detailTicket&&selected===c.id){report={edition,error:true};render()}}}
 async function readQuestions(c){const ticket=++detailTicket;questionData={loading:true};render();try{const rows=await onQuestions(c,snapshot.user);if(alive()&&ticket===detailTicket&&selected===c.id){questionData={rows};render()}}catch{if(alive()&&ticket===detailTicket&&selected===c.id){questionData={error:true};render()}}}
 function teacherDetails(c,header,settings,editions,collaborators){
  const latest=c.versions[0],published=c.versions.filter(v=>v.status==='published');
  const selectTab=key=>{if(busy)return;courseTab=key;onCourseSelected?.(c.id,key);detailTicket++;managedRoster=null;questionData=null;report=null;render();if(key==='questions'&&onQuestions)void readQuestions(c);if(key==='results'&&c.editions.length&&!c.archived)void readReport(c,c.editions[0].id)};
  const tabs=createCategoryStepper({h,icon,label:tr('Gestione del corso','Course management'),className:'teacher-course-stepper',dataAttribute:'data-course-section',items:sections.filter(x=>x[0]!=='homework'||onHomework).map(([id,it,en,glyph])=>({id,label:tr(it,en),icon:glyph})),selected:courseTab,disabled:busy,onSelect:key=>{if(key!==courseTab)selectTab(key)}});
  const title=sections.find(x=>x[0]===courseTab),body=[];
  if(courseTab==='program'){
    body.push(h('p',{class:'muted'},tr('Progetta moduli e lezioni nel Teaching Studio. Le modifiche rimangono in bozza fino alla pubblicazione.','Design modules and lessons in Teaching Studio. Changes remain drafts until publication.')));
    if(latest?.modules?.length)body.push(h('div',{class:'teacher-list'},latest.modules.map(m=>h('div',{class:'list-row'},h('span',{},icon('book-open'),' ',loc(m.title))))));
    body.push(actions(!c.archived&&onEdit?action(c.draft?tr('Continua la bozza','Continue draft'):tr('Modifica programma','Edit programme'),()=>onEdit(c,snapshot.user),true,'pencil'):null,latest?action(tr('Apri lezioni','Open lessons'),()=>onOpen(latest,null,snapshot.user),false,'book-open'):null));
    if(latest)body.push(h('p',{class:'small muted'},tr('Classroom è disponibile aprendo una lezione del corso.','Classroom is available from a course lesson.')));
  }else if(courseTab==='editions'){
    body.push(editions.length?editions:h('p',{class:'muted'},tr('Pubblica una versione per creare edizioni e invitare corsisti.','Publish a version to create editions and invite learners.')));
  }else if(courseTab==='questions'){
    body.push(h('p',{class:'small muted'},tr('Domande del programma selezionato. La banca condivisa è un sistema separato.','Questions in this course programme. The shared bank is separate.')));
    if(questionData?.loading)body.push(h('p',{role:'status'},tr('Caricamento…','Loading…')));
    else if(questionData?.error)body.push(h('p',{role:'alert'},tr('Domande non disponibili.','Questions unavailable.')),action(tr('Riprova','Retry'),()=>readQuestions(c),false,'refresh-cw'));
    else if(questionData?.rows){const q=questionData.rows;body.push(h('p',{class:'small muted'},q.length+' '+tr('domande','questions')));const list=h('div',{class:'teacher-list'}),input=h('input',{type:'search',placeholder:tr('Cerca domanda…','Search questions…'),'aria-label':tr('Cerca domanda','Search questions')});const redraw=()=>{const needle=input.value.trim().toLocaleLowerCase();const found=q.filter(x=>String(loc(x.prompt)||loc(x.title)||x.id||'').toLocaleLowerCase().includes(needle));list.replaceChildren(...found.slice(0,100).map(x=>h('div',{class:'list-row'},h('strong',{},loc(x.prompt)||loc(x.title)||x.id))));if(!found.length)list.append(h('p',{class:'muted'},tr('Nessuna domanda.','No questions.')));if(found.length>100)list.append(h('p',{class:'small muted'},tr('Mostrate le prime 100. Affina la ricerca.','First 100 shown. Refine the search.')))};input.addEventListener('input',redraw);redraw();body.push(input,list)}
    body.push(!c.archived&&onEdit?action(tr('Modifica nel Teaching Studio','Edit in Teaching Studio'),()=>onEdit(c,snapshot.user),true,'pencil'):null);
  }else if(courseTab==='homework'){
    body.push(h('p',{class:'muted'},tr('Crea e assegna compiti nel contesto della versione e dell’edizione.','Create and assign homework within the selected version and edition.')),c.editions.length?c.editions.map(e=>{const v=published.find(v=>v.course_version===e.course_version);return v?h('div',{class:'list-row'},h('strong',{},e.title),action(tr('Apri Compiti','Open Homework'),()=>onHomework(c,v,e.id,snapshot.user),true,'arrow-right')):null}):h('p',{class:'small muted'},tr('Nessuna edizione pubblicata.','No published edition.')));
  }else if(courseTab==='results'){
    body.push(h('p',{class:'small muted'},tr('Avanzamento dichiarato dal corsista e stato dei compiti. Non costituisce una certificazione ufficiale. Appunti e risposte private restano riservati.','Learner-reported progress and homework status. Not an official certification. Private notes and answers remain confidential.')));
    if(c.archived||!c.editions.length)body.push(h('p',{class:'muted'},tr('Nessuna edizione attiva consultabile.','No active edition available.')));
    else {const ed=choice(c.editions.map(e=>[e.id,e.title]),report?.edition||c.editions[0].id);ed.addEventListener('change',()=>readReport(c,ed.value));body.push(field(tr('Edizione','Edition'),ed));
     if(report?.loading)body.push(h('p',{role:'status'},tr('Caricamento risultati…','Loading results…')));
     else if(report?.error)body.push(h('p',{role:'alert'},tr('Risultati non disponibili.','Results unavailable.')),action(tr('Riprova','Retry'),()=>readReport(c,ed.value),false,'refresh-cw'));
     else if(Array.isArray(report?.rows))body.push(report.rows.length?report.rows.map(r=>h('article',{class:'list-row teacher-action-row'},h('span',{class:'symbol'},icon('user-round')),h('div',{class:'stack compact teacher-overview-copy'},h('h3',{},r.display_name),h('p',{class:'small muted'},r.completed+' / '+r.total+' '+tr('lezioni completate','lessons completed')+' · '+r.homework_graded+' / '+r.homework_assigned+' '+tr('compiti valutati','homework graded')+' · '+r.homework_waiting+' '+tr('da correggere','to grade'))))):h('p',{class:'muted'},tr('Nessun corsista iscritto.','No enrolled learners.')));}
  }else if(courseTab==='versions'){
    body.push(c.versions.length?c.versions.map(v=>h('div',{class:'list-row'},h('strong',{},'v'+v.course_version),h('span',{class:'small muted'},v.status==='published'?tr('Pubblicato','Published'):tr('Bozza','Draft')))):h('p',{class:'muted'},tr('Nessuna versione pubblicata.','No published versions.')),onVersions?action(tr('Apri storico e revisioni','Open history and reviews'),()=>onVersions(c,snapshot.user),true,'history'):null);
  }else if(courseTab==='settings'){body.push(settings,collaborators)}
  return h('section',{class:'stack teacher-course-detail'},header,tabs,teacherSection(tr(title[1],title[2]),body,label(c)));
 }
 function render(){if(!alive()||!snapshot)return;body.replaceChildren(notice);notice.textContent=busy?tr('Salvataggio…','Saving…'):'';
 const c=snapshot.courses.find(c=>c.id===selected&&c.staff);
 if(c){body.append(manage(c));refreshIcons(view);return}selected=null;
 const incoming=invitations();if(incoming)body.append(incoming);
 if(snapshot.staffOrgs.length&&!teacherMode)body.append(actions(onGoTeacher?action(tr('Area docente','Teacher workspace'),()=>onGoTeacher(null),true,'graduation-cap'):null));
 if(create&&!teacherMode)body.append(createPanel());
 const rows=snapshot.courses.filter(c=>!c.staff||!c.archived||showArchived);
 if(teacherMode){
  const input=h('input',{type:'search',class:'search-input',value:search,placeholder:tr('Cerca un corso…','Search a course…'),'aria-label':tr('Cerca un corso','Search a course')});
  const list=h('div',{class:'personal-course-list'});
  const draw=()=>{const needle=search.trim().toLocaleLowerCase();
   const results=snapshot.courses.filter(c=>c.staff).filter(c=>!needle||(label(c)+' '+c.organization_name+' '+typeName(c.type_code)).toLocaleLowerCase().includes(needle)).sort((a,b)=>Number(a.archived)-Number(b.archived)||label(a).localeCompare(label(b),language()==='en'?'en':'it'));
   list.replaceChildren(...results.map(courseRow));if(!results.length)list.append(h('p',{class:'muted personal-course-empty'},tr('Nessun corso trovato.','No courses found.')));refreshIcons(list)};
  input.addEventListener('input',()=>{search=input.value;draw()});
  const newCourse=btn(tr('Nuovo corso','New course'),()=>{create=!create;render();if(create)body.querySelector('.personal-course-create input')?.focus()},true,'plus',{class:'btn primary teacher-command',disabled:busy||!snapshot.staffOrgs.length,'aria-expanded':String(create)});
  const toolbar=h('div',{class:'personal-course-toolbar'},h('div',{class:'search-box'},h('span',{class:'search-icon','aria-hidden':'true'},icon('search')),input),newCourse);
  body.append(teacherSection(tr('Corsi personali','Personal courses'),[toolbar,create?h('div',{class:'personal-course-create'},createPanel()):null,list]));draw();refreshIcons(view);return
 }
 if(!rows.length)body.append(h('p',{class:'muted'},tr('Non hai ancora corsi assegnati. Gli inviti del docente compariranno qui.','No assigned courses yet. Teacher invitations will appear here.')));
 else for(const row of rows)body.append(courseRow(row));
 refreshIcons(view)}
 void reload();return view
}

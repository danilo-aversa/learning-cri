import {createApplicationUI} from './application-ui.js?v=0.7.8';
import {createCourseQuestionsPanel} from './course-questions-ui.js?v=0.7.15';
import {createCourseTypePicker} from './course-type-picker.js?v=consolidation7';
import {createCategoryStepper} from './category-stepper.js?v=1';
import {renderProgrammeSummary} from './course-programme-ui.js?v=0.7.11';

/** Personal roster: invitations are not course access; the server decides every mutation. */
export function createPersonalCourseView({h,btn,stack,actions,heading,sectionHead,readerHeader,readerDocument,icon,language,loc,service,onOpen,onEdit,onRefresh,canNavigate,refreshIcons,current,teacherMode=false,onVersions,onQuestions,onSaveQuestions,onQuestionImportCatalog,onCopyQuestion,onQuestionTags,onProgramme,onProgrammeEditor,onProgrammeMode,initialProgrammeEdit=false,onHomework,onCalendar,initialCourseId=null,initialTitle=null,initialTab=null,initialEdition=null,onCourseSelected,onGoTeacher,onCatalogueBack}){
 const tr=(it,en)=>language()==='en'?en:it;
 const pageHead=heading(teacherMode?(initialTitle||tr('Gestione corso','Course management')):tr('I miei corsi','My courses'),teacherMode?'courses':'home');const view=stack(pageHead);
 const ui=createApplicationUI({h,icon,buttonFactory:btn});
 const notice=ui.notice(tr('Caricamento…','Loading…'),false,'page');
 const teacherSection=(title,content,subtitle=null)=>ui.teacherSection(readerHeader,readerDocument,title,content,subtitle);
 const body=stack(notice);view.append(body);view.classList.add(teacherMode?'personal-course-managed':'personal-catalogue');
 let snapshot=null,busy=false,selected=initialCourseId,showArchived=false,create=false,loadGeneration=0,managedRoster=null,courseTab=initialTab||'program',search='',report=null,questionData=null,programmeData=null,creatingEdition=false,metricRows=null,detailTicket=0,createdCourse=null,selectedEdition=initialEdition,newCourseForm={title:'',type:'',organization:''};
 // One heading throughout loading, programme refresh and edition changes.
 const headingTitle=pageHead.querySelector('h1');
 let headingBack=null,headingBackText=null;
 const questionViewState=new Map();
 let programmeSession=null,programmeClosing=false,programmeCommand=null,programmeReadActions=null,programmeEdition=null,programmeOpenModules=[],requestedProgrammeEdit=initialProgrammeEdit;
 if(teacherMode){
  headingBackText=h('span',{},tr('I miei corsi','My courses'));
  headingBack=ui.command(headingBackText,()=>{if(busy||!leaveProgramme())return;if(selectedEdition){selectedEdition=null;onCourseSelected?.(selected,'editions',null);managedRoster=null;report=null;render()}else{selected=null;onCourseSelected?.(null);onCatalogueBack?.()}},false,'arrow-left',{class:'btn teacher-command back-link'});
  pageHead.querySelector('.back-link').replaceWith(headingBack);
 }
 function updateHeading(c=null){
  if(!teacherMode)return;
  const ed=courseTab==='editions'&&c?.editions.find(e=>e.id===selectedEdition);
  const title=ed?ed.title:c?label(c):tr('Gestione corso','Course management');
  const back=ed?tr('Torna alle edizioni','Back to editions'):tr('I miei corsi','My courses');
  if(headingTitle.textContent!==title)headingTitle.textContent=title;
  if(headingBackText.textContent!==back)headingBackText.textContent=back;
  headingBack.title=back;headingBack.setAttribute('aria-label',back);headingBack.disabled=busy;
 }
 const alive=()=>current(view);
 const message=(it,en)=>{delete notice.dataset.loadScope;notice.textContent=tr(it,en);if(!notice.isConnected)body.prepend(notice)};
 const label=c=>loc(c.draft?.title||c.versions[0]?.title)||c.course_id;
 const {field,choice,catalogueRow,catalogueSection,searchControl}=ui;
 const action=(title,fn,primary=false,ico=null)=>ui.command(title,fn,primary,ico,{disabled:busy,...(ico==='arrow-left'?{class:'btn teacher-command back-link'}:{})});
 const typeName=code=>{const type=snapshot.types.find(t=>t.code===code);return code==='other'?tr('Corso non ufficiale','Unofficial course'):type?.label||code||tr('Non classificato','Unclassified')};
 const typeTag=code=>ui.tag(typeName(code).split(' — ')[0],{'data-unofficial':String(code==='other'),title:typeName(code)});
 function typePicker(value='',extra={}){return createCourseTypePicker({h,icon,tr,types:snapshot.types,value,...extra})}
 function classificationControl(c,compact=false){
  if(!c.owner)return typeTag(c.type_code);
  const save=action(tr('Salva classificazione','Save classification'),()=>{if(type.value&&type.value!==c.type_code)mutate(u=>service.setType(u,c.id,type.value))},false,'check');
  save.hidden=true;
  const type=typePicker(c.type_code,{compact,disabled:busy,onChange:code=>{save.hidden=code===c.type_code}});
  return h('div',{class:'cri-type-editor'+(compact?' cri-type-editor-compact':'')},type.node,save);
 }
 function formRow(fields,submit,handler){return h('form',{class:'stack compact',onSubmit:e=>{e.preventDefault();if(!busy&&alive())handler()}},fields,ui.endActions(ui.submitCommand(submit,null,{disabled:busy})))}
 async function reload(){
  const seq=++loadGeneration;detailTicket++;managedRoster=null;report=null;questionData=null;programmeData=null;
  try{
   const next=await service.list();if(!alive()||seq!==loadGeneration)return false;
   if(snapshot&&snapshot.user!==next.user){snapshot=null;newCourseForm={title:'',type:'',organization:''};body.replaceChildren();onRefresh();return false}
   snapshot=next;
   if(createdCourse){const created=next.courses.find(x=>x.course_id===createdCourse&&x.staff);createdCourse=null;if(created){if(onGoTeacher&&!teacherMode){onGoTeacher(created);return true}if(onEdit){selected=created.id;courseTab='program';onCourseSelected?.(selected,courseTab);onEdit(created,next.user);return true}}}
   render();
   if(teacherMode&&selected){const c=next.courses.find(x=>x.id===selected&&x.staff);if(c&&courseTab==='results'&&!c.archived&&c.editions.length)void readReport(c,c.editions[0].id);if(c&&courseTab==='questions'&&onQuestions)void readQuestions(c);if(c&&courseTab==='program'&&onProgramme)void readProgramme(c)}
   return true;
  }catch(error){
   if(alive()&&seq===loadGeneration){
    // A failed access refresh must not leave the previous account's roster or controls visible.
    snapshot=null;managedRoster=null;report=null;questionData=null;programmeData=null;newCourseForm={title:'',type:'',organization:''};create=false;
    updateHeading();
    body.replaceChildren(notice);notice.setAttribute('role','alert');if(error?.message==='login-required')message('Accedi per consultare i tuoi corsi.','Sign in to see your courses.');else message('Accesso non disponibile. Verifica account e connessione.','Access unavailable. Check your account and connection.');
    body.append(actions(action(tr('Riprova','Retry'),()=>{notice.setAttribute('role','status');notice.dataset.loadScope='page';notice.textContent=tr('Caricamento…','Loading…');body.replaceChildren(notice);void reload()},true,'refresh-cw'),error?.message==='login-required'?h('a',{href:'./account.html',class:'btn primary','data-portal-login':'true'},icon('user-round'),tr('Accedi','Sign in')):h('a',{href:'./account.html',class:'btn'},tr('Account','Account'))));refreshIcons(view);
   }
   return false;
  }
 }
 async function mutate(fn,success=null){
  if(busy||!snapshot||!alive())return;
  busy=true;render();let failed=false;
  try{const receipt=await fn(snapshot.user);if(alive()&&success)success(receipt)}catch{failed=true}
  finally{busy=false;if(alive()&&await reload()&&alive()){if(failed)message('Operazione non riuscita. Controlla autorizzazioni e dati.','Operation failed. Check permissions and input.');else if(success===null)message('Modifica registrata.','Change saved.')}}
 }
 const confirmed=(it,en)=>globalThis.confirm(tr(it,en));

 function studyRow({course:c,edition:e,version:v,completed}){
  const count=v.unit_count,known=completed!==null&&Number.isInteger(count)&&count>0;
  const meta=[Number.isInteger(count)?count+' '+(count===1?tr('lezione','lesson'):tr('lezioni','lessons')):null,c.teacher_name,c.organization_name].filter(Boolean).join(' · ');
  const progress=known?h('div',{class:'personal-catalogue-progress'},ui.progress(completed,count,tr('Avanzamento del corso','Course progress')),h('span',{class:'small muted'},tr(completed+' di '+count+' lezioni completate',completed+' of '+count+' lessons completed'))):null;
  const title=e.title||loc(v.title)||label(c);
  const command=action(known&&completed>0&&completed<count?tr('Continua','Continue'):tr('Apri corso','Open course'),()=>onOpen(v,e.id,snapshot.user),true,known&&completed>0&&completed<count?'arrow-right':'book-open');
  return catalogueRow('book-open',title,meta,command,progress);
 }
 function managedRow(c){
  const meta=c.archived?tr('Archiviato','Archived'):null;
  return catalogueRow('graduation-cap',onGoTeacher?h('button',{type:'button',class:'personal-catalogue-open',title:label(c),disabled:busy,onClick:()=>onGoTeacher(c)},label(c)):label(c),meta,null);
 }
 function createPanel(){const title=h('input',{type:'text',required:true,maxLength:160,value:newCourseForm.title,placeholder:tr('Nome del corso','Course name'),onInput:e=>newCourseForm.title=e.target.value});const org=choice(snapshot.staffOrgs.map(o=>[o.id,o.name]),snapshot.staffOrgs.some(o=>o.id===newCourseForm.organization)?newCourseForm.organization:snapshot.staffOrgs[0]?.id);org.addEventListener('change',()=>newCourseForm.organization=org.value);const type=typePicker(newCourseForm.type,{disabled:busy,onChange:code=>newCourseForm.type=code});
 const content=[formRow([field(tr('Nome','Name'),title),type.node,snapshot.staffOrgs.length>1?field(tr('Comitato','Committee'),org):null],tr('Crea corso','Create course'),()=>{const name=title.value.trim();if(name&&!type.value){type.focus();return}if(name&&snapshot.types.some(t=>t.code===type.value))mutate(u=>service.createDraft(u,org.value,name,type.value,null,language()),receipt=>{create=false;newCourseForm={title:'',type:'',organization:''};createdCourse=receipt?.course_id})}),actions(action(tr('Annulla','Cancel'),()=>{create=false;newCourseForm={title:'',type:'',organization:''};render()},false,'x'))];return teacherMode?teacherSection(tr('Nuovo corso personale','New personal course'),content):h('section',{class:'panel stack'},sectionHead(tr('Nuovo corso personale','New personal course'),'plus'),content)}
 async function openRoster(c,e){const origin=snapshot,request={edition:e.id,title:e.title,loading:true,rows:[]};managedRoster=request;const current=()=>alive()&&snapshot===origin&&managedRoster===request&&selected===c.id;render();try{const rows=await service.roster(origin.user,e.id);if(current()){managedRoster={edition:e.id,title:e.title,rows,loading:false};render()}}catch{if(current()){managedRoster=null;render();message('Iscritti non disponibili.','Enrollments unavailable.')}}}
 function editionForm(c,published,fromProgramme=false){
  const title=h('input',{required:true,maxLength:160,'aria-label':tr('Nome edizione','Edition name')}),version=choice(published.map(v=>[v.id,'v'+v.course_version+' · '+loc(v.title)]),published[0].id);
  const submit=()=>{const v=published.find(v=>v.id===version.value);if(v&&title.value.trim())mutate(u=>service.createEdition(u,c,v,title.value),fromProgramme?id=>{creatingEdition=false;courseTab='editions';selectedEdition=id;onCourseSelected?.(c.id,'editions',id)}:null)};
  return h('section',{class:'stack compact personal-edition-create'},h('h3',{},tr('Nuova edizione','New edition')),formRow([field(tr('Nome edizione','Edition name'),title),field(tr('Versione','Version'),version)],tr('Crea edizione','Create edition'),submit),fromProgramme?action(tr('Annulla','Cancel'),()=>{creatingEdition=false;render()},false,'x'):null);
 }
 function manage(c){const back=()=>{selected=null;selectedEdition=null;managedRoster=null;onCourseSelected?.(null);if(onCatalogueBack)onCatalogueBack();else render()};let parts=[];if(!teacherMode){const learnerHeading=sectionHead(label(c),'settings');learnerHeading.classList.add('personal-course-learner-heading');learnerHeading.prepend(action(tr('Indietro','Back'),back,false,'arrow-left'));parts=[learnerHeading,h('p',{class:'small muted'},c.organization_name+' · '+c.teacher_name)]}
 const published=c.versions.filter(v=>v.status==='published'),latest=c.versions[0];
 const settingsParts=[],editionParts=[],collaboratorParts=[];if(teacherMode){parts=settingsParts;parts.push(h('p',{class:'small muted'},c.organization_name+' · '+c.teacher_name));}
 if(c.owner){parts.push(classificationControl(c));
 parts.push(action(c.archived?tr('Ripristina','Restore'):tr('Archivia','Archive'),()=>{if(confirmed(c.archived?'Ripristinare il corso?':'Archiviare il corso? Gli studenti già iscritti mantengono lo storico; gli inviti pendenti saranno revocati.',c.archived?'Restore the course?':'Archive the course? Existing learners keep their history; pending invitations will be revoked.'))mutate(u=>service.archive(u,c.id,!c.archived))},false,'archive'));
 if(latest&&!c.archived){const title=h('input',{required:true,maxLength:160,value:label(c)+' — '+tr('copia','copy')});parts.push(h('h3',{},tr('Duplica','Duplicate')),formRow([field(tr('Nome del nuovo corso','New course name'),title)],tr('Crea copia indipendente','Create independent copy'),()=>{const value=title.value.trim();if(value)mutate(u=>service.createDraft(u,c.organization_id,value,c.type_code,latest.id),()=>{selected=null})}))}}
 if(teacherMode)parts=editionParts;
 if(selectedEdition&&!c.editions.some(e=>e.id===selectedEdition))selectedEdition=null;
 const editionScope=teacherMode&&selectedEdition?c.editions.filter(e=>e.id===selectedEdition):c.editions;
 if(!c.archived&&published.length&&(!teacherMode||!selectedEdition))parts.push(editionForm(c,published));
 if(teacherMode&&editionScope.length){parts.push(h('h3',{},selectedEdition?tr('Gestione edizione','Manage edition'):tr('Edizioni disponibili','Available editions')));for(const e of editionScope){const v=c.versions.find(v=>v.course_version===e.course_version);if(v)parts.push(h('div',{class:'list-row'},h('div',{class:'stack compact'},h('strong',{},e.title),h('span',{class:'small muted'},'v'+e.course_version)),selectedEdition?actions(action(tr('Apri lezioni','Open lessons'),()=>onOpen(v,e.id,snapshot.user),true,'book-open'),onCalendar&&!c.archived?action(tr('Calendario','Calendar'),()=>onCalendar(c,v,e.id,snapshot.user),false,'calendar-days'):null,onHomework&&!c.archived?action(tr('Compiti','Homework'),()=>onHomework(c,v,e.id,snapshot.user),false,'clipboard-check'):null,!c.archived?action(tr('Risultati','Results'),()=>readReport(c,e.id),false,'chart-no-axes-column'):null):action(tr('Gestisci edizione','Manage edition'),()=>{selectedEdition=e.id;onCourseSelected?.(c.id,'editions',selectedEdition);managedRoster=null;report=null;render()},true,'arrow-right')))}}
 if(c.owner){if(editionScope.length&&(!teacherMode||selectedEdition)){parts.push(h('h3',{},tr('Studenti','Students')));for(const e of editionScope)parts.push(h('div',{class:'list-row'},h('strong',{},e.title),action(tr('Iscritti','Enrollments'),()=>openRoster(c,e),false,'users')))}
 if(managedRoster){const r=managedRoster;parts.push(h('h4',{},r.title),r.loading?h('p',{role:'status','data-load-scope':'inline'},tr('Caricamento…','Loading…')):r.rows.length?r.rows.map(row=>h('div',{class:'list-row'},h('span',{},row.display_name),action(tr('Rimuovi','Remove'),()=>{if(confirmed('Revocare l’accesso a questo studente?','Revoke this learner’s access?'))mutate(u=>service.removeEnrollment(u,r.edition,row.user_id),()=>{managedRoster=null})},false,'x'))):h('p',{class:'small muted'},tr('Nessuno studente iscritto.','No learners enrolled.')))}
 if(!c.archived){const inviteForm=kind=>{const email=h('input',{type:'email',required:true,maxLength:254}),edition=kind==='learner'?choice(editionScope.map(e=>[e.id,e.title]),editionScope[0]?.id):null;return formRow([field(tr('E-mail account','Account email'),email),edition?field(tr('Edizione','Edition'),edition):null],kind==='learner'?tr('Invita studente','Invite learner'):tr('Invita collaboratore','Invite collaborator'),()=>{const value=email.value.trim();if(value)mutate(u=>service.invite(u,c.id,edition?.value||null,value,kind))})};
 if(!teacherMode||selectedEdition)parts.push(h('h3',{},tr('Inviti','Invitations')),h('p',{class:'small muted'},tr('Gli inviti compaiono nell’account del destinatario e scadono dopo 7 giorni. Non viene inviata un’e-mail automatica.','Invitations appear in the recipient’s account and expire after 7 days. No automated email is sent.')),c.editions.length?inviteForm('learner'):h('p',{class:'small muted'},tr('Pubblica una versione e crea un’edizione per invitare studenti.','Publish a version and create an edition to invite learners.')),teacherMode?null:inviteForm('collaborator'));if(teacherMode)collaboratorParts.push(h('h3',{},tr('Invita collaboratore','Invite collaborator')),inviteForm('collaborator'))}
 const pending=snapshot.invitations.filter(i=>i.course_uid===c.id&&i.invited_by===snapshot.user&&i.status==='pending'&&Date.parse(i.expires_at)>Date.now()&&(!teacherMode||i.kind==='collaborator'||i.edition_id===selectedEdition));for(const i of pending)(teacherMode&&i.kind==='collaborator'?collaboratorParts:parts).push(h('div',{class:'list-row'},h('div',{class:'stack compact'},h('strong',{},i.recipient_email),h('span',{class:'small muted'},i.edition_label||tr('Collaboratore','Collaborator'))),action(tr('Revoca','Revoke'),()=>mutate(u=>service.revoke(u,i.id)),false,'x')));
 if(teacherMode)parts=collaboratorParts;
 parts.push(h('h3',{},tr('Collaboratori','Collaborators')));const collabs=snapshot.collaborators.filter(a=>a.course_uid===c.id);if(!collabs.length)parts.push(h('p',{class:'small muted'},tr('Nessun collaboratore.','No collaborators.')));for(const a of collabs){const i=snapshot.invitations.find(i=>i.course_uid===c.id&&i.kind==='collaborator'&&i.accepted_by===a.user_id);parts.push(h('div',{class:'list-row'},h('span',{},i?.recipient_email||a.user_id),action(tr('Rimuovi','Remove'),()=>{if(confirmed('Revocare l’accesso del collaboratore?','Revoke collaborator access?'))mutate(u=>service.removeCollaborator(u,c.id,a.user_id))},false,'x')))}}
 return teacherMode?teacherDetails(c,settingsParts,editionParts,collaboratorParts):h('section',{class:'panel stack'},parts)}

 const sections=[['program','Programma','Programme','list-tree'],['questions','Domande','Questions','list-checks'],['editions','Edizioni','Editions','users'],['settings','Impostazioni','Settings','settings'],['homework','Compiti','Homework','clipboard-check'],['results','Risultati','Results','chart-no-axes-column'],['versions','Versioni','Versions','history']];
 async function readReport(c,edition){const ticket=++detailTicket,origin=snapshot,request={edition,loading:true};report=request;const current=()=>alive()&&ticket===detailTicket&&snapshot===origin&&report===request&&selected===c.id;render();try{const rows=await service.editionResults(origin.user,edition);if(current()){report={edition,rows};render()}}catch{if(current()){report={edition,error:true};render()}}}
 // The async read owns only the summary, never the surrounding edition form.
 function programmeContent(c){if(programmeSession)return [programmeSession.node];const content=[];
    if(programmeData?.loading)content.push(h('p',{role:'status','data-load-scope':'inline'},tr('Caricamento programma…','Loading programme…')));
    else if(programmeData?.error)content.push(h('p',{role:'alert'},tr('Programma non disponibile.','Programme unavailable.')),action(tr('Riprova','Retry'),()=>readProgramme(c),false,'refresh-cw'));
    else if(programmeData?.course)content.push(renderProgrammeSummary({h,icon,tr,language:language(),course:programmeData.course,openModules:programmeOpenModules,classification:c.type_code==='other'?tr('Corso non ufficiale','Unofficial course'):c.type_code?.toUpperCase()||tr('Non classificato','Unclassified')}));
    else if(programmeData&&Object.hasOwn(programmeData,'course'))content.push(h('p',{class:'muted'},tr('Nessun programma disponibile.','No programme available.')));
  return content;
 }
 function syncProgrammeMode(){
  if(programmeCommand){
   const editing=!!programmeSession,label=editing?tr('Salva','Save'):tr('Modifica','Edit'),glyph=editing?'save':'notebook-pen';
   // Update the same button and label. Never detach its compact slot on a mode change.
   if(programmeCommand.dataset.programmeMode!==(editing?'edit':'read')){
    programmeCommand.dataset.programmeMode=editing?'edit':'read';
    const text=programmeCommand.querySelector('.command-expand-label');
    if(text)text.textContent=label;
    else for(const child of programmeCommand.childNodes)if(child.nodeType===3){child.textContent=label;break}
    const previous=programmeCommand.querySelector('.icon,svg,i[data-lucide]');
    if(previous)previous.replaceWith(icon(glyph));else programmeCommand.prepend(icon(glyph));
    programmeCommand.setAttribute('aria-label',label);programmeCommand.title=label;
    refreshIcons(programmeCommand);
   }
   const unavailable=busy||programmeClosing||creatingEdition||!programmeSession&&!programmeData?.course;
   // aria-disabled blocks repeated activation through the handler without collapsing a hovered pill during an async save.
   programmeCommand.setAttribute('aria-disabled',String(unavailable));
   programmeCommand.setAttribute('aria-busy',String(programmeClosing));
  }
  if(programmeReadActions)programmeReadActions.hidden=!!programmeSession;
  if(programmeEdition)programmeEdition.hidden=!!programmeSession;
 }
 function paintProgramme(c){const region=view.querySelector('.personal-programme-content');if(!region){render();return}region.replaceChildren(...programmeContent(c));refreshIcons(region);syncProgrammeMode()}
 function endProgramme(c){
  if(!programmeSession)return;
  programmeOpenModules=programmeSession.openModules();
  programmeSession.dispose();programmeSession=null;
  onProgrammeMode?.(c?.id||selected,false,c?label(c):null);
  syncProgrammeMode();
 }
 function leaveProgramme(){
  if(programmeClosing)return false;
  if(!programmeSession)return true;
  if(!programmeSession.canLeave())return false;
  endProgramme(snapshot?.courses.find(c=>c.id===selected));return true;
 }
 async function switchProgramme(c,enabled){
  if(!alive()||busy||programmeClosing||selected!==c.id||courseTab!=='program'){syncProgrammeMode();return}
  if(enabled){
   if(programmeSession||!programmeData?.course||!onProgrammeEditor||c.archived||creatingEdition){syncProgrammeMode();return}
   programmeOpenModules=Array.from(view.querySelectorAll('.programme-module-disclosure[open]')).map(el=>el.dataset.programmeModule);
   detailTicket++;
   const live=()=>alive()&&selected===c.id&&courseTab==='program'&&!!programmeSession;
   try{
    programmeSession=onProgrammeEditor(c,snapshot.user,{openModules:programmeOpenModules,
      onSaved:row=>{if(!live())return;c.draft={id:row.id,course_id:row.course_id,organization_id:row.organization_id,title:row.payload.title};programmeData={course:row.payload};updateHeading(c);onProgrammeMode?.(c.id,true,label(c))},
      onClassification:code=>{if(live())c.type_code=code},
      onPublished:()=>{if(!live())return;endProgramme(c);void reload().then(ok=>{if(ok&&alive())message('Versione pubblicata. Le edizioni esistenti conservano la propria versione.','Version published. Existing editions keep their version.')})}
    });
    onProgrammeMode?.(c.id,true,label(c));paintProgramme(c);
   }catch{programmeSession=null;syncProgrammeMode();message('Impossibile aprire la bozza. Verifica i permessi.','Cannot open the draft. Check permissions.')}
  }else if(programmeSession){
   const session=programmeSession;programmeClosing=true;syncProgrammeMode();
   try{
    const ok=await session.finish();
    if(!alive()||programmeSession!==session)return;
    if(ok){endProgramme(c);paintProgramme(c)}
   }catch{if(alive())message('Salvataggio non riuscito. Le modifiche restano nell’editor.','Save failed. Changes remain in the editor.')}
   finally{programmeClosing=false;if(alive())syncProgrammeMode()}
  }else syncProgrammeMode();
 }
 function programmeModeCommand(c){
  const editing=!!programmeSession,label=editing?tr('Salva','Save'):tr('Modifica','Edit');
  programmeCommand=ui.headerCommand(label,()=>{
   if(programmeCommand.getAttribute('aria-disabled')==='true')return;
   void switchProgramme(c,!programmeSession);
  },editing?'save':'notebook-pen',{'data-programme-mode':editing?'edit':'read','data-expand-stable':'true','aria-disabled':String(busy||programmeClosing||creatingEdition||!programmeSession&&!programmeData?.course)});
  return programmeCommand;
 }
 async function readProgramme(c){const ticket=++detailTicket,origin=snapshot,request={loading:true};programmeData=request;const current=()=>alive()&&ticket===detailTicket&&snapshot===origin&&programmeData===request&&selected===c.id&&courseTab==='program';paintProgramme(c);try{const course=await onProgramme(c,origin.user);if(current()){programmeData={course};paintProgramme(c);if(requestedProgrammeEdit&&course&&!c.archived){requestedProgrammeEdit=false;void switchProgramme(c,true)}}}catch{if(current()){programmeData={error:true};paintProgramme(c)}}}
 async function readQuestions(c){const ticket=++detailTicket,origin=snapshot,request={loading:true};questionData=request;const current=()=>alive()&&ticket===detailTicket&&snapshot===origin&&questionData===request&&selected===c.id;render();try{const model=await onQuestions(c,origin.user);if(current()){questionData={model};render()}}catch{if(current()){questionData={error:true};render()}}}
 function teacherDetails(c,settings,editions,collaborators){
  if(!['program','questions','editions','settings'].includes(courseTab))courseTab='program';
  const latest=c.versions[0],published=c.versions.filter(v=>v.status==='published');
  const selectTab=key=>{if(busy||!leaveProgramme())return;requestedProgrammeEdit=false;courseTab=key;creatingEdition=false;selectedEdition=null;onCourseSelected?.(c.id,key);detailTicket++;managedRoster=null;questionData=null;report=null;render();if(key==='questions'&&onQuestions)void readQuestions(c);if(key==='program'&&onProgramme)void readProgramme(c);if(key==='results'&&c.editions.length&&!c.archived)void readReport(c,c.editions[0].id)};
  const tabs=createCategoryStepper({h,icon,label:tr('Gestione del corso','Course management'),className:'teacher-course-stepper',dataAttribute:'data-course-section',items:sections.filter(x=>['program','questions','editions','settings'].includes(x[0])).map(([id,it,en,glyph])=>({id,label:tr(it,en),icon:glyph})),selected:courseTab,disabled:busy,onSelect:key=>{if(key!==courseTab)selectTab(key)}});
  const title=sections.find(x=>x[0]===courseTab),body=[];
  if(courseTab==='program'){
    body.push(h('div',{class:'stack personal-programme-content'},programmeContent(c)));
    programmeReadActions=ui.endActions(latest?action(tr('Anteprima','Preview'),()=>onOpen(latest,null,snapshot.user),false,'eye'):null,!c.archived&&published.length&&!creatingEdition?action(tr('Crea un’edizione','Create an edition'),()=>{creatingEdition=true;render();view.querySelector('.personal-edition-create input')?.focus()},true,'plus'):null);
    programmeReadActions.classList.add('programme-read-actions');programmeReadActions.hidden=!!programmeSession;body.push(programmeReadActions);
    programmeEdition=creatingEdition&&!c.archived&&published.length?editionForm(c,published,true):null;
    if(programmeEdition){programmeEdition.hidden=!!programmeSession;body.push(programmeEdition)}
  }else if(courseTab==='editions'){
    body.push(selectedEdition?action(tr('Torna alle edizioni','Back to editions'),()=>{selectedEdition=null;onCourseSelected?.(c.id,'editions',null);managedRoster=null;report=null;render()},false,'arrow-left'):null,editions.length?editions:h('p',{class:'muted'},tr('Pubblica il programma per creare la prima edizione.','Publish the programme to create the first edition.')));if(selectedEdition&&report?.edition===selectedEdition){body.push(h('h3',{},tr('Risultati','Results')),report.loading?h('p',{role:'status','data-load-scope':'inline'},tr('Caricamento…','Loading…')):report.error?h('p',{role:'alert'},tr('Risultati non disponibili.','Results unavailable.')):report.rows?.length?report.rows.map(r=>h('div',{class:'list-row'},h('strong',{},r.display_name),h('span',{class:'small muted'},r.completed+' / '+r.total+' '+tr('lezioni','lessons')+' · '+r.homework_graded+' / '+r.homework_assigned+' '+tr('compiti valutati','homework graded')))):h('p',{class:'muted'},tr('Nessun corsista iscritto.','No enrolled learners.')));}
  }else if(courseTab==='questions'){

    if(questionData?.loading)body.push(h('p',{role:'status','data-load-scope':'inline'},tr('Caricamento…','Loading…')));
    else if(questionData?.error)body.push(h('p',{role:'alert'},tr('Domande non disponibili.','Questions unavailable.')),action(tr('Riprova','Retry'),()=>readQuestions(c),false,'refresh-cw'));
    else if(questionData?.model){
      const model=questionData.model,user=snapshot.user;
      const active=()=>alive()&&selected===c.id&&courseTab==='questions'&&questionData?.model===model&&snapshot?.user===user;
      const questionState=questionViewState.get(c.id)||{openModules:new Set(),query:''};questionViewState.set(c.id,questionState);
      body.push(createCourseQuestionsPanel({h,icon,ui,course:model.course,language,loc,openModules:questionState.openModules,initialQuery:questionState.query,onQueryChange:value=>questionState.query=value,editable:!c.archived&&!!onSaveQuestions,active,refreshIcons,
       save:payload=>{if(!active())throw Error('stale-request');return onSaveQuestions(c,user,model,payload)},
       search:(query,after,similar)=>{if(!active())throw Error('stale-request');return onQuestionImportCatalog(c,user,query,after,similar)},
       copy:(question,revision)=>{if(!active())throw Error('stale-request');return onCopyQuestion(c,user,question,revision)},
       suggestTags:query=>{if(!active())throw Error('stale-request');return onQuestionTags?.(c,user,query)||Promise.resolve([])},
       onSaved:()=>active()?reload():null}));
    }
  }else if(courseTab==='homework'){
    body.push(h('p',{class:'muted'},tr('Crea e assegna compiti nel contesto della versione e dell’edizione.','Create and assign homework within the selected version and edition.')),c.editions.length?c.editions.map(e=>{const v=published.find(v=>v.course_version===e.course_version);return v?h('div',{class:'list-row'},h('strong',{},e.title),action(tr('Apri Compiti','Open Homework'),()=>onHomework(c,v,e.id,snapshot.user),true,'arrow-right')):null}):h('p',{class:'small muted'},tr('Nessuna edizione pubblicata.','No published edition.')));
  }else if(courseTab==='results'){
    body.push(h('p',{class:'small muted'},tr('Avanzamento dichiarato dal corsista e stato dei compiti. Non costituisce una certificazione ufficiale. Appunti e risposte private restano riservati.','Learner-reported progress and homework status. Not an official certification. Private notes and answers remain confidential.')));
    if(c.archived||!c.editions.length)body.push(h('p',{class:'muted'},tr('Nessuna edizione attiva consultabile.','No active edition available.')));
    else {const ed=choice(c.editions.map(e=>[e.id,e.title]),report?.edition||c.editions[0].id);ed.addEventListener('change',()=>readReport(c,ed.value));body.push(field(tr('Edizione','Edition'),ed));
     if(report?.loading)body.push(h('p',{role:'status','data-load-scope':'inline'},tr('Caricamento risultati…','Loading results…')));
     else if(report?.error)body.push(h('p',{role:'alert'},tr('Risultati non disponibili.','Results unavailable.')),action(tr('Riprova','Retry'),()=>readReport(c,ed.value),false,'refresh-cw'));
     else if(Array.isArray(report?.rows))body.push(report.rows.length?report.rows.map(r=>h('article',{class:'list-row teacher-action-row'},h('span',{class:'symbol'},icon('user-round')),h('div',{class:'stack compact teacher-overview-copy'},h('h3',{},r.display_name),h('p',{class:'small muted'},r.completed+' / '+r.total+' '+tr('lezioni completate','lessons completed')+' · '+r.homework_graded+' / '+r.homework_assigned+' '+tr('compiti valutati','homework graded')+' · '+r.homework_waiting+' '+tr('da correggere','to grade'))))):h('p',{class:'muted'},tr('Nessun corsista iscritto.','No enrolled learners.')));}
  }else if(courseTab==='versions'){
    body.push(c.versions.length?c.versions.map(v=>h('div',{class:'list-row'},h('strong',{},'v'+v.course_version),h('span',{class:'small muted'},v.status==='published'?tr('Pubblicato','Published'):tr('Bozza','Draft')))):h('p',{class:'muted'},tr('Nessuna versione pubblicata.','No published versions.')),onVersions?action(tr('Apri storico','Open history'),()=>onVersions(c,snapshot.user),true,'history'):null);
  }else if(courseTab==='settings'){body.push(settings,collaborators,onVersions?action(tr('Storico delle versioni','Version history'),()=>onVersions(c,snapshot.user),false,'history'):null)}
  if(courseTab==='editions'&&selectedEdition){const ed=c.editions.find(e=>e.id===selectedEdition);if(ed){return h('section',{class:'stack teacher-course-detail'},h('p',{class:'small muted personal-edition-context'},label(c)+' · '+tr('Versione ','Version ')+ed.course_version),teacherSection(tr('Organizzazione didattica','Teaching operations'),body.slice(1)))}}const content=courseTab==='program'?readerDocument(readerHeader(tr(title[1],title[2]),null,!c.archived&&onProgrammeEditor?programmeModeCommand(c):null),body,{class:'teacher-reader-section teacher-programme-section'}):courseTab==='questions'?readerDocument(readerHeader(tr(title[1],title[2])),body,{class:'teacher-reader-section teacher-questions-section'}):teacherSection(tr(title[1],title[2]),body);return h('section',{class:'stack teacher-course-detail'},tabs,content);
 }
 function render(){if(!alive()||!snapshot)return;body.replaceChildren(notice);notice.setAttribute('role','status');delete notice.dataset.loadScope;notice.textContent=busy?tr('Salvataggio…','Saving…'):'';
 const c=snapshot.courses.find(c=>c.id===selected&&c.staff);
 updateHeading(c);
 if(c){body.append(manage(c));refreshIcons(view);return}selected=null;
 if(teacherMode){
  if(!selected&&onCatalogueBack){onCatalogueBack();return}
  body.append(h('p',{role:'alert',class:'muted'},tr('Corso non disponibile.','Course unavailable.')),action(tr('Torna ai corsi','Back to courses'),()=>onCatalogueBack?.(),false,'arrow-left'));refreshIcons(view);return
 }
 const compare=(a,b)=>a.localeCompare(b,language()==='en'?'en':'it');
 const study=[...(snapshot.study||[])].sort((a,b)=>compare(a.edition.title,b.edition.title));
 const allManaged=snapshot.courses.filter(c=>c.staff).sort((a,b)=>Number(a.archived)-Number(b.archived)||compare(label(a),label(b)));
 const canCreate=snapshot.staffOrgs.length>0;
 const archived=allManaged.some(c=>c.archived);
 const managed=allManaged.filter(c=>!c.archived||showArchived);
 const newCourse=canCreate?btn(tr('Nuovo corso','New course'),()=>{create=!create;render();if(create)body.querySelector('.personal-course-create input')?.focus()},true,'plus',{class:'btn primary teacher-command',disabled:busy,'aria-expanded':String(create)}):null;
 if(study.length)body.append(catalogueSection(tr('Corsi che frequento','Courses I attend'),study.map(studyRow)));
 if(allManaged.length||canCreate){
  const archiveControl=archived?btn(showArchived?tr('Nascondi archiviati','Hide archived'):tr('Mostra archiviati','Show archived'),()=>{showArchived=!showArchived;render()},false,'archive',{'aria-pressed':String(showArchived),disabled:busy}):null;
  const section=catalogueSection(tr('Corsi che gestisco','Courses I manage'),[],actions(newCourse,archiveControl));
  const list=section.querySelector('.personal-catalogue-list');
  if(create)list.before(h('div',{class:'personal-course-create'},createPanel()));
  const draw=()=>{const needle=search.trim().toLocaleLowerCase();const found=managed.filter(c=>!needle||(label(c)+' '+c.organization_name+' '+typeName(c.type_code)).toLocaleLowerCase().includes(needle));list.replaceChildren(...found.map(managedRow));if(!found.length)list.append(h('p',{class:'muted personal-course-empty'},needle?tr('Nessun corso trovato.','No courses found.'):tr('Nessun corso attivo.','No active courses.')));refreshIcons(list)};
  if(managed.length>5){const input=h('input',{type:'search',class:'search-input',value:search,placeholder:tr('Cerca un corso…','Search a course…'),'aria-label':tr('Cerca un corso','Search a course')});input.addEventListener('input',()=>{search=input.value;draw()});list.before(searchControl(input))}else search='';
  body.append(section);draw()
 }
 if(!study.length&&!allManaged.length&&!canCreate )body.append(h('div',{class:'personal-catalogue-empty'},h('span',{class:'symbol','aria-hidden':'true'},icon('book-open')),h('div',{},h('h2',{},tr('Nessun corso','No courses yet')),h('p',{class:'muted'},tr('Gli inviti ricevuti sono disponibili nell’Account.','Received invitations are available in your account.')))));
 refreshIcons(view)}
 void reload();return view
}

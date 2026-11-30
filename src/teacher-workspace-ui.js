import {blankCourseDraft,appendCourseModule,renameCourseModule,moveCourseModule,moduleReferenced,removeCourseModule,validateCourseDraftMetadata,moveCourseLesson,renameCourseLesson} from './teacher-course-draft.js?v=tw2';
import {discardStudioDocument} from './teacher-studio-session.js?v=tw3';
import {prepareCourseRelease} from './course-release.js?v=tw1';
// The workspace consumes the same portal DOM helpers; no separate UI framework.
export function createTeacherWorkspaceView({h,btn,heading,stack,actions,icon,service,language,refreshIcons,enabled,onPreview,onEditLesson,takeResume}){
  let generation=0,active=null,dirty=false;
  const tr=(it,en)=>language()==='en'?en:it;
  const loc=x=>typeof x==='string'?x:x?.[language()]||x?.it||'';
  const notice=(message,alert=false)=>h('p',{class:'small muted',role:alert?'alert':'status'},message);
  const errors=code=>({
    'signed-out':tr('Accedi con il tuo account docente.','Sign in with your teacher account.'),
    'forbidden':tr('Non disponi delle autorizzazioni richieste.','You do not have the required permissions.'),
    'account-changed':tr('Account cambiato. Riapri l’Area docente.','Account changed. Reopen the teacher workspace.'),
    'revision-conflict':tr('La revisione è cambiata. Le modifiche restano nel modulo; riapri la bozza per confrontarle.','The revision changed. Your edits remain in the form; reopen the draft to compare.'),
    'schema-unavailable':tr('Archivio bozze cloud non ancora attivo.','Cloud draft storage is not active yet.'),
    'draft-unavailable':tr('Bozza non disponibile.','Draft unavailable.'),
    'draft-under-review':tr('La bozza è bloccata dalla revisione attiva. Ritira o concludi la revisione prima di modificarla.','The draft is locked by an active review. Withdraw or complete the review before editing.'),
    'unfinished-lesson':tr('Completa prima la lezione in lavorazione.','Complete the unfinished lesson first.'),
    'invalid-studio-work':tr('Bozza Studio incompatibile.','Incompatible Studio draft.'),
    'module-unavailable':tr('Modulo non disponibile.','Module unavailable.'),
    'invalid-course':tr('Il corso non supera il validatore didattico. Completa lezioni, fonti e verifiche.','The course does not pass validation. Complete lessons, sources and checks.'),
    'noncanonical-course':tr('La bozza deve essere normalizzata dal formato canonico prima della revisione.','The draft must be normalized to the canonical format before review.'),
    'missing-reader':tr('Ogni lezione deve avere una versione Reader completa.','Each lesson needs a complete Reader version.'),
    'unit-capacity':tr('La distribuzione di concetti o domande non è compatibile con le unità cloud.','Concept or question distribution is incompatible with cloud units.'),
    'review-conflict':tr('Revisione non più valida. Aggiorna la pagina.','Review no longer valid. Refresh the page.'),
    'publication-unconfirmed':tr('Pubblicazione non confermata. Riapri la revisione prima di riprovare.','Publication not confirmed. Reopen the review before retrying.'),
    'publisher-unavailable':tr('Servizio di pubblicazione non disponibile.','Publishing service unavailable.'),
    'review-unavailable':tr('Revisione non disponibile.','Review unavailable.'),
    'invalid-review':tr('Richiesta di revisione non valida.','Invalid review request.'),
    'invalid-draft':tr('Completa i titoli e le descrizioni richiesti.','Complete the required titles and descriptions.'),
    'invalid-modules':tr('Struttura dei moduli non valida.','Invalid module structure.'),
    'module-referenced':tr('Il modulo contiene lezioni o domande e non può essere eliminato.','The module contains lessons or questions and cannot be removed.')
  })[code]||tr('Operazione non riuscita. Riprova.','Operation failed. Retry.');
  function leave(){
    generation++;service?.invalidate();dirty=false;
    if(active)active.replaceChildren();
    active=null;
  }
  function canLeave(){return !dirty||globalThis.confirm(tr('Abbandonare le modifiche non salvate?','Discard unsaved changes?'))}
  function render(){
    leave();
    const ticket=generation;
    const body=h('div',{class:'teacher-dashboard stack'},notice(tr('Verifica accesso…','Checking access…')));
    active=body;
    const view=h('section',{class:'stack teacher-workspace'},heading(tr('Area docente','Teacher workspace'),'home'),body);
    const current=()=>ticket===generation&&active===body;
    const redraw=(target,...children)=>{if(current()){target.replaceChildren(...children.flat(Infinity).filter(x=>x!==null&&x!==undefined&&x!==false));refreshIcons(view)}};
    if(!enabled){redraw(body,notice(errors('forbidden'),true));return view}
    let org=null,request=0,editing=null,busy=false,user=null,roles=new Map();
    const role=()=>roles.get(org),canEdit=()=>['teacher','admin'].includes(role());
    const same=(id,token)=>current()&&org===id&&request===token;
    const editor=h('div',{class:'teacher-detail stack compact'});
    const draftList=h('div',{class:'teacher-list'}),releaseList=h('div',{class:'teacher-list'}),reviewList=h('div',{class:'teacher-list'}),reviewDetail=h('div',{class:'teacher-detail stack compact'});
    const draftSection=h('section',{id:'teacher-drafts',class:'teacher-section stack compact','aria-labelledby':'teacher-drafts-title'});
    const releaseSection=h('section',{id:'teacher-courses',class:'teacher-section stack compact','aria-labelledby':'teacher-courses-title'});
    const reviewSection=h('section',{id:'teacher-reviews',class:'teacher-section stack compact','aria-labelledby':'teacher-reviews-title'});
    const sections={courses:releaseSection,drafts:draftSection,reviews:reviewSection};
    const tabButtons={};
    let selected='courses';
    const newDraft=btn(tr('Nuovo corso','New course'),()=>openForm(null),true,'plus',{disabled:true,class:'btn primary teacher-command'});
    const sectionTitle=(id,label,description)=>h('div',{class:'teacher-section-heading'},h('h2',{id},label),h('p',{class:'small muted'},description));
    const empty=(glyph,title,description)=>h('div',{class:'teacher-empty'},h('span',{class:'teacher-symbol'},icon(glyph)),h('div',{class:'teacher-empty-copy'},h('strong',{},title),h('p',{class:'small muted'},description)));
    const pagination=(offset,length,load)=>offset>0||length===50?h('div',{class:'teacher-pagination'},offset>0?btn(tr('Indietro','Previous'),()=>load(offset-50),false,'chevron-left',{class:'btn teacher-command'}):null,length===50?btn(tr('Avanti','Next'),()=>load(offset+50),false,'chevron-right',{class:'btn teacher-command'}):null):null;
    function selectSection(key,internal=false){
      if(!current()||!sections[key]||key==='drafts'&&!canEdit())return false;
      if(!internal&&key===selected)return true;
      if(!internal&&(busy||!canLeave()))return false;
      if(!internal){editing=null;dirty=false;redraw(editor);redraw(reviewDetail)}
      selected=key;
      for(const [name,section] of Object.entries(sections)){
        section.hidden=name!==key;
        tabButtons[name]?.setAttribute('aria-pressed',String(name===key));
      }
      return true;
    }
    const navButton=(key,label,glyph)=>{const control=btn(label,()=>selectSection(key),false,glyph,{class:'btn teacher-tab','aria-controls':'teacher-'+key,'aria-pressed':'false'});tabButtons[key]=control;return control;};
    const cardAction=(label,fn,glyph)=>btn(label,fn,false,glyph,{class:'btn teacher-command teacher-row-command'});
    const statusChip=(label,tone)=>h('span',{class:'teacher-status-chip','data-tone':tone},h('span',{class:'teacher-status-dot','aria-hidden':'true'}),label);
    const courseCard=(label,detail,glyph,status,tone,control)=>h('article',{class:'teacher-course-row'},h('span',{class:'teacher-symbol','aria-hidden':'true'},icon(glyph)),h('div',{class:'teacher-course-copy'},h('h3',{},label),h('div',{class:'teacher-course-meta'},statusChip(status,tone),h('span',{class:'small muted'},detail))),control);
    function openForm(row,discardApproved=false){
      if(!current()||busy||!canEdit()||(!discardApproved&&!canLeave()))return;
      selectSection('drafts',true);redraw(reviewDetail);editing=row;dirty=false;
      const courseId=row?.course_id||('course-'+globalThis.crypto.randomUUID());
      const initial=row?.payload||blankCourseDraft(courseId);
      let working=initial;
      const inputs={};
      const field=(key,label,value,multiline=false)=>{
        const input=h(multiline?'textarea':'input',{id:'teacher-'+key,required:true,maxlength:12000,type:multiline?null:'text',onInput:()=>{dirty=true}});
        input.value=value||'';inputs[key]=input;
        return h('label',{class:'field',for:'teacher-'+key},h('span',{},label),input);
      };
      const state=h('div',{role:'status','aria-live':'polite',class:'small'});
      const modules=h('div',{class:'stack compact'}),lessons=h('div',{class:'stack compact'});
      function paintModules(focusId=null){
        if(!Array.isArray(working.modules)){redraw(modules,notice(errors('invalid-modules'),true));return}
        const fieldFor=(m,lang)=>h('label',{class:'stack compact'},tr('Titolo','Title')+' ('+lang.toUpperCase()+')',h('input',{id:'module-'+m.id+'-'+lang,type:'text',required:true,maxlength:12000,value:m.title[lang],onInput:e=>{working=renameCourseModule(working,m.id,lang,e.target.value);dirty=true}}));
        const move=(id,delta)=>{if(busy)return;working=moveCourseModule(working,id,delta);dirty=true;paintModules(id);paintLessons()};
        const remove=id=>{if(busy)return;try{working=removeCourseModule(working,id);dirty=true;paintModules();paintLessons()}catch(e){state.textContent=errors(e.code)}};
        const add=()=>{if(busy)return;try{const id='module-'+globalThis.crypto.randomUUID();working=appendCourseModule(working,id);dirty=true;paintModules(id);paintLessons()}catch(e){state.textContent=errors(e.code)}};
        redraw(modules,h('h3',{},tr('Moduli','Modules')),working.modules.map((m,i)=>h('div',{class:'stack compact'},h('div',{class:'list-row'},h('strong',{},tr('Modulo ','Module ')+(i+1)),actions(
          btn('',()=>move(m.id,-1),false,'arrow-up',{disabled:i===0,'aria-label':tr('Sposta su','Move up'),title:tr('Sposta su','Move up')}),
          btn('',()=>move(m.id,1),false,'arrow-down',{disabled:i===working.modules.length-1,'aria-label':tr('Sposta giù','Move down'),title:tr('Sposta giù','Move down')}),
          btn('',()=>remove(m.id),false,'trash-2',{disabled:moduleReferenced(working,m.id),'aria-label':tr('Elimina modulo vuoto','Remove empty module'),title:tr('Elimina modulo vuoto','Remove empty module')}))),fieldFor(m,'it'),fieldFor(m,'en'))),btn(tr('Aggiungi modulo','Add module'),add,false,'plus',{disabled:working.modules.length>=100}));
        if(focusId)modules.querySelector('#module-'+focusId+'-it')?.focus();
      }
      async function editLesson(lessonId,moduleId=null){
        if(!row||busy||!current()||!canEdit())return;
        if(dirty){state.textContent=tr('Salva le modifiche del corso prima di aprire lo Studio.','Save course changes before opening Studio.');return}
        if(!onEditLesson)return;
        busy=true;
        try{await onEditLesson(org,row,lessonId,moduleId,user)}
        catch(e){if(current())state.textContent=errors(e.code)}
        finally{if(current())busy=false}
      }
      async function discardLesson(id){
        if(!row||busy||!current()||!canEdit())return;
        if(dirty){state.textContent=tr('Salva le modifiche del corso prima di eliminare la lezione in lavorazione.','Save course changes before discarding the unfinished lesson.');return}
        if(!globalThis.confirm(tr('Eliminare le modifiche della lezione non applicate? Le lezioni già salvate nel corso non cambieranno.','Discard unapplied lesson changes? Existing course lessons will remain unchanged.')))return;
        const organization=org,token=request;busy=true;
        try{
          const payload=discardStudioDocument(working,id);
          const saved=await service.saveDraft(organization,row.id,courseId,row.revision,payload);
          if(!same(organization,token))return;
          busy=false;openForm(saved,true);await loadDrafts(organization,token);
        }catch(e){if(same(organization,token))state.textContent=errors(e.code)}
        finally{if(same(organization,token))busy=false}
      }
      function paintLessons(focusId=null){
        if(!Array.isArray(working.lessons))return;
        const pending=working.studioWork?.document;
        const lessonEditAllowed=!!row&&!!onEditLesson&&!pending;
        const move=(id,delta)=>{if(busy)return;try{working=moveCourseLesson(working,id,delta);dirty=true;paintLessons(id)}catch(e){state.textContent=errors(e.code)}};
        const groups=working.modules.map(m=>{
          const list=working.lessons.filter(l=>l.moduleId===m.id);
          return h('section',{class:'stack compact'},h('div',{class:'section-head'},h('h4',{},loc(m.title)||m.id),lessonEditAllowed?btn(tr('Nuova lezione','New lesson'),()=>editLesson(null,m.id),false,'plus'):null),list.map((l,i)=>h('div',{class:'list-row'},h('strong',{id:'teacher-lesson-'+l.id,tabindex:'-1'},loc(l.title)||l.id),actions(
            btn('',()=>move(l.id,-1),false,'arrow-up',{disabled:i===0,'aria-label':tr('Sposta lezione su','Move lesson up')}),
            btn('',()=>move(l.id,1),false,'arrow-down',{disabled:i===list.length-1,'aria-label':tr('Sposta lezione giù','Move lesson down')}),
            lessonEditAllowed?btn(tr('Modifica','Edit'),()=>editLesson(l.id,m.id),false,'pencil'):null
          ))));
        });
        redraw(lessons,h('h3',{},tr('Lezioni','Lessons')),pending?listRow(loc(pending.title)||tr('Lezione senza titolo','Untitled lesson'),tr('Modifiche da applicare al corso','Unapplied lesson changes'),actions(btn(tr('Riprendi nello Studio','Resume in Studio'),()=>editLesson(pending.id),true,'pencil'),btn(tr('Elimina modifiche','Discard changes'),()=>discardLesson(pending.id),false,'trash-2'))):null,groups);
        if(focusId)lessons.querySelector('#teacher-lesson-'+focusId)?.focus();
      }
      const save=btn(tr('Salva bozza','Save draft'),()=>{},true,'save',{type:'submit'});
      const cancel=btn(tr('Chiudi','Close'),()=>{if(!busy&&canLeave()){dirty=false;editing=null;redraw(editor)}},false,'x');
      const submitReview=row?btn(tr('Invia in revisione','Submit for review'),async()=>{
        if(busy||!current())return;if(working.studioWork){state.textContent=tr('Completa e applica la lezione nello Studio prima della revisione.','Complete and apply the lesson in Studio before review.');return}if(dirty){state.textContent=tr('Salva le modifiche prima di inviare la revisione.','Save changes before submitting for review.');return}
        if(!globalThis.confirm(tr('Confermi che il materiale è autorizzato alla diffusione e che tutte le domande sono esercitazioni, senza risposte di esami riservati?','Confirm that distribution is authorized and all questions are practice questions, with no confidential examination answers.')))return;
        const id=org,token=request;busy=true;submitReview.disabled=true;
        try{
          await service.submitReview(id,row.id,row.revision,true);
          if(!same(id,token))return;
          dirty=false;editing=null;redraw(editor,notice(tr('Revisione inviata.','Review submitted.')));
          await Promise.all([loadDrafts(id,token),loadReviews(id,token)]);
        }catch(e){if(same(id,token))state.textContent=errors(e.code)}
        finally{if(same(id,token)){busy=false;submitReview.disabled=false}}
      },false,'clipboard-check'):null;
      const form=h('form',{class:'teacher-editor-form stack',onSubmit:async e=>{
        e.preventDefault();if(busy||!current())return;
        const id=org,token=request;
        const values=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value.trim()]));
        const payload={...working,title:{...working.title,it:values.titleIt,en:values.titleEn},description:{...working.description,it:values.descIt,en:values.descEn}};
        try{validateCourseDraftMetadata(payload)}catch(e){state.textContent=errors(e.code);return}
        busy=true;
        const controls=[...form.querySelectorAll('input,textarea,button,select')].map(el=>[el,el.disabled]);
        controls.forEach(([el])=>{el.disabled=true});
        try{
          const saved=editing?await service.saveDraft(id,editing.id,courseId,editing.revision,payload):await service.createDraft(id,courseId,payload);
          if(!same(id,token))return;
          dirty=false;busy=false;openForm(saved,true);await loadDrafts(id,token);
        }catch(e){if(same(id,token))state.textContent=errors(e.code)}
        finally{if(same(id,token)){busy=false;controls.forEach(([el,disabled])=>{el.disabled=disabled})}}
      }},h('h2',{},row?tr('Modifica dati del corso','Edit course details'):tr('Nuovo corso','New course')),
      field('titleIt',tr('Titolo (italiano)','Title (Italian)'),initial.title?.it),
      field('titleEn',tr('Titolo (inglese)','Title (English)'),initial.title?.en),
      field('descIt',tr('Descrizione (italiano)','Description (Italian)'),initial.description?.it,true),
      field('descEn',tr('Descrizione (inglese)','Description (English)'),initial.description?.en,true),
      modules,lessons,state,actions(save,cancel,submitReview));
      try{paintModules();paintLessons()}catch(e){save.disabled=true;state.textContent=errors(e.code)}
      
      redraw(editor,form);inputs.titleIt.focus();
    }
    function listRow(label,meta,control){return h('div',{class:'list-row'},h('div',{class:'stack compact'},h('strong',{},label),h('span',{class:'small muted'},meta)),control)}
    async function loadDrafts(id,token,offset=0){
      if(!same(id,token))return;
      newDraft.disabled=true;redraw(draftList,notice(tr('Caricamento bozze…','Loading drafts…')));
      try{
        if(!canEdit())return;
        const rows=await service.listDrafts(id,offset);
        if(!same(id,token))return;
        const open=async row=>{
          if(busy||!canLeave()||!same(id,token))return;
          busy=true;const item=++draftOpen;
          try{const loaded=await service.loadDraft(id,row.id);if(same(id,token)&&item===draftOpen){busy=false;openForm(loaded,true)}}
          catch(e){if(same(id,token)&&item===draftOpen)editor.append(notice(errors(e.code),true))}
          finally{if(same(id,token))busy=false}
        };
        redraw(draftList,rows.length?rows.map(row=>courseCard(loc(row.title)||row.course_id,tr('Revisione ','Revision ')+row.revision,'pencil',tr('Bozza','Draft'),'draft',cardAction(tr('Modifica','Edit'),()=>open(row),'pencil'))):empty('file-text',tr('Nessuna bozza','No drafts'),tr('Crea un corso o parti da una versione esistente.','Create a course or start from an existing version.')),
          pagination(offset,rows.length,n=>loadDrafts(id,token,n)));
        newDraft.disabled=false;
      }catch(e){if(same(id,token))redraw(draftList,notice(errors(e.code),true),btn(tr('Riprova','Retry'),()=>loadDrafts(id,token,offset)))}
    }
    let draftOpen=0;
    async function loadVersions(id,token,offset=0){
      if(!same(id,token))return;
      redraw(releaseList,notice(tr('Caricamento versioni…','Loading versions…')));
      try{
        const rows=await service.listVersions(id,offset);
        if(!same(id,token))return;
        const adopt=async row=>{
          if(busy||!same(id,token)||!canLeave()||role()!=='admin')return;
          if(!globalThis.confirm(tr('Crea una bozza modificabile da questa versione, senza alterare il catalogo?','Create an editable draft from this version without altering the catalogue?')))return;
          busy=true;
          try{const saved=await service.adoptVersion(id,row.id);if(same(id,token)){busy=false;dirty=false;openForm(saved,true);await loadDrafts(id,token)}}
          catch(e){if(same(id,token))releaseList.append(notice(errors(e.code),true))}
          finally{if(same(id,token))busy=false}
        };
        redraw(releaseList,rows.length?rows.map(row=>courseCard(loc(row.title)||row.course_id,tr('Versione ','Version ')+row.course_version,'book-open',({published:tr('Pubblicato','Published'),draft:tr('Importato in bozza','Imported draft'),archived:tr('Archiviato','Archived')}[row.status]||row.status),row.status==='published'?'success':row.status==='draft'?'draft':'neutral',role()==='admin'&&['draft','published'].includes(row.status)?cardAction(tr('Crea bozza','Create draft'),()=>adopt(row),'copy'):null)):empty('book-open',tr('Nessun corso disponibile','No courses available'),tr('Qui compariranno le versioni dei corsi a cui hai accesso.','Course versions you can access will appear here.')),
          pagination(offset,rows.length,n=>loadVersions(id,token,n)));
      }catch(e){if(same(id,token))redraw(releaseList,notice(errors(e.code),true),btn(tr('Riprova','Retry'),()=>loadVersions(id,token,offset)))}
    }
    const reviewStatus=s=>({submitted:tr('In revisione','Under review'),approved:tr('Approvato','Approved'),rejected:tr('Rifiutato','Rejected'),withdrawn:tr('Ritirato','Withdrawn'),published:tr('Pubblicato','Published')})[s]||s;
    async function loadReviews(id,token,offset=0){
      if(!same(id,token))return;
      redraw(reviewList,notice(tr('Caricamento revisioni…','Loading reviews…')));
      try{
        const rows=await service.listReviews(id,offset);
        if(!same(id,token))return;
        redraw(reviewList,rows.length?rows.map(row=>courseCard(loc(row.title)||row.course_id,tr('Revisione ','Revision ')+row.draft_revision,'clipboard-check',reviewStatus(row.status),['approved','published'].includes(row.status)?'success':row.status==='rejected'?'error':row.status==='submitted'?'draft':'neutral',cardAction(tr('Apri','Open'),()=>openReview(row,id,token),'eye'))):empty('clipboard-check',tr('Nessuna revisione','No reviews'),tr('Le richieste di revisione e le decisioni compariranno qui.','Review requests and decisions will appear here.')),
          pagination(offset,rows.length,n=>loadReviews(id,token,n)));
      }catch(e){if(same(id,token))redraw(reviewList,notice(errors(e.code),true),btn(tr('Riprova','Retry'),()=>loadReviews(id,token,offset)))}
    }
    async function openReview(summary,id,token){
      if(busy||!same(id,token)||!canLeave())return;
      busy=true;redraw(reviewDetail,notice(tr('Caricamento…','Loading…')));
      try{
        const r=await service.loadReview(id,summary.id);
        if(!same(id,token))return;
        dirty=false;editing=null;redraw(editor);
        let valid=true,problem='';
        try{prepareCourseRelease(r.payload,r.publication_scope)}catch(e){valid=false;problem=errors(e.code)}
        const note=h('textarea',{maxlength:2000,'aria-label':tr('Nota di revisione','Review note')});
        const feedback=h('p',{role:'status',class:'small'});
        const independent=r.status==='submitted'&&['admin','reviewer'].includes(role())&&r.author_id!==user&&r.submitted_by!==user;
        const canWithdraw=['submitted','approved'].includes(r.status)&&(r.submitted_by===user||role()==='admin');
        const decide=async status=>{
          if(busy||!same(id,token))return;
          if(status==='approved'&&(!valid||!globalThis.confirm(tr('Confermi la revisione didattica indipendente, le fonti e le autorizzazioni di diffusione?','Confirm independent instructional review, sources and distribution rights?'))))return;
          if(status==='rejected'&&!note.value.trim()){feedback.textContent=tr('Indica il motivo del rifiuto.','Enter a reason for rejection.');return}
          busy=true;const controls=[...reviewDetail.querySelectorAll('button,textarea')].map(e=>[e,e.disabled]);controls.forEach(([e])=>e.disabled=true);
          try{await service.decideReview(id,r.id,status,note.value.trim());if(same(id,token)){redraw(reviewDetail,notice(tr('Decisione registrata.','Decision recorded.')));await Promise.all([loadReviews(id,token),canEdit()?loadDrafts(id,token):Promise.resolve()])}}
          catch(e){if(same(id,token))feedback.textContent=errors(e.code)}
          finally{if(same(id,token)){busy=false;controls.forEach(([e,d])=>e.disabled=d)}}
        };
        const canPublish=role()==='admin'&&valid&&r.status==='approved';
        const publish=async()=>{
          if(busy||!same(id,token)||!canPublish)return;
          if(!globalThis.confirm(tr('Pubblicare una nuova versione approvata? Le edizioni esistenti non cambieranno. Confermi i diritti di diffusione del materiale di esercitazione?','Publish a new approved version? Existing editions remain unchanged. Confirm distribution rights for the practice material?')))return;
          busy=true;const controls=[...reviewDetail.querySelectorAll('button,textarea')].map(e=>[e,e.disabled]);controls.forEach(([e])=>e.disabled=true);
          try{await service.publishReview(id,r.id,true);if(same(id,token)){redraw(reviewDetail,notice(tr('Versione pubblicata. Crea una nuova edizione da I miei corsi.','Version published. Create a new edition from My courses.')));await Promise.all([loadReviews(id,token),loadDrafts(id,token),loadVersions(id,token)])}}
          catch(e){if(same(id,token))feedback.textContent=errors(e.code)}
          finally{if(same(id,token)){busy=false;controls.forEach(([e,d])=>e.disabled=d)}}
        };
        const lessons=Array.isArray(r.payload?.lessons)?r.payload.lessons:[];
        const restore=async()=>{
          if(busy||!same(id,token)||!canEdit())return;
          if(!globalThis.confirm(tr('Recuperare questa versione storica come nuova revisione della bozza?','Restore this historical version as a new draft revision?')))return;
          busy=true;
          try{const d=await service.loadDraft(id,r.draft_id);const next=await service.restoreReview(id,d.id,d.revision,r.id);if(same(id,token)){dirty=false;busy=false;redraw(reviewDetail);openForm(next,true);await loadDrafts(id,token)}}
          catch(e){if(same(id,token))feedback.textContent=errors(e.code)}
          finally{if(same(id,token))busy=false}
        };
        redraw(reviewDetail,h('h3',{},loc(r.payload?.title)||r.course_id),notice(reviewStatus(r.status)+' · '+tr('Revisione ','Revision ')+r.draft_revision),
          valid?notice(tr('Validazione strutturale superata.','Structural validation passed.')):notice(problem,true),
          r.review_note?h('p',{},r.review_note):null,
          h('h4',{},tr('Lezioni della revisione','Reviewed lessons')),
          lessons.map(l=>listRow(loc(l.title)||l.id,l.id,valid&&onPreview?btn(tr('Anteprima','Preview'),()=>{if(!busy&&same(id,token))onPreview(r.payload,l.id)},false,'eye'):null)),
          independent?h('label',{class:'stack compact'},tr('Nota di revisione','Review note'),note):null,
          feedback,actions(canPublish?btn(tr('Pubblica','Publish'),publish,true,'check'):null,independent&&valid?btn(tr('Approva','Approve'),()=>decide('approved'),true,'check'):null,independent?btn(tr('Rifiuta','Reject'),()=>decide('rejected'),false,'x'):null,canWithdraw?btn(tr('Ritira','Withdraw'),()=>decide('withdrawn'),false,'x'):null,r.status==='published'&&canEdit()?btn(tr('Recupera nella bozza','Restore to draft'),restore,false,'history'):null,btn(tr('Chiudi','Close'),()=>{if(!busy)redraw(reviewDetail)},false,'x')),
          r.status==='approved'&&!canPublish?notice(tr('Approvato. Un amministratore autorizzato può pubblicare la nuova versione.','Approved. An authorized administrator can publish the new version.')):null);
      }catch(e){if(same(id,token))redraw(reviewDetail,notice(errors(e.code),true))}
      finally{if(same(id,token))busy=false}
    }
    function choose(id){
      org=id;const token=++request;draftOpen++;editing=null;dirty=false;busy=false;
      redraw(editor);redraw(reviewDetail);newDraft.hidden=!canEdit();tabButtons.drafts.hidden=!canEdit();
      selectSection(canEdit()?'courses':'reviews',true);
      if(canEdit())loadDrafts(id,token);else redraw(draftList);loadVersions(id,token);loadReviews(id,token);
    }
    async function start(){
      try{
        const access=await service.access();if(!current())return;user=access.user;roles=new Map(access.organizations.map(o=>[o.id,o.role]));
        const select=h('select',{id:'teacher-organization',class:'teacher-organization-select',onChange:e=>{if(busy||!canLeave()){e.target.value=org;return}choose(e.target.value)}},access.organizations.map(o=>h('option',{value:o.id},o.name)));
        const orgControl=h('label',{class:'teacher-organization',for:'teacher-organization'},h('span',{class:'teacher-symbol','aria-hidden':'true'},icon('users')),h('span',{class:'teacher-org-copy'},h('span',{class:'small muted'},tr('Organizzazione','Organization')),select));
        const navigation=h('nav',{class:'teacher-tabs','aria-label':tr('Sezioni dell’Area docente','Teacher workspace sections')},navButton('courses',tr('Corsi','Courses'),'book-open'),navButton('drafts',tr('Bozze','Drafts'),'pencil'),navButton('reviews',tr('Revisioni','Reviews'),'clipboard-check'));
        redraw(body,h('div',{class:'teacher-toolbar'},orgControl,newDraft),navigation,releaseSection,draftSection,reviewSection);
        redraw(releaseSection,sectionTitle('teacher-courses-title',tr('I miei corsi','My courses'),tr('Consulta le versioni dei corsi disponibili.','Browse available course versions.')),releaseList);
        redraw(draftSection,sectionTitle('teacher-drafts-title',tr('Bozze dei corsi','Course drafts'),tr('Crea, modifica e prepara i tuoi materiali didattici.','Create, edit and prepare your teaching materials.')),editor,draftList);
        redraw(reviewSection,sectionTitle('teacher-reviews-title',tr('Revisioni','Reviews'),tr('Consulta lo stato e lo storico delle revisioni.','View review status and history.')),reviewDetail,reviewList);
        const resume=takeResume?.(user);
        const target=resume&&roles.has(resume.org)&&['teacher','admin'].includes(roles.get(resume.org))?resume:null;
        const chosen=target?.org||access.organizations[0].id;select.value=chosen;choose(chosen);
        if(target){
          const token=request;busy=true;
          try{const row=await service.loadDraft(chosen,target.id);if(same(chosen,token)){busy=false;openForm(row,true)}}
          catch(e){if(same(chosen,token))redraw(editor,notice(errors(e.code),true))}
          finally{if(same(chosen,token))busy=false}
        }
      }catch(e){if(current())redraw(body,notice(errors(e.code),true),btn(tr('Riprova','Retry'),start))}
    }
    start();return view;
  }
  return {render,leave,canLeave,isDirty:()=>dirty};
}

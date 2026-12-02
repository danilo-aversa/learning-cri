import {createSectionSelection} from './application-selection.js?v=1';
import {createReorderGrip} from './reorder-grip.js?v=1';
import {createApplicationUI} from './application-ui.js?v=14';
import {createCourseTypePicker} from './course-type-picker.js?v=consolidation7';
import {courseLanguages,contentLanguage,parseCourseInfo} from './course-info.js?v=2';
import {diagnose,createDraft as lessonDraft} from './studio-core.js?v=teacherflow3';
import {renderModuleRecap} from './course-programme-ui.js?v=2';
import {blankCourseDraft,appendCourseModule,renameCourseModule,moveCourseModule,moduleReferenced,removeCourseModule,validateCourseDraftMetadata,moveCourseLesson,renameCourseLesson,reorderCourseItem} from './teacher-course-draft.js?v=teacherflow3';
import {createQuestionBankPanel} from './question-bank-view.js?v=section-chrome1';
import {discardStudioDocument,applyStudioDocument,splitStudioPayload,studioDocuments} from './teacher-studio-session.js?v=teacherflow3';
import {prepareCourseRelease} from './course-release.js?v=teacherflow3';
// The workspace consumes the same portal DOM helpers; no separate UI framework.
export function createTeacherWorkspaceView({h,btn,heading,stack,actions,icon,service,language,refreshIcons,enabled,onPreview,onEditLesson,takeResume,onBack,courseBackRoute,readerHeader,readerDocument,onPublished,takeStudioReceipt,loadCourseClassification,saveCourseClassification,accordion}){
  let generation=0,active=null,dirty=false,classificationDirty=false,activeBusy=()=>false,finishProgramme=null,programmeOpenModules=()=>[];
  const tr=(it,en)=>language()==='en'?en:it;
  const loc=x=>typeof x==='string'?x:x?.[language()]||x?.it||x?.en||'';
  const ui=createApplicationUI({h,icon,buttonFactory:btn});
  const {notice}=ui;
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
    generation++;service?.invalidate();dirty=false;classificationDirty=false;activeBusy=()=>false;finishProgramme=null;programmeOpenModules=()=>[];
    if(active)active.replaceChildren();
    active=null;
  }
  function canLeave(){return !activeBusy()&&(!(dirty||classificationDirty)||globalThis.confirm(tr('Abbandonare le modifiche non salvate?','Discard unsaved changes?')))}
  function render({mode='legacy',courseScope=null,programmeCallbacks=null}={}){
    leave();
    const ticket=generation,embedded=mode==='programme';
    const body=h('div',{class:'teacher-dashboard stack'},h('p',{class:'small muted',role:'status','data-load-scope':embedded?'inline':'page'},tr('Verifica accesso…','Checking access…')));
    active=body;
    const view=embedded?h('div',{class:'teacher-programme-editor'},body):h('section',{class:'stack teacher-workspace'},heading(mode==='bank'?tr('Banca domande','Question bank'):mode==='editor'?tr('Programma del corso','Course programme'):mode==='versions'?tr('Versioni','Versions'):mode==='reviews'?tr('Revisioni da esaminare','Reviews to inspect'):tr('Area docente','Teacher workspace'),mode==='editor'?null:mode==='legacy'?'home':mode==='reviews'?'teacher':(courseBackRoute?.()||'courses')),body);
    const current=()=>ticket===generation&&active===body;
    const redraw=(target,...children)=>{if(current()){target.replaceChildren(...children.flat(Infinity).filter(x=>x!==null&&x!==undefined&&x!==false));refreshIcons(view)}};
    if(!enabled){redraw(body,notice(errors('forbidden'),true));return view}
    let org=null,request=0,editing=null,busy=embedded,user=null,roles=new Map();
    if(embedded)activeBusy=()=>busy;
    let rememberedCollapsed=null;
    const role=()=>roles.get(org),canEdit=()=>['teacher','admin'].includes(role());
    const same=(id,token)=>current()&&org===id&&request===token;
    const editor=h('div',{class:'teacher-detail stack compact'});
    const draftList=h('div',{class:'teacher-list'}),releaseList=h('div',{class:'teacher-list'}),reviewList=h('div',{class:'teacher-list'}),reviewDetail=h('div',{class:'teacher-detail stack compact'});
    const draftSection=h('section',{id:'teacher-drafts',class:'teacher-section stack compact','aria-labelledby':'teacher-drafts-title'});
    const releaseSection=h('section',{id:'teacher-courses',class:'teacher-section stack compact','aria-labelledby':'teacher-courses-title'});
    const reviewSection=h('section',{id:'teacher-reviews',class:'teacher-section stack compact','aria-labelledby':'teacher-reviews-title'});
    const sections={courses:releaseSection,drafts:draftSection,reviews:reviewSection};
    const selection=createSectionSelection({button:btn,sections,onSelect:key=>selectSection(key)});
    const tabButtons=selection.controls;
    let selected='courses',contentLocale=language()==='en'?'en':'it';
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
      selection.select(key);
      return true;
    }
    const navButton=selection.control;
    const cardAction=(label,fn,glyph)=>btn(label,fn,false,glyph,{class:'btn teacher-command teacher-row-command'});
    const statusChip=(label,tone)=>h('span',{class:'teacher-status-chip','data-tone':tone},h('span',{class:'teacher-status-dot','aria-hidden':'true'}),label);
    const courseCard=(label,detail,glyph,status,tone,control)=>h('article',{class:'teacher-course-row'},h('span',{class:'teacher-symbol','aria-hidden':'true'},icon(glyph)),h('div',{class:'teacher-course-copy'},h('h3',{},label),h('div',{class:'teacher-course-meta'},statusChip(status,tone),h('span',{class:'small muted'},detail))),control);
    function openForm(row,discardApproved=false){
      if(!current()||busy||!canEdit()||(!discardApproved&&!canLeave()))return;
      selectSection('drafts',true);redraw(reviewDetail);editing=row;dirty=false;classificationDirty=false;
      const courseId=row?.course_id||('course-'+globalThis.crypto.randomUUID());
      const initial=row?.payload||blankCourseDraft(courseId);
      let working=initial;
      const allLocales=[['it','Italiano'],['en','English']];let locales=allLocales.filter(([key])=>courseLanguages(working).includes(key));contentLocale=contentLanguage(working,contentLocale);
      const contentName=locale=>locales.find(([key])=>key===locale)?.[1]||locale;
      const state=h('p',{role:'status','aria-live':'polite',class:'teacher-builder-status small'},takeStudioReceipt?.()||'');
      const metadata=h('div',{class:'teacher-builder-metadata'});const classification=h('div',{class:'teacher-builder-classification'});
      const modules=h('div',{class:'teacher-builder-modules'});
      const collapsed=embedded?(rememberedCollapsed??=new Set((working.modules||[]).filter(m=>!courseScope?.openModules?.includes(m.id)).map(m=>m.id))):new Set((working.modules||[]).map(m=>m.id));
      if(embedded)programmeOpenModules=()=>working.modules.filter(m=>!collapsed.has(m.id)).map(m=>m.id);
      let savePendingClassification=async()=>true;
      const languageSelect=h('select',{id:'teacher-content-language',class:'teacher-builder-language-select',onChange:e=>{
        if(busy){e.target.value=contentLocale;return}
        if(!locales.some(([key])=>key===e.target.value))return;
        contentLocale=e.target.value;paintMetadata();paintModules();checkPublication();
      }},locales.map(([key,name])=>h('option',{value:key},name)));
      languageSelect.value=contentLocale;
      const languageControl=h('label',{class:'teacher-builder-language',for:'teacher-content-language'},h('span',{class:'small muted'},tr('Lingua del contenuto','Content language')),languageSelect);languageControl.hidden=locales.length===1;
      const tool=(label,glyph,fn,disabled=false,extra={})=>ui.iconButton(label,glyph,fn,{class:'btn atelier-icon-button teacher-builder-tool',disabled,...extra});
      const command=(label,glyph,fn,primary=false,extra={})=>ui.command(label,fn,primary,glyph,extra);
      const field=(key,label,multiline=false)=>{
        const id='teacher-'+key;
        const input=h(multiline?'textarea':'input',{id,maxlength:12000,type:multiline?null:'text',rows:multiline?2:null,lang:contentLocale,'aria-required':'true',onInput:e=>{
          working={...working,[key]:{...working[key],[contentLocale]:e.target.value}};markDirty();
        }});
        input.value=working[key]?.[contentLocale]||'';
        return ui.field(label,input,{variant:'builder',id,multiline});
      };
      function paintMetadata(){
        const info=working.courseInfo||{languages:['it','en'],primaryLanguage:'it'};
        const updateInfo=next=>{working={...working,courseInfo:parseCourseInfo(next)};markDirty();locales=allLocales.filter(([key])=>next.languages.includes(key));contentLocale=contentLanguage(working,contentLocale);languageSelect.replaceChildren(...locales.map(([key,name])=>h('option',{value:key},name)));languageSelect.value=contentLocale;languageControl.hidden=locales.length===1;paintMetadata();paintModules();checkPublication()};
        const languageChoices=allLocales.map(([key,name])=>h('label',{class:'teacher-language-toggle'},h('input',{type:'checkbox',checked:info.languages.includes(key),disabled:info.languages.length===1&&info.languages.includes(key),onChange:e=>{const current=working.courseInfo||info;const languages=allLocales.map(([code])=>code).filter(code=>code===key?e.target.checked:current.languages.includes(code));if(!languages.length){e.target.checked=true;return}updateInfo({...current,languages,primaryLanguage:languages[0]})}}),name));
        const languageSettings=h('div',{class:'teacher-language-settings'},h('span',{class:'small muted'},tr('Lingue del corso','Course languages')),h('div',{class:'teacher-course-language-choices',role:'group','aria-label':tr('Lingue del corso','Course languages')},languageChoices),languageControl);
        const infoField=(key,label)=>{const input=h('textarea',{rows:2,maxlength:12000,lang:contentLocale,'aria-label':label,onInput:e=>{const current=working.courseInfo||info;working={...working,courseInfo:{...current,[key]:{it:'',en:'',...current[key],[contentLocale]:e.target.value}}};markDirty()}});input.value=info[key]?.[contentLocale]||'';return ui.field(label,input,{variant:'builder-plain'})};
        const duration=h('input',{type:'number',min:0,max:60000,step:1,value:info.durationMinutes||'',onInput:e=>{const next={...(working.courseInfo||info)};if(e.target.value==='')delete next.durationMinutes;else if(Number.isSafeInteger(Number(e.target.value))&&Number(e.target.value)>=0&&Number(e.target.value)<=60000)next.durationMinutes=Number(e.target.value);else return;working={...working,courseInfo:next};markDirty()}});
        const wasOpen=metadata.querySelector('.teacher-extra-metadata')?.open||false;
        const extra=accordion(tr('Altri dati del corso','Additional course details'),languageSettings,h('div',{class:'teacher-extra-grid'},infoField('audience',tr('Destinatari','Audience')),infoField('prerequisites',tr('Prerequisiti','Prerequisites')),infoField('objectives',tr('Obiettivi formativi','Learning objectives')),infoField('references',tr('Riferimenti documentali','References')),h('label',{class:'teacher-builder-field teacher-duration-field'},tr('Durata indicativa (minuti)','Estimated duration (minutes)'),duration)));extra.classList.add('teacher-extra-metadata');extra.open=wasOpen;
        redraw(metadata,h('div',{class:'teacher-course-meta-grid'},classification,field('title',tr('Titolo del corso','Course title')),field('description',tr('Descrizione','Description'),true)),extra);
      }
      if(row&&loadCourseClassification){
        const loadingOrg=org,loadingUser=user,loadingRequest=request;
        const live=()=>same(loadingOrg,loadingRequest)&&editing===row;
        async function loadClassification(){
          redraw(classification,notice(tr('Caricamento classificazione…','Loading classification…'),false,'inline'));
          try{
            const {course,types}=await loadCourseClassification(loadingOrg,courseId,loadingUser);
            if(!live())return;
            let savedCode=course.type_code;
            const feedback=h('p',{class:'small muted',role:'status',hidden:true});
            const saveClassification=async()=>{
              if(!live()||busy)return false;
              if(!picker.value||picker.value===savedCode)return true;
              const code=picker.value;busy=true;saveTag.disabled=true;picker.node.inert=true;feedback.hidden=true;
              try{await saveCourseClassification(loadingUser,course.id,code);if(live()){savedCode=code;classificationDirty=false;feedback.textContent=tr('Classificazione salvata.','Classification saved.');feedback.hidden=false;if(embedded)programmeCallbacks?.onClassification?.(code);return true}return false}
              catch{if(live()){feedback.textContent=tr('Classificazione non salvata. Verifica le autorizzazioni e le domande associate al corso.','Classification not saved. Check permissions and questions associated with this course.');feedback.hidden=false}return false}
              finally{if(live()){busy=false;picker.node.inert=false;saveTag.disabled=false;saveTag.hidden=picker.value===savedCode}}
            };
            const saveTag=command(tr('Salva classificazione','Save classification'),'check',saveClassification);
            if(embedded)savePendingClassification=saveClassification;
            saveTag.hidden=true;
            const picker=createCourseTypePicker({h,icon,tr,types,value:savedCode,shortLabel:true,disabled:!course.owner,onChange:code=>{saveTag.hidden=code===savedCode;feedback.hidden=true;if(embedded)classificationDirty=code!==savedCode}});
            redraw(classification,picker.node,course.owner?saveTag:null,feedback);
          }catch{if(live())redraw(classification,notice(tr('Classificazione non disponibile.','Classification unavailable.'),true),command(tr('Riprova','Retry'),'refresh-cw',loadClassification))}
        }
        void loadClassification();
      }
      function dragHandle(kind,id,moduleId=null){
        const rowSelector=kind==='module'?'.teacher-module-head':'.teacher-lesson-row';
        const scope=()=>handle.closest('.teacher-builder-modules');
        const target=e=>{
          const el=document.elementFromPoint(e.clientX,e.clientY)?.closest(rowSelector);
          if(!el||!scope()?.contains(el)||el.dataset.teacherItem===id||kind==='lesson'&&el.dataset.teacherModule!==moduleId)return null;
          return {el,id:el.dataset.teacherItem,after:e.clientY>=el.getBoundingClientRect().top+el.getBoundingClientRect().height/2};
        };
        const clearMarks=()=>scope()?.querySelectorAll('[data-teacher-drop],[data-teacher-dragging]').forEach(el=>{delete el.dataset.teacherDrop;delete el.dataset.teacherDragging});
        const handle=createReorderGrip({h,icon,label:tr('Trascina per riordinare','Drag to reorder'),className:'teacher-builder-grip',enabled:()=>!busy&&current(),findTarget:target,onClear:clearMarks,
          onMove:e=>{
            clearMarks();handle.closest(rowSelector).dataset.teacherDragging='true';
            if(e.clientY<48)window.scrollBy(0,-18);else if(e.clientY>window.innerHeight-48)window.scrollBy(0,18);
            const t=target(e);if(t)t.el.dataset.teacherDrop=t.after?'after':'before';
          },
          onDrop:t=>{try{const next=reorderCourseItem(working,kind,id,t.id,t.after);if(next!==working){working=next;markDirty();paintModules();state.textContent=tr('Ordine aggiornato. Salva per confermare.','Order updated. Save to confirm.')}}catch(e){state.textContent=errors(e.code)}}
        });
        return handle;
      }
      function recap(m){return renderModuleRecap({h,icon,tr,course:working,moduleId:m.id,contentLocale,language:language()})}
      function paintModules(focusId=null){
        if(!Array.isArray(working.modules)){redraw(modules,notice(errors('invalid-modules'),true));return}
        const move=(id,delta)=>{if(busy)return;working=moveCourseModule(working,id,delta);markDirty();paintModules(id)};
        const remove=id=>{if(busy)return;try{working=removeCourseModule(working,id);collapsed.delete(id);markDirty();paintModules()}catch(e){state.textContent=errors(e.code)}};
        const add=()=>{if(busy)return;try{const id='module-'+globalThis.crypto.randomUUID();working=appendCourseModule(working,id);collapsed.delete(id);markDirty();paintModules(id)}catch(e){state.textContent=errors(e.code)}};
        const pending=studioDocuments(working);
        const lessonEditAllowed=!!row&&!!onEditLesson;
        const moveLesson=(id,delta)=>{if(busy)return;try{working=moveCourseLesson(working,id,delta);markDirty();paintModules();modules.querySelector('#teacher-lesson-'+id)?.focus()}catch(e){state.textContent=errors(e.code)}};
        const cards=working.modules.map((m,i)=>{
          const list=working.lessons.filter(l=>l.moduleId===m.id),closed=collapsed.has(m.id);const drafts=pending.filter(d=>d.moduleId===m.id&&!list.some(l=>l.id===d.id));
          const input=h('input',{id:'module-'+m.id+'-'+contentLocale,type:'text',maxlength:12000,lang:contentLocale,'aria-label':tr('Titolo modulo ','Module title ')+(i+1),'aria-required':'true',placeholder:tr('Titolo del modulo','Module title'),onInput:e=>{working=renameCourseModule(working,m.id,contentLocale,e.target.value);markDirty()}});
          input.value=m.title?.[contentLocale]||'';
          const toggleLabel=closed?tr('Espandi lezioni','Expand lessons'):tr('Comprimi lezioni','Collapse lessons');
          return h('section',{class:'teacher-module','data-programme-module':m.id},
            h('div',{class:'teacher-module-head','data-teacher-item':m.id},
              dragHandle('module',m.id),h('span',{class:'teacher-module-number','aria-hidden':'true'},String(i+1).padStart(2,'0')),
              h('div',{class:'teacher-module-name'},input),
              h('div',{class:'teacher-builder-tools teacher-hover-tools'},
                tool(tr('Sposta modulo su','Move module up'),'arrow-up',()=>move(m.id,-1),i===0),
                tool(tr('Sposta modulo giù','Move module down'),'arrow-down',()=>move(m.id,1),i===working.modules.length-1),
                tool(tr('Elimina modulo vuoto','Remove empty module'),'trash-2',()=>remove(m.id),moduleReferenced(working,m.id),{class:'btn atelier-icon-button teacher-builder-tool teacher-builder-danger'})
              ),tool(toggleLabel,closed?'chevron-right':'chevron-down',()=>{if(busy)return;if(closed)collapsed.delete(m.id);else collapsed.add(m.id);paintModules();modules.querySelector('#teacher-module-toggle-'+m.id)?.focus()},false,{id:'teacher-module-toggle-'+m.id,'aria-expanded':String(!closed),'aria-controls':'teacher-module-lessons-'+m.id,class:'btn atelier-icon-button teacher-builder-tool teacher-module-toggle'})
            ),
            h('div',{id:'teacher-module-lessons-'+m.id,class:'teacher-module-lessons',hidden:closed},
              list.map((l,j)=>h('div',{class:'teacher-lesson-row','data-teacher-item':l.id,'data-teacher-module':m.id},
                dragHandle('lesson',l.id,m.id),h('span',{class:'teacher-lesson-marker','aria-hidden':'true'},icon('book-open')),
                h('div',{class:'teacher-lesson-name'},h('strong',{id:'teacher-lesson-'+l.id,tabindex:'-1',lang:contentLocale},pending.find(d=>d.id===l.id)?.title?.[contentLocale]||l.title?.[contentLocale]||tr('Lezione senza titolo','Untitled lesson')),pending.some(d=>d.id===l.id)?h('span',{class:'small muted'},tr('Da completare','To complete')):null),
                h('div',{class:'teacher-builder-tools teacher-hover-tools'},
                  tool(tr('Sposta lezione su','Move lesson up'),'arrow-up',()=>moveLesson(l.id,-1),j===0),
                  tool(tr('Sposta lezione giù','Move lesson down'),'arrow-down',()=>moveLesson(l.id,1),j===list.length-1),
                  lessonEditAllowed?tool(tr('Modifica lezione','Edit lesson'),'pencil',()=>editLesson(l.id,m.id)):null
                )
              )),
              drafts.map(d=>h('div',{class:'teacher-lesson-row'},h('span',{class:'teacher-lesson-marker','aria-hidden':'true'},icon('pencil')),h('div',{class:'teacher-lesson-name'},h('strong',{},d.title?.[contentLocale]||tr('Nuova lezione senza titolo','New untitled lesson')),h('span',{class:'small muted'},tr('Da completare','To complete'))),command(tr('Completa','Complete'),'pencil',()=>editLesson(d.id,m.id)))),
              !list.length&&!drafts.length?h('p',{class:'teacher-module-empty small muted'},tr('Nessuna lezione','No lessons')):null,
              lessonEditAllowed?command(tr('Nuova lezione','New lesson'),'plus',()=>editLesson(null,m.id),false,{class:'btn teacher-command teacher-add-lesson'}):null
            ),recap(m)
          );
        });
        redraw(modules,h('div',{class:'teacher-builder-section-head reader-step-header reader-step-header-content'},h('h3',{},icon('list-checks'),tr('Moduli e lezioni','Modules and lessons')),ui.headerTextCommand(tr('Aggiungi modulo','Add module'),add,'plus',{disabled:working.modules.length>=100})),
          cards.length?cards:h('p',{class:'teacher-module-empty small muted'},tr('Aggiungi il primo modulo per strutturare il corso.','Add the first module to structure the course.')),
          !row?h('p',{class:'small muted'},tr('Salva la bozza per iniziare a creare lezioni nello Studio.','Save the draft to start creating lessons in Studio.')):null);
        if(focusId)modules.querySelector('#module-'+focusId+'-'+contentLocale)?.focus();
      }
      async function editLesson(lessonId,moduleId=null){
        if(!row||busy||!current()||!canEdit())return;
        if(dirty||classificationDirty){state.textContent=tr('Salva le modifiche del corso prima di aprire lo Studio.','Save course changes before opening Studio.');return}
        if(!onEditLesson)return;
        busy=true;
        try{await onEditLesson(org,row,lessonId,moduleId,user)}
        catch(e){if(current())state.textContent=errors(e.code)}
        finally{if(current())busy=false}
      }
      async function discardLesson(id){
        if(!row||busy||!current()||!canEdit())return;
        if(dirty||classificationDirty){state.textContent=tr('Salva le modifiche del corso prima di eliminare la lezione in lavorazione.','Save course changes before discarding the unfinished lesson.');return}
        if(!globalThis.confirm(tr('Eliminare le modifiche della lezione non applicate? Le lezioni già salvate nel corso non cambieranno.','Discard unapplied lesson changes? Existing course lessons will remain unchanged.')))return;
        const organization=org,token=request;busy=true;
        try{
          const payload=discardStudioDocument(working,id);
          const saved=await service.saveDraft(organization,row.id,courseId,row.revision,payload);
          if(!same(organization,token))return;
          busy=false;openForm(saved,true);if(embedded)programmeCallbacks?.onSaved?.(saved);if(mode==='legacy')await loadDrafts(organization,token);
        }catch(e){if(same(organization,token))state.textContent=errors(e.code)}
        finally{if(same(organization,token))busy=false}
      }
      const issueLabels={translation:tr('Testo obbligatorio mancante','Required text missing'),noSteps:tr('Nessuno step','No steps'),finalLast:tr('Test finale mancante o fuori posizione','Missing or misplaced final test'),firstTheory:tr('La lezione deve iniziare con contenuto didattico','Teaching content must come first'),questionMissing:tr('Domanda da selezionare','Select a question'),questionDuplicate:tr('Domanda ripetuta','Repeated question'),termMissing:tr('Concetto da collegare','Link a concept'),sourceMissing:tr('Fonte mancante','Missing source'),imageMissing:tr('Immagine mancante','Missing image'),solution:tr('Risposta corretta o opzioni mancanti','Missing answer or options'),noBlocks:tr('Step senza contenuti','Empty step'),invalidBlock:tr('Blocco non valido','Invalid block'),invalidStep:tr('Step non valido','Invalid step'),moduleMissing:tr('Modulo mancante','Missing module'),baseConflict:tr('Versione della lezione non corrispondente','Lesson version mismatch'),resourceConflict:tr('Risorsa duplicata','Duplicate resource'),duplicateOption:tr('Risposte duplicate','Duplicate answers'),tableShape:tr('Tabella incompleta','Incomplete table'),limit:tr('Limite del formato superato','Format limit exceeded')};
      function pendingProblems(d){
        try{const {course}=splitStudioPayload(working);const problems=diagnose(course,d).filter(x=>x.severity==='error');return problems.map(p=>{const step=d.steps.find(s=>s.id===p.step);return [step?(step.title?.[contentLocale]||tr('Step','Step')+' '+(d.steps.indexOf(step)+1)):null,issueLabels[p.code]||p.code,p.path].filter(Boolean).join(' · ')})}catch{return [tr('Documento di lavoro non valido.','Invalid working document.')]}
      }
      function validateForSave(payload){try{if(payload.courseInfo)parseCourseInfo(payload.courseInfo);const valid=v=>v&&['it','en'].every(l=>typeof v[l]==='string'&&v[l].length<=12000);if(!valid(payload.title)||!valid(payload.description)||!Array.isArray(payload.modules)||payload.modules.some(m=>!valid(m.title)))throw Error('invalid-draft');return true}catch(e){state.textContent=errors(e.code||'invalid-draft');return false}}
      const save=ui.submitCommand(tr('Salva','Save'),'save');
      const cancel=tool(mode==='editor'?tr('Torna al corso','Back to course'):tr('Torna alle bozze','Back to drafts'),'arrow-left',()=>{if(!busy&&canLeave()){dirty=false;editing=null;if(mode==='editor'&&onBack){onBack();return}redraw(editor);tabButtons.drafts?.focus()}},false,{class:'btn teacher-command back-link'});
      const publicationCheck=h('section',{class:'teacher-publication-check teacher-builder-block'});
      let validationTimer=null;
      function markDirty(){dirty=true;if(validationTimer!==null)clearTimeout(validationTimer);validationTimer=setTimeout(()=>{validationTimer=null;if(current()&&editing===row&&publicationCheck.isConnected)checkPublication()},350);}
      function checkPublication(expand=false){
        if(validationTimer!==null){clearTimeout(validationTimer);validationTimer=null}
        const issues=[];
        let canonicalCourse=null,pending=[];
        try{const split=splitStudioPayload(working);canonicalCourse=split.course;pending=split.documents}catch{}
        const pendingIds=new Set(pending.map(d=>d.id));
        const add=(label,fn=null)=>issues.push(h('div',{class:'teacher-publication-issue'},icon('circle-alert'),h('span',{},label),fn?command(tr('Correggi','Fix'),'pencil',fn):null));
        const addLesson=(d,problems,isPending=false)=>issues.push(h('div',{class:'teacher-publication-issue teacher-publication-lesson'},icon('circle-alert'),h('div',{class:'teacher-publication-copy'},h('strong',{},loc(d.title)||d.id),h('ul',{},problems.map(problem=>h('li',{},problem)))),h('div',{class:'teacher-builder-tools'},command(tr('Correggi','Fix'),'pencil',()=>editLesson(d.id,d.moduleId)),isPending?tool(tr('Elimina modifiche','Discard changes'),'trash-2',()=>discardLesson(d.id)):null)));
        if(dirty||classificationDirty)add(tr('Salva le modifiche del programma.','Save programme changes.'),()=>form.requestSubmit());
        for(const [locale] of locales){
          for(const key of ['title','description'])if(!working[key]?.[locale]?.trim())add((key==='title'?tr('Titolo mancante','Missing title'):tr('Descrizione mancante','Missing description'))+' · '+contentName(locale),()=>{contentLocale=locale;languageSelect.value=locale;paintMetadata();paintModules();metadata.querySelector('#teacher-'+key)?.focus()});
          for(const m of working.modules||[])if(!m.title?.[locale]?.trim())add(tr('Titolo modulo mancante: ','Missing module title: ')+(loc(m.title)||m.id)+' · '+contentName(locale),()=>{contentLocale=locale;languageSelect.value=locale;paintMetadata();paintModules(m.id)});
        }
        if(!working.modules?.length)add(tr('Aggiungi almeno un modulo.','Add at least one module.'));
        if(!working.lessons?.length)add(tr('Aggiungi almeno una lezione completa.','Add at least one complete lesson.'));
        for(const m of working.modules||[])if(!working.lessons.some(l=>l.moduleId===m.id)&&!pending.some(d=>d.moduleId===m.id))add(tr('Modulo senza lezioni: ','Module without lessons: ')+(loc(m.title)||m.id),()=>{collapsed.delete(m.id);paintModules(m.id)});
        for(const d of pending){
          const problems=pendingProblems(d);
          addLesson(d,problems.length?problems:[tr('Apri e salva la lezione nel programma.','Open and save the lesson into the programme.')],true);
        }
        for(const l of working.lessons||[]){
          if(pendingIds.has(l.id))continue;
          if(!working.readerLessons?.[l.id]){addLesson(l,[tr('Lezione senza Reader completo.','Lesson without complete Reader.')]);continue}
          try{
            if(!canonicalCourse)throw Error('invalid-course');
            const d=lessonDraft(canonicalCourse,l,'blank');
            const problems=diagnose(canonicalCourse,d).filter(x=>x.severity==='error').map(issue=>{const step=d.steps.find(s=>s.id===issue.step);return [step?loc(step.title):null,issueLabels[issue.code]||issue.code,issue.path].filter(Boolean).join(' · ')});
            if(problems.length)addLesson(l,problems);
          }catch{addLesson(l,[tr('Verifica i contenuti della lezione.','Check lesson contents.')])}
        }
        if(!canonicalCourse)add(tr('Impossibile leggere il programma completo.','Unable to read the complete programme.'));
        if(!issues.length){try{prepareCourseRelease(working,'practice-only')}catch(e){add(errors(e.code))}}
        const wasOpen=publicationCheck.querySelector('.teacher-validation-details')?.open||false;
        const summary=issues.length?issues.length+' '+tr(issues.length===1?'elemento da completare':'elementi da completare',issues.length===1?'item to complete':'items to complete'):tr('Nessun problema','No issues');
        const details=issues.length?accordion(summary,h('div',{class:'teacher-publication-body'},issues)):null;
        if(details){details.classList.add('teacher-validation-details');details.open=expand||wasOpen}
        redraw(publicationCheck,h('div',{class:'teacher-builder-section-head reader-step-header reader-step-header-content'},h('h3',{},icon('clipboard-check'),tr('Verifica del programma','Programme validation'))),details||h('p',{class:'teacher-validation-ready',role:'status'},icon('check-circle'),tr('Il programma supera la verifica strutturale.','Programme passes structural validation.')));
        return !issues.length;
      }
      const publishDraft=row?command(tr('Pubblica','Publish'),'upload',async()=>{
        if(busy||!current())return;if(!checkPublication(true)){publicationCheck.scrollIntoView({block:'nearest'});return}
        if(!globalThis.confirm(tr('Confermi che il materiale è autorizzato alla diffusione e che tutte le domande sono esercitazioni, senza risposte di esami riservati?','Confirm that distribution is authorized and all questions are practice questions, with no confidential examination answers.')))return;
        const id=org,token=request;busy=true;publishDraft.disabled=true;
        try{
          await service.publishDraft(id,row.id,row.revision,true);
          if(!same(id,token))return;
          dirty=false;editing=null;
          if(embedded){busy=false;programmeCallbacks?.onPublished?.();return}
          redraw(editor,notice(tr('Versione pubblicata. Le edizioni esistenti conservano la propria versione.','Version published. Existing editions keep their version.')));
          if(mode==='legacy')await Promise.all([loadDrafts(id,token),loadVersions(id,token)]);else if(onBack)editor.append(actions(btn(tr('Organizza un’edizione','Organise an edition'),onPublished||onBack,true,'users'),btn(tr('Torna al corso','Back to course'),onBack,false,'arrow-left')));
        }catch(e){if(same(id,token))state.textContent=errors(e.code)}
        finally{if(same(id,token)){busy=false;publishDraft.disabled=false}}
      }):null;
      async function saveProgramme(close=false){
        if(busy||!current())return false;
        if(embedded&&classificationDirty&&!(await savePendingClassification()))return false;
        if(!current()||busy)return false;
        if(close&&!dirty)return true;
        const id=org,token=request;
        const trim=value=>typeof value==='string'?value.trim():value;
        const payload={...working,title:Object.fromEntries(Object.entries(working.title||{}).map(([k,v])=>[k,trim(v)])),description:Object.fromEntries(Object.entries(working.description||{}).map(([k,v])=>[k,trim(v)]))};
        if(!validateForSave(payload))return false;
        busy=true;
        const controls=[...form.querySelectorAll('input,textarea,button,select')].map(el=>[el,el.disabled]);
        controls.forEach(([el])=>{el.disabled=true});
        try{
          const saved=editing?await service.saveDraft(id,editing.id,courseId,editing.revision,payload):await service.createDraft(id,courseId,payload);
          if(!same(id,token))return false;
          dirty=false;busy=false;
          if(embedded)programmeCallbacks?.onSaved?.(saved);
          if(!close){openForm(saved,true);editor.querySelector('.teacher-builder-status').textContent=tr('Programma salvato.','Programme saved.');if(mode==='legacy')await loadDrafts(id,token)}
          return true;
        }catch(e){if(same(id,token))state.textContent=errors(e.code);return false}
        finally{if(same(id,token)){busy=false;controls.forEach(([el,disabled])=>{el.disabled=disabled})}}
      }
      if(embedded)finishProgramme=()=>saveProgramme(true);
      const form=h('form',{class:'teacher-editor-form stack',onSubmit:e=>{e.preventDefault();void saveProgramme()}},embedded?null:h('div',{class:'teacher-builder-bar'},
        h('div',{class:'teacher-builder-heading'},cancel,h('div',{class:'teacher-builder-heading-copy'},h('h2',{},loc(working.title)||tr('Nuovo corso','New course')),h('span',{class:'small muted'},tr('Modifica programma','Edit programme')))),
        ),
      h('section',{class:'teacher-builder-block','aria-label':tr('Dati del corso','Course details')},embedded?null:h('div',{class:'teacher-builder-section-head reader-step-header reader-step-header-content'},h('h3',{},icon('file-text'),tr('Dati del corso','Course details'))),metadata),
      publicationCheck,modules,h('footer',{class:'teacher-builder-footer'},state,ui.endActions(publishDraft,save)));
      try{paintMetadata();paintModules();checkPublication()}catch(e){save.disabled=true;state.textContent=errors(e.code)}
      redraw(editor,form);if(!embedded)metadata.querySelector('#teacher-title')?.focus();
    }
    function listRow(label,meta,control){return h('div',{class:'list-row'},h('div',{class:'stack compact'},h('strong',{},label),h('span',{class:'small muted'},meta)),control)}
    async function loadDrafts(id,token,offset=0){
      if(!same(id,token))return;
      newDraft.disabled=true;redraw(draftList,notice(tr('Caricamento bozze…','Loading drafts…'),false,'inline'));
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
      redraw(releaseList,notice(tr('Caricamento versioni…','Loading versions…'),false,'inline'));
      try{
        const rows=await service.listVersions(id,offset,courseScope?.courseId??null);
        if(!same(id,token))return;
        const adopt=async row=>{
          if(busy||!same(id,token)||!canLeave()||!canEdit())return;
          if(!globalThis.confirm(tr('Crea una bozza modificabile da questa versione, senza alterare il catalogo?','Create an editable draft from this version without altering the catalogue?')))return;
          busy=true;
          try{const saved=await service.adoptVersion(id,row.id);if(same(id,token)){busy=false;dirty=false;openForm(saved,true);await loadDrafts(id,token)}}
          catch(e){if(same(id,token))releaseList.append(notice(errors(e.code),true))}
          finally{if(same(id,token))busy=false}
        };
        redraw(releaseList,rows.length?rows.map(row=>courseCard(loc(row.title)||row.course_id,tr('Versione ','Version ')+row.course_version,'book-open',({published:tr('Pubblicato','Published'),draft:tr('Importato in bozza','Imported draft'),archived:tr('Archiviato','Archived')}[row.status]||row.status),row.status==='published'?'success':row.status==='draft'?'draft':'neutral',canEdit()&&mode==='legacy'&&['draft','published'].includes(row.status)?cardAction(tr('Crea bozza','Create draft'),()=>adopt(row),'copy'):null)):empty('book-open',tr('Nessun corso disponibile','No courses available'),tr('Qui compariranno le versioni dei corsi a cui hai accesso.','Course versions you can access will appear here.')),
          pagination(offset,rows.length,n=>loadVersions(id,token,n)));
      }catch(e){if(same(id,token))redraw(releaseList,notice(errors(e.code),true),btn(tr('Riprova','Retry'),()=>loadVersions(id,token,offset)))}
    }
    const reviewStatus=s=>({submitted:tr('In revisione','Under review'),approved:tr('Approvato','Approved'),rejected:tr('Rifiutato','Rejected'),withdrawn:tr('Ritirato','Withdrawn'),published:tr('Pubblicato','Published')})[s]||s;
    async function loadReviews(id,token,offset=0){
      if(!same(id,token))return;
      redraw(reviewList,notice(tr('Caricamento revisioni…','Loading reviews…'),false,'inline'));
      try{
        const rows=await service.listReviews(id,offset,courseScope?.courseId??null);
        if(!same(id,token))return;
        redraw(reviewList,rows.length?rows.map(row=>courseCard(loc(row.title)||row.course_id,tr('Revisione ','Revision ')+row.draft_revision,'clipboard-check',reviewStatus(row.status),['approved','published'].includes(row.status)?'success':row.status==='rejected'?'error':row.status==='submitted'?'draft':'neutral',cardAction(tr('Apri','Open'),()=>openReview(row,id,token),'eye'))):empty('clipboard-check',tr('Nessuna revisione','No reviews'),tr('Le richieste di revisione e le decisioni compariranno qui.','Review requests and decisions will appear here.')),
          pagination(offset,rows.length,n=>loadReviews(id,token,n)));
      }catch(e){if(same(id,token))redraw(reviewList,notice(errors(e.code),true),btn(tr('Riprova','Retry'),()=>loadReviews(id,token,offset)))}
    }
    async function openReview(summary,id,token){
      if(busy||!same(id,token)||!canLeave())return;
      busy=true;redraw(reviewDetail,notice(tr('Caricamento…','Loading…'),false,'inline'));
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
          try{const d=await service.loadDraft(id,r.draft_id);const next=await service.restoreReview(id,d.id,d.revision,r.id);if(same(id,token)){dirty=false;busy=false;redraw(reviewDetail);openForm(next,true);if(mode==='legacy')await loadDrafts(id,token)}}
          catch(e){if(same(id,token))feedback.textContent=errors(e.code)}
          finally{if(same(id,token))busy=false}
        };
        redraw(reviewDetail,h('h3',{},loc(r.payload?.title)||r.course_id),notice(reviewStatus(r.status)+' · '+tr('Revisione ','Revision ')+r.draft_revision),
          valid?notice(tr('Validazione strutturale superata.','Structural validation passed.')):notice(problem,true),
          r.review_note?h('p',{},r.review_note):null,
          h('h4',{},tr('Lezioni della revisione','Reviewed lessons')),
          lessons.map(l=>listRow(loc(l.title)||l.id,l.id,valid&&onPreview?ui.command(tr('Anteprima','Preview'),()=>{if(!busy&&same(id,token))onPreview(r.payload,l.id)},false,'eye'):null)),
          independent?h('label',{class:'stack compact'},tr('Nota di revisione','Review note'),note):null,
          feedback,actions(canPublish?btn(tr('Pubblica','Publish'),publish,true,'check'):null,independent&&valid?btn(tr('Approva','Approve'),()=>decide('approved'),true,'check'):null,independent?btn(tr('Rifiuta','Reject'),()=>decide('rejected'),false,'x'):null,canWithdraw?btn(tr('Ritira','Withdraw'),()=>decide('withdrawn'),false,'x'):null,r.status==='published'&&canEdit()&&mode==='legacy'?btn(tr('Recupera nella bozza','Restore to draft'),restore,false,'history'):null,btn(tr('Chiudi','Close'),()=>{if(!busy)redraw(reviewDetail)},false,'x')),
          r.status==='approved'&&!canPublish?notice(tr('Approvato. Un amministratore autorizzato può pubblicare la nuova versione.','Approved. An authorized administrator can publish the new version.')):null);
      }catch(e){if(same(id,token))redraw(reviewDetail,notice(errors(e.code),true))}
      finally{if(same(id,token))busy=false}
    }
    function choose(id){
      org=id;const token=++request;draftOpen++;editing=null;dirty=false;busy=false;
      redraw(editor);redraw(reviewDetail);newDraft.hidden=mode!=='legacy'||!canEdit();if(tabButtons.drafts)tabButtons.drafts.hidden=!canEdit();
      selectSection(mode==='editor'?'drafts':mode==='reviews'?'reviews':mode==='versions'?'courses':canEdit()?'courses':'reviews',true);
      if(mode==='legacy'&&canEdit())loadDrafts(id,token);else redraw(draftList);if(mode==='legacy'||mode==='versions')loadVersions(id,token);/* Historical release receipts are retained; no approval queue is loaded. */
    }
    async function start(){
      try{
        if(embedded){
          busy=true;finishProgramme=null;
          const access=await service.access();if(!current())return;
          const scope=courseScope,member=access.organizations.find(o=>o.id===scope?.org&&['teacher','admin'].includes(o.role));
          if(!member||access.user!==scope?.user||!scope.courseId||!scope.draftId&&!scope.versionId)throw Object.assign(Error('forbidden'),{code:'forbidden'});
          user=access.user;org=member.id;roles=new Map([[org,member.role]]);const token=++request;
          const row=scope.draftId?await service.loadDraft(org,scope.draftId):await service.adoptVersion(org,scope.versionId);
          if(!same(org,token))return;
          if(!row||row.course_id!==scope.courseId||row.organization_id!==org)throw Object.assign(Error('draft-unavailable'),{code:'draft-unavailable'});
          busy=false;redraw(body,editor);programmeCallbacks?.onSaved?.(row);openForm(row,true);return;
        }
        if(mode==='bank'){
          const access=await service.access();if(!current())return;user=access.user;
          const selectedOrg=access.organizations.find(o=>o.id===courseScope?.org&&['admin','teacher'].includes(o.role));
          if(!selectedOrg||courseScope?.user!==user||!courseScope?.courseUid){redraw(body,notice(errors('forbidden'),true));return}
          org=selectedOrg.id;redraw(body,createQuestionBankPanel({h,btn,icon,actions,language,service,org,role:selectedOrg.role,current,refreshIcons,setBusy:value=>{if(current())busy=value},setDirty:value=>{if(current())dirty=value},courseUid:courseScope.courseUid,reviewOnly:false,showReviewQueue:false}));return;
        }
        const access=await service.access();if(!current())return;user=access.user;const orgs=access.organizations.filter(o=>['admin','teacher'].includes(o.role));if(!orgs.length){redraw(body,notice(errors('forbidden'),true));return}roles=new Map(orgs.map(o=>[o.id,o.role]));
        const select=h('select',{id:'teacher-organization',class:'teacher-organization-select',onChange:e=>{if(busy||!canLeave()){e.target.value=org;return}choose(e.target.value)}},orgs.map(o=>h('option',{value:o.id},o.name)));
        const orgControl=h('label',{class:'teacher-organization',for:'teacher-organization'},h('span',{class:'teacher-symbol','aria-hidden':'true'},icon('users')),h('span',{class:'teacher-org-copy'},h('span',{class:'small muted'},tr('Organizzazione','Organization')),select));
        const navigation=h('nav',{class:'teacher-tabs','aria-label':tr('Versioni','Versions')},mode==='legacy'||mode==='versions'?navButton('courses',tr('Versioni','Versions'),'book-open'):null,mode==='legacy'?navButton('drafts',tr('Bozze','Drafts'),'pencil'):null,null);
        redraw(body,mode==='legacy'||mode==='reviews'&&orgs.length>1?h('div',{class:'teacher-toolbar'},orgs.length>1?orgControl:null,mode==='legacy'?newDraft:null):null,mode==='legacy'||mode==='versions'?navigation:null,releaseSection,draftSection,reviewSection);
        redraw(releaseSection,mode==='versions'&&readerDocument?readerDocument(readerHeader(tr('Versioni pubblicate','Published versions'),null,null,'teacher-courses-title'),[h('p',{class:'small muted'},tr('Le edizioni restano associate alla versione scelta.','Editions remain pinned to their selected version.')),releaseList],{class:'teacher-reader-section'}):[sectionTitle('teacher-courses-title',tr('Versioni pubblicate','Published versions'),tr('Le edizioni restano associate alla versione scelta.','Editions remain pinned to their selected version.')),releaseList]);
        redraw(draftSection,sectionTitle('teacher-drafts-title',tr('Bozze dei corsi','Course drafts'),tr('Crea, modifica e prepara i tuoi materiali didattici.','Create, edit and prepare your teaching materials.')),editor,draftList);
        redraw(reviewSection,mode!=='legacy'&&readerDocument?readerDocument(readerHeader(tr('Revisioni','Reviews'),null,null,'teacher-reviews-title'),[h('p',{class:'small muted'},tr('Consulta lo stato e lo storico delle revisioni.','View review status and history.')),reviewDetail,reviewList],{class:'teacher-reader-section'}):[sectionTitle('teacher-reviews-title',tr('Revisioni','Reviews'),tr('Consulta lo stato e lo storico delle revisioni.','View review status and history.')),reviewDetail,reviewList]);
        const resume=takeResume?.(user);
        const target=resume&&roles.has(resume.org)&&['teacher','admin'].includes(roles.get(resume.org))?resume:null;
        if(mode==='editor'&&!target||mode==='versions'&&(!courseScope||courseScope.user!==user||!roles.has(courseScope.org))){redraw(body,notice(tr('Apri il corso da I miei corsi.','Open the course from My courses.')),btn(tr('Torna ai corsi','Back to courses'),onBack,false,'arrow-left'));return}
        const chosen=target?.org||courseScope?.org||orgs[0].id;select.value=chosen;choose(chosen);
        if(target&&mode!=='versions'&&mode!=='reviews'){
          const token=request;busy=true;
          try{const row=await service.loadDraft(chosen,target.id);if(same(chosen,token)){busy=false;openForm(row,true)}}
          catch(e){if(same(chosen,token))redraw(editor,notice(errors(e.code),true))}
          finally{if(same(chosen,token))busy=false}
        }
      }catch(e){if(current()){busy=false;redraw(body,notice(errors(e.code),true),btn(tr('Riprova','Retry'),start))}}
    }
    start();return view;
  }
  return {render,leave,canLeave,isDirty:()=>dirty||classificationDirty,isBusy:()=>activeBusy(),finishProgramme:async()=>activeBusy()?false:finishProgramme?finishProgramme():true,openProgrammeModules:()=>programmeOpenModules()};
}

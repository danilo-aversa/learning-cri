import {courseLanguages,contentLanguage} from './course-info.js?v=2';
import {renderModuleDisclosure} from './course-programme-ui.js?v=0.7.11';
import {bindModalDialog} from './application-overlays.js?v=1';
import {newCourseQuestion,saveCourseQuestion,removeCourseQuestion,questionReferenceCount,importCourseQuestion} from './course-questions.js?v=1';
export function createCourseQuestionsPanel({h,icon,ui,course,language,loc,editable,active,save,search,copy,onSaved,refreshIcons,openModules=new Set(),initialQuery='',onQueryChange=null}){
 const tr=(it,en)=>language()==='en'?en:it,langs=courseLanguages(course);
 const root=h('div',{class:'stack course-questions-panel'}),list=h('div',{class:'question-list teacher-question-groups teacher-builder-modules'}),count=h('span',{class:'small muted',role:'status'});
 const query=h('input',{type:'search',class:'search-input',placeholder:tr('Cerca domanda…','Search questions…'),'aria-label':tr('Cerca domanda','Search questions')});
 query.value=initialQuery;
 const current=()=>active()&&root.isConnected;
 const prompt=q=>loc(q.prompt)||q.id;
 const meta=q=>loc(course.modules.find(m=>m.id===q.moduleId)?.title)||null;
 const errorText=e=>({
  'question-mapping':tr('Seleziona un modulo e un concetto con una fonte valida.','Select a module and a concept with a valid source.'),
  'question-text':tr('Completa domanda e spiegazione in tutte le lingue del corso.','Complete the question and explanation in all course languages.'),
  'question-options':tr('Completa almeno due risposte e seleziona quella corretta.','Complete at least two answers and select the correct one.'),
  'question-duplicate-options':tr('Le risposte devono essere distinte.','Answers must be distinct.'),
  'question-in-use':tr('La domanda è utilizzata in una lezione. Rimuovi prima i riferimenti.','This question is used in a lesson. Remove its references first.'),
  'revision-conflict':tr('Il corso è stato modificato altrove. Chiudi e ricarica prima di riprovare.','The course changed elsewhere. Close and reload before retrying.')
 })[e?.code||e?.message]||tr('Operazione non riuscita. Riprova.','Operation failed. Retry.');
 const row=(text,action,{extra=null,glyph='circle-help'}={})=>h('button',{type:'button',class:'teacher-lesson-row teacher-question-row',onClick:action},h('span',{class:'teacher-lesson-marker','aria-hidden':'true'},icon(glyph)),h('span',{class:'teacher-lesson-name'},h('strong',{},text)),extra?h('span',{class:'teacher-question-row-meta small muted'},extra):null,h('span',{class:'teacher-question-row-action','aria-hidden':'true'},icon('notebook-pen')));
 const redrawList=()=>{
  const needle=query.value.trim().toLocaleLowerCase();
  const found=course.questions.filter(q=>[q.prompt?.it,q.prompt?.en,meta(q)].some(x=>String(x||'').toLocaleLowerCase().includes(needle)));
  count.textContent=found.length+' '+tr(found.length===1?'domanda':'domande',found.length===1?'question':'questions');
  const known=new Set(course.modules.map(m=>m.id)),groups=course.modules.map((m,i)=>({id:m.id,index:i,title:loc(m.title)||m.id,questions:found.filter(q=>q.moduleId===m.id)}));
  const unmapped=found.filter(q=>!known.has(q.moduleId));
  if(unmapped.length)groups.push({id:'__unmapped__',index:groups.length,title:tr('Senza modulo','Unassigned'),questions:unmapped});
  list.replaceChildren(...groups.filter(g=>g.questions.length).map(g=>renderModuleDisclosure({h,icon,id:g.id,index:g.index,title:g.title,open:!!needle||openModules.has(g.id),attributes:{'data-question-module':g.id},summaryExtra:h('span',{class:'teacher-question-count small muted'},g.questions.length+' '+tr(g.questions.length===1?'domanda':'domande',g.questions.length===1?'question':'questions')),rows:g.questions.map(q=>row(prompt(q),()=>openEditor(q))),onToggle:e=>{if(needle||!e.target.isConnected)return;if(e.target.open)openModules.add(g.id);else openModules.delete(g.id)}})));
  if(!found.length)list.append(h('p',{class:'muted'},tr('Nessuna domanda.','No questions.')));refreshIcons(root);
 };
 query.addEventListener('input',()=>{onQueryChange?.(query.value);redrawList()});
 function modal(title,kind='import'){
  const dialog=h('dialog',{class:'course-question-dialog course-question-dialog--'+kind,'data-management-ui':'true','aria-label':title});
  const controller=bindModalDialog(dialog),body=h('div',{class:'course-question-dialog-body stack compact'}),feedback=h('p',{class:'small muted course-question-feedback',role:'status'}),headerTools=h('div',{class:'course-question-header-tools'}),footer=h('div',{class:'course-question-dialog-footer',hidden:kind!=='editor'});
  const close=()=>{if(!state.busy)controller.close()};
  const state={busy:false,dialog,body,feedback,close,controller,headerTools,footer};
  const closeButton=ui.iconButton(tr('Chiudi','Close'),'x',close,{class:'btn atelier-icon-button course-question-header-close'});
  state.setBusy=value=>{state.busy=value;closeButton.disabled=value;body.inert=value;footer.inert=value;headerTools.inert=value};
  dialog.addEventListener('cancel',e=>{if(state.busy)e.preventDefault()});
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.append(h('header',{class:'course-question-dialog-head reader-step-header'},h('h2',{},title),h('div',{class:'course-question-header-actions'},headerTools,closeButton)),body,feedback,footer);
  root.append(dialog);refreshIcons(dialog);controller.open();return state;
 }
 function openEditor(original=null,imported=null){
  if(!current())return;
  const q=original?JSON.parse(JSON.stringify(original)):imported?importCourseQuestion(course,imported):newCourseQuestion(course);
  q.explanation??={it:'',en:''};
  const title=original?editable?tr('Modifica domanda','Edit question'):tr('Domanda','Question'):tr('Nuova domanda','New question');
  const m=modal(title,'editor');let lang=contentLanguage(course,language());
  const live=()=>current()&&m.dialog.open;
  // Textareas follow their content rather than reserving three blank lines.
  const textInput=(label,value,update,kind)=>{const input=h('textarea',{rows:1,class:'course-question-text course-question-text--'+kind,maxlength:12000,lang,placeholder:label,'aria-label':label,disabled:!editable,onInput:e=>{update(e.target.value);fit(e.target)}});input.value=value||'';return input};
  const fit=input=>{if(globalThis.CSS?.supports('field-sizing','content'))return;input.style.height='auto';input.style.height=input.scrollHeight+'px'};
  const field=(label,value,update,kind)=>textInput(label,value,update,kind);
  function renderEditor(){
   const languageChoice=langs.length>1?h('div',{class:'course-question-language actions',role:'group','aria-label':tr('Lingua del contenuto','Content language')},langs.map(l=>h('button',{type:'button',class:'btn studio-language-option','aria-label':l==='it'?'Italiano':'English','aria-pressed':String(l===lang),onClick:()=>{if(lang===l)return;lang=l;renderEditor();m.headerTools.querySelector('[aria-pressed=true]')?.focus()}},h('span',{class:'studio-language-flag flag-'+l,'aria-hidden':'true'})))):null;
   const modules=ui.choice([['',tr('Seleziona modulo','Select module')],...course.modules.map(m=>[m.id,loc(m.title)||m.id])],q.moduleId||'',{'aria-label':tr('Modulo','Module'),disabled:!editable,onChange:e=>q.moduleId=e.target.value});
   const concepts=ui.choice([['',tr('Seleziona concetto','Select concept')],...course.concepts.filter(c=>Object.hasOwn(course.sources,c.source)).map(c=>[c.id,loc(c.title)||c.id])],q.concept||'',{'aria-label':tr('Concetto verificato','Assessed concept'),disabled:!editable,onChange:e=>q.concept=e.target.value});
   const sourceText=h('p',{class:'small muted'});const source=()=>{const c=course.concepts.find(x=>x.id===q.concept),s=course.sources[c?.source];sourceText.textContent=s?[tr('Fonte: ','Source: '),loc(s.title),s.pages?' · '+s.pages:''].join(''):''};source();concepts.addEventListener('change',source);
   const section=(label,glyph,children,tools=null,variant='')=>h('section',{class:'course-question-editor-section '+variant},h('div',{class:'teacher-builder-section-head reader-step-header reader-step-header-content'},h('h3',{},icon(glyph),label),tools),h('div',{class:'course-question-section-content'},children));
   const addAnswer=editable?ui.headerCommand(tr('Aggiungi risposta','Add answer'),()=>{q.options.push({it:'',en:''});renderEditor();m.body.querySelector('.course-question-option:last-child textarea')?.focus()},'plus',{disabled:q.options.length>=8}):null;
   const answers=h('div',{class:'course-question-options',role:'group','aria-label':tr('Seleziona la risposta corretta','Select the correct answer')},q.options.map((o,i)=>{
      const label=tr('Risposta ','Answer ')+(i+1),correctLabel=tr('Risposta corretta ','Correct answer ')+(i+1);
      return h('div',{class:'course-question-option'},h('label',{class:'course-question-correct-control',title:correctLabel},h('input',{type:'radio',name:'course-question-correct','aria-label':correctLabel,checked:i===q.correct,disabled:!editable,onChange:()=>q.correct=i}),h('span',{'aria-hidden':'true'},icon('check'))),textInput(label,o[lang],v=>o[lang]=v,'answer'),editable?ui.iconButton(tr('Rimuovi risposta','Remove answer'),'x',()=>{q.options.splice(i,1);if(q.correct===i)q.correct=-1;else if(q.correct>i)q.correct--;renderEditor();m.body.querySelectorAll('.course-question-option textarea')[Math.min(i,q.options.length-1)]?.focus()},{disabled:q.options.length<=2,class:'btn atelier-icon-button course-question-remove-answer'}):null);
    }));
   const fields=h('div',{class:'course-question-editor-fields'},
    h('div',{class:'course-question-editor-main'},
     section(tr('Domanda','Question'),'circle-help',field(tr('Domanda','Question'),q.prompt[lang],v=>q.prompt[lang]=v,'prompt')),
     section(tr('Risposte','Answers'),'list-checks',[h('p',{class:'small muted course-question-answer-hint'},tr('Seleziona la risposta corretta.','Select the correct answer.')),answers],addAnswer)),
    h('div',{class:'course-question-editor-side'},
     section(tr('Spiegazione','Explanation'),'file-text',field(tr('Spiegazione della risposta','Answer explanation'),q.explanation[lang],v=>q.explanation[lang]=v,'explanation')),
     section(tr('Programma','Programme'),'link',[h('div',{class:'course-question-mapping'},ui.field(tr('Modulo','Module'),modules,{variant:'builder'}),ui.field(tr('Concetto verificato','Assessed concept'),concepts,{variant:'builder'})),sourceText,!course.modules.length||!course.concepts.length?h('p',{class:'small muted'},tr('Il programma deve contenere almeno un modulo e un concetto con fonte.','The programme needs at least one module and a sourced concept.')):null])));
   const remove=editable&&original?ui.command(tr('Elimina','Delete'),async()=>{
    if(!live()||m.busy)return;try{const next=removeCourseQuestion(course,original.id);if(!confirm(tr('Eliminare questa domanda dal corso?','Delete this question from the course?')))return;await commit(next)}catch(e){if(live())m.feedback.textContent=errorText(e)}
   },false,'trash-2',{disabled:questionReferenceCount(course,original.id)>0,title:questionReferenceCount(course,original.id)>0?tr('Domanda utilizzata nelle lezioni','Question used in lessons'):tr('Elimina','Delete')}):null;
   const form=h('form',{id:'course-question-editor-form',class:'course-question-editor-form',onSubmit:async e=>{e.preventDefault();if(!live()||m.busy||!editable)return;try{await commit(saveCourseQuestion(course,q,original?.id??null))}catch(e){if(live())m.feedback.textContent=errorText(e)}}},fields);
   m.headerTools.replaceChildren(...(languageChoice?[languageChoice]:[]));
   m.footer.replaceChildren(remove||h('span',{}),ui.endActions(ui.command(tr('Annulla','Cancel'),m.close,false,'x'),editable?ui.submitCommand(tr('Salva','Save'),'save',{form:'course-question-editor-form'}):null));
   m.body.replaceChildren(form);for(const input of m.body.querySelectorAll('textarea'))fit(input);refreshIcons(m.dialog);
  }
  async function commit(next){
   if(m.busy||!live())return;m.setBusy(true);m.feedback.textContent=tr('Salvataggio…','Saving…');
   try{await save(next);if(!live())return;openModules.add(q.moduleId);m.setBusy(false);m.close();await onSaved()}
   catch(e){if(live()){m.setBusy(false);m.feedback.textContent=errorText(e)}}
  }
  renderEditor();
 }
 function openImport(){
  if(!current()||!editable)return;
  const m=modal(tr('Importa domanda','Import question'));let seq=0,after=null,history=[],rows=null;
  const input=h('input',{type:'search',class:'search-input',maxlength:200,placeholder:tr('Cerca nella banca domande…','Search the question bank…'),'aria-label':tr('Cerca nella banca domande','Search the question bank')});
  const similar=h('input',{type:'checkbox'}),results=h('div',{class:'stack compact course-question-import-results'});
  const live=()=>current()&&m.dialog.open;
  async function load(cursor=null,previous=[]){
   if(!live())return;const ticket=++seq;m.setBusy(true);m.feedback.textContent=tr('Caricamento…','Loading…');
   try{const found=await search(input.value.trim(),cursor,similar.checked);if(!live()||ticket!==seq)return;rows=found;after=cursor;history=previous;draw()}
   catch(e){if(live()&&ticket===seq)m.feedback.textContent=errorText(e)}
   finally{if(live()&&ticket===seq)m.setBusy(false)}
  }
  async function select(row){
   if(!live()||m.busy)return;const ticket=++seq;m.setBusy(true);m.feedback.textContent=tr('Importazione…','Importing…');
   try{const imported=await copy(row.id,row.revisionId);if(!live()||ticket!==seq)return;m.setBusy(false);m.close();openEditor(null,imported)}
   catch(e){if(live()&&ticket===seq)m.feedback.textContent=errorText(e)}
   finally{if(live()&&ticket===seq)m.setBusy(false)}
  }
  function draw(){
   m.feedback.textContent='';
   results.replaceChildren(rows?.length?h('div',{class:'teacher-module'},h('div',{class:'teacher-module-lessons teacher-question-import-list'},rows.map(candidate=>row(loc(candidate.prompt),()=>select(candidate),{extra:[candidate.courseType?.toUpperCase(),candidate.similar?tr('Simile','Similar'):null].filter(Boolean).join(' · '),glyph:'download'})))):h('p',{class:'muted'},tr('Nessuna domanda disponibile.','No questions available.')),
    ui.endActions(history.length?ui.command(tr('Indietro','Previous'),()=>load(history.at(-1),history.slice(0,-1)),false,'chevron-left'):null,rows?.length===30?ui.command(tr('Avanti','Next'),()=>load(rows.at(-1).id,[...history,after]),false,'chevron-right'):null));
   refreshIcons(m.dialog);
  }
  similar.addEventListener('change',()=>load());
  m.body.append(ui.searchControl(input,{submitLabel:tr('Cerca','Search'),onSubmit:()=>load()}),h('label',{class:'studio-check'},similar,tr('Mostra anche domande simili','Show similar questions too')),results);
  refreshIcons(m.dialog);void load();
 }
 root.append(h('div',{class:'teacher-questions-toolbar'},ui.searchControl(query),count,editable?ui.endActions(ui.command(tr('Importa domanda','Import question'),openImport,false,'download'),ui.command(tr('Nuova domanda','New question'),()=>openEditor(),true,'plus')):null),list);
 redrawList();return root;
}

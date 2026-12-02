import {courseLanguages,contentLanguage} from './course-info.js?v=2';
import {renderModuleDisclosure} from './course-programme-ui.js?v=0.7.11';
import {bindModalDialog} from './application-overlays.js?v=1';
import {newCourseQuestion,saveCourseQuestion,removeCourseQuestion,questionReferenceCount,importCourseQuestion,normalizeQuestionTag,questionTagKey,questionTags,validQuestionTags} from './course-questions.js?v=0.7.15';
export function createCourseQuestionsPanel({h,icon,ui,course,language,loc,editable,active,save,search,copy,onSaved,refreshIcons,suggestTags=async()=>[],openModules=new Set(),initialQuery='',onQueryChange=null}){
 const tr=(it,en)=>language()==='en'?en:it,langs=courseLanguages(course);
 const root=h('div',{class:'stack course-questions-panel'}),list=h('div',{class:'question-list teacher-question-groups teacher-builder-modules'}),count=h('span',{class:'small muted',role:'status'});
 const query=h('input',{type:'search',class:'search-input',placeholder:tr('Cerca domanda…','Search questions…'),'aria-label':tr('Cerca domanda','Search questions')});
 query.value=initialQuery;
 const current=()=>active()&&root.isConnected;
 const prompt=q=>loc(q.prompt)||q.id;
 const meta=q=>loc(course.modules.find(m=>m.id===q.moduleId)?.title)||null;
 const errorText=e=>({
  'question-mapping':tr('Seleziona un modulo.','Select a module.'),
  'question-tags':tr('Aggiungi almeno un tag (massimo 20, 120 caratteri ciascuno).','Add at least one tag (up to 20, 120 characters each).'),
  'question-text':tr('Completa domanda e spiegazione in tutte le lingue del corso.','Complete the question and explanation in all course languages.'),
  'question-options':tr('Completa almeno due risposte e seleziona quella corretta.','Complete at least two answers and select the correct one.'),
  'question-duplicate-options':tr('Le risposte devono essere distinte.','Answers must be distinct.'),
  'question-in-use':tr('La domanda è utilizzata in una lezione. Rimuovi prima i riferimenti.','This question is used in a lesson. Remove its references first.'),
  'revision-conflict':tr('Il corso è stato modificato altrove. Chiudi e ricarica prima di riprovare.','The course changed elsewhere. Close and reload before retrying.')
 })[e?.code||e?.message]||tr('Operazione non riuscita. Riprova.','Operation failed. Retry.');
 const row=(text,action,{extra=null,glyph='circle-help'}={})=>h('button',{type:'button',class:'teacher-lesson-row teacher-question-row',onClick:action},h('span',{class:'teacher-lesson-marker','aria-hidden':'true'},icon(glyph)),h('span',{class:'teacher-lesson-name'},h('strong',{},text)),extra?h('span',{class:'teacher-question-row-meta small muted'},extra):null,h('span',{class:'teacher-question-row-action','aria-hidden':'true'},icon(glyph==='download'?'download':'notebook-pen')));
 const redrawList=()=>{
  const needle=query.value.trim().toLocaleLowerCase();
  const found=course.questions.filter(q=>[q.prompt?.it,q.prompt?.en,meta(q),...questionTags(course,q,language())].some(x=>String(x||'').toLocaleLowerCase().includes(needle)));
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
  const m=modal(title,'editor');let lang=contentLanguage(course,language());q.tags=questionTags(course,q,lang);
  let tagDraft='',commitTagDraft=()=>true;
  const live=()=>current()&&m.dialog.open;
  // Textareas follow their content rather than reserving three blank lines.
  const textInput=(label,value,update,kind)=>{const input=h('textarea',{rows:1,class:'course-question-text course-question-text--'+kind,maxlength:12000,lang,placeholder:label,'aria-label':label,disabled:!editable,onInput:e=>{update(e.target.value);fit(e.target)}});input.value=value||'';return input};
  const fit=input=>{if(globalThis.CSS?.supports('field-sizing','content'))return;input.style.height='auto';input.style.height=Math.ceil(input.scrollHeight+2)+'px'};
  const localTags=()=>[...course.questions.flatMap(item=>questionTags(course,item,lang)),...course.concepts.flatMap(c=>[c.title?.[lang],c.title?.it,c.title?.en])].map(normalizeQuestionTag).filter(t=>t&&t.length<=120);
  function tagControl(){
   const pills=h('div',{class:'course-question-tag-pills'}),suggestions=h('div',{class:'course-question-tag-suggestions',role:'listbox',id:'question-tag-suggestions',hidden:true});
   let matches=[],chosen=-1,seq=0,timer;
   const input=h('input',{type:'text',value:tagDraft,maxlength:120,placeholder:tr('Aggiungi tag…','Add tags…'),'aria-label':tr('Tag','Tags'),'aria-describedby':'question-tag-help',role:'combobox','aria-autocomplete':'list','aria-controls':'question-tag-suggestions','aria-expanded':'false',autocomplete:'off',disabled:!editable});
   const close=()=>{seq++;clearTimeout(timer);matches=[];chosen=-1;suggestions.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant')};
   const paintPills=()=>{pills.replaceChildren(...q.tags.map(t=>h('span',{class:'course-question-tag'},t,editable?h('button',{type:'button','aria-label':tr('Rimuovi tag ','Remove tag ')+t,onClick:()=>{q.tags=q.tags.filter(x=>x!==t);paintPills();input.focus()}},icon('x')):null)));refreshIcons(pills)};
   const add=(value,focus=true)=>{const t=normalizeQuestionTag(value);if(!t||t.length>120||!validQuestionTags([t])||q.tags.length>=20&&!q.tags.some(x=>questionTagKey(x)===questionTagKey(t)))return false;if(!q.tags.some(x=>questionTagKey(x)===questionTagKey(t)))q.tags.push(t);tagDraft='';input.value='';close();paintPills();if(focus)input.focus();m.feedback.textContent='';return true};
   commitTagDraft=()=>!normalizeQuestionTag(tagDraft)||add(tagDraft,false);
   const paint=values=>{const needle=questionTagKey(input.value),used=new Set(q.tags.map(questionTagKey)),seen=new Set();matches=values.map(normalizeQuestionTag).filter(t=>{const k=questionTagKey(t);if(!k||t.length>120||used.has(k)||seen.has(k)||!k.includes(needle))return false;seen.add(k);return true}).sort((a,b)=>Number(!questionTagKey(a).startsWith(needle))-Number(!questionTagKey(b).startsWith(needle))||a.localeCompare(b,lang)).slice(0,8);chosen=-1;suggestions.replaceChildren(...matches.map((t,i)=>h('div',{id:'question-tag-option-'+i,role:'option','aria-selected':'false',class:'course-question-tag-suggestion',onPointerdown:e=>e.preventDefault(),onClick:()=>add(t)},t)));suggestions.hidden=!matches.length;input.setAttribute('aria-expanded',String(!!matches.length));input.removeAttribute('aria-activedescendant')};
   const search=()=>{tagDraft=input.value;close();if(!normalizeQuestionTag(tagDraft))return;const ticket=seq,local=localTags();paint(local);timer=setTimeout(async()=>{try{const remote=await suggestTags(tagDraft);if(ticket===seq&&live()&&input.isConnected&&document.activeElement===input)paint([...local,...remote])}catch{}},160)};
   input.addEventListener('input',search);input.addEventListener('focus',()=>{if(input.value)search()});input.addEventListener('blur',close);
   input.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Escape'&&!suggestions.hidden){e.preventDefault();e.stopPropagation();close();return}if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(!matches.length)return;e.preventDefault();chosen=chosen<0?(e.key==='ArrowDown'?0:matches.length-1):(chosen+(e.key==='ArrowDown'?1:matches.length-1))%matches.length;for(let i=0;i<suggestions.children.length;i++)suggestions.children[i].setAttribute('aria-selected',String(i===chosen));input.setAttribute('aria-activedescendant','question-tag-option-'+chosen);return}if(e.key==='Enter'){e.preventDefault();if(!input.value.trim())return;const exact=matches.find(t=>questionTagKey(t)===questionTagKey(input.value));if(!add(chosen>=0?matches[chosen]:exact||input.value))m.feedback.textContent=errorText({code:'question-tags'});}else if(e.key==='Backspace'&&!input.value&&q.tags.length){q.tags.pop();paintPills()}});
   paintPills();return h('div',{class:'course-question-tag-editor'},h('span',{class:'course-question-field-label'},tr('Tag','Tags')),h('div',{class:'course-question-tag-entry'},h('div',{class:'course-question-tag-field'},pills,input),suggestions),h('p',{id:'question-tag-help',class:'small muted'},tr('Scrivi per cercare un tag o premi Invio per crearne uno.','Type to search tags or press Enter to create one.')));
  }
    function renderEditor(){
   const languageChoice=langs.length>1?h('div',{class:'course-question-language actions',role:'group','aria-label':tr('Lingua del contenuto','Content language')},langs.map(l=>h('button',{type:'button',class:'btn studio-language-option','aria-label':l==='it'?'Italiano':'English','aria-pressed':String(l===lang),onClick:()=>{if(lang===l)return;lang=l;renderEditor();m.headerTools.querySelector('[aria-pressed=true]')?.focus()}},h('span',{class:'studio-language-flag flag-'+l,'aria-hidden':'true'})))):null;
   const modules=ui.choice([['',tr('Seleziona modulo','Select module')],...course.modules.map(m=>[m.id,loc(m.title)||m.id])],q.moduleId||'',{'aria-label':tr('Modulo','Module'),disabled:!editable,onChange:e=>q.moduleId=e.target.value});
   const section=(label,glyph,children,tools=null,variant='')=>h('section',{class:'course-question-editor-section '+variant},h('div',{class:'teacher-builder-section-head reader-step-header reader-step-header-content'},h('h3',{},icon(glyph),label),tools),h('div',{class:'course-question-section-content'},children));
   const addAnswer=editable?ui.iconButton(tr('Aggiungi risposta','Add answer'),'plus',()=>{q.options.push({it:'',en:''});renderEditor();m.body.querySelector('.course-question-option:last-child textarea')?.focus()},{disabled:q.options.length>=8,class:'btn atelier-icon-button course-question-add-answer'}):null;
   const answers=h('div',{class:'course-question-options',role:'group','aria-label':tr('Seleziona la risposta corretta','Select the correct answer')},q.options.map((o,i)=>{
      const label=tr('Risposta ','Answer ')+(i+1),correctLabel=tr('Risposta corretta ','Correct answer ')+(i+1);
      return h('div',{class:'course-question-option'},h('label',{class:'course-question-correct-control',title:correctLabel},h('input',{type:'radio',name:'course-question-correct','aria-label':correctLabel,checked:i===q.correct,disabled:!editable,onChange:()=>q.correct=i}),h('span',{'aria-hidden':'true'},icon('check'))),textInput(label,o[lang],v=>o[lang]=v,'answer'),editable?ui.iconButton(tr('Rimuovi risposta','Remove answer'),'x',()=>{q.options.splice(i,1);if(q.correct===i)q.correct=-1;else if(q.correct>i)q.correct--;renderEditor();m.body.querySelectorAll('.course-question-option textarea')[Math.min(i,q.options.length-1)]?.focus()},{disabled:q.options.length<=2,class:'btn atelier-icon-button course-question-remove-answer'}):null);
    }));
   const fields=h('div',{class:'course-question-editor-fields'},
    h('div',{class:'course-question-editor-main'},
     section(tr('Domanda','Question'),'circle-help',textInput(tr('Domanda','Question'),q.prompt[lang],v=>q.prompt[lang]=v,'prompt')),
     section(tr('Risposte','Answers'),'list-checks',[h('p',{class:'small muted course-question-answer-hint'},tr('Seleziona la risposta corretta.','Select the correct answer.')),answers],addAnswer),
     section(tr('Spiegazione','Explanation'),'file-text',textInput(tr('Spiegazione della risposta','Answer explanation'),q.explanation[lang],v=>q.explanation[lang]=v,'explanation'))),
    h('aside',{class:'course-question-editor-side','aria-label':tr('Classificazione','Classification')},
     section(tr('Classificazione','Classification'),'tags',[h('div',{class:'course-question-mapping'},ui.field(tr('Modulo','Module'),modules,{variant:'builder'}),tagControl()),!course.modules.length?h('p',{class:'small muted'},tr('Crea prima un modulo nel programma.','Create a programme module first.')):null])));
   const remove=editable&&original?ui.command(tr('Elimina','Delete'),async()=>{
    if(!live()||m.busy)return;try{const next=removeCourseQuestion(course,original.id);if(!confirm(tr('Eliminare questa domanda dal corso?','Delete this question from the course?')))return;await commit(next)}catch(e){if(live())m.feedback.textContent=errorText(e)}
   },false,'trash-2',{disabled:questionReferenceCount(course,original.id)>0,title:questionReferenceCount(course,original.id)>0?tr('Domanda utilizzata nelle lezioni','Question used in lessons'):tr('Elimina','Delete')}):null;
   const form=h('form',{id:'course-question-editor-form',class:'course-question-editor-form',onSubmit:async e=>{e.preventDefault();if(!live()||m.busy||!editable)return;try{if(!commitTagDraft()||!validQuestionTags(q.tags))throw Object.assign(Error('question-tags'),{code:'question-tags'});await commit(saveCourseQuestion(course,q,original?.id??null))}catch(e){if(live())m.feedback.textContent=errorText(e)}}},fields);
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

import {createCommandPopover,bindAnchoredPopover,bindModalDialog} from './application-overlays.js?v=1';
import {createReorderGrip} from './reorder-grip.js?v=1';
import {createApplicationUI} from './application-ui.js?v=10';
import {courseLanguages,contentLanguage} from './course-info.js?v=1';
import {normalizedPoint,positionMarker} from "./image-hotspots.js?v=0.7.8-2";
import {renderSequence} from "./reader-sequence.js?v=0.7.4";
import {visualEditor} from "./studio-visual.js?v=0.7.14";
import {renderVisual,renderReaderImage} from "./reader-visual.js?v=0.7.12";
import {componentGroups} from "./component-registry.js?v=0.5.95";
import {diagramEditor} from "./diagram-editor.js?v=0.7.8";
import {renderComparison} from "./reader-comparison.js?v=0.7.4";
import {iconNames} from "./icons.js?v=0.5.22";
import {guardDelete} from "./studio-delete.js?v=0.5.11";
import {richEditor,editSelection} from './studio-rich.js?v=0.7.8';
import {visualTypes} from "./reader-visual-schema.js?v=teacherflow3";
// Teaching Studio UI. The serializable draft is the only authoring source of truth.
import {createDraft,createStep,createBlock,blockTypes,clone,uid,bi,resourceIndex,move,canReorderStep,reorderStep,changeStepType,duplicateStep,duplicateBlock,diagnose,compileDraft,compilePreview,historyFor,validImage,pilotFor,parseDraft,safeId,visualPreviewBlock} from './studio-core.js?v=0.7.15';
import {stepTypes,termTypes} from './reader.js?v=teacherflow3';
export function createStudio(ctx){
 const {h,icon,btn,heading,stack,actions,loc,t,goto,save,render,getState,getCourse}=ctx;
 const appUI=createApplicationUI({h,icon});
 const views=new Map();let menuSerial=0;
 const tr=(it,en)=>getState().language==='en'?en:it;
 const label=(k)=>t(k);
 const drafts=()=>getState().studioDrafts??=(Object.create(null));
 const saveMessage=()=>{const s=ctx.saveStatus();if(ctx.cloudMode)return s.message;return s.error?s.reason==='conflict'?tr('Modifiche da un’altra scheda: esporta la bozza prima di ricaricare.','Changes from another tab: export the draft before reloading.'):tr('Salvataggio non riuscito: esporta la bozza.','Save failed: export the draft.'):tr('Salvato localmente','Saved locally')};
 const viewKey=d=>getCourse().id+'/'+getCourse().version+'/'+d.id;
 const resetView=d=>views.delete(viewKey(d));
 const view=d=>{const key=viewKey(d);if(!views.has(key))views.set(key,{lang:getState().language,step:d.steps[0]?.id,tab:d.wizard===0||d.wizard===1?'metadata':'lesson',history:historyFor(),diagnostic:false,clipboard:null,notice:'',search:''});return views.get(key)};
 const redraw=()=>render(false);
 function syncSaveIndicator(ui){const b=document.getElementById('studio-save');if(!b)return;const busy=!ctx.saveStatus().error&&ui.savedUntil>Date.now();b.dataset.saved=String(busy);clearTimeout(ui.saveTimer);if(busy)ui.saveTimer=setTimeout(()=>{if(b.isConnected)b.dataset.saved='false'},Math.max(0,ui.savedUntil-Date.now()));}
 function persist(d){d.updatedAt=Date.now();const ok=save(),ui=view(d);ui.savedUntil=ok&&!ctx.cloudMode?Date.now()+1800:0;const n=document.getElementById('studio-save-state');if(n){n.textContent=saveMessage();n.dataset.error=String(!ok)}syncSaveIndicator(ui);return ok}
 function download(name,data){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=h('a',{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 const button=(it,en,fn,ico=null,attrs={})=>btn(tr(it,en),ico==="trash-2"?guardDelete(fn,tr):fn,false,ico,attrs);
 const small=(it,en,fn,ico=null,attrs={})=>button(it,en,fn,ico,{...attrs,class:'btn studio-tool'});
 const iconButton=(it,en,ico,fn,attrs={})=>appUI.iconButton(tr(it,en),ico,ico==='trash-2'?guardDelete(fn,tr):fn,{class:'btn studio-icon-button',...attrs});
 function dropdown(trigger,groups,name){
   return createCommandPopover({h,icon,trigger,id:'studio-dropdown-'+(++menuSerial),label:name,groups,guard:(fn,glyph)=>glyph==='trash-2'?guardDelete(fn,tr):fn});
 }
 function select(name,options,value,fn,attrs={}){
   const el=appUI.choice(options,undefined,{'aria-label':name,onChange:e=>fn(e.target.value),...attrs});el.value=value??'';return appUI.field(name,el)
 }
 function open(id,mode='blank',preset='theory'){
  const c=getCourse();const lesson=c.lessons.find(l=>l.id===id);
  if(id&&(!safeId(id)||!lesson&&!Object.hasOwn(drafts(),id)))return;
  let d=id&&Object.hasOwn(drafts(),id)?drafts()[id]:null;if(!d){d=createDraft(c,lesson||null,mode,preset);drafts()[d.id]=d;persist(d)}
  goto('editor/'+d.id);
 }
 function hub(){
  const c=getCourse(),ds=drafts(),modules=c.modules||[{id:'demo-module',title:bi('Modulo dimostrativo','Demo module')}];
  const cards=[
   [tr('Creazione guidata','Guided creation'),tr('Sei passaggi, con salvataggio e ripresa.','Six stages, with autosave and resume.'),'clipboard-check',()=>open(null,'guided')],
   [tr('Lezione vuota','Blank lesson'),tr('Crea e ordina liberamente gli step.','Create and arrange steps freely.'),'file-text',()=>open(null,'blank')],
   [tr('Modello','Template'),tr('Una struttura da completare, senza contenuti inventati.','A structure to complete, no fabricated content.'),'book-open',()=>open(null,'preset',preset.value)],
   [tr('Materiale esistente','Existing material'),tr('Ripristina una bozza JSON, anche incompleta, o parti da un documento di testo.','Restore a JSON draft, even if incomplete, or start from document text.'),'upload',()=>file.click()]
  ];
  const preset=h('select',{'aria-label':tr('Modello didattico','Teaching template')},[['theory',tr('Teoria','Theory')],['procedure',tr('Procedura','Procedure')],['deepening',tr('Approfondimento','Further reading')],['verification',tr('Verifica','Assessment')]].map(([v,n])=>h('option',{value:v},n)));
  const notice=h('p',{role:'status',class:'muted'});
  const file=h('input',{type:'file',accept:'.json,.txt,.md,application/json,text/plain,text/markdown',class:'visually-hidden','aria-label':tr('Importa bozza o testo','Import draft or text'),onChange:async e=>{
   try{
    const f=e.target.files?.[0],input=e.currentTarget,originalState=getState();if(!f||f.size>2000000)throw Error('size');
    const text=await f.text();if(!input.isConnected||getCourse()!==c||getState()!==originalState)return;let d;
    if(f.name.toLowerCase().endsWith('.json')){
     d=parseDraft(text,c);
     if(ds[d.id]&&!confirm(tr('Sostituire la bozza locale?','Replace the local draft?')))return;
    }else{
     d=createDraft(c,null,'guided');d.title=bi(f.name.replace(/\.[^.]+$/,''),'');d.steps[0].blocks[0].content[getState().language]=[{text:text.slice(0,12000)}];
     if(text.length>12000){notice.textContent=tr('Il testo supera il limite di un blocco; dividilo prima di importare.','Text exceeds one block; split it before importing.');return}
    }
    resetView(d);ds[d.id]=d;persist(d);goto('editor/'+d.id)
   }catch{notice.textContent=tr('File non valido o incompatibile con questa versione del corso.','Invalid file or incompatible course version.')}
  }});
  return h('section',{class:'studio stack'},heading(tr('Teaching Studio','Teaching Studio'),'course'),
    h('div',{class:'studio-toolbar'},h('p',{class:'muted studio-toolbar-title'},tr('Le bozze rimangono in questo browser. L’anteprima non modifica i progressi; nessuna pubblicazione automatica.','Drafts stay in this browser. Preview does not modify progress; nothing is published automatically.')),h('div',{class:'studio-toolbar-actions'},small('Galleria componenti','Component gallery',()=>goto('studio-gallery/content'),'library-big'),ctx.cloudWikiEnabled?small('Enciclopedia condivisa','Shared encyclopedia',()=>goto('wiki-cloud?manage=1'),'book-open'):null)),
    h('div',{class:'studio-hub-grid'},cards.map(([name,desc,ico,fn],i)=>h('section',{class:'panel stack compact'},h('div',{class:'studio-card-title'},icon(ico),h('h2',{},name)),h('p',{class:'muted small'},desc),i===2?preset:null,button('Apri','Open',fn,'arrow-right')))),
    file,notice,
    h('section',{class:'panel stack'},h('h2',{},tr('Bozze','Drafts')),Object.values(ds).length?Object.values(ds).sort((a,b)=>b.updatedAt-a.updatedAt).map(d=>h('div',{class:'list-row studio-draft-row'},h('div',{},h('strong',{},loc(d.title)||tr('Senza titolo','Untitled')),h('p',{class:'small muted'},d.steps.length+' '+tr('step','steps'))),actions(button('Modifica','Edit',()=>open(d.id),'pencil'),button('Duplica','Duplicate',()=>{const v=clone(d);v.id=uid('lesson');v.lessonId=null;v.baseVersion=0;ds[v.id]=v;persist(v);open(v.id)}),button('Elimina','Delete',()=>{resetView(d);delete ds[d.id];save();redraw()},'trash-2')))):h('p',{class:'muted'},tr('Nessuna bozza.','No drafts.'))),
    h('section',{class:'panel stack'},h('h2',{},tr('Lezioni del corso','Course lessons')),c.lessons.map(l=>h('div',{class:'list-row'},h('div',{},h('strong',{},loc(l.title)),h('p',{class:'small muted'},pilotFor(c,l.id)?tr('Reader a step','Step-based Reader'):tr('Conversione in bozza da revisionare','Draft migration needs review'))),button('Modifica','Edit',()=>open(l.id),'pencil')))),
    h('details',{class:'panel studio-help'},h('summary',{},tr('Guida rapida e tutorial','Quick guide and tutorial')),
      h('ol',{class:'content-list'},[tr('Crea o duplica una lezione.','Create or duplicate a lesson.'),tr('Aggiungi uno step di teoria e scrivi nelle lingue abilitate.','Add a theory step and write in the enabled languages.'),tr('Seleziona un testo e collegalo a un concetto.','Select text and link it to a concept.'),tr('Aggiungi checkpoint e test finale con domande distinte.','Add a checkpoint and final check with distinct questions.'),tr('Verifica gli errori, apri l’anteprima e scarica una copia locale.','Resolve errors, open preview, and download a local copy.')].map(s=>h('li',{},s))),
      button('Esercitati con una bozza guidata','Practise with a guided draft',()=>open(null,'guided'),'play')));
 }
 function editor(id){
  const c=getCourse(),ds=drafts(),l=c.lessons.find(x=>x.id===id);if(!safeId(id)||(!Object.hasOwn(ds,id)&&!l))return hub();
  if(!Object.hasOwn(ds,id)){ds[id]=createDraft(c,l,'blank');save()}
  const d=ds[id],ui=view(d),languages=courseLanguages(c);ui.lang=contentLanguage(c,ui.lang);const lang=ui.lang;
  const resources=()=>resourceIndex(c,d),r=resources();
  const str=v=>v?.[lang]??'';
  const step=d.steps.find(x=>x.id===ui.step)||d.steps[0];if(step)ui.step=step.id;
  const index=step?d.steps.indexOf(step):-1;
  const hist=ui.history;
  const setStatus=()=>{const u=document.getElementById('studio-undo'),r=document.getElementById('studio-redo');if(u)u.disabled=!hist.past.length;if(r)r.disabled=!hist.future.length};
  const editable=()=>getCourse()===c&&drafts()[id]===d&&(ctx.canEdit?.()??true);
  function mutate(fn,refresh=true){if(!editable())return false;hist.push(d);fn(d);persist(d);setStatus();if(refresh)redraw();return true}
  function revert(direction){if(!editable())return;const next=hist[direction](d);if(next){ds[id]=next;persist(next);redraw()}}
  function changeField(obj,key,value){obj[key]=value;persist(d)}
  function field(name,value,fn,{multi=false,rows=3,attrs={}}={}){
   let captured=false;
   const el=h(multi?'textarea':'input',{...(multi?{rows}:{type:'text'}),maxlength:12000,'aria-label':name,onFocus:()=>{captured=false},onInput:e=>{if(!editable())return;if(!captured){hist.push(d);captured=true;setStatus()}fn(e.target.value)},...attrs});el.value=value??'';
   return appUI.field(name,el)
  }
  const localized=(name,obj,key,multi=false)=>field(name,str(obj[key]),v=>{obj[key]??=bi();obj[key][lang]=v;persist(d)},{multi});
  const withLang=(name)=>name;
  const textBox=(name,obj,key)=>localized(name,obj,key,true);
  const titleField=(name,obj,key)=>localized(name,obj,key,false);
  const optionLabel=q=>str(q.prompt)||q.id;
  const termLabel=c=>str(c.title)||c.id;
  const sourceOpts=()=>[['',tr('Seleziona fonte','Select source')],...Object.entries(resources().sources).map(([id,s])=>[id,str(s.title)||id])];
  const conceptOpts=()=>[['',tr('Seleziona concetto','Select concept')],...resources().concepts.map(c=>[c.id,termLabel(c)])];
  const questionOpts=()=>[['',tr('Seleziona domanda','Select question')],...resources().questions.map(q=>[q.id,optionLabel(q)])];
  function gotoTab(tab){ui.visualConfig=null;ui.assessmentConfig=false;ui.assessmentRecovery=false;ui.tab=tab;ui.diagnostic=false;redraw()}
  function goStep(s){ui.visualConfig=null;ui.assessmentConfig=false;ui.assessmentRecovery=false;ui.step=s.id;ui.tab='lesson';redraw()}
  const stepName=s=>str(s.title)||t('step_'+s.type);
  const blockName=type=>type==='diagram'?tr('Schema','Diagram'):visualTypes.has(type)?({timeline:tr('Linea del tempo','Timeline'),hierarchy:tr('Organigramma','Organisation chart'),flowchart:tr('Percorso decisionale','Decision path'),'site-plan':tr('Planimetria esplorabile','Explorable site plan'),formula:tr('Formula interattiva','Interactive formula'),'bar-chart':tr('Grafico quantitativo','Quantitative chart'),gallery:tr('Galleria','Gallery'),matching:tr('Esercizio di associazione','Matching exercise'),ordering:tr('Esercizio di riordinamento','Ordering exercise'),reference:tr('Riferimento documentale','Document reference'),classification:tr('Classificazione','Classification'),flashcards:tr('Schede di ripasso','Flashcards'),checklist:tr('Checklist','Checklist'),completion:tr('Completamento','Fill in the blank')})[type]||type:type==='rich'?tr('Testo','Text'):type==='heading'?tr('Titolo','Heading'):type==='list'?tr('Elenco','List'):type==='table'?tr('Tabella','Table'):type==='image'?tr('Immagine','Image'):t('block_'+type);
  function addStep(type){if(d.steps.length>=50)return ctx.notify(tr('Limite di 50 step raggiunto.','50-step limit reached.'));mutate(x=>{const s=createStep(type);if(type==='final'&&x.steps.some(y=>y.type==='final'))return;const last=x.steps.findIndex(y=>y.type==='final');x.steps.splice(last<0?x.steps.length:last,0,s);ui.step=s.id;ui.tab='lesson'})}
  const blockIcon=type=>({rich:'file-text',heading:'file-text',list:'list-checks',table:'columns-2',image:'file-text','key-points':'bookmark',comparison:'columns-2',example:'lightbulb',warning:'triangle-alert',sequence:'workflow',recap:'list-checks',diagram:'workflow',timeline:'history',hierarchy:'workflow',flowchart:'workflow','site-plan':'pin',formula:'scale','bar-chart':'columns-2',gallery:'file-text',matching:'list-checks',ordering:'list-checks',reference:'scale',classification:'layout-grid',flashcards:'layers',checklist:'clipboard-check',completion:'file-text'})[type]||'book-open';
  const configuredVisual=type=>type==='image'||visualTypes.has(type)&&type!=='diagram';
  function openVisualConfig(block){ui.visualConfig=block.id;ui.visualConfigScroll=0;redraw()}
  function closeVisualConfig(block){ui.visualConfig=null;ui.visualConfigScroll=0;redraw();requestAnimationFrame(()=>document.getElementById('studio-block-body-'+block.id)?.parentElement?.querySelector('.studio-block-command')?.focus({preventScroll:true}))}
  const visualSource=id=>ctx.sourceDisclosure?.(id,resources().sources,str);
  function addBlock(type){if(!step?.blocks)return;if(step.blocks.length>=40)return ctx.notify(tr('Limite di 40 blocchi raggiunto.','40-block limit reached.'));let inserted;mutate(()=>{const b=createBlock(type);step.blocks.push(b);ui.block=b.id;ui.tab='lesson';inserted=b.id;if(configuredVisual(type)){ui.visualConfig=b.id;ui.visualConfigScroll=0}});if(!configuredVisual(type))requestAnimationFrame(()=>document.getElementById('studio-block-body-'+inserted)?.querySelector('textarea,input:not([type=file]),[contenteditable=true]')?.focus({preventScroll:true}))}
  function removeStep(){if(step)mutate(()=>{d.steps.splice(index,1);ui.step=d.steps[Math.max(0,index-1)]?.id})}
  function pasteBlock(){if(!step?.blocks||step.blocks.length>=40||ui.clipboard?.kind!=='block')return;mutate(()=>step.blocks.push(duplicateBlock(ui.clipboard.value)))}
  const choicePanel=(items,add,caption)=>h('details',{class:'studio-add'},h('summary',{},caption),h('div',{class:'studio-component-groups'},componentGroups.map(g=>h('section',{class:'studio-component-group'},h('h4',{class:'small muted'},tr(g.it,g.en)),h('div',{class:'studio-picker'},items.filter(([id])=>g.types.includes(id)).map(([id,text,ico])=>h('button',{type:'button',class:'studio-picker-option',onClick:()=>add(id)},h('span',{class:'studio-picker-circle','aria-hidden':'true'},icon(ico||'book-open')),h('span',{class:'studio-picker-label'},text))))))));
  const addLabel=tr('Aggiungi step','Add step');
  const plus=h('button',{type:'button',class:'step-tile studio-step-add','aria-label':addLabel,title:addLabel,disabled:d.steps.length>=50},icon('plus'));
  const stepMenu=dropdown(plus,[Object.keys(stepTypes).filter(type=>type!=='final'||!d.steps.some(s=>s.type==='final')).map(type=>[t('step_'+type),stepTypes[type],()=>addStep(type)]),ui.clipboard?.kind==='step'?[[tr('Incolla step','Paste step'),'clipboard',()=>mutate(()=>{const n=duplicateStep(ui.clipboard.value);if(d.steps.length>=50||n.type==='final'&&d.steps.some(x=>x.type==='final'))return;const last=d.steps.findIndex(x=>x.type==='final');d.steps.splice(last<0?d.steps.length:last,0,n);ui.step=n.id;ui.tab='lesson'}),d.steps.length>=50||ui.clipboard.value.type==='final'&&d.steps.some(s=>s.type==='final')]]:[]],addLabel);
  const reorder=(from,to)=>{if(!canReorderStep(d.steps,from,to))return false;return mutate(()=>reorderStep(d.steps,from,to))};
  const linkStep=()=>h('span',{class:'step-link completed','aria-hidden':'true'},h('span',{class:'step-link-fill'}));
  const strip=h('div',{class:'studio-stepper'},h('nav',{class:'step-strip studio-step-strip',tabindex:'0','aria-label':tr('Struttura della lezione','Lesson structure')},h('div',{class:'step-track'},d.steps.flatMap((item,i)=>{
   const current=ui.tab==='lesson'&&item.id===step?.id;
   const tile=h('button',{type:'button',class:'step-tile completed studio-step-row'+(current?' current':''),'data-studio-step':item.id,draggable:item.type!=='final'||i!==d.steps.length-1,'aria-current':current?'step':null,'aria-label':(i+1)+' · '+stepName(item),title:stepName(item),
    onClick:()=>goStep(item),onDragStart:e=>{if(!editable()||item.type==='final'&&i===d.steps.length-1){e.preventDefault();return}ui.drag={kind:'step',id:item.id};e.currentTarget.classList.add('studio-dragging');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',item.id)},
    onDragOver:e=>{if(ui.drag?.kind==='step'&&canReorderStep(d.steps,d.steps.findIndex(x=>x.id===ui.drag.id),i)){e.preventDefault();e.dataTransfer.dropEffect='move';e.currentTarget.classList.add('studio-drop-target')}},
    onDragLeave:e=>e.currentTarget.classList.remove('studio-drop-target'),
    onDrop:e=>{if(ui.drag?.kind!=='step')return;e.preventDefault();const from=d.steps.findIndex(x=>x.id===ui.drag.id);ui.drag=null;e.currentTarget.classList.remove('studio-drop-target');reorder(from,i)},
    onDragEnd:()=>{ui.drag=null;document.querySelectorAll('.studio-dragging,.studio-drop-target').forEach(e=>e.classList.remove('studio-dragging','studio-drop-target'))}},icon(stepTypes[item.type]));
   return [h('div',{class:'step-slot'},tile),i<d.steps.length-1?linkStep():null];
  }),h('div',{class:'step-slot studio-add-slot'+(d.steps.length?' has-steps':'')},plus))),stepMenu);
  function comparisonEditor(b){
   const focusCell=(index,selector)=>{const block=document.getElementById('studio-block-body-'+b.id);block?.querySelector('[data-comparison-index="'+index+'"] '+selector)?.focus({preventScroll:true})};
   const reorderItem=(from,to,focus=null)=>{if(from<0||to<0||from===to||from>=b.items.length||to>=b.items.length)return;mutate(()=>{const [item]=b.items.splice(from,1);b.items.splice(to,0,item)});if(focus)focusCell(to,focus)};
   function inlineField(item,key,index){
    const isTitle=key==='title',name=(isTitle?tr('Titolo','Title'):tr('Spiegazione','Explanation'))+' '+(index+1);
    const placeholder=isTitle?tr('Titolo del concetto','Concept title'):tr('Scrivi la spiegazione…','Write the explanation…');
    let captured=false;
    // The invisible mirror provides intrinsic height in browsers without field-sizing.
    const mirror=h(isTitle?'h4':'p',{class:'studio-comparison-mirror','aria-hidden':'true'});
    const fit=value=>{mirror.textContent=(value||placeholder)+'\u200b'};
    const input=h('textarea',{class:'studio-comparison-field '+(isTitle?'studio-comparison-title':'studio-comparison-text'),rows:1,maxlength:12000,'aria-label':name,placeholder,onFocus:()=>{captured=false},onInput:e=>{fit(e.target.value);if(!editable())return;if(!captured){hist.push(d);captured=true;setStatus()}item[key][lang]=e.target.value;persist(d)}});
    input.value=str(item[key]);fit(input.value);
    return h('div',{class:'studio-comparison-input','data-kind':key,'data-didactic-surface':'true'},mirror,input);
   }
   function picker(item,k){
    const label=tr('Scegli icona','Choose icon')+' '+(k+1),current=item.icon||'book-open';
    const trigger=h('button',{type:'button',class:'comparison-concept-icon studio-comparison-icon','aria-label':label,title:label,'aria-expanded':'false'},icon(current));
    const menu=h('div',{id:'studio-comparison-icons-'+(++menuSerial),class:'studio-contextual studio-comparison-icon-picker',popover:'auto','aria-label':label,role:'dialog'});
    const search=h('input',{type:'search','aria-label':tr('Cerca icona','Search icons'),placeholder:tr('Cerca icona (nome Lucide)','Search icon (Lucide name)')});
    const empty=h('p',{class:'small muted',hidden:true},tr('Nessuna icona trovata.','No icons found.'));
    const choices=h('div',{class:'studio-comparison-icon-grid'},[...iconNames].sort().map(name=>h('button',{type:'button',class:'btn studio-icon-button','data-icon-name':name,'aria-label':name,title:name,'aria-pressed':String(name===current),onClick:()=>{menu.hidePopover();if(name!==current)mutate(()=>{item.icon=name});focusCell(k,'.studio-comparison-icon')}},icon(name))));
    search.addEventListener('input',()=>{const q=search.value.trim().toLowerCase();let visible=0;for(const choice of choices.children){choice.hidden=!choice.dataset.iconName.includes(q);if(!choice.hidden)visible++}empty.hidden=visible!==0});
    const close=iconButton('Chiudi','Close','x',()=>{menu.hidePopover();trigger.focus({preventScroll:true})});
    menu.append(h('div',{class:'studio-comparison-picker-head'},h('strong',{},tr('Scegli icona','Choose icon')),close),search,choices,empty);
    bindAnchoredPopover(trigger,menu,{focusTarget:'input[type=search]',preferAbove:true,initialGap:0});
    return [trigger,menu];
   }
   const editCell=(item,k)=>{
    const findTarget=e=>{const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.studio-comparison-cell');return target&&target.closest('.studio-comparison-editor')===grip.closest('.studio-comparison-editor')?target:null};
    const clearDrag=()=>{const editor=grip.closest('.studio-comparison-editor');editor?.querySelectorAll('.studio-dragging,.studio-drop-target').forEach(el=>el.classList.remove('studio-dragging','studio-drop-target'))};
    const grip=createReorderGrip({h,icon,label:tr('Trascina per riordinare','Drag to reorder'),className:'studio-comparison-grip',findTarget,onClear:clearDrag,
     onMove:e=>{grip.closest('.studio-comparison-cell')?.classList.add('studio-dragging');const target=findTarget(e),editor=grip.closest('.studio-comparison-editor');editor?.querySelectorAll('.studio-drop-target').forEach(el=>el.classList.remove('studio-drop-target'));if(target&&Number(target.dataset.comparisonIndex)!==k)target.classList.add('studio-drop-target')},
     onDrop:target=>{const to=Number(target.dataset.comparisonIndex);if(Number.isInteger(to)&&to>=0)reorderItem(k,to)}
    });
    const controls=h('div',{class:'studio-comparison-tools',role:'group','aria-label':tr('Comandi voce','Item controls')+' '+(k+1)},grip,
     iconButton('Sposta a sinistra','Move left','arrow-left',()=>reorderItem(k,k-1,'.studio-comparison-icon'),{disabled:k===0}),
     iconButton('Sposta a destra','Move right','arrow-right',()=>reorderItem(k,k+1,'.studio-comparison-icon'),{disabled:k===b.items.length-1}),
     iconButton('Elimina voce','Delete item','trash-2',()=>{mutate(()=>b.items.splice(k,1));focusCell(Math.min(k,b.items.length-1),'.studio-comparison-icon')},{disabled:b.items.length<=1}));
    return h('div',{class:'comparison-cell studio-comparison-cell','data-comparison-index':k},
     picker(item,k),inlineField(item,'title',k),inlineField(item,'text',k),controls);
   };
   const preview=renderComparison(b,{h,icon,loc:str,title:blockName(b.type),editCell});
   return h('div',{class:'studio-comparison-editor'},preview);
  }
  // Inline editors share the semantic layout of their Reader renderers.
  function inlineItem(value,label,extra={}){
   let captured=false;
   // Size the scene from normal-flow text, as the Reader does. An absolute
   // textarea inherits that geometry without contributing its native intrinsic
   // width or requiring per-frame height measurements on resize.
   const mirror=h('span',{class:'studio-inline-mirror','aria-hidden':'true'});
   const fit=v=>{mirror.textContent=(v||label)+(v.endsWith('\n')?'\u200b':'')};
   const input=h('textarea',{class:'studio-inline-item',rows:1,maxlength:12000,'aria-label':label,placeholder:label,onFocus:()=>{captured=false},onInput:e=>{if(!editable())return;if(!captured){hist.push(d);captured=true;setStatus()}value[lang]=e.target.value;fit(e.target.value);persist(d)},...extra});
   input.value=str(value);fit(input.value);return h('div',{class:'studio-inline-size','data-didactic-surface':'true'},mirror,input);
  }
  function itemControls(items,k,min=1){
   return h('div',{class:'studio-inline-controls'},
     iconButton('Sposta su','Move up','arrow-up',()=>mutate(()=>move(items,k,-1)),{disabled:k===0}),
     iconButton('Sposta giù','Move down','chevron-down',()=>mutate(()=>move(items,k,1)),{disabled:k===items.length-1}),
     iconButton('Elimina voce','Delete item','trash-2',()=>mutate(()=>items.splice(k,1)),{disabled:items.length<=min}));
  }
  function tableEditor(b){
   const removeColumn=i=>mutate(()=>{b.columns.splice(i,1);b.rows.forEach(row=>row.splice(i,1))});
   const head=h('thead',{},h('tr',{},b.columns.map((col,i)=>h('th',{scope:'col'},h('div',{class:'studio-inline-cell'},inlineItem(col,tr('Colonna','Column')+' '+(i+1)),iconButton('Rimuovi colonna','Remove column','trash-2',()=>removeColumn(i),{disabled:b.columns.length<=2,class:'btn studio-icon-button studio-table-delete'}))))));
   const rows=h('tbody',{},b.rows.map((row,i)=>h('tr',{},row.map((cell,j)=>h('td',{},h('div',{class:'studio-inline-cell'},inlineItem(cell,tr('Riga','Row')+' '+(i+1)+' · '+tr('Colonna','Column')+' '+(j+1)),j===row.length-1?iconButton('Rimuovi riga','Remove row','trash-2',()=>mutate(()=>b.rows.splice(i,1)),{disabled:b.rows.length<=1,class:'btn studio-icon-button studio-table-delete'}):null))))));
   const table=h('table',{class:'reader-table studio-inline-table','data-striped':String(b.rows.length>3)},head,rows);
   return h('div',{class:'studio-inline-table-editor'},h('div',{class:'reader-table-wrap',tabindex:'0',role:'region','aria-label':tr('Tabella','Table')},table));
  }
  function itemsEditor(b){
   const edit=(value,k)=>h('div',{class:'studio-inline-list-row'},inlineItem(value,tr('Voce','Item')+' '+(k+1),{onKeydown:e=>{if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey&&b.items.length<12){e.preventDefault();mutate(()=>b.items.splice(k+1,0,bi()));requestAnimationFrame(()=>document.getElementById('studio-block-body-'+b.id)?.querySelectorAll('.studio-inline-item')[k+1]?.focus({preventScroll:true}))}}}),itemControls(b.items,k));
   const list=b.type==='sequence'?renderSequence(b.items.map(str),{h,label:blockName(b.type),editCell:(_,i)=>edit(b.items[i],i)}):h(b.type==='list'&&b.ordered?'ol':'ul',{class:b.type==='list'?'content-list reader-content-list studio-inline-list':'reader-list studio-inline-list'},b.items.map((v,k)=>h('li',{},edit(v,k))));
   return h('div',{class:'studio-inline-items'},list);
  }
  function projectionToggle(checked,change,label=tr('Mostra in Classroom','Show in Classroom')){
   return h('label',{class:'studio-projection-toggle',title:label},h('input',{type:'checkbox',role:'switch',checked,'aria-label':label,onChange:e=>change(e.target.checked)}),h('span',{},icon('presentation'),h('span',{class:'studio-projection-label'},label)));
  }
  function imageConfig(b,mutate){
    const file=h('input',{type:'file',accept:'image/png,image/jpeg,image/webp','aria-label':tr('File immagine','Image file'),onChange:e=>{const f=e.target.files?.[0];if(!f)return;if(f.size>250000){ctx.notify(tr('Immagine troppo grande (massimo 250 KB).','Image too large (maximum 250 KB).'));return}const reader=new FileReader();const originalInput=e.currentTarget;reader.onload=()=>{if(!originalInput.isConnected||!editable()||originalInput.files?.[0]!==f)return;if(validImage(reader.result))mutate(()=>b.src=reader.result);else ctx.notify(tr('Formato immagine non valido.','Invalid image format.'))};reader.onerror=()=>{if(originalInput.isConnected&&editable()&&originalInput.files?.[0]===f)ctx.notify(tr('Impossibile leggere l’immagine.','Unable to read image.'))};reader.readAsDataURL(f)}});
    const points=b.hotspots||[],selection=ui.hotspotSelection??=(Object.create(null));let selected=points.find(p=>p.id===selection[b.id])||points[0],placing=null;
    const hint=h('p',{class:'small muted',role:'status',hidden:true});
    const arm=point=>{placing=point||'new';hint.hidden=false;hint.textContent=tr('Clicca sull’immagine per posizionare il punto.','Click the image to place the point.');imageButton?.focus({preventScroll:true})};
    let imageButton=null;
    const img=b.src?h('img',{src:b.src,alt:str(b.alt)}):null;
    const map=img?h('div',{class:'image-hotspot-map studio-hotspot-map'},imageButton=h('button',{type:'button',class:'studio-hotspot-image','aria-label':tr('Posiziona punto sull’immagine','Place point on image'),onClick:e=>{if(!placing)return;const pos=e.detail?normalizedPoint(e.clientX,e.clientY,img.getBoundingClientRect()):{x:.5,y:.5};const target=placing;mutate(()=>{if(target==='new'){const p={id:uid('hotspot'),...pos,title:bi(),text:bi(),fields:[]};(b.hotspots??=[]).push(p);selection[b.id]=p.id}else Object.assign(target,pos)})}},img),points.map((p,k)=>positionMarker(h('button',{type:'button',class:'image-hotspot-marker','aria-label':tr('Punto','Point')+' '+(k+1),'aria-pressed':String(selected===p),onClick:()=>{selection[b.id]=p.id;redraw()}},k+1),p))):null;
    const controls=b.src?h('div',{class:'studio-visual-tools studio-hotspot-controls'},iconButton('Aggiungi punto','Add point','plus',()=>arm(null),{disabled:points.length>=20}),selected?iconButton('Sposta punto','Move point','move',()=>arm(selected)):null,selected?iconButton('Elimina punto','Delete point','trash-2',()=>mutate(()=>b.hotspots.splice(b.hotspots.indexOf(selected),1))):null):null;
    return stack(map,controls,hint,selected?h('div',{class:'visual-detail hotspot-detail'},inlineItem(selected.title,tr('Titolo del punto','Point title')),inlineItem(selected.text,tr('Descrizione del punto','Point description')),h('div',{class:'hotspot-fields-editor'},(selected.fields||[]).map((f,j)=>h('div',{class:'hotspot-field-editor'},inlineItem(f.label,tr('Etichetta','Label')),inlineItem(f.value,tr('Valore','Value')),iconButton('Elimina dato','Delete field','trash-2',()=>mutate(()=>selected.fields.splice(j,1))))),iconButton('Aggiungi dato','Add field','plus',()=>mutate(()=>(selected.fields??=[]).push({label:bi(),value:bi()})),{disabled:(selected.fields||[]).length>=8}))):null,file,textBox(tr('Testo alternativo','Alternative text'),b,'alt'),titleField(tr('Didascalia','Caption'),b,'caption'),select(tr('Fonte','Source'),sourceOpts(),b.source,v=>mutate(()=>b.source=v)));
  }
  function blockEditor(b,i){
   const name=blockName(b.type),commandsLabel=tr('Comandi blocco','Block commands')+' '+(i+1)+' · '+name;
   const trigger=iconButton('Comandi blocco','Block commands',blockIcon(b.type),()=>{}, {class:'btn studio-icon-button studio-block-command','aria-label':commandsLabel,title:commandsLabel});
   const contentActions=configuredVisual(b.type)?[[tr('Modifica contenuto','Edit content'),'pencil',()=>openVisualConfig(b)]]:b.type==='table'?[
    [tr('Aggiungi colonna','Add column'),'plus',()=>mutate(()=>{b.columns.push(bi());b.rows.forEach(row=>row.push(bi()))}),b.columns.length>=6],
    [tr('Aggiungi riga','Add row'),'plus',()=>mutate(()=>b.rows.push(b.columns.map(()=>bi()))),b.rows.length>=20]
   ]:b.type==='comparison'?[[tr('Aggiungi voce','Add item'),'plus',()=>{mutate(()=>b.items.push({title:bi(),text:bi()}));requestAnimationFrame(()=>document.getElementById('studio-block-body-'+b.id)?.querySelector('[data-comparison-index="'+(b.items.length-1)+'"] .studio-comparison-title')?.focus({preventScroll:true}))},b.items.length>=6]]:b.items?[
    [tr('Aggiungi voce','Add item'),'plus',()=>mutate(()=>b.items.push(bi())),b.items.length>=12],
    ...(b.type==='list'?[[b.ordered?tr('Elenco puntato','Bulleted list'):tr('Elenco numerato','Numbered list'),b.ordered?'list':'list-ordered',()=>mutate(()=>b.ordered=!b.ordered)]]:[])
   ]:[];
   const menu=dropdown(trigger,[
    contentActions,
    [[b.classroomVisible!==false?tr('Nascondi in Classroom','Hide in Classroom'):tr('Mostra in Classroom','Show in Classroom'),'presentation',()=>mutate(()=>b.classroomVisible=b.classroomVisible===false)]],
    [[tr('Sposta su','Move up'),'arrow-up',()=>mutate(()=>move(step.blocks,i,-1)),i===0],[tr('Sposta giù','Move down'),'arrow-down',()=>mutate(()=>move(step.blocks,i,1)),i===step.blocks.length-1]],
    [[tr('Duplica','Duplicate'),'copy-plus',()=>mutate(()=>step.blocks.splice(i+1,0,duplicateBlock(b))),step.blocks.length>=40],[tr('Copia','Copy'),'copy',()=>{ui.clipboard={kind:'block',value:clone(b)};redraw()}]],
    [[tr('Elimina blocco','Delete block'),'trash-2',()=>mutate(()=>step.blocks.splice(i,1))]]
   ],commandsLabel);
   const clearDrag=()=>{ui.drag=null;document.querySelectorAll('.studio-block.studio-dragging,.studio-block.studio-drop-target').forEach(el=>el.classList.remove('studio-dragging','studio-drop-target'))};
   trigger.draggable=true;
   trigger.addEventListener('dragstart',e=>{e.stopPropagation();if(!editable()){e.preventDefault();return}ui.drag={kind:'block',id:b.id};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',b.id);trigger.closest('.studio-block')?.classList.add('studio-dragging')});
   trigger.addEventListener('dragend',e=>{e.stopPropagation();clearDrag()});
   const label=h('span',{class:'studio-block-command-label','aria-hidden':'true'},h('span',{},name));
   trigger.append(label);
   const tool=h('div',{class:'studio-block-tools',role:'group','aria-label':commandsLabel},trigger,menu);
   const alignLabel=()=>{
    if(getComputedStyle(tool).position!=='absolute')return;
    const r=tool.getBoundingClientRect(),rtl=getComputedStyle(tool).direction==='rtl';
    const available=rtl?r.left:document.documentElement.clientWidth-r.right;
    tool.dataset.expandInward=String(available<label.scrollWidth);
   };
   trigger.addEventListener('pointerenter',alignLabel);
   trigger.addEventListener('focus',alignLabel);
   menu.addEventListener('beforetoggle',e=>{if(e.newState==='open')alignLabel()});
   let content;
   if(b.type==='diagram'){content=diagramEditor(b,{h,icon,tr,language:lang,onChange:(next,{continuation=false}={})=>{if(!editable())return;if(continuation){Object.assign(b,next);persist(d)}else mutate(()=>Object.assign(b,next),false)}})}else if(configuredVisual(b.type)){
    const renderContext={h,icon,loc:str,language:lang,sourceDisclosure:visualSource};
    const projected=b.type==='image'?null:visualPreviewBlock(b,lang,resources().sources);
    content=b.type==='image'?(validImage(b.src)&&str(b.alt).trim()&&str(b.caption).trim()&&Object.hasOwn(resources().sources,b.source)&&(!b.hotspots||b.hotspots.every(p=>str(p.title).trim()&&str(p.text).trim()&&(p.fields||[]).every(f=>str(f.label).trim()&&str(f.value).trim())))?renderReaderImage(clone(b),renderContext):null):projected?renderVisual(projected,renderContext):null;
    if(!content)content=h('button',{type:'button',class:'studio-visual-incomplete',onClick:()=>openVisualConfig(b),'aria-label':tr('Configura','Configure')+' '+name},icon(blockIcon(b.type)),h('span',{},str(b.title)||name),h('span',{class:'small muted'},tr('Completa il contenuto','Complete the content')),icon('pencil'));
   }else if(b.type==='rich'||b.type==='heading'){
    b.content[lang]??=[{text:''}];
    let captured=false;
    content=richEditor({h,icon,tr,lang,didactic:true,segments:()=>b.content[lang],terms:()=>d.terms,resources,termTypes,label:b.type==='heading'?tr('Titolo','Heading'):tr('Testo','Text'),
     notify:ctx.notify,onHistory:revert,onFocus:()=>{captured=false},onInput:next=>{if(!editable())return;if(!captured){hist.push(d);captured=true;setStatus()}b.content[lang]=next;persist(d)},
     onEdit:(next,ref)=>mutate(()=>{b.content[lang]=next;if(ref)d.terms[ref]??={category:'concept',fields:[]}}),
     onCreate:(data,sel)=>{const ref=uid('concept'),next=editSelection(b.content[lang],sel.start,sel.end,{ref});if(!next){ctx.notify(tr('Seleziona solo testo (massimo 120 caratteri).','Select only text (maximum 120 characters).'));return null}mutate(()=>{d.concepts.push({id:ref,title:data.title,text:data.text,source:data.source});d.terms[ref]={category:data.category,fields:[]};b.content[lang]=next});return ref}});
   }else if(b.type==='table'){
    content=tableEditor(b);
   }else if(b.type==='comparison'){
    content=comparisonEditor(b);
   }else if(b.items){
    content=itemsEditor(b);
   }else if(['example','warning'].includes(b.type)){
    const label=tr('Contenuto','Content'),placeholder=tr('Scrivi qui…','Write here…');
    let captured=false;
    const mirror=h('span',{class:'studio-card-text-mirror','aria-hidden':'true'});
    const fit=value=>{mirror.textContent=(value||placeholder)+'\u200b'};
    const input=h('textarea',{class:'studio-card-text',rows:1,maxlength:12000,'aria-label':label,placeholder,onFocus:()=>{captured=false},onInput:e=>{fit(e.target.value);if(!editable())return;if(!captured){hist.push(d);captured=true;setStatus()}b.text[lang]=e.target.value;persist(d)}});
    input.value=str(b.text);fit(input.value);content=h('div',{class:'studio-card-text-wrap','data-didactic-surface':'true'},mirror,input);
   }else content=textBox(tr('Contenuto','Content'),b,'text');
   // Plain text remains plain; pedagogical cards keep the Reader's own visual heading.
   const pedagogical=['key-points','recap','example','warning'].includes(b.type);
   if(pedagogical){
    const symbol=({'key-points':'bookmark',recap:'list-checks',example:'lightbulb',warning:'triangle-alert'})[b.type];
    content=h('section',{class:'active-block block-'+b.type},h('div',{class:'block-symbol','aria-hidden':'true'},icon(symbol)),h('div',{class:'block-content'},h('h3',{class:'block-title'},name),content));
   }
   const body=h('div',{id:'studio-block-body-'+b.id,class:'studio-block-body','data-block-type':b.type},content);
   return h('section',{class:'studio-block','data-studio-block':b.id,'aria-label':(i+1)+' · '+name,
    onDragOver:e=>{if(ui.drag?.kind==='block'){e.preventDefault();e.dataTransfer.dropEffect='move';if(ui.drag.id!==b.id)e.currentTarget.classList.add('studio-drop-target')}},
    onDragLeave:e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.classList.remove('studio-drop-target')},
    onDrop:e=>{if(ui.drag?.kind!=='block')return;e.preventDefault();const from=step.blocks.findIndex(x=>x.id===ui.drag.id);clearDrag();if(from>=0&&from!==i)mutate(()=>{const [m]=step.blocks.splice(from,1);step.blocks.splice(i,0,m)})}},body,tool)

  }

  function questionSummary(id){const q=resources().questions.find(q=>q.id===id);return q?h('div',{class:'studio-question-summary'},h('strong',{},optionLabel(q)),h('p',{class:'small muted'},tr('Soluzione','Correct answer')+': '+str(q.options[q.correct])),small('Apri banca domande','Open question bank',()=>{ui.question=q.id;gotoTab('questions')},'clipboard-check')):null}
  function checkpointConfig(mutate){
   return stack(projectionToggle(step.classroomVisible!==false,v=>mutate(()=>{step.classroomVisible=v})),select(tr('Domanda','Question'),questionOpts(),step.question,v=>mutate(()=>step.question=v)),questionSummary(step.question),h('label',{class:'studio-check'},h('input',{type:'checkbox',checked:!!step.recovery,onChange:e=>mutate(()=>{if(e.target.checked)step.recovery={text:bi(),question:''};else delete step.recovery})}),tr('Percorso di recupero','Recovery path')),step.recovery?stack(textBox(tr('Spiegazione alternativa','Alternative explanation'),step.recovery,'text'),select(tr('Domanda di recupero','Recovery question'),questionOpts(),step.recovery.question,v=>mutate(()=>step.recovery.question=v)),questionSummary(step.recovery.question)):null,
   button('Crea una domanda','Create a question',()=>newQuestion('checkpoint'),'clipboard-check'));
  }
  function finalConfig(mutate){
   const selected=new Set(step.questions||[]);
   const filter=h('input',{type:'search','aria-label':tr('Cerca domande','Search questions'),placeholder:tr('Cerca domande','Search questions'),value:ui.assessmentSearch||'',onInput:e=>{ui.assessmentSearch=e.target.value;ui.assessmentListScroll=0;applyFilter();list.scrollTop=0}});
   const normalizeSearch=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase().trim();
   const empty=h('p',{class:'muted small',role:'status',hidden:true},tr('Nessuna domanda corrispondente.','No matching questions.'));
   const applyFilter=()=>{const needle=normalizeSearch(filter.value);let matches=0;list.querySelectorAll('.studio-final-question-row').forEach(el=>{el.hidden=!normalizeSearch(el.querySelector('.studio-question-option').textContent).includes(needle);if(!el.hidden)matches++});empty.hidden=matches!==0};
   const list=h('div',{class:'studio-bank-list studio-final-question-list'},resources().questions.map(q=>{
    const chosen=selected.has(q.id);
    const selection=h('label',{class:'studio-question-option'},h('input',{type:'checkbox',value:q.id,checked:chosen,disabled:!chosen&&selected.size>=10,onChange:e=>mutate(()=>{if(e.target.checked){if(!step.questions.includes(q.id)&&step.questions.length<10)step.questions.push(q.id)}else{step.questions=step.questions.filter(id=>id!==q.id);if(step.classroomHiddenQuestions)step.classroomHiddenQuestions=step.classroomHiddenQuestions.filter(id=>id!==q.id)}})}),h('span',{},optionLabel(q)));
    return h('div',{class:'studio-final-question-row','data-selected':String(chosen),'data-question-id':q.id},selection,chosen?projectionToggle(!(step.classroomHiddenQuestions||[]).includes(q.id),v=>mutate(()=>{const hidden=new Set(step.classroomHiddenQuestions||[]);if(v)hidden.delete(q.id);else hidden.add(q.id);step.classroomHiddenQuestions=[...hidden]}),tr('Mostra domanda in Classroom','Show question in Classroom')+' · '+optionLabel(q)):null);
   }));
   applyFilter();
   return stack(h('div',{class:'studio-final-config-summary'},h('p',{},selected.size+' / 10 '+tr('domande selezionate','selected questions')),projectionToggle(step.classroomVisible!==false,v=>mutate(()=>{step.classroomVisible=v}))),h('p',{class:'muted small'},tr('Le domande e le opzioni vengono mescolate all’avvio di ogni nuovo tentativo.','Questions and options are shuffled at the start of each new attempt.')),filter,list,empty,button('Crea una domanda','Create a question',()=>newQuestion('final'),'clipboard-check',{disabled:selected.size>=10}));
  }
  function assessmentContent(){
   const final=step.type==='final',recovering=!final&&ui.assessmentRecovery&&step.recovery,ids=final?step.questions||[]:[recovering?step.recovery.question:step.question],pool=resources().questions;
   const i=Math.max(0,Math.min(ids.length-1,ui.assessmentIndex?.[step.id]||0)),q=pool.find(x=>x.id===ids[i]);
   const open=()=>{ui.assessmentConfig=true;redraw()};
   const configureLabel=final?tr('Gestisci domande','Manage questions'):tr('Configura verifica','Configure checkpoint');
   let content;
   if(q){
    const confirm=button(final?'Conferma risposta':'Verifica',final?'Confirm answer':'Check',()=>{},null,{disabled:true});
    const presented=ctx.questionPreview(q,str,'studio-question-'+step.id+'-'+i,()=>{confirm.disabled=false});
    confirm.addEventListener('click',()=>{confirm.disabled=true;presented.querySelectorAll('input').forEach(x=>x.checked=false)});
    content=stack(final?h('p',{class:'muted final-question-position'},tr('Domanda','Question')+' '+(i+1)+' / '+ids.length):null,recovering?h('h3',{},tr('Recupero','Recovery')):null,recovering?h('p',{class:'reader-paragraph'},str(step.recovery.text)):null,presented,actions(confirm));
   }else content=h('button',{type:'button',class:'studio-visual-incomplete',onClick:open},icon('clipboard-check'),h('span',{},configureLabel),icon('pencil'));
   const trigger=iconButton('Gestisci verifica','Manage assessment','ellipsis',()=>{},{'aria-label':configureLabel,class:'btn studio-icon-button studio-assessment-command'});
   const menu=dropdown(trigger,[[[configureLabel,'pencil',open],[tr('Apri banca domande','Open question bank'),'clipboard-check',()=>{if(q)ui.question=q.id;gotoTab('questions')}]],!final&&step.recovery?[[recovering?tr('Mostra verifica','Show checkpoint'):tr('Mostra recupero','Show recovery'),'eye',()=>{ui.assessmentRecovery=!recovering;redraw()}]]:[],final&&ids.length>1?[[tr('Domanda precedente','Previous question'),'chevron-left',()=>{(ui.assessmentIndex??={})[step.id]=i-1;redraw()},i===0],[tr('Domanda successiva','Next question'),'chevron-right',()=>{(ui.assessmentIndex??={})[step.id]=i+1;redraw()},i===ids.length-1]]:[]],configureLabel);
   return h('div',{class:'studio-assessment-scene'},content,h('div',{class:'studio-assessment-tools'},trigger,menu));
  }
  function content(){
   if(!step)return h('section',{class:'panel studio-empty stack'},h('p',{class:'muted'},tr('Usa il + nello stepper per aggiungere il primo step.','Use + in the stepper to add the first step.')));
   const titleEditor=field(tr('Titolo dello step','Step title'),str(step.title),v=>{step.title[lang]=v;persist(d)},{multi:true,rows:1,attrs:{class:'studio-step-title-input',maxlength:12000,placeholder:t('step_'+step.type)}});
   const titleInput=titleEditor.querySelector('textarea');titleEditor.classList.add('studio-step-title-field');titleEditor.replaceChildren(titleInput);
   const titleMirror=h('span',{class:'studio-step-title-mirror','aria-hidden':'true'},(titleInput.value||titleInput.placeholder)+'\u200b');titleEditor.prepend(titleMirror);
   titleInput.addEventListener('input',()=>{titleMirror.textContent=(titleInput.value||titleInput.placeholder)+'\u200b'});
   return h('section',{class:'studio-document lesson-document'},h('header',{class:'studio-document-header reader-step-header'},h('div',{class:'reader-step-header-content'},titleEditor)),h('div',{class:'studio-document-body reader-step-content stack'},['checkpoint','final'].includes(step.type)?assessmentContent():h('div',{class:'studio-block-list stack'},step.blocks.map(blockEditor),choicePanel(blockTypes.map(type=>[type,blockName(type),blockIcon(type)]),addBlock,tr('Aggiungi blocco','Add block')),ui.clipboard?.kind==='block'?button('Incolla blocco','Paste block',pasteBlock):null)));
  }
  function meta(){return h('section',{class:'panel stack'},h('h2',{},tr('Informazioni sulla lezione','Lesson details')),select(tr('Modulo','Module'),(c.modules||[{id:'demo-module',title:bi('Modulo dimostrativo','Demo module')}]).map(m=>[m.id,termLabel(m)]),d.moduleId,v=>mutate(()=>d.moduleId=v)),textBox(tr('Destinatari','Audience'),d,'audience'),textBox(tr('Prerequisiti','Prerequisites'),d,'prerequisites'),textBox(tr('Obiettivi didattici','Learning objectives'),d,'objectives'))}
  function newConcept(){mutate(()=>{const c={id:uid('concept'),title:bi(),text:bi(),source:''};d.concepts.push(c);d.terms[c.id]={category:'concept',fields:[]};ui.concept=c.id;ui.tab='kb'})}
  function kb(){
   const pool=resources().concepts,chosen=pool.find(c=>c.id===ui.concept),own=d.concepts.find(c=>c.id===ui.concept);
   const meta=chosen?d.terms[chosen.id]:null;
   const search=h('input',{type:'search',placeholder:tr('Cerca concetto','Search concept'),'aria-label':tr('Cerca concetto','Search concept'),onInput:e=>{const q=e.target.value.toLocaleLowerCase();list.querySelectorAll('button').forEach(b=>b.hidden=!b.textContent.toLocaleLowerCase().includes(q))}});
   const list=h('div',{class:'studio-bank-list'},pool.map(c=>h('button',{type:'button',class:'studio-bank-row'+(c.id===ui.concept?' selected':''),onClick:()=>{ui.concept=c.id;redraw()}},termLabel(c))));
   return h('section',{class:'panel stack'},h('div',{class:'studio-panel-title'},h('h2',{},tr('Enciclopedia','Knowledge base')),button('Nuovo concetto','New concept',newConcept,'book-open')),search,list,chosen?h('div',{class:'studio-resource-editor stack'},own?stack(titleField(tr('Titolo concetto','Concept title'),own,'title'),textBox(tr('Definizione','Definition'),own,'text'),select(tr('Fonte','Source'),sourceOpts(),own.source,v=>mutate(()=>own.source=v))):stack(h('h3',{},termLabel(chosen)),h('p',{},str(chosen.text)),h('p',{class:'small muted'},tr('Voce esistente: non viene modificata.','Existing entry: not modified.')),button('Copia come nuova voce','Copy as new entry',()=>mutate(()=>{const copy={...clone(chosen),id:uid('concept')};d.concepts.push(copy);d.terms[copy.id]=clone(meta||{category:'concept',fields:[]});ui.concept=copy.id}))),
     !meta?button('Abilita come termine nella lezione','Enable as lesson term',()=>mutate(()=>d.terms[chosen.id]={category:'concept',fields:[]})):stack(select(tr('Categoria','Category'),Object.keys(termTypes).map(k=>[k,t('term_'+k)]),meta.category,v=>mutate(()=>meta.category=v)),
       h('label',{class:'studio-check'},h('input',{type:'checkbox',checked:!!meta.expanded,onChange:e=>mutate(()=>{if(e.target.checked)meta.expanded=bi();else delete meta.expanded})}),tr('Denominazione estesa','Expanded name')),meta.expanded?titleField(tr('Denominazione estesa','Expanded name'),meta,'expanded'):null,
       meta.fields.map((f,i)=>h('div',{class:'studio-item stack compact'},titleField(tr('Nome campo','Field label'),f,'label'),textBox(tr('Valore','Value'),f,'value'),small('Elimina campo','Remove field',()=>mutate(()=>meta.fields.splice(i,1)),'trash-2'))),button('Aggiungi campo','Add field',()=>mutate(()=>meta.fields.push({label:bi(),value:bi()})),null,{disabled:meta.fields.length>=8})),
     own?button('Elimina nuova voce','Delete new entry',()=>mutate(()=>{d.concepts=d.concepts.filter(x=>x.id!==own.id);delete d.terms[own.id];ui.concept=null}),'trash-2'):null):null);
  }
  function newQuestion(attach=null){ui.assessmentConfig=false;mutate(()=>{const q={id:uid('question'),prompt:bi(),options:[bi(),bi()],correct:0,concept:'',explanation:bi(),moduleId:d.moduleId};d.questions.push(q);if(attach==='checkpoint')step.question=q.id;if(attach==='final')step.questions.push(q.id);ui.question=q.id;ui.tab='questions'})}
  function cloudBank(){
   if(!ctx.cloudMode||!ctx.bankCatalog||!ctx.adoptBankQuestion)return null;
   const state=ui.cloudBank??={query:'',after:null,rows:null,selected:null,concept:'',busy:false,error:'',ticket:0,back:[]};
   const live=()=>getCourse()===c&&drafts()[id]===d;
   async function load(after=null,back=[]){
    if(state.busy||!live())return;
    const token=++state.ticket,query=state.query.trim();state.busy=true;state.error='';state.selected=null;redraw();
    try{const rows=await ctx.bankCatalog(query,after);if(live()&&token===state.ticket){state.rows=rows;state.after=after;state.back=back}}
    catch{if(live()&&token===state.ticket)state.error=tr('Banca domande non disponibile. Riprova.','Question bank unavailable. Retry.')}
    finally{if(token===state.ticket){state.busy=false;if(live())redraw()}}
   }
   async function adopt(){
    const row=state.selected,concept=state.concept,module=d.moduleId;
    if(!row||!concept||state.busy||!editable()||!resources().concepts.some(c=>c.id===concept))return;
    // Imports are independent editable copies, never immutable shared aliases.
    state.busy=true;state.error='';const token=++state.ticket;redraw();
    try{
     const receipt=await ctx.adoptBankQuestion(row.id,row.revisionId,concept,module);
     if(!live()||token!==state.ticket)return;
     if(!editable()||d.moduleId!==module||!resources().concepts.some(c=>c.id===concept))throw Error('stale-context');
     const q=receipt.payload,existing=resources().questions.find(x=>x.id===q.id);
     if(existing){
      const eq=(a,b)=>a?.it===b?.it&&a?.en===b?.en;
      if(!(existing.concept===q.concept&&existing.moduleId===q.moduleId&&existing.correct===q.correct&&eq(existing.prompt,q.prompt)&&eq(existing.explanation,q.explanation)&&existing.options.length===q.options.length&&existing.options.every((o,i)=>eq(o,q.options[i]))))throw Error('adoption-conflict');
      ui.question=q.id;
     }else mutate(()=>{d.questions.push(clone(q));ui.question=q.id},false);
     state.selected=null;state.error=tr('Domanda importata. Puoi modificarla, selezionarla nello step e salvare.','Question imported. You can edit it, select it in a step and save.');
    }catch{if(live()&&token===state.ticket)state.error=tr('Importazione non riuscita. Verifica il concetto e la disponibilità della domanda.','Import failed. Check the concept and question availability.')}
    finally{if(token===state.ticket){state.busy=false;if(live())redraw()}}
   }
   const input=h('input',{type:'search',maxlength:200,'aria-label':tr('Cerca nella banca cloud','Search cloud bank'),placeholder:tr('Cerca nella banca cloud','Search cloud bank'),value:state.query,disabled:state.busy,onInput:e=>{state.query=e.target.value}});
   const rows=state.rows||[];
   return h('section',{class:'stack compact'},h('h3',{},tr('Importa domanda','Import question')),h('p',{class:'small muted'},tr('Seleziona una domanda di un altro corso e il concetto della lezione.','Select a question from another course and the lesson concept.')),actions(input,button('Cerca','Search',()=>load(), 'search',{disabled:state.busy})),
    state.busy?h('p',{class:'small muted',role:'status'},tr('Operazione cloud in corso…','Cloud operation in progress…')):null,state.error?h('p',{role:'status',class:'small muted'},state.error):null,
    state.rows?h('div',{class:'studio-bank-list'},rows.length?rows.map(row=>h('button',{type:'button',class:'studio-bank-row'+(row.id===state.selected?.id?' selected':''),disabled:state.busy,onClick:()=>{state.selected=row;redraw()}},optionLabel(row)+' · '+String(row.courseType||'').toUpperCase())):h('p',{class:'small muted'},tr('Nessuna domanda disponibile.','No questions available.'))):null,
    state.rows?actions(state.back.length?button('Indietro','Previous',()=>load(state.back.at(-1),state.back.slice(0,-1)),'chevron-left',{disabled:state.busy}):null,rows.length===30?button('Avanti','Next',()=>load(rows.at(-1).id,[...state.back,state.after]),'chevron-right',{disabled:state.busy}):null):null,
    state.selected?stack(h('strong',{},optionLabel(state.selected)),select(tr('Concetto della lezione','Lesson concept'),conceptOpts(),state.concept,v=>{state.concept=v;redraw()},{disabled:state.busy}),button('Importa','Import',adopt,'clipboard-check',{disabled:state.busy||!state.concept})):null);
  }
  function questions(){
   const pool=resources().questions,chosen=pool.find(q=>q.id===ui.question),own=d.questions.find(q=>q.id===ui.question),adopted=chosen?.id?.startsWith('qb-adopt-');
   const search=h('input',{type:'search','aria-label':tr('Cerca nella banca','Search question bank'),placeholder:tr('Cerca domanda','Search question'),onInput:e=>{const q=e.target.value.toLocaleLowerCase();list.querySelectorAll('button').forEach(b=>b.hidden=!b.textContent.toLocaleLowerCase().includes(q))}});
   const list=h('div',{class:'studio-bank-list'},pool.map(q=>h('button',{type:'button',class:'studio-bank-row'+(q.id===ui.question?' selected':''),onClick:()=>{ui.question=q.id;redraw()}},optionLabel(q))));
   return h('section',{class:'panel stack'},h('div',{class:'studio-panel-title'},h('h2',{},tr('Domande del corso','Course questions')),button('Nuova domanda','New question',()=>newQuestion(),'clipboard-check'),ctx.cloudMode?button('Importa domanda','Import question',()=>{ui.cloudBankOpen=!ui.cloudBankOpen;redraw()},'download'):null),ui.cloudBankOpen?cloudBank():null,search,list,chosen?h('div',{class:'studio-resource-editor stack'},own&&!adopted?stack(textBox(tr('Domanda','Question'),own,'prompt'),select(tr('Concetto verificato','Assessed concept'),conceptOpts(),own.concept,v=>mutate(()=>own.concept=v)),h('h3',{},tr('Opzioni e soluzione','Options and correct answer')),
    own.options.map((o,i)=>h('div',{class:'studio-option-editor'},h('label',{class:'studio-check'},h('input',{type:'radio',name:'studio-correct',checked:own.correct===i,onChange:()=>mutate(()=>own.correct=i)}),tr('Corretta','Correct')+' '+(i+1)),field(withLang(tr('Opzione','Option'))+' '+(i+1),str(o),v=>{o[lang]=v;persist(d)},{multi:true,rows:2}),small('Rimuovi','Remove',()=>mutate(()=>{own.options.splice(i,1);if(own.correct===i)own.correct=-1;else if(own.correct>i)own.correct--}),'trash-2',{disabled:own.options.length<=2}))),
    button('Aggiungi opzione','Add option',()=>mutate(()=>own.options.push(bi())),null,{disabled:own.options.length>=8}),textBox(tr('Spiegazione della risposta','Answer explanation'),own,'explanation'),button('Elimina nuova domanda','Delete new question',()=>mutate(()=>{d.questions=d.questions.filter(q=>q.id!==own.id);ui.question=null}),'trash-2')):stack(h('h3',{},optionLabel(chosen)),h('ol',{class:'content-list'},chosen.options.map((o,i)=>h('li',{},str(o)+(i===chosen.correct?' ✓':'')))),h('p',{class:'muted small'},adopted?tr('Revisione adottata: testo, soluzione e associazione sono vincolati. Duplica per creare una nuova domanda indipendente.','Adopted revision: text, answer and mapping are pinned. Duplicate to create a new independent question.'):tr('Domanda originale non modificabile in questa bozza.','Original question is not edited in this draft.')),own&&adopted?button('Rimuovi dalla bozza','Remove from draft',()=>mutate(()=>{d.questions=d.questions.filter(q=>q.id!==own.id);ui.question=null}),'trash-2'):null,button('Duplica per modificare','Duplicate to edit',()=>mutate(()=>{const copy={...clone(chosen),id:uid('question'),moduleId:chosen.moduleId||d.moduleId,explanation:clone(chosen.explanation||resources().concepts.find(c=>c.id===chosen.concept)?.text||bi())};d.questions.push(copy);ui.question=copy.id})))):null);
  }
  function sources(){return h('section',{class:'panel stack'},h('div',{class:'studio-panel-title'},h('h2',{},tr('Fonti','Sources')),button('Nuova fonte','New source',()=>mutate(()=>{const id=uid('source');d.sources[id]={title:bi(),file:'',pages:''};ui.source=id}),'file-text')),Object.entries(r.sources).map(([id,s])=>h('div',{class:'studio-item stack compact'},h('strong',{},str(s.title)||id),Object.hasOwn(d.sources,id)?stack(titleField(tr('Titolo fonte','Source title'),s,'title'),field(tr('Documento / riferimento','Document / reference'),s.file,v=>changeField(s,'file',v)),field(tr('Pagine / sezione','Pages / section'),s.pages,v=>changeField(s,'pages',v)),small('Elimina','Delete',()=>mutate(()=>delete d.sources[id]),'trash-2')):h('p',{class:'muted small'},s.file||s.url||''))))}
  const stageNames=[tr('Informazioni','Details'),tr('Obiettivi','Objectives'),tr('Struttura','Structure'),tr('Contenuti','Content'),tr('Valutazione','Assessment'),tr('Revisione','Review')];
  function wizardStage(i){mutate(()=>{d.wizard=i;ui.tab=i<=1?'metadata':'lesson';if(i===4)ui.step=d.steps.find(s=>s.type==='checkpoint')?.id||d.steps.at(-1)?.id;if(i===5)ui.diagnostic=true})}
  const wizard=d.wizard!==null&&d.wizard!==undefined?h('section',{class:'panel studio-wizard stack compact'},h('div',{class:'studio-panel-title'},h('strong',{},tr('Creazione guidata','Guided creation')+' · '+(d.wizard+1)+' / 6'),small('Passa all’editor','Switch to editor',()=>mutate(()=>d.wizard=null))),h('div',{class:'studio-wizard-steps'},stageNames.map((name,i)=>h('button',{type:'button',class:'studio-wizard-step'+(i===d.wizard?' selected':''),'aria-current':i===d.wizard?'step':null,onClick:()=>wizardStage(i)},(i+1)+' · '+name))),h('p',{class:'small muted'},[tr('Imposta titolo, modulo, destinatari e prerequisiti.','Set title, module, audience and prerequisites.'),tr('Descrivi cosa dovrà imparare lo studente.','Describe what the learner should know.'),tr('Ordina gli step e scegli il tipo.','Arrange steps and choose types.'),tr('Compila i blocchi e collega i termini.','Complete blocks and link terms.'),tr('Scegli domande distinte, recuperi e finale.','Choose distinct questions, recovery and final check.'),tr('Correggi gli errori e apri l’anteprima.','Resolve errors and open preview.')][d.wizard]),actions(button('Indietro','Back',()=>wizardStage(Math.max(0,d.wizard-1)),'arrow-left',{disabled:d.wizard===0,class:'btn teacher-command back-link'}),button('Continua','Continue',()=>wizardStage(Math.min(5,d.wizard+1)),'arrow-right',{disabled:d.wizard===5}))):null;
  const messages={translation:tr('Completa il testo nelle lingue abilitate.','Complete the text in the enabled languages.'),noSteps:tr('Aggiungi almeno uno step.','Add at least one step.'),finalLast:tr('Occorre un solo test finale, in ultima posizione.','Exactly one final check must be last.'),firstTheory:tr('Inizia con contenuto didattico.','Start with teaching content.'),questionMissing:tr('Seleziona una domanda valida.','Select a valid question.'),questionDuplicate:tr('La domanda è già usata nella lezione.','Question already used in this lesson.'),fewQuestions:tr('Consigliate almeno tre domande finali.','At least three final questions recommended.'),noRecovery:tr('Valuta un percorso di recupero.','Consider a recovery path.'),objectives:tr('Definisci gli obiettivi didattici.','Define learning objectives.'),termMissing:tr('Collega un concetto valido.','Link a valid concept.'),sourceMissing:tr('Completa o seleziona la fonte.','Complete or select the source.'),imageMissing:tr('Inserisci un’immagine valida.','Insert a valid image.'),solution:tr('Imposta almeno due opzioni e la soluzione.','Set at least two options and the correct answer.'),link:tr('Il link deve essere HTTPS.','Link must be HTTPS.'),noBlocks:tr('Aggiungi un blocco di contenuto.','Add a content block.'),baseConflict:tr('La bozza non corrisponde alla versione originale della lezione.','Draft does not match the original lesson version.'),resourceConflict:tr('Identificativo già utilizzato: non è possibile sostituire una risorsa esistente.','Identifier already in use: existing resources cannot be replaced.'),moduleMissing:tr('Seleziona un modulo valido.','Select a valid module.'),duplicateOption:tr('Le opzioni di risposta devono essere distinte.','Answer options must be distinct.'),tableShape:tr('Completa una tabella con colonne e righe coerenti.','Complete a table with consistent rows and columns.'),limit:tr('Limite del formato superato.','Format limit exceeded.')};
  function navigateIssue(issue){ui.diagnostic=true;if(issue.path.endsWith('.it'))ui.lang='it';else if(issue.path.endsWith('.en'))ui.lang='en';if(issue.step){ui.step=issue.step;ui.tab='lesson';const target=d.steps.find(s=>s.id===issue.step)?.blocks?.find(b=>b.id===issue.block);if(target&&configuredVisual(target.type)){ui.visualConfig=target.id;ui.visualConfigScroll=0}}else if(issue.path.startsWith('question/')){ui.tab='questions';ui.question=issue.path.split('/')[1]}else if(issue.path.startsWith('concept/')||issue.path.startsWith('term/')){ui.tab='kb';ui.concept=issue.path.split('/')[1]}else if(issue.path.startsWith('source/'))ui.tab='sources';else ui.tab='metadata';redraw();if(!issue.step&&issue.path==='title'){document.getElementById('studio-lesson-title')?.focus();return}if(issue.block){const b=[...document.querySelectorAll('[data-studio-block]')].find(x=>x.dataset.studioBlock===issue.block);b?.scrollIntoView({block:'center'});const comparisonIssue=/^items\.(\d+)\.(title|text)\.(it|en)$/.exec(issue.path);const target=comparisonIssue?b?.querySelector('[data-comparison-index="'+comparisonIssue[1]+'"] .studio-comparison-'+comparisonIssue[2]):null;(target||b?.querySelector('textarea,input,select,[contenteditable=true]'))?.focus({preventScroll:true})}else document.querySelector('.studio-main input,.studio-main select,.studio-main textarea')?.focus()}
  const problems=diagnose(c,d),errors=problems.filter(x=>x.severity==='error').length;
  function verify(){ui.diagnostic=true;ui.notice='';redraw()}
  function compile(action){try{if(ctx.cloudMode){if(action==='preview')ctx.preview(d);return}if(action==='export'){const pkg=compileDraft(c,d);download('learning-cri-'+d.id+'-v'+pkg.version+'.json',pkg)}else{compilePreview(c,d);goto('studio-preview/'+d.id)}}catch{ui.diagnostic=true;ui.notice=tr('Correggi i problemi prima di aprire l’anteprima o esportare il corso.','Resolve the problems before previewing or exporting the course.');redraw()}}
  const diagnostics=ui.diagnostic?h('section',{class:'studio-diagnostics panel stack compact',role:'region','aria-label':tr('Verifica lezione','Lesson validation')},h('div',{class:'studio-panel-title'},h('h2',{},tr('Verifica lezione','Lesson validation')),small('Chiudi','Close',()=>{ui.diagnostic=false;redraw()},'x')),h('p',{class:errors?'studio-error':'studio-success'},errors+' '+tr('errori','errors')+' · '+(problems.length-errors)+' '+tr('avvisi','warnings')),problems.length?problems.map(p=>h('button',{type:'button',class:'studio-diagnostic '+p.severity,onClick:()=>navigateIssue(p)},icon(p.severity==='error'?'x':'triangle-alert'),h('span',{},messages[p.code]||p.code,h('small',{class:'muted'},(d.steps.find(s=>s.id===p.step)?stepName(d.steps.find(s=>s.id===p.step))+' · ':'')+p.path)))):h('p',{},tr('Nessun problema strutturale rilevato.','No structural issues detected.')),h('p',{class:'small muted'},tr('La verifica strutturale non sostituisce la revisione didattica.','Structural validation does not replace editorial review.'))):null;
  const selected=ui.tab==='lesson'&&step;
  const typeDialog=selected?h('dialog',{class:'studio-step-type-dialog','aria-label':tr('Cambia tipo di step','Change step type')}):null;
  const typeModal=typeDialog?bindModalDialog(typeDialog):null;
  if(typeDialog){
   const typeControl=select(tr('Tipo di step','Step type'),Object.keys(stepTypes).filter(k=>k===step.type||k!=='final'||!d.steps.some(s=>s.type==='final')).map(k=>[k,t('step_'+k)]),step.type,()=>{});
   const input=typeControl.querySelector('select');
   typeDialog.append(h('div',{class:'stack compact'},h('h2',{},tr('Cambia tipo di step','Change step type')),h('p',{},tr('I blocchi compatibili vengono mantenuti. Passare da o a una verifica sostituisce il contenuto dello step.','Compatible blocks are retained. Switching to or from an assessment replaces the step content.')),typeControl,actions(button('Annulla','Cancel',()=>typeModal.close()),button('Applica','Apply',()=>{const v=input.value;typeModal.close();if(v!==step.type)mutate(()=>{changeStepType(d.steps,index,v);ui.assessmentConfig=false;ui.assessmentRecovery=false;ui.visualConfig=null})}))));
  }
  const stepActions=selected?[
   [[tr('Cambia tipo di step','Change step type'),stepTypes[step.type],()=>typeModal.open()],...(['checkpoint','final'].includes(step.type)?[[step.type==='final'?tr('Gestisci domande','Manage questions'):tr('Configura verifica','Configure checkpoint'),'clipboard-check',()=>{ui.assessmentConfig=true;redraw()}]]:[])],
   [[tr('Sposta step a sinistra','Move step left'),'arrow-left',()=>reorder(index,index-1),!canReorderStep(d.steps,index,index-1)],[tr('Sposta step a destra','Move step right'),'arrow-right',()=>reorder(index,index+1),!canReorderStep(d.steps,index,index+1)]],
   [[tr('Duplica step','Duplicate step'),'copy-plus',()=>mutate(()=>{const n=duplicateStep(step);d.steps.splice(index+1,0,n);ui.step=n.id}),step.type==='final'||d.steps.length>=50],[tr('Copia step','Copy step'),'copy',()=>{ui.clipboard={kind:'step',value:clone(step)};redraw()}],[tr('Elimina step','Delete step'),'trash-2',removeStep]]
  ]:[];
  const help=h('section',{class:'panel stack'},h('h2',{},tr('Come usare l’editor','Using the editor')),h('p',{},tr('Crea una lezione in sei fasi oppure lavora direttamente. Compila i contenuti nelle lingue abilitate dal corso.','Create a lesson in six stages or work directly. Complete content in the languages enabled for the course.')),h('p',{},tr('Usa i blocchi disponibili, seleziona un testo per collegarlo alla KB, scegli domande distinte e verifica prima dell’anteprima.','Use the available blocks, select text to link it to the KB, choose distinct questions and validate before preview.')),button('Avvia guida','Start guide',()=>wizardStage(0),'play'),ctx.cloudMode?null:button('Esporta bozza','Export draft',()=>download('bozza-'+d.id+'.json',d),'file-text'));
  const central=ui.tab==='metadata'?meta():ui.tab==='kb'?kb():ui.tab==='questions'?questions():ui.tab==='sources'?sources():ui.tab==='help'?help:content();
  // Configuration is separate from the lesson scene. Structural mutations may
  // redraw the Studio, but the same modal stays selected and preserves its scroll.
  const configured=selected&&step.blocks?.find(b=>b.id===ui.visualConfig&&configuredVisual(b.type));
  let visualDialog=null;
  if(configured){
   const configTitle=tr('Modifica','Edit')+' · '+blockName(configured.type);
   const configMutate=(fn,refresh=true)=>{if(visualDialog?.isConnected)ui.visualConfigScroll=visualDialog.scrollTop;mutate(fn,refresh)};
   visualDialog=h('dialog',{class:'studio-visual-dialog','aria-label':configTitle,onCancel:e=>{e.preventDefault();closeVisualConfig(configured)}},
    h('header',{class:'studio-visual-dialog-header'},h('h2',{},configTitle),iconButton('Chiudi','Close','x',()=>closeVisualConfig(configured))),
    configured.type==='image'?h('div',{class:'studio-image-config'},imageConfig(configured,configMutate)):visualEditor(configured,{h,icon,tr,lang,mutate:configMutate,canEdit:editable,capture:()=>{if(editable()){hist.push(d);setStatus()}},persist:()=>{if(editable())persist(d)},sourceOpts,notify:ctx.notify,sourceDisclosure:visualSource,previewToggle:false}),
    h('footer',{class:'studio-visual-dialog-footer'},button('Torna alla lezione','Return to lesson',()=>closeVisualConfig(configured),'check')));
   queueMicrotask(()=>{if(visualDialog.isConnected&&ui.visualConfig===configured.id){visualDialog.showModal();visualDialog.scrollTop=ui.visualConfigScroll||0}});
  }else if(ui.visualConfig)ui.visualConfig=null;
  let assessmentDialog=null;
  const assessmentMutate=(fn,refresh=true)=>{
   if(assessmentDialog?.isConnected){
    const active=document.activeElement;
    ui.assessmentScroll=assessmentDialog.scrollTop;
    ui.assessmentListScroll=assessmentDialog.querySelector('.studio-final-question-list')?.scrollTop||0;
    const row=active?.closest('.studio-final-question-row');
    ui.assessmentFocus=row?{id:row.dataset.questionId,control:active.matches('.studio-projection-toggle input')?'projection':'selection'}:null;
   }
   mutate(fn,refresh);
  };
  if(selected&&ui.assessmentConfig&&['checkpoint','final'].includes(step.type)){
   const title=step.type==='final'?tr('Gestisci domande','Manage questions'):tr('Configura verifica','Configure checkpoint');
   const close=()=>{ui.assessmentConfig=false;ui.assessmentScroll=0;ui.assessmentListScroll=0;ui.assessmentFocus=null;ui.assessmentSearch='';redraw();requestAnimationFrame(()=>document.querySelector('.studio-assessment-command')?.focus({preventScroll:true}))};
   assessmentDialog=h('dialog',{class:'studio-visual-dialog studio-assessment-dialog','aria-label':title,onCancel:e=>{e.preventDefault();close()}},
    h('header',{class:'studio-visual-dialog-header'},h('h2',{},title),iconButton('Chiudi','Close','x',close)),
    h('div',{class:'studio-assessment-config'},step.type==='final'?finalConfig(assessmentMutate):checkpointConfig(assessmentMutate)),
    h('footer',{class:'studio-visual-dialog-footer'},button('Torna alla lezione','Return to lesson',close,'check')));
   queueMicrotask(()=>{if(assessmentDialog.isConnected&&ui.assessmentConfig){assessmentDialog.showModal();const saved=ui.assessmentFocus;const row=saved&&[...assessmentDialog.querySelectorAll('.studio-final-question-row:not([hidden])')].find(x=>x.dataset.questionId===saved.id);const active=row?.querySelector(saved.control==='projection'?'.studio-projection-toggle input':'.studio-question-option input');active?.focus({preventScroll:true});const list=assessmentDialog.querySelector('.studio-final-question-list');if(list)list.scrollTop=ui.assessmentListScroll||0;assessmentDialog.scrollTop=ui.assessmentScroll||0}});
  }
  const title=field(withLang(tr('Titolo lezione','Lesson title')),str(d.title),v=>{d.title[lang]=v;persist(d)},{attrs:{id:'studio-lesson-title',placeholder:tr('Lezione senza titolo','Untitled lesson'),maxlength:12000}});
  // The field's accessible name replaces the former duplicated heading/label.
  const titleInput=title.querySelector('input');title.replaceChildren(titleInput);
  const languageName=l=>l==='it'?tr('Italiano','Italian'):tr('Inglese','English');
  const flag=l=>h('span',{class:'studio-language-flag flag-'+l,'aria-hidden':'true'});
  const languageTrigger=h('button',{type:'button',class:'btn studio-icon-button studio-language-trigger','aria-label':tr('Lingua del contenuto','Content language')+': '+languageName(lang),title:languageName(lang),'aria-haspopup':'true'},flag(lang));
  const languageMenu=h('div',{id:'studio-language-menu-'+(++menuSerial),class:'studio-dropdown studio-language-menu',popover:'auto','aria-label':tr('Lingua del contenuto','Content language')},
   languages.map(l=>h('button',{type:'button',class:'btn studio-icon-button studio-language-option','aria-label':languageName(l),title:languageName(l),'aria-pressed':String(l===lang),'data-language':l,onClick:()=>{languageMenu.hidePopover();if(ui.lang!==l){ui.lang=l;redraw();document.querySelector('.studio-language-trigger')?.focus({preventScroll:true})}}},flag(l))));
  bindAnchoredPopover(languageTrigger,languageMenu,{keyboard:true});
  const language=languages.length>1?h('div',{class:'studio-language-control'},languageTrigger,languageMenu):null;
  const saveButton=iconButton('Salva','Save','save',()=>ctx.cloudMode?ctx.commit(d,false):persist(d),{id:'studio-save',class:'btn studio-icon-button'+(ctx.cloudMode?' primary':''),'data-saved':String(!ctx.saveStatus().error&&ui.savedUntil>Date.now())});
  if(!ctx.cloudMode)saveButton.append(icon('loader-circle'));
  if(ui.savedUntil>Date.now()){clearTimeout(ui.saveTimer);ui.saveTimer=setTimeout(()=>{if(saveButton.isConnected)saveButton.dataset.saved='false'},ui.savedUntil-Date.now())}
  const actionsLabel=tr('Azioni','Actions'),actionsTrigger=h('button',{type:'button',class:'btn studio-actions-trigger'},icon('ellipsis'),h('span',{},actionsLabel),icon('chevron-down'));
  const navItems=[['lesson',tr('Contenuti','Content'),'book-open'],['metadata',tr('Informazioni','Details'),'file-text'],['kb',tr('Enciclopedia','Knowledge base'),'library-big'],['questions',tr('Banca domande','Question bank'),'clipboard-check'],['sources',tr('Fonti','Sources'),'file-text']];
  const actionsMenu=dropdown(actionsTrigger,[
   navItems.map(([key,label,ico])=>[label,ico,()=>gotoTab(key)]),...stepActions,
   [[tr('Verifica','Validate'),'clipboard-check',verify],...(ctx.cloudMode?[]:[[tr('Esporta corso','Export course'),'file-text',()=>compile('export')],[tr('Scarica bozza','Download draft'),'download',()=>download('bozza-'+d.id+'.json',d)]])],
   [[tr('Creazione guidata','Guided creation'),'workflow',()=>wizardStage(0)],[tr('Guida','Help'),'circle-help',()=>gotoTab('help')],[tr('Galleria componenti','Component gallery'),'library-big',()=>goto('studio-gallery/content~'+d.id)],[ctx.cloudMode?tr('Programma del corso','Course programme'):tr('Torna alle bozze','Back to drafts'),'arrow-left',()=>goto('studio')]]
  ],actionsLabel);
  return h('article',{class:'studio stack editor-view','aria-label':tr('Editor della lezione','Lesson editor')},heading(tr('Editor della lezione','Lesson editor'),ctx.cloudMode?'teacher/editor':'studio'),h('section',{class:'studio-toolbar panel'},h('div',{class:'studio-toolbar-title'},title,h('span',{id:'studio-save-state',class:'small muted',role:'status','data-error':String(ctx.saveStatus().error)},saveMessage())),
    h('div',{class:'studio-toolbar-actions'},language,iconButton('Verifica','Validate',errors?'circle-alert':'clipboard-check',verify,{class:'btn studio-icon-button studio-check-command','data-invalid':String(errors>0),title:tr('Verifica','Validate')+(errors?' · '+errors+' '+tr('errori','errors'):'')}),iconButton('Annulla','Undo','undo',()=>revert('undo'),{id:'studio-undo',disabled:!hist.past.length}),iconButton('Ripristina','Redo','redo',()=>revert('redo'),{id:'studio-redo',disabled:!hist.future.length}),saveButton,iconButton('Anteprima','Preview','eye',()=>compile('preview'),{class:'btn studio-icon-button primary'}),actionsTrigger,actionsMenu)),
    ui.notice?h('p',{role:'status',class:'studio-error'},ui.notice):null,wizard,
    h('div',{class:'studio-stepper-row'},strip),h('div',{class:'studio-workspace'},h('div',{class:'studio-main stack'},diagnostics,central)),typeDialog,visualDialog,assessmentDialog);

 }
 return {hub,editor,open};
}

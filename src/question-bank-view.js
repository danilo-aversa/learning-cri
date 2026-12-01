// Uses the existing Teacher Workspace components and auth-scoped service.
export function createQuestionBankPanel({h,btn,icon,actions,language,service,org,role,current,refreshIcons,setBusy,setDirty=()=>{},courseUid=null,reviewOnly=false,showReviewQueue=true}){
 const tr=(it,en)=>language()==='en'?en:it,loc=v=>typeof v==='string'?v:v?.[language()]||v?.it||v?.en||'';
 const types=['single','multiple','boolean','matching','ordering','completion'];
 const typeLabel=type=>({single:tr('Scelta singola','Single choice'),multiple:tr('Scelta multipla','Multiple choice'),boolean:tr('Vero / falso','True / false'),matching:tr('Associazioni','Matching'),ordering:tr('Ordinamento','Ordering'),completion:tr('Completamento','Completion')})[type];
 const root=h('div',{class:'stack compact'}),courses=h('div',{class:'stack compact'}),list=h('div',{class:'teacher-list'});
 let selected=null,request=0,locked=false,cursors=[null],metadata=null,formDirty=false,bankQuery='';
 const editor=h('div',{class:'stack compact'});
 const markDirty=value=>{formDirty=value;setDirty(value)};
 const discard=()=>!formDirty||confirm(tr('Abbandonare le modifiche della domanda?','Discard question edits?'));
 function closeEditor(){if(!locked&&discard()){markDirty(false);replace(editor)}}
 const notice=(v,error=false,scope=null)=>h('p',{class:'small muted',role:error?'alert':'status','data-load-scope':error?null:scope},v);
 const error=e=>e?.code==='forbidden'?tr('Accesso non autorizzato.','Access denied.'):e?.code==='revision-conflict'?tr('La revisione è cambiata. Ricarica la banca.','The revision changed. Reload the bank.'):tr('Operazione non riuscita. Riprova.','Operation failed. Retry.');
 const replace=(el,...nodes)=>{if(current()){el.replaceChildren(...nodes.flat(Infinity).filter(x=>x!=null&&x!==false));if(el===editor){const editing=!!editor.childElementCount;list.hidden=editing;courses.hidden=editing}refreshIcons(root)}};
 const editable=!reviewOnly&&(role==='admin'||role==='teacher');
 const textFor=row=>loc(row.payload?.prompt)||tr('Domanda senza titolo','Untitled question');
 function questionDetails(row){
  const payload=row.payload||{},options=Array.isArray(payload.options)?payload.options:[];
  const correct=payload.correct;
  const type=payload.type||'single',items=type==='matching'?(payload.left||[]).map((l,i)=>loc(l)+' → '+loc(options[correct?.[i]])):type==='ordering'?(correct||[]).map(i=>loc(options[i])):type==='completion'?(payload.accepted?.[language()]||payload.accepted?.it||[]):options.map((o,i)=>[loc(o.label||o),typeof correct==='number'&&i===correct||Array.isArray(correct)&&correct.includes(i)?h('strong',{class:'small'},' · '+tr('Corretta','Correct')):null]);
  return h('div',{class:'stack compact'},h('p',{class:'small muted'},typeLabel(type)||type),h('ol',{class:'content-list'},items.map(v=>h('li',{},v))),
   payload.explanation?h('p',{class:'small'},loc(payload.explanation)):null,
   row.source?.reference?h('p',{class:'small muted'},tr('Fonte: ','Source: ')+row.source.reference):row.source?.source?h('p',{class:'small muted'},tr('Fonte: ','Source: ')+loc(row.source.source.title)):null,
   row.source?.concept?h('p',{class:'small muted'},tr('Obiettivo: ','Objective: ')+loc(row.source.concept.title)):null,
   Array.isArray(row.topics)&&row.topics.length?h('p',{class:'small muted'},tr('Argomenti: ','Topics: ')+row.topics.map(t=>loc(t.title)).join(' · ')):null,
   row.authorId===null?h('p',{class:'small muted'},tr('Autore storico non documentato.','Historical author not documented.')):null);
 }
 async function mutate(fn,reload,feedback){
  if(locked||!current())return;locked=true;setBusy(true);editor.inert=true;
  try{await fn();if(current())await reload()}
  catch(e){if(current())replace(feedback,notice(error(e),true))}
  finally{locked=false;editor.inert=false;if(current())setBusy(false)}
 }
 function pageButtons(rows,history,load){
  return actions(history.length>1?btn(tr('Indietro','Previous'),()=>{if(!locked&&discard()){markDirty(false);replace(editor);history.pop();load()}},false,'chevron-left'):null,
   rows.length===50?btn(tr('Avanti','Next'),()=>{if(!locked&&discard()){markDirty(false);replace(editor);history.push(rows.at(-1).id);load()}},false,'chevron-right'):null);
 }
 function card(row){
  const feedback=h('div',{role:'status'}),outdated=!!row.sharedRevisionId&&row.sharedRevisionId!==row.revisionId;
  const visibility=row.visibility==='reserved'?tr('Riservata','Reserved'):outdated?tr('Condivisione da aggiornare','Share needs updating'):row.sharedRevisionId?tr('Condivisa','Shared'):tr('Privata','Private');
  const reload=()=>loadQuestions(),canEdit=['legacy-single','assessment-v1'].includes(row.format)&&row.visibility!=='reserved';
  const completeForSharing=row.format!=='legacy-single'||['it','en'].every(l=>row.payload?.prompt?.[l]?.trim()&&(row.payload?.options||[]).length>=2&&(row.payload?.options||[]).every(o=>o?.[l]?.trim()));
  const share=row.canAuthorize&&canEdit&&completeForSharing&&(!row.sharedRevisionId||outdated)?btn(outdated?tr('Aggiorna condivisione','Update sharing'):tr('Condividi','Share'),()=>{if(confirm(outdated?tr('Condividere questa versione al posto di quella precedente? I quiz già avviati non cambieranno.','Share this version instead of the previous one? Existing attempts will not change.'):tr('Confermi di avere il diritto di condividere questa domanda come materiale di esercitazione?','Confirm that you have permission to share this practice question?')))mutate(()=>service.shareQuestionDirect(org,row.id,row.revisionId,true),reload,feedback)},false,'globe'):null;
  const revoke=row.canAuthorize&&row.sharedRevisionId?btn(tr('Revoca condivisione','Revoke sharing'),()=>{if(confirm(tr('Escludere questa domanda dai nuovi quiz condivisi?','Exclude this question from new shared quizzes?')))mutate(()=>service.revokeQuestionShare(org,row.id,row.sharedRevisionId),reload,feedback)},false,'lock'):null;
  const extra=[selected?.owner&&row.visibility!=='reserved'?btn(tr('Equivalenza','Equivalence'),()=>openGroup(row),false,'link'):null,selected?.owner&&row.visibility!=='reserved'?btn(tr('Equivalenze tra corsi','Cross-course equivalences'),()=>openEquivalences(row),false,'link'):null,revoke,row.pendingRequestId?btn(tr('Annulla richiesta precedente','Cancel legacy request'),()=>{if(confirm(tr('Annullare la precedente richiesta?','Cancel the legacy request?')))mutate(()=>service.decideQuestionShare(org,row.pendingRequestId,'withdrawn'),reload,feedback)},false,'x'):null].filter(Boolean);
  const more=h('div',{class:'stack compact',hidden:true},actions(extra));
  const toggle=extra.length?btn(tr('Altre azioni','More actions'),()=>{more.hidden=!more.hidden;toggle.setAttribute('aria-expanded',String(!more.hidden))},false,'ellipsis',{'aria-expanded':'false'}):null;
  return h('details',{class:'panel stack compact qb-question-card'},h('summary',{},h('strong',{},textFor(row)),h('span',{class:'small muted'},' · '+visibility)),questionDetails(row),
    actions(canEdit?btn(tr('Modifica','Edit'),()=>openEditor(row),true,'pencil',{disabled:!!row.pendingRequestId}):null,share,toggle),row.canAuthorize&&!completeForSharing?h('p',{class:'small muted'},tr('Domanda disponibile nel corso. Per condividerla nella banca comune, completa entrambe le traduzioni.','Available in the course. Complete both translations to share it in the common bank.')):null,extra.length?more:null,feedback);
 }
 function openEditor(row=null){
  if(locked||!current()||!metadata||!selected||!discard())return;
  markDirty(false);
  const existing=row?.payload||{};let kind=existing.type||'single',editLang=language()==='en'?'en':'it';const feedback=h('div',{role:'status'}),suggestions=h('div',{class:'stack compact'}),optionArea=h('div',{class:'stack compact'});
  const field=(label,value='',max=4000,multiline=false)=>{const input=h(multiline?'textarea':'input',{maxlength:max,rows:multiline?3:null,type:multiline?null:'text',onInput:()=>{markDirty(true);replace(suggestions)}});input.value=value;return {input,node:h('label',{class:'field'},h('span',{},label),input)}};
  const languageNode=(node,lang)=>{node.setAttribute('data-qb-language',lang);node.hidden=lang!==editLang;return node};
  const languageSelect=h('select',{'aria-label':tr('Lingua del contenuto','Content language'),onChange:e=>setLanguage(e.target.value)},h('option',{value:'it',selected:editLang==='it'},'Italiano'),h('option',{value:'en',selected:editLang==='en'},'English'));
  function setLanguage(lang){editLang=lang;languageSelect.value=lang;editor.querySelectorAll('[data-qb-language]').forEach(node=>{node.hidden=node.getAttribute('data-qb-language')!==lang})}
  const bilingual=(label,value={},max=4000,multiline=true)=>{const it=field(label+' (IT)',value?.it||'',max,multiline),en=field(label+' (EN)',value?.en||'',max,multiline);return {nodes:[languageNode(it.node,'it'),languageNode(en.node,'en')],read:()=>({it:it.input.value.trim(),en:en.input.value.trim()})}};
  const prompt=bilingual(tr('Domanda','Question'),existing.prompt),explanation=bilingual(tr('Spiegazione','Explanation'),existing.explanation,8000);
  const source=field(tr('Riferimento alla fonte','Source reference'),row?.source?.reference||'',2000,false);
  const objective=h('select',{'aria-label':tr('Obiettivo didattico','Learning objective'),onChange:()=>{markDirty(true);objectiveNew.hidden=objective.value!=='new'}},h('option',{value:'new'},tr('Nuovo obiettivo','New objective')),metadata.objectives.map(o=>h('option',{value:o.id},loc(o.title))));
  objective.value=row?.objectiveId&&metadata.objectives.some(o=>o.id===row.objectiveId)?row.objectiveId:'new';
  const objectiveTitle=bilingual(tr('Titolo obiettivo','Objective title'),{},500,false);
  const objectiveNew=h('div',{class:'stack compact',hidden:objective.value!=='new'},objectiveTitle.nodes);
  const difficulty=h('select',{'aria-label':tr('Difficoltà','Difficulty'),onChange:()=>markDirty(true)},h('option',{value:''},tr('Non classificata','Unclassified')),[1,2,3,4,5].map(x=>h('option',{value:String(x)},String(x))));
  difficulty.value=row?.difficulty==null?'':String(row.difficulty);
  const existingTags=Array.isArray(metadata.topics)?metadata.topics:[],topicIds=new Set((row?.topics||[]).map(t=>t.id)),newTopics=[];
  const topicsArea=h('div',{class:'stack compact'}),tagMatches=h('div',{class:'stack compact'}),tagSelected=h('div',{class:'actions flex flex-wrap'});
  const tagSearch=h('input',{type:'search',placeholder:tr('Cerca argomento','Search topic'),'aria-label':tr('Cerca argomento','Search topic'),onInput:()=>drawTags()});
  const newTagIt=h('input',{type:'text',maxlength:200,'aria-label':tr('Nuovo argomento (IT)','New topic (IT)')});
  const newTagEn=h('input',{type:'text',maxlength:200,'aria-label':tr('Nuovo argomento (EN)','New topic (EN)')});
  const tagProblem=h('p',{class:'small muted',role:'status'});
  const topicTitle=id=>existingTags.find(t=>t.id===id)?.title||(row?.topics||[]).find(t=>t.id===id)?.title;
  function drawTags(){
   const needle=tagSearch.value.trim().toLocaleLowerCase();
   const matches=needle?existingTags.filter(t=>!topicIds.has(t.id)&&loc(t.title).toLocaleLowerCase().includes(needle)):[];
   replace(tagSelected,[...topicIds].map(id=>btn(loc(topicTitle(id))+' ×',()=>{topicIds.delete(id);markDirty(true);drawTags()},false,'x',{'aria-label':tr('Rimuovi argomento ','Remove topic ')+loc(topicTitle(id))})),newTopics.map((t,i)=>btn(loc(t)+' ×',()=>{newTopics.splice(i,1);markDirty(true);drawTags()},false,'x')));
   replace(tagMatches,matches.slice(0,20).map(t=>btn(loc(t.title),()=>{if(topicIds.size+newTopics.length>=20){tagProblem.textContent=tr('Massimo 20 argomenti.','Maximum 20 topics.');return}topicIds.add(t.id);markDirty(true);drawTags()},false,'plus')),matches.length>20?notice(tr('Affina la ricerca per altre voci.','Refine search for more entries.')):null);
  }
  function addTag(){
   const it=newTagIt.value.trim(),en=newTagEn.value.trim();
   if(!it||!en||newTopics.length>=10||topicIds.size+newTopics.length>=20){tagProblem.textContent=tr('Inserisci entrambe le lingue; massimo 20 argomenti e 10 nuovi per revisione.','Enter both languages; maximum 20 topics and 10 new per revision.');return}
   if(newTopics.some(t=>t.it.toLocaleLowerCase()===it.toLocaleLowerCase()&&t.en.toLocaleLowerCase()===en.toLocaleLowerCase()))return;
   newTopics.push({it,en});newTagIt.value='';newTagEn.value='';tagProblem.textContent='';markDirty(true);drawTags();
  }
  topicsArea.append(h('h3',{},tr('Argomenti','Topics')),tagSelected,tagSearch,tagMatches,h('details',{class:'stack compact'},h('summary',{},tr('Nuovo argomento','New topic')),h('div',{class:'two-grid'},h('label',{class:'field'},tr('Nuovo argomento (IT)','New topic (IT)'),newTagIt),h('label',{class:'field'},tr('Nuovo argomento (EN)','New topic (EN)'),newTagEn)),btn(tr('Aggiungi argomento','Add topic'),addTag,false,'plus'),tagProblem));
  drawTags();
  const blank=()=>({it:'',en:''});
  let options=Array.isArray(existing.options)&&existing.options.length>=2?existing.options.map(o=>({it:o.it,en:o.en})):[blank(),blank()];
  let left=Array.isArray(existing.left)?existing.left.map(o=>({...o})):[],correct=Number.isInteger(existing.correct)?existing.correct:0,multiple=Array.isArray(existing.correct)?[...existing.correct]:[],optionFields=[],leftFields=[],acceptedFields=null;
  if(kind==='matching'&&Array.isArray(existing.correct))options=existing.correct.map(i=>({...existing.options[i]}));
  if(kind==='ordering'&&Array.isArray(existing.correct))options=existing.correct.map(i=>({...existing.options[i]}));
  const readOptions=()=>optionFields.map(f=>f.read()),readLeft=()=>leftFields.map(f=>f.read());
  const choice=h('select',{'aria-label':tr('Tipo di domanda','Question type'),disabled:!!row,onChange:e=>{
   if(e.target.value===kind)return;
   if(!confirm(tr('Cambiare tipologia azzera le risposte configurate. Continuare?','Changing type resets the configured answers. Continue?'))){choice.value=kind;return}
   kind=e.target.value;options=Array.from({length:kind==='multiple'?3:2},blank);left=Array.from({length:2},blank);correct=0;multiple=[];acceptedFields=null;markDirty(true);drawOptions();
  }},types.map(type=>h('option',{value:type,selected:kind===type},typeLabel(type))));
  const removeOption=i=>{options=readOptions();if(kind==='matching'){left=readLeft();left.splice(i,1)}options.splice(i,1);if(correct===i)correct=0;else if(correct>i)correct--;multiple=multiple.filter(n=>n!==i).map(n=>n>i?n-1:n);markDirty(true);drawOptions()};
  const addOption=()=>{options=readOptions();options.push(blank());if(kind==='matching'){left=readLeft();left.push(blank())}markDirty(true);drawOptions()};
  function drawOptions(){
   optionFields=[];leftFields=[];
   if(kind==='completion'){
    const variants=acceptedFields?{it:acceptedFields.it.value,en:acceptedFields.en.value}:{it:kind===existing.type?(existing.accepted?.it||[]).join('\n'):'',en:kind===existing.type?(existing.accepted?.en||[]).join('\n'):''};
    const fieldFor=(lang,label)=>h('textarea',{rows:4,maxlength:5500,'aria-label':label,value:variants[lang],onInput:()=>markDirty(true)});
    acceptedFields={it:fieldFor('it',tr('Varianti accettate (IT)','Accepted variants (IT)')),en:fieldFor('en',tr('Varianti accettate (EN)','Accepted variants (EN)'))};
    replace(optionArea,notice(tr('Una risposta testuale. Inserisci una variante accettata per riga in ciascuna lingua. Maiuscole e spazi non influiscono; accenti e punteggiatura sì.','One text answer. Enter an accepted variant per line in each language. Case and whitespace are ignored; accents and punctuation matter.')),languageNode(h('label',{class:'field'},tr('Varianti accettate (IT)','Accepted variants (IT)'),acceptedFields.it),'it'),languageNode(h('label',{class:'field'},tr('Varianti accettate (EN)','Accepted variants (EN)'),acceptedFields.en),'en'));return;
   }
   if(kind==='boolean'){
    replace(optionArea,[tr('Vero','True'),tr('Falso','False')].map((label,i)=>h('label',{class:'choice'},h('input',{type:'radio',name:'qb-correct',checked:correct===i,onChange:()=>{correct=i;markDirty(true)}}),label)));return;
   }
   if(kind==='matching'&&left.length!==options.length)left=options.map(blank);
   optionFields=options.map((o,i)=>bilingual(kind==='matching'?tr('Abbinamento ','Match ')+(i+1):kind==='ordering'?tr('Elemento ','Item ')+(i+1):tr('Risposta ','Option ')+(i+1),o,2000,false));
   if(kind==='matching')leftFields=left.map((o,i)=>bilingual(tr('Termine ','Term ')+(i+1),o,2000,false));
   const min=kind==='multiple'?3:2;
   const move=(i,delta)=>{options=readOptions();const j=i+delta;[options[i],options[j]]=[options[j],options[i]];markDirty(true);drawOptions()};
   const hint=kind==='multiple'?tr('Seleziona almeno due risposte corrette e almeno una errata.','Select at least two correct answers and one incorrect answer.'):kind==='matching'?tr('Ogni riga costituisce una coppia corretta. Il server mescolerà la colonna destra.','Each row is a correct pair. The server shuffles the right column.'):kind==='ordering'?tr('Disponi gli elementi nell’ordine corretto. Il server li mescolerà.','Arrange items in correct order. The server shuffles them.'):null;
   replace(optionArea,hint?notice(hint):null,optionFields.map((f,i)=>h('div',{class:'panel stack compact'},h('div',{class:'list-row'},h('strong',{},(kind==='matching'?tr('Coppia ','Pair '):kind==='ordering'?tr('Posizione ','Position '):tr('Risposta ','Option '))+(i+1)),actions(kind==='ordering'?btn(tr('Sposta su','Move up'),()=>move(i,-1),false,'chevron-up',{disabled:i===0}):null,kind==='ordering'?btn(tr('Sposta giù','Move down'),()=>move(i,1),false,'chevron-down',{disabled:i===options.length-1}):null,btn(tr('Rimuovi','Remove'),()=>removeOption(i),false,'trash-2',{disabled:options.length<=min}))),kind==='matching'?leftFields[i].nodes:null,f.nodes,kind==='single'||kind==='multiple'?h('label',{class:'choice'},h('input',{type:kind==='single'?'radio':'checkbox',name:kind==='single'?'qb-correct':null,checked:kind==='single'?correct===i:multiple.includes(i),onChange:e=>{if(kind==='single')correct=i;else multiple=e.target.checked?[...multiple,i]:multiple.filter(n=>n!==i);markDirty(true)}}),tr('Risposta corretta','Correct answer')):null)),btn(kind==='matching'?tr('Aggiungi coppia','Add pair'):kind==='ordering'?tr('Aggiungi elemento','Add item'):tr('Aggiungi risposta','Add option'),addOption,false,'plus',{disabled:options.length>=8}));
  }
  drawOptions();
  function readPayload(){
   const base={prompt:prompt.read(),explanation:explanation.read()};
   if(kind==='single')return {...base,options:readOptions(),correct};
   if(kind==='boolean')return {...base,type:kind,options:[{it:'Vero',en:'True'},{it:'Falso',en:'False'}],correct};
   if(kind==='completion'){
    const accepted=Object.fromEntries(['it','en'].map(lang=>[lang,acceptedFields[lang].value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)]));
    return {...base,type:kind,accepted};
   }
   const opts=readOptions(),solution=kind==='multiple'?[...multiple].sort((a,b)=>a-b):opts.map((_,i)=>i);
   return {...base,type:kind,options:opts,correct:solution,...(kind==='matching'?{left:readLeft()}:{})};
  }
  function validFormat(payload){
   if(kind==='completion')return ['it','en'].every(lang=>payload.accepted[lang].length>=1&&payload.accepted[lang].length<=10&&payload.accepted[lang].every(x=>x.length<=500));
   if(!payload.options.every(validBi))return false;
   if(kind==='matching'&&!payload.left.every(validBi))return false;
   if(kind==='multiple'&&(payload.correct.length<2||payload.correct.length>=payload.options.length))return false;
   return true;
  }
  const validBi=v=>!!v.it&&!!v.en;
  async function checkDuplicates(){
   if(locked||!current())return;const p=prompt.read();
   if(!validBi(p)){replace(suggestions,notice(tr('Inserisci la domanda in entrambe le lingue.','Enter both prompt languages.'),true));return}
   locked=true;setBusy(true);
   try{const rows=await service.duplicateCandidates(org,selected.id,p,row?.id||null);if(current())replace(suggestions,notice(rows.length?tr('Possibili duplicati: verifica prima di salvare.','Possible duplicates: review before saving.'):tr('Nessuna corrispondenza testuale esatta.','No exact textual match.')),rows.map(x=>h('p',{class:'small'},loc(x.prompt)+' · '+(x.own?tr('Mio corso','My course'):tr('Condivisa','Shared')))))}
   catch(e){if(current())replace(suggestions,notice(error(e),true))}
   finally{locked=false;if(current())setBusy(false)}
  }
  async function save(){
   const payload=readPayload(),obj=objective.value==='new'?null:objective.value,objTitle=obj?null:objectiveTitle.read();
   if(!validBi(payload.prompt)||!validBi(payload.explanation)||!validFormat(payload)||!obj&&!validBi(objTitle)||!row&&!source.input.value.trim()){
    const translated=[payload.prompt,payload.explanation,...(payload.options||[]),...(payload.left||[]),...(!obj?[objTitle]:[])];
    const missing=['it','en'].find(lang=>translated.some(v=>!v?.[lang])||kind==='completion'&&!payload.accepted[lang].length);
    if(missing)setLanguage(missing);
    replace(feedback,notice(tr('Completa domanda, risposte, spiegazione, obiettivo e fonte.','Complete the question, options, explanation, objective and source.'),true));return
   }
   const value={question:row?.id||null,expected:row?.revisionId||null,payload,objective:obj,objectiveTitle:objTitle,source:source.input.value.trim()||null,difficulty:difficulty.value?Number(difficulty.value):null,topics:[...topicIds],newTopics:[...newTopics]};
   await mutate(()=>service.saveQuestion(org,selected.id,value),async()=>{markDirty(false);replace(editor);cursors=[null];await loadQuestions()},feedback);
  }
  replace(editor,h('section',{class:'panel stack'},h('h3',{},row?tr('Modifica domanda','Edit question'):tr('Nuova domanda','New question')),h('label',{class:'field'},tr('Lingua del contenuto','Content language'),languageSelect),h('label',{class:'field'},tr('Tipo di domanda','Question type'),choice),prompt.nodes,optionArea,explanation.nodes,h('label',{class:'field'},tr('Obiettivo didattico','Learning objective'),objective),objectiveNew,source.node,row?.source&&!row.source.reference?notice(tr('Lascia vuoto per mantenere la fonte originale.','Leave blank to retain the original source.')):null,h('details',{class:'panel stack compact'},h('summary',{},tr('Opzioni avanzate','Advanced options')),h('label',{class:'field'},tr('Difficoltà','Difficulty'),difficulty),topicsArea,btn(tr('Verifica duplicati','Check duplicates'),checkDuplicates,false,'search'),suggestions),feedback,actions(btn(tr('Salva domanda','Save question'),save,true,'save'),btn(tr('Annulla','Cancel'),closeEditor,false,'x'))));
 }
 function openGroup(row){
  if(locked||!current()||!metadata||!selected?.owner||!discard())return;
  markDirty(false);const feedback=h('div',{role:'status'}),label=h('input',{type:'text',maxlength:200,onInput:()=>markDirty(true)});
  const select=h('select',{'aria-label':tr('Gruppo di equivalenza','Equivalence group'),onChange:()=>{markDirty(true);newField.hidden=select.value!=='new'}},h('option',{value:''},tr('Nessun gruppo','No group')),metadata.groups.map(g=>h('option',{value:g.id},g.label)),h('option',{value:'new'},tr('Crea gruppo','Create group')));
  select.value=metadata.groups.some(g=>g.id===row.groupId)?row.groupId:'';
  const newField=h('label',{class:'field',hidden:true},tr('Nome del nuovo gruppo','New group name'),label);
  const save=()=>{const v=select.value,name=v==='new'?label.value.trim():null;if(v==='new'&&!name){replace(feedback,notice(tr('Inserisci un nome.','Enter a name.'),true));return}mutate(()=>service.setQuestionGroup(org,selected.id,row.id,row.groupId||null,v&&v!=='new'?v:null,name),async()=>{markDirty(false);replace(editor);await loadQuestions()},feedback)};
  replace(editor,h('section',{class:'panel stack compact'},h('h3',{},tr('Gruppo di equivalenza','Equivalence group')),h('strong',{},textFor(row)),notice(tr('Assegna allo stesso gruppo solo domande che verificano la stessa conoscenza.','Group only questions that test the same knowledge.')),h('label',{class:'field'},tr('Gruppo','Group'),select),newField,feedback,actions(btn(tr('Salva gruppo','Save group'),save,true,'save'),btn(tr('Annulla','Cancel'),closeEditor,false,'x'))));
 }
 function openEquivalences(row){
  if(locked||!current()||!selected?.owner||!discard())return;
  markDirty(false);
  const scope=selected.id,feedback=h('div',{role:'status'}),results=h('div',{class:'stack compact'});
  const input=h('input',{type:'search',maxlength:200,class:'search-input','aria-label':tr('Cerca domande equivalenti','Search equivalent questions'),placeholder:tr('Cerca per testo…','Search by text…')});
  async function load(){
   replace(results,notice(tr('Ricerca domande…','Searching questions…')));
   const rows=await service.equivalenceCandidates(org,scope,row.revisionId,input.value.trim());
   if(!current())return;
   replace(results,rows.length?rows.map(peer=>h('div',{class:'panel stack compact'},h('strong',{},loc(peer.prompt)),notice((peer.own?tr('Mio corso','My course'):tr('Condivisa','Shared'))+' · '+(peer.linked?tr('Equivalenza confermata','Confirmed equivalent'):peer.exact?tr('Testo identico','Exact text'):tr('Possibile equivalenza','Possible equivalent'))),
    btn(peer.linked?tr('Rimuovi equivalenza','Remove equivalence'):tr('Conferma equivalenza','Confirm equivalence'),()=>{if(confirm(peer.linked?tr('Rimuovere il collegamento tra queste revisioni?','Remove this revision link?'):tr('Confermi che le due domande verificano esattamente la stessa conoscenza?','Confirm that both questions test exactly the same knowledge?')))mutate(()=>service.setQuestionEquivalence(org,scope,row.revisionId,peer.revisionId,!peer.linked),load,feedback)},false,peer.linked?'unlink':'link'))):notice(tr('Nessuna corrispondenza. Prova a cercare per parole chiave.','No matches. Try a keyword search.')));
  }
  async function search(){
   if(locked||!current())return;locked=true;setBusy(true);
   try{replace(feedback);await load()}catch(e){if(current())replace(feedback,notice(error(e),true))}
   finally{locked=false;if(current())setBusy(false)}
  }
  replace(editor,h('section',{class:'panel stack compact'},h('h3',{},tr('Equivalenze tra corsi','Cross-course equivalences')),h('strong',{},textFor(row)),notice(tr('Le corrispondenze sono suggerimenti testuali, non equivalenze automatiche. Conferma solo le domande che verificano la stessa conoscenza. Il collegamento vale per queste revisioni.','Text matches are suggestions, not automatic equivalences. Confirm only questions testing the same knowledge. The link applies to these revisions.')),h('form',{onSubmit:e=>{e.preventDefault();search()}},input,btn(tr('Cerca','Search'),search,false,'search')),results,feedback,actions(btn(tr('Chiudi','Close'),closeEditor,false,'x'))));search();
 }
 async function loadQuestions(){
  if(!selected||!current())return;const token=++request,course=selected;
  replace(list,notice(tr('Caricamento domande…','Loading questions…'),false,'inline'));
  try{
   const [rows,meta]=await Promise.all([service.questionBank(org,course.id,cursors.at(-1),bankQuery),service.bankMetadata(org,course.id)]);if(!current()||request!==token||selected!==course)return;metadata=meta;
   const cards=rows.map(card),search=h('input',{type:'search',class:'search-input',maxlength:200,value:bankQuery,placeholder:tr('Cerca domanda…','Search questions…'),'aria-label':tr('Cerca nella banca domande','Search question bank')});
   const runSearch=()=>{if(locked||!current())return;bankQuery=search.value.trim();cursors=[null];loadQuestions()};
   replace(list,h('h3',{},course.label),actions(btn(tr('Nuova domanda','New question'),()=>openEditor(),true,'plus')),h('form',{class:'actions',onSubmit:e=>{e.preventDefault();runSearch()}},search,btn(tr('Cerca','Search'),runSearch,false,'search')),rows.length?cards:notice(bankQuery?tr('Nessuna domanda trovata.','No matching questions.'):tr('Nessuna domanda nel corso.','No questions in this course.')),pageButtons(rows,cursors,loadQuestions));
  }catch(e){if(current()&&request===token)replace(list,notice(error(e),true),btn(tr('Riprova','Retry'),loadQuestions))}
 }
 async function loadCourses(){
  replace(courses,notice(tr('Caricamento corsi…','Loading courses…'),false,'inline'));
  try{
   const rows=await service.listBankCourses(org);if(!current())return;
   const versions=await service.listVersions(org,0).catch(()=>[]);if(!current())return;
   const drafts=await service.listDrafts(org,0).catch(()=>[]);if(!current())return;
   const names=new Map();for(const v of versions)if(!names.has(v.course_id))names.set(v.course_id,loc(v.title));for(const d of drafts)if(!names.has(d.course_id))names.set(d.course_id,loc(d.title));
   const records=rows.filter(c=>courseUid===null||c.id===courseUid).map(c=>({...c,label:names.get(c.courseId)||c.courseId}));
   const buttons=records.map(c=>btn(c.label+' · '+c.type,()=>{if(locked||!current()||!discard())return;markDirty(false);replace(editor);selected=c;metadata=null;bankQuery='';cursors=[null];loadQuestions()},false,'book-open'));
   const search=h('input',{type:'search',class:'search-input',placeholder:tr('Cerca un corso','Search a course'),'aria-label':tr('Cerca un corso','Search a course'),onInput:e=>{const v=e.target.value.trim().toLocaleLowerCase();buttons.forEach((b,i)=>b.hidden=!(records[i].label+' '+records[i].type).toLocaleLowerCase().includes(v))}});
   replace(courses,records.length&&!courseUid?search:null,records.length?courseUid?null:h('div',{class:'actions flex flex-wrap'},buttons):notice(tr('Nessun corso personale attivo.','No active personal courses.')));
   if(records.length===1){selected=records[0];cursors=[null];loadQuestions()}
  }catch(e){if(current())replace(courses,notice(error(e),true),btn(tr('Riprova','Retry'),loadCourses))}
 }
 root.append(...[editable?h('section',{class:'stack compact'},h('h3',{},tr('Le domande dei miei corsi','Questions from my courses')),notice(courseUid?tr('Revisioni e soluzioni del corso personale, custodite nell’archivio cloud.','Personal course revisions and solutions held in the cloud archive.'):tr('Seleziona un corso. Le revisioni e le soluzioni sono custodite nell’archivio cloud.','Select a course. Revisions and solutions are held in the cloud archive.')),courses,editor,list):null,
  null].filter(Boolean));
 if(editable)loadCourses();return root;
}

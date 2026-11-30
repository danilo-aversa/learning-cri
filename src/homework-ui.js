// S19 local sandbox: explicit simulated assignments, never authoritative cloud results.
import {homeworkComponents} from './component-registry.js?v=homework-dev4';
import {emptyArchive,decodeArchive,encodeArchive,writeArchive,backupArchive,parseBackup,MAX_ARCHIVE} from './homework-storage.js?v=homework-dev4';
import {clone,uid,createDocument,createBlock,diagnose,publish,learnerDocument,createAssignment,canWrite,validResponse,missing,saveResponse,submit,prepareReview,setGrade,releaseReview,returnForRevision,reviewTotal,parseDraft,extendAssignment} from './homework-core.js?v=homework-dev4';
export function createHomework(ctx){
 const {h,btn,stack,panel,actions,heading,goto,icon,readerHeader,readerDocument,readerStage,readerNavButton,course,language,refresh,loc}=ctx;
 const tr=(it,en)=>language()==='en'?en:it;
 const path=()=> 'learning-cri-homework-v1:'+encodeURIComponent(course().id)+':'+encodeURIComponent(course().version);
 const storage=ctx.storage??globalThis.localStorage,ask=ctx.confirm??(s=>globalThis.confirm(s));
 let raw=null,db=emptyArchive(),key='',error='',blocked=false,recoveryRaw=null;
 const histories=new Map(),recoveries=new Map();
 const fail=e=>{error=tr('Operazione non riuscita: ','Operation failed: ')+(e?.message||String(e));return false};
 function load(){
  const k=path();
  if(k!==key){
   if(blocked&&key)recoveries.set(key,{raw,db,error,recoveryRaw});
   key=k;histories.clear();const pending=recoveries.get(k);
   if(pending){({raw,db,error,recoveryRaw}=pending);blocked=true;return true}
   raw=null;db=emptyArchive();error='';blocked=false;recoveryRaw=null;
  }
  if(blocked)return true;
  try{
   const current=storage.getItem(k);
   if(current===raw)return true;
   const next=decodeArchive(current,course().id);
   if(raw!==null)histories.clear();
   raw=current;db=next;error='';return true;
  }catch(e){try{recoveryRaw=storage.getItem(k)}catch{}blocked=true;db=emptyArchive();return fail(e)}
 }
 function mutate(fn,redraw=true){
  if(blocked){if(redraw)refresh();return false}
  const previous=JSON.stringify(db);
  let candidate=null;
  try{
   if(key!==path())throw Error('course-changed');
   fn();
   candidate=JSON.stringify(db);
  }catch(e){
   const changed=JSON.stringify(db)!==previous;
   if(changed)db=JSON.parse(previous);
   fail(e);if(redraw||changed)refresh();return false;
  }
  try{
   encodeArchive(db,course().id);
  }catch(e){
   db=JSON.parse(previous);fail(e);
   // Retain a large unsaved candidate rather than silently discard it.
   if(e?.message==='storage-limit'){recoveryRaw=candidate;blocked=true}
   refresh();return false;
  }
  try{
   writeArchive(storage,key,raw,candidate,course().id);
  }catch(e){
   recoveryRaw=candidate;db=JSON.parse(previous);blocked=true;fail(e);
   refresh();return false;
  }
  raw=candidate;error='';
  if(redraw)refresh();return true;
 }
 function discardRecovery(){
  if(!ask(tr('Ricaricare l’archivio salvato? Le modifiche non salvate andranno perse se non hai esportato il recupero.','Reload saved archive? Unsaved edits will be lost if you have not exported recovery.')))return;
  recoveries.delete(key);raw=null;db=emptyArchive();blocked=false;error='';recoveryRaw=null;histories.clear();refresh();
 }
 function downloadRecovery(){
  const candidate=recoveryRaw??raw;
  if(candidate!==null)downloadRaw(backupArchive(candidate,course().id,course().version),'homework-recovery.json');
 }
 const notice=()=>h('div',{class:'stack compact'},h('p',{class:'small muted',role:'status'},tr('Sandbox locale: usa solo contenuti e destinatari fittizi. Nessuna consegna reale.','Local sandbox: synthetic content and recipients only. No real submissions.')),blocked?h('section',{class:'homework-recovery',role:'alert'},h('strong',{},tr('Archivio bloccato: nessuna sovrascrittura automatica.','Archive locked: no automatic overwrite.')),h('p',{class:'small'},tr('Esporta il recupero, quindi ricarica l’archivio salvato oppure ripristina un backup valido dalla libreria Compiti.','Export recovery, then reload saved storage or restore a valid backup from the Homework library.')),actions(btn(tr('Esporta recupero','Export recovery'),downloadRecovery,false,'download',{disabled:(recoveryRaw??raw)===null}),btn(tr('Ricarica archivio','Reload archive'),discardRecovery,false,'rotate-ccw'))):null);
 const statusNode=()=>h('p',{class:'small '+(error?'homework-error':'muted'),role:'status'},error||tr('Salvato localmente','Saved locally'));
 function edit(fn,node){
  if(!mutate(fn,false)){node.textContent=error||tr('Archivio bloccato','Archive locked');node.classList.add('homework-error');return false}
  node.classList.remove('homework-error');node.textContent=tr('Salvato localmente','Saved locally');return true;
 }
 const label=(title,field)=>h('label',{class:'homework-field'},h('span',{class:'small'},title),field);
 const input=(value,onChange,attrs={})=>h('input',{type:'text',value,onInput:e=>onChange(e.target.value),...attrs});
 const area=(value,onChange,attrs={})=>{const el=h('textarea',{rows:3,onInput:e=>onChange(e.target.value),...attrs});el.value=value||'';return el};
 function select(value,options,change,attrs={}){const el=h('select',{onChange:e=>change(e.target.value),...attrs},options.map(([v,t])=>h('option',{value:v},t)));el.value=value??'';return el}
 const check=(title,value,change)=>h('label',{class:'homework-check'},h('input',{type:'checkbox',checked:value,onChange:e=>change(e.target.checked)}),title);
 const name=type=>{const item=homeworkComponents.find(x=>x.type===type);return item?tr(item.it,item.en):type};
 const iconBtn=(label,fn,ico,disabled=false)=>btn('',fn,false,ico,{'aria-label':label,title:label,disabled});
 const row=(...children)=>h('div',{class:'list-row homework-row'},children);
 const downloadRaw=(data,filename)=>{const a=h('a',{download:filename,href:URL.createObjectURL(new Blob([data],{type:'application/json'}))});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
 const download=(data,filename)=>downloadRaw(JSON.stringify(data,null,2),filename);
 const date=x=>x===null?tr('Nessuna scadenza','No deadline'):new Date(x).toLocaleString(language()==='en'?'en-GB':'it-IT');
 const version=id=>db.versions.find(v=>v.id===id);
 const documentOf=a=>version(a.versionId)?.document;
 const stateLabel=a=>({ASSIGNED:tr('Da svolgere','To do'),IN_PROGRESS:tr('In corso','In progress'),SUBMITTED:tr('Consegnato','Submitted'),IN_REVIEW:tr('In correzione','In review'),GRADED:tr('Valutato','Graded'),RETURNED_FOR_REVISION:tr('Da rivedere','Returned')})[a.status]||a.status;
 const availability=a=>a.cancelled?tr('Annullato','Cancelled'):Date.now()<a.availableAt?tr('Programmato','Scheduled'):!canWrite(a)&&['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION'].includes(a.status)?tr('Scaduto','Overdue'):stateLabel(a);
 const titleOf=a=>documentOf(a)?.title||tr('Versione non disponibile','Version unavailable');
 function overview(){
  if(!load()||blocked)return null;
  const pending=db.assignments.filter(a=>canWrite(a)).sort((a,b)=>(a.dueAt??Infinity)-(b.dueAt??Infinity));
  if(!pending.length)return null;
  const a=pending[0];return panel(row(h('div',{class:'stack compact'},h('strong',{},tr('Compiti','Homework')),h('span',{},titleOf(a)),h('small',{class:'muted'},date(a.dueAt))),btn(tr('Continua','Continue'),()=>goto('homework-run/'+a.id),true,'chevron-right')));
 }
 function calendarEvents(){
  if(!load()||blocked)return [];
  return db.assignments.filter(a=>!a.cancelled&&Number.isFinite(a.dueAt)&&documentOf(a)).map(a=>{const d=new Date(a.dueAt),pad=n=>String(n).padStart(2,'0'),date=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),time=pad(d.getHours())+':'+pad(d.getMinutes());return {id:'homework-'+a.id,source:'homework',assignmentId:a.id,type:'deadline',title:titleOf(a),date,start:time,end:time,dueAt:a.dueAt,repeat:1,courseId:course().id,lessons:[]}});
 }
 function library(){
  load();const importInput=h('input',{type:'file',accept:'.json,application/json',class:'visually-hidden','aria-label':tr('Importa compito','Import homework'),onChange:async e=>{
   try{const f=e.target.files?.[0],courseId=course().id,originalKey=key;if(!f||f.size>500000)throw Error('size');const d=parseDraft(await f.text(),courseId);if(!e.target.isConnected||key!==originalKey||path()!==originalKey)return;
    d.id=uid();if(mutate(()=>db.drafts.push(d),false))goto('homework-editor/'+d.id);else refresh();
   }catch(err){fail(err);refresh()}
  }});
  const backupInput=h('input',{type:'file',accept:'.json,application/json',class:'visually-hidden','aria-label':tr('Ripristina archivio Compiti','Restore homework archive'),onChange:async e=>{
   const f=e.target.files?.[0],originalKey=key,courseId=course().id,courseVersion=course().version;
   try{
    if(!f||f.size>MAX_ARCHIVE*2+1024)throw Error('backup-size');
    const before=storage.getItem(originalKey),backup=parseBackup(await f.text(),courseId,courseVersion);
    if(!e.target.isConnected||key!==originalKey||path()!==originalKey)return;
    if(!ask(tr('Sostituire l’archivio locale di questo corso con il backup? Esporta prima eventuali dati da conservare.','Replace this course’s local archive with the backup? Export any data you want to keep first.')))return;
    writeArchive(storage,originalKey,before,backup.raw,courseId);
    recoveries.delete(key);raw=backup.raw;db=backup.db;blocked=false;recoveryRaw=null;error='';histories.clear();refresh();
   }catch(err){fail(err);refresh()}
  }});
  const create=()=>{const d=createDocument(course().id);if(mutate(()=>db.drafts.push(d),false))goto('homework-editor/'+d.id);else refresh()};
  const sample=()=>{
   const d=createDocument(course().id);d.title=tr('Compito dimostrativo','Synthetic homework');d.instructions=tr('Esempio fittizio di cinque sezioni, non materiale CRI.','Fictional five-section example, not CRI training material.');
   d.steps=['single','multiple','matching','ordering','open'].map((type,i)=>{
    const b=createBlock(type);b.prompt=tr('Esercizio dimostrativo ','Synthetic exercise ')+(i+1);
    if(b.options){b.options.forEach((o,j)=>o.text=tr('Elemento ','Item ')+(j+1));b.correct=type==='single'?[b.options[0].id]:type==='ordering'?[...b.options].reverse().map(o=>o.id):b.options.map(o=>o.id)}
    if(b.pairs)b.pairs.forEach((p,j)=>{p.prompt=tr('Voce ','Entry ')+(j+1);p.answer=b.options[j].id});
    if(type==='open')b.rubric=tr('Valutare chiarezza e motivazione.','Assess clarity and reasoning.');
    return {id:uid(),title:tr('Sezione ','Section ')+(i+1),blocks:[b]};
   });
   if(mutate(()=>db.drafts.push(d),false))goto('homework-editor/'+d.id);else refresh();
  };
  return stack(heading(tr('Teaching Studio — Compiti','Teaching Studio — Homework'),'studio'),notice(),statusNode(),
   actions(btn(tr('Nuovo compito','New homework'),create,true,'plus',{disabled:blocked}),btn(tr('Importa','Import'),()=>importInput.click(),false,'upload',{disabled:blocked}),btn(tr('Esempio','Example'),sample,false,'file-text',{disabled:blocked}),importInput,btn(tr('Esporta archivio','Export archive'),()=>downloadRaw(backupArchive(raw??JSON.stringify(db),course().id,course().version),'homework-archive.json'),false,'download',{disabled:blocked}),btn(tr('Ripristina archivio','Restore archive'),()=>backupInput.click(),false,'upload'),backupInput),
   panel(h('h2',{},tr('Bozze','Drafts')),db.drafts.length?db.drafts.map(d=>row(h('div',{},h('strong',{},d.title||tr('Senza titolo','Untitled')),h('small',{class:'muted'},' '+d.steps.length+' '+tr('sezioni','sections'))),actions(btn(tr('Modifica','Edit'),()=>goto('homework-editor/'+d.id),false,'pencil'),iconBtn(tr('Duplica','Duplicate'),()=>{const copy=clone(d);copy.id=uid();copy.title+=' — '+tr('copia','copy');if(mutate(()=>db.drafts.push(copy),false))goto('homework-editor/'+copy.id);else refresh()},'copy'),iconBtn(tr('Elimina bozza','Delete draft'),()=>{if(ask(tr('Eliminare la bozza?','Delete draft?')))mutate(()=>db.drafts=db.drafts.filter(x=>x.id!==d.id))},'trash-2')))):h('p',{class:'muted'},tr('Nessuna bozza','No drafts'))),
   panel(h('h2',{},tr('Versioni pubblicate localmente','Locally published versions')),db.versions.length?db.versions.map(v=>row(h('div',{},h('strong',{},v.document.title),h('small',{class:'muted'},' v'+v.version)),actions(btn(tr('Assegna (demo)','Assign (demo)'),()=>goto('homework-assign/'+v.id),true,'user-round'),btn(tr('Esporta','Export'),()=>download(v.document,'homework-v'+v.version+'.json'),false,'download')))):h('p',{class:'muted'},tr('Nessuna versione','No versions'))),
   actions(btn(tr('Correzioni demo','Demo reviews'),()=>goto('homework-reviews'),false,'clipboard-check'),btn(tr('Vista corsista','Learner view'),()=>goto('homework'),false,'book-open')));
 }
 function editor(id){
  if(!load())return stack(heading(tr('Compiti','Homework'),'homework-studio'),notice(),statusNode());
  const d=db.drafts.find(x=>x.id===id);if(!d)return library();if(blocked)return stack(heading(d.title||tr('Compiti','Homework'),'homework-studio'),notice(),statusNode(),btn(tr('Esporta bozza salvata','Export saved draft'),()=>download(d,'homework-draft.json'),false,'download'));
  const status=statusNode(),history=histories.get(d.id)||{past:[],future:[]};histories.set(d.id,history);
  return draftEditor(d,{status,history,commit:fn=>edit(fn,status),replaceDraft:next=>{db.drafts[db.drafts.findIndex(x=>x.id===d.id)]=next},onDiagnostic:errors=>{error=errors.map(x=>x.path+': '+x.message).join('\n');refresh()},header:heading(d.title||tr('Nuovo compito','New homework'),'homework-studio'),info:notice(),footer:diagnostic=>actions(btn(tr('Anteprima corsista','Learner preview'),()=>{if(diagnostic()){preview={document:clone(d),answers:{},step:0};goto('homework-preview/'+id)}},false,'eye'),btn(tr('Esporta bozza','Export draft'),()=>download(d,'homework-draft.json'),false,'download'),btn(tr('Pubblica versione demo','Publish demo version'),()=>{if(diagnostic()&&ask(tr('Pubblicare una versione immutabile nella sandbox locale?','Publish an immutable version in the local sandbox?')))mutate(()=>db.versions.push(publish(d,db.versions,course().id)))},true,'check'))});
 }
 function draftEditor(d,ops){
  const {status,history,commit,replaceDraft,onDiagnostic,header,info,extra,footer,courseContext=null}=ops;
  function remember(before){history.past.push(before);while(history.past.length>25||history.past.reduce((n,x)=>n+JSON.stringify(x).length,0)>3000000)history.past.shift();history.future=[]}
  let undoBtn,redoBtn;
  const syncHistory=()=>{if(undoBtn)undoBtn.disabled=!history.past.length;if(redoBtn)redoBtn.disabled=!history.future.length};
  const change=fn=>{const before=clone(d);if(commit(fn)){remember(before);syncHistory()}};
  const structural=fn=>{const before=clone(d);if(commit(fn)){remember(before);refresh()}else refresh()};
  const travel=(from,to)=>{if(!from.length)return;const next=from.at(-1),before=clone(d);
   if(commit(()=>replaceDraft(clone(next)))){from.pop();to.push(before);refresh()}else refresh()
  };
  undoBtn=iconBtn(tr('Annulla modifica','Undo edit'),()=>travel(history.past,history.future),'undo',!history.past.length);
  redoBtn=iconBtn(tr('Ripristina modifica','Redo edit'),()=>travel(history.future,history.past),'redo',!history.future.length);
  const field=(title,obj,k,attrs={})=>label(title,input(obj[k],v=>change(()=>obj[k]=v),attrs));
  const numberField=(title,obj,k,min,max,step=1)=>label(title,h('input',{type:'number',value:obj[k],min,max,step,onChange:e=>{const n=e.target.valueAsNumber;if(!Number.isFinite(n)||n<min||n>max||(step===1&&!Number.isInteger(n))){e.target.value=obj[k];status.textContent=tr('Valore numerico non valido.','Invalid numeric value.');return}change(()=>obj[k]=n)}}));
  const multiline=(title,obj,k)=>label(title,area(obj[k],v=>change(()=>obj[k]=v),{maxlength:12000}));
  const move=(list,i,delta)=>structural(()=>{[list[i],list[i+delta]]=[list[i+delta],list[i]]});
  const controls=(list,i,remove)=>actions(iconBtn(tr('Sposta sopra','Move up'),()=>move(list,i,-1),'arrow-up',i===0),iconBtn(tr('Sposta sotto','Move down'),()=>move(list,i,1),'chevron-down',i===list.length-1),iconBtn(tr('Elimina','Delete'),()=>{if(ask(tr('Eliminare questo elemento?','Delete this item?')))structural(remove)},'trash-2'));
  const opts=b=>b.options.map(o=>[o.id,o.text||tr('Opzione senza testo','Untitled option')]);
  function block(b,s,j){
   const pinned=b.id.startsWith('qb-hw-');
   if(pinned)return h('div',{class:'homework-editor-block stack compact'},row(h('strong',{},(j+1)+'. '+tr('Domanda adottata','Adopted question')),controls(s.blocks,j,()=>s.blocks.splice(j,1))),h('p',{class:'small muted'},tr('Testo, opzioni e soluzione sono vincolati alla revisione originale. Puoi cambiare punteggio e obbligatorietà.','Prompt, options and key are pinned to the original revision. You may change points and required status.')),h('p',{class:'homework-text'},b.prompt),h('ol',{class:'content-list'},(b.options||[]).map(o=>h('li',{},o.text,(b.correct||[]).includes(o.id)?h('strong',{class:'small'},' · '+tr('Corretta','Correct')):null))),h('div',{class:'homework-inline'},check(tr('Obbligatorio','Required'),b.required,v=>change(()=>b.required=v)),numberField(tr('Punti','Points'),b,'points',0,100)));
   const parts=[multiline(tr('Consegna / testo','Prompt / text'),b,'prompt')];
   if(b.type!=='text'){
    parts.push(h('div',{class:'homework-inline'},check(tr('Obbligatorio','Required'),b.required,v=>change(()=>b.required=v)),numberField(tr('Punti','Points'),b,'points',0,100)));
   }
   if(b.options){
    const optionRows=b.options.map((o,i)=>{
     const answerControl=['single','boolean','multiple'].includes(b.type)?h('input',{type:b.type==='multiple'?'checkbox':'radio',name:'key-'+b.id,checked:b.correct.includes(o.id),'aria-label':tr('Soluzione corretta ','Correct answer ')+(i+1),onChange:e=>change(()=>{b.correct=b.type==='multiple'?(e.target.checked?[...b.correct.filter(x=>x!==o.id),o.id]:b.correct.filter(x=>x!==o.id)):[o.id]})}):null;
     return row(answerControl,input(o.text,v=>change(()=>o.text=v),{'aria-label':tr('Opzione ','Option ')+(i+1),maxlength:1000}),b.type!=='boolean'?controls(b.options,i,()=>{b.options.splice(i,1);b.correct=(b.correct||[]).filter(x=>x!==o.id);b.pairs?.forEach(p=>{if(p.answer===o.id)p.answer=''})}):null);
    });
    parts.push(h('div',{class:'stack compact'},h('strong',{},['single','multiple','boolean'].includes(b.type)?tr('Opzioni e soluzione','Options and key'):tr('Opzioni nell’ordine iniziale','Options in initial order')),optionRows,b.type==='boolean'?null:btn(tr('Aggiungi opzione','Add option'),()=>structural(()=>b.options.push({id:uid(),text:''})),false,'plus',{disabled:b.options.length>=30})));
    if(b.type==='ordering'){
     const keyList=b.correct.filter(x=>b.options.some(o=>o.id===x));const full=[...keyList,...b.options.map(o=>o.id).filter(x=>!keyList.includes(x))];
     parts.push(h('div',{class:'stack compact'},h('strong',{},tr('Sequenza corretta','Correct sequence')),full.map((id,i)=>row(h('span',{},b.options.find(o=>o.id===id)?.text||'—'),actions(iconBtn(tr('Sposta sopra','Move up'),()=>structural(()=>{[full[i-1],full[i]]=[full[i],full[i-1]];b.correct=full}),'arrow-up',i===0),iconBtn(tr('Sposta sotto','Move down'),()=>structural(()=>{[full[i+1],full[i]]=[full[i],full[i+1]];b.correct=full}),'chevron-down',i===full.length-1)))),btn(tr('Conferma sequenza visualizzata','Use displayed sequence'),()=>structural(()=>b.correct=full),false,'check')));
    }
    if(b.type==='matching')parts.push(h('div',{class:'stack compact'},h('strong',{},tr('Coppie corrette','Correct pairs')),b.pairs.map((p,i)=>row(input(p.prompt,v=>change(()=>p.prompt=v),{'aria-label':tr('Voce ','Entry ')+(i+1)}),select(p.answer,[['',tr('Scegli risposta','Choose answer')],...opts(b)],v=>change(()=>p.answer=v),{'aria-label':tr('Risposta corretta','Correct answer')}),controls(b.pairs,i,()=>b.pairs.splice(i,1)))),btn(tr('Aggiungi coppia','Add pair'),()=>structural(()=>b.pairs.push({id:uid(),prompt:'',answer:''})),false,'plus',{disabled:b.pairs.length>=30})));
   }
   if(b.type==='completion')for(const lang of ['it','en'])parts.push(label(tr('Risposte ammesse','Accepted answers')+' ('+lang.toUpperCase()+')',area(b.accepted[lang].join('\n'),v=>change(()=>b.accepted[lang]=v.split('\n').slice(0,30).map(s=>s.slice(0,500))))));
    if(b.type==='open')parts.push(multiline(tr('Rubrica riservata al docente','Private grading rubric'),b,'rubric'));
   if(b.type==='numeric')parts.push(h('div',{class:'homework-inline'},numberField(tr('Risultato atteso','Expected result'),b,'expected',-1e12,1e12,'any'),numberField(tr('Tolleranza assoluta','Absolute tolerance'),b,'tolerance',0,1e12,'any'),field(tr('Unità richiesta (facoltativa)','Required unit (optional)'),b,'unit',{maxlength:80})),h('p',{class:'small muted'},tr('Il corsista inserisce soltanto il numero, senza unità. Tolleranza zero: uguaglianza esatta.','Learners enter the number only, without units. Zero tolerance: exact equality.')));
   if(b.type==='table-completion'){
    const accepted=(r,lang)=>label(tr('Risposte ammesse','Accepted answers')+' ('+lang.toUpperCase()+')',area(r.accepted[lang].join('\n'),v=>change(()=>r.accepted[lang]=v.split('\n').slice(0,30).map(s=>s.slice(0,500)))));
    parts.push(h('div',{class:'homework-inline'},...b.columns.map((col,i)=>label(tr('Intestazione colonna ','Column heading ')+(i+1),input(col,v=>change(()=>b.columns[i]=v),{maxlength:120})))),check(tr('Credito parziale per riga corretta','Partial credit per correct row'),b.partialCredit,v=>change(()=>b.partialCredit=v)),b.rows.map((r,i)=>h('div',{class:'homework-editor-block stack compact'},row(h('strong',{},tr('Riga ','Row ')+(i+1)),controls(b.rows,i,()=>b.rows.splice(i,1))),field(tr('Testo della riga','Row text'),r,'prompt',{maxlength:1000}),...['it','en'].map(lang=>accepted(r,lang)))),btn(tr('Aggiungi riga','Add row'),()=>structural(()=>b.rows.push({id:uid(),prompt:'',accepted:{it:[''],en:['']}})),false,'plus',{disabled:b.rows.length>=20}));
   }
   return h('div',{class:'homework-editor-block stack compact'},row(h('strong',{},(j+1)+'. '+name(b.type)),controls(s.blocks,j,()=>s.blocks.splice(j,1))),parts);
  }
  const context=courseContext||course(),modules=Array.isArray(context.modules)?context.modules:[];
  const valid=()=>{const e=diagnose(d,context.id);if(Array.isArray(context.modules)&&d.modules.some(id=>!modules.some(m=>m.id===id)))e.push({path:'modules',message:'Unknown module'});return e};
  const diagnostic=()=>{const e=valid();if(e.length){onDiagnostic(e);return false}return true};
  const sections=d.steps.map((s,i)=>{const picker=select('text',homeworkComponents.map(c=>[c.type,name(c.type)]),()=>{},{'aria-label':tr('Tipo componente','Component type')});
   return panel(row(h('h2',{},tr('Sezione ','Section ')+(i+1)),controls(d.steps,i,()=>d.steps.splice(i,1))),field(tr('Titolo sezione','Section title'),s,'title',{maxlength:200}),s.blocks.map((b,j)=>block(b,s,j)),actions(picker,btn(tr('Inserisci componente','Insert component'),()=>structural(()=>s.blocks.push(createBlock(picker.value))),true,'plus',{disabled:s.blocks.length>=100})));
  });
  return stack(header,info,status,actions(undoBtn,redoBtn),
   panel(field(tr('Titolo','Title'),d,'title',{maxlength:200}),multiline(tr('Istruzioni','Instructions'),d,'instructions'),h('div',{class:'homework-inline'},numberField(tr('Durata indicativa (min)','Estimated minutes'),d,'minutes',1,600),check(tr('Con punteggio','Scored'),d.scored,v=>change(()=>d.scored=v))),modules.length?h('div',{class:'stack compact'},h('strong',{},tr('Moduli di riferimento','Reference modules')),modules.map(m=>check(loc(m.title),d.modules.includes(m.id),v=>change(()=>d.modules=v?[...d.modules,m.id]:d.modules.filter(x=>x!==m.id))))):null),
   extra,sections,actions(btn(tr('Aggiungi sezione','Add section'),()=>structural(()=>d.steps.push({id:uid(),title:'',blocks:[]})),false,'plus',{disabled:d.steps.length>=50})),
   footer(diagnostic));
 }
 function assign(id){
  load();const v=version(id);if(!v)return library();
  const recipient=input('',()=>{},{maxlength:200,placeholder:tr('Es. Corsista demo A','E.g. Demo learner A')});
  const start=h('input',{type:'datetime-local'}),due=h('input',{type:'datetime-local'}),late=h('input',{type:'checkbox'}),status=statusNode();
  return stack(heading(tr('Assegna compito (demo)','Assign homework (demo)'),'homework-studio'),notice(),status,panel(h('h2',{},v.document.title+' · v'+v.version),label(tr('Destinatario fittizio','Synthetic recipient'),recipient),label(tr('Disponibile dal (vuoto = ora)','Available from (empty = now)'),start),label(tr('Scadenza (facoltativa)','Due date (optional)'),due),h('label',{class:'homework-check'},late,tr('Consenti ritardo','Allow late submission')),h('p',{class:'small muted'},tr('Orari nel fuso locale del dispositivo.','Times use the device timezone.')),btn(tr('Assegna','Assign'),()=>{
   try{const availableAt=start.value?localDateTime(start.value):Date.now(),dueAt=due.value?localDateTime(due.value):null;if(mutate(()=>db.assignments.push(createAssignment(v,{label:recipient.value.trim(),availableAt,dueAt,allowLate:late.checked})),false))goto('homework');else status.textContent=error}catch(e){fail(e);status.textContent=error}
  },true,'user-round')));
 }
 let learnerFilter='all';
 function learnerList(){
  load();const eligible=db.assignments.filter(a=>learnerFilter==='all'||learnerFilter==='todo'&&['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION'].includes(a.status)&&!a.cancelled||learnerFilter==='submitted'&&['SUBMITTED','IN_REVIEW'].includes(a.status)||learnerFilter==='graded'&&a.status==='GRADED').sort((a,b)=>(a.dueAt??Infinity)-(b.dueAt??Infinity));return stack(heading(tr('Compiti','Homework'),'profile'),notice(),statusNode(),actions(select(learnerFilter,[['all',tr('Tutti','All')],['todo',tr('Da svolgere','To do')],['submitted',tr('Consegnati','Submitted')],['graded',tr('Valutati','Graded')]],v=>{learnerFilter=v;refresh()},{'aria-label':tr('Filtra compiti','Filter homework')})),panel(eligible.length?eligible.map(a=>row(h('div',{class:'stack compact'},h('strong',{},titleOf(a)),h('small',{class:'muted'},a.label+' · '+date(a.dueAt)+' · '+availability(a))),btn(tr('Apri','Open'),()=>goto('homework-run/'+a.id),false,'chevron-right'))):h('p',{class:'muted'},tr('Nessun compito assegnato.','No assigned homework.'))),actions(btn(tr('Teaching Studio','Teaching Studio'),()=>goto('homework-studio'),false,'pencil')));
 }
 let preview=null;
 function responseControl(b,value,onChange,disabled){
  const opts=b.options||[];
  if(b.type==='text')return h('p',{class:'homework-text'},b.prompt);
  if(['single','multiple','boolean'].includes(b.type))return h('fieldset',{class:'answer-list homework-answers',disabled},h('legend',{class:'visually-hidden'},b.prompt),opts.map(o=>h('label',{class:'choice practice-answer-row'},h('input',{type:b.type==='multiple'?'checkbox':'radio',name:'answer-'+b.id,checked:b.type==='multiple'?(value||[]).includes(o.id):value===o.id,onChange:e=>{
   if(b.type==='multiple'){const old=Array.isArray(value)?value:[];value=e.target.checked?[...old.filter(x=>x!==o.id),o.id]:old.filter(x=>x!==o.id)}else value=o.id;onChange(value)
  }}),h('span',{},o.text))));
  if(['open','completion'].includes(b.type))return area(value||'',onChange,{disabled,rows:b.type==='open'?5:2,'aria-label':b.prompt,maxlength:12000});
  if(b.type==='numeric')return h('label',{class:'homework-numeric'},input(value||'',onChange,{disabled,inputmode:'decimal',maxlength:64,'aria-label':b.prompt,placeholder:tr('Inserisci il numero','Enter the number')}),b.unit?h('span',{},b.unit):null);
  if(b.type==='table-completion'){
   let selected={...(value||{})};
   return h('div',{class:'homework-table-wrap'},h('table',{class:'homework-table'},h('thead',{},h('tr',{},b.columns.map(c=>h('th',{scope:'col'},c)))),h('tbody',{},b.rows.map(r=>h('tr',{},h('th',{scope:'row'},r.prompt),h('td',{},input(selected[r.id]||'',v=>{selected[r.id]=v;onChange({...selected})},{disabled,maxlength:500,'aria-label':b.columns[1]+' — '+r.prompt})))))));
  }
  if(b.type==='matching'){let selected={...(value||{})};return h('div',{class:'answer-list'},b.pairs.map(p=>h('label',{class:'choice visual-match-row practice-answer-row'},h('span',{},p.prompt),select(selected[p.id],[['',tr('Scegli','Choose')],...opts.map(o=>[o.id,o.text])],v=>{if(v)selected[p.id]=v;else delete selected[p.id];onChange({...selected})},{disabled,'aria-label':p.prompt}))))}
  if(b.type==='ordering'){
   let order=Array.isArray(value)&&value.length===opts.length?[...value]:opts.map(o=>o.id);
   const list=h('div',{class:'answer-list'});let dragged=null;
   function draw(focusIndex=-1){list.replaceChildren(...order.map((id,i)=>{const o=opts.find(o=>o.id===id),moveTo=j=>{const [item]=order.splice(i,1);order.splice(j,0,item);onChange([...order]);draw(j)};
    return h('div',{class:'choice practice-answer-row homework-order-row',draggable:!disabled,onDragstart:e=>{dragged=i;e.dataTransfer.setData('text/plain',id)},onDragover:e=>{if(!disabled)e.preventDefault()},onDrop:e=>{e.preventDefault();if(!disabled&&Number.isInteger(dragged)&&dragged!==i){const [item]=order.splice(dragged,1);order.splice(i,0,item);onChange([...order]);draw(i)}dragged=null}},icon('grip-vertical'),h('span',{},(i+1)+'. '+o.text),actions(iconBtn(tr('Sposta sopra','Move up'),()=>moveTo(i-1),'arrow-up',disabled||i===0),iconBtn(tr('Sposta sotto','Move down'),()=>moveTo(i+1),'chevron-down',disabled||i===order.length-1)))
   }));if(focusIndex>=0)list.children[focusIndex]?.querySelector('button:not(:disabled)')?.focus();ctx.createIcons(list)}
   draw();return stack(list,btn(tr('Conferma ordine','Confirm order'),()=>onChange([...order]),false,'check',{disabled}));
  }
  return null;
 }
 function responseText(b,value){
  if(value===undefined||value===null)return tr('Non risposto','Not answered');
  const label=id=>b.options?.find(o=>o.id===id)?.text||id;
  if(b.type==='matching')return b.pairs.map(p=>p.prompt+' → '+(value[p.id]?label(value[p.id]):'—')).join('\n');
  if(b.type==='table-completion')return b.rows.map(r=>r.prompt+' → '+(value[r.id]||'—')).join('\n');
  if(b.type==='numeric')return String(value)+(b.unit?' '+b.unit:'');
  if(Array.isArray(value))return value.map(label).join(' → ');
  return b.options?label(value):String(value);
 }
 function solutionText(b,lang){
  if(b.type==='open')return b.rubric;
  if(b.type==='completion')return b.accepted[lang].join(' / ');
  if(b.type==='matching')return b.pairs.map(p=>p.prompt+' → '+b.options.find(o=>o.id===p.answer)?.text).join('\n');
  if(b.type==='table-completion')return b.rows.map(r=>r.prompt+' → '+r.accepted[lang].join(' / ')).join('\n');
  if(b.type==='numeric')return responseText(b,String(b.expected))+' (± '+b.tolerance+')';
  return responseText(b,b.correct);
 }
 const scoreText=n=>new Intl.NumberFormat(language()==='en'?'en':'it',{maximumFractionDigits:2}).format(n);
 const historyLinks=a=>a.submissions.length?h('div',{class:'stack compact'},h('strong',{},tr('Storico consegne','Submission history')),a.submissions.map(s=>row(h('span',{},tr('Consegna ','Submission ')+s.cycle+' · '+date(s.submittedAt)),btn(tr('Apri ricevuta','Open receipt'),()=>goto('homework-history/'+a.id+'~'+s.id),false,'chevron-right')))):null;
 function run(id,isPreview=false){
  if(!isPreview&&!load())return learnerList();
  const a=isPreview?null:db.assignments.find(x=>x.id===id);
  const source=isPreview&&preview?.document.id===id&&preview.document.courseId===course().id?preview.document:!isPreview?documentOf(a||{}):null;if(!source)return isPreview?library():learnerList();
  const d=learnerDocument(source),model=isPreview?preview:a;
  const data=isPreview?model.answers:a.responses;
  const pos=Math.min(model.step,d.steps.length),editable=isPreview||!blocked&&canWrite(a),current=d.steps[pos];
  if(a&&Date.now()<a.availableAt)return stack(heading(d.title,'homework'),notice(),panel(h('p',{},tr('Disponibile dal ','Available from ')+date(a.availableAt))));
  if(a?.cancelled)return stack(heading(d.title,'homework'),notice(),panel(h('p',{},tr('Assegnazione annullata.','Assignment cancelled.'))));
  if(!isPreview&&['SUBMITTED','IN_REVIEW','GRADED'].includes(a.status))return result(a,source);
  const status=statusNode();
  const nav=i=>{if(isPreview){preview.step=i;refresh()}else mutate(()=>a.step=i)};
  const missingIds=()=>missing(d,{responses:data});
  const change=(b,v)=>{
   if(isPreview){preview.answers[b.id]=clone(v);return}
   edit(()=>saveResponse(a,d,b.id,v,a.revision),status);
  };
  const navs=h('nav',{class:'homework-stepper','aria-label':tr('Sezioni del compito','Homework sections')},[...d.steps.map(s=>s.title),tr('Riepilogo','Review')].map((s,i)=>h('button',{type:'button',class:'homework-step '+(i===pos?'current':''),'aria-current':i===pos?'step':null,'aria-label':s,title:s,onClick:()=>nav(i)},String(i+1))));
  const content=current?stack(current.blocks.map(b=>b.type==='text'?responseControl(b):h('section',{class:'homework-exercise stack compact'},h('div',{class:'small muted'},name(b.type)+(b.required?' · '+tr('Obbligatorio','Required'):'')+(d.scored?' · '+b.points+' pt':'')),h('h3',{},b.prompt),responseControl(b,data[b.id],v=>change(b,v),!editable)))):stack(h('p',{},tr('Controlla le risposte prima della consegna.','Check your answers before submitting.')),d.steps.map((s,i)=>row(h('span',{},s.title),h('span',{class:'small muted'},s.blocks.filter(b=>missingIds().includes(b.id)).length+' '+tr('obbligatori mancanti','required missing')),btn(tr('Rivedi','Review'),()=>nav(i),false,'chevron-right'))),isPreview?h('p',{class:'muted'},tr('Anteprima: nessuna consegna registrata.','Preview: no submission recorded.')):btn(tr('Consegna (demo)','Submit (demo)'),()=>{if(!ask(tr('Confermare la consegna simulata? Non potrai più modificarla.','Confirm simulated submission? It can no longer be edited.')))return;mutate(()=>submit(a,source,{expected:a.revision,opId:uid(),lang:language()==='en'?'en':'it'}))},true,'check',{disabled:!editable||missingIds().length>0}));
  const body=readerDocument(readerHeader(d.title,current?.title||tr('Riepilogo','Review')),content,{'data-reader-step':current?.id||'review'});
  return stack(heading(tr('Compito','Homework'),isPreview?'homework-editor/'+id:'homework'),notice(),h('p',{class:'muted small'},isPreview?tr('Anteprima docente','Teacher preview'):date(a.dueAt)+' · '+availability(a)),d.instructions?h('p',{class:'homework-text'},d.instructions):null,a?.status==='RETURNED_FOR_REVISION'?panel(h('strong',{},tr('Richiesta di revisione','Revision requested')),h('p',{class:'homework-text'},a.history?.at(-1)?.reason||''),historyLinks(a)):null,navs,status,readerStage(body,readerNavButton(tr('Indietro','Back'),()=>nav(pos-1),'prev',pos===0),readerNavButton(tr('Continua','Continue'),()=>nav(pos+1),'next',pos===d.steps.length)));
 }
 function result(a,d,submissionId=null){
  const sub=submissionId?a.submissions.find(s=>s.id===submissionId):a.submissions.at(-1);if(!sub)return learnerList();const historic=a.history?.find(h=>h.submissionId===sub.id),r=historic?.review?.released?historic.review:a.review?.submissionId===sub.id&&a.review.released?a.review:null,total=reviewTotal(r);
  return stack(heading(d.title,'homework'),notice(),panel(h('h2',{},r?tr('Valutato','Graded'):historic?tr('Restituito','Returned'):stateLabel(a)),h('p',{},tr('Ricevuta simulata: ','Simulated receipt: ')+sub.id),h('p',{class:'small muted'},tr('Consegna ','Submission ')+sub.cycle),historic?h('p',{class:'homework-text'},historic.reason):null,h('p',{class:'small muted'},date(sub.submittedAt)+(sub.late?' · '+tr('In ritardo','Late'):'')),r?stack(total&&d.scored?h('strong',{},scoreText(total.points)+' / '+scoreText(total.max)):null,r.feedback?h('p',{},r.feedback):null,d.steps.flatMap(s=>s.blocks.filter(b=>b.type!=='text').map(b=>{const item=r.items.find(i=>i.id===b.id);return h('div',{class:'homework-exercise stack compact'},h('h3',{},b.prompt),h('p',{class:'homework-text'},responseText(b,sub.responses[b.id])),d.scored?h('strong',{},scoreText(item.points)+' / '+scoreText(item.max)):null,b.type!=='open'?h('p',{class:'small homework-text'},tr('Soluzione: ','Solution: ')+solutionText(b,sub.lang)):null,item.feedback?h('p',{},item.feedback):null)}))):h('p',{class:'muted'},tr('In attesa della restituzione.','Awaiting feedback.'))),historyLinks(a));
 }
 function history(id){
  if(!load()||blocked)return learnerList();const [assignmentId,submissionId]=String(id||'').split('~'),a=db.assignments.find(x=>x.id===assignmentId),d=documentOf(a||{});
  return a&&d?result(a,d,submissionId):learnerList();
 }
 function localDateTime(value){
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw Error('invalid-date');
  const d=new Date(value),pad=n=>String(n).padStart(2,'0'),actual=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes());
  if(!Number.isFinite(d.getTime())||actual!==value)throw Error('invalid-date');return d.getTime();
 }
 function manage(id){
  load();const a=db.assignments.find(x=>x.id===id),d=documentOf(a||{});if(!a||!d)return reviews();
  const status=statusNode(),due=h('input',{type:'datetime-local'}),canExtend=!a.cancelled&&['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION'].includes(a.status)&&a.dueAt!==null&&!blocked;
  return stack(heading(d.title,'homework-reviews'),notice(),status,panel(h('h2',{},a.label),h('p',{},availability(a)+' · '+date(a.dueAt)),canExtend?label(tr('Nuova scadenza','New due date'),due):null,canExtend?btn(tr('Proroga scadenza','Extend deadline'),()=>{try{const next=localDateTime(due.value);if(!mutate(()=>extendAssignment(a,next),false)){status.textContent=error;return}refresh()}catch(e){fail(e);status.textContent=error}},true,'calendar-days'):null,!a.cancelled&&['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION'].includes(a.status)&&!blocked?btn(tr('Annulla assegnazione','Cancel assignment'),()=>{if(ask(tr('Annullare l’assegnazione? Le consegne storiche non saranno cancellate.','Cancel assignment? Historic submissions will remain.')))mutate(()=>{a.cancelled=true;a.revision++})},false,'x'):null),a.policyHistory?.length?panel(h('h2',{},tr('Proroghe','Extensions')),a.policyHistory.map(x=>row(h('span',{},date(x.previousDueAt)+' → '+date(x.dueAt))))):null,historyLinks(a));
 }
 function reviews(){
  load();return stack(heading(tr('Correzioni demo','Demo reviews'),'homework-studio'),notice(),statusNode(),panel(db.assignments.length?db.assignments.map(a=>row(h('div',{class:'stack compact'},h('strong',{},titleOf(a)),h('small',{class:'muted'},a.label+' · '+availability(a))),actions(btn(tr('Gestisci','Manage'),()=>goto('homework-manage/'+a.id),false,'calendar-days'),btn(tr('Apri','Open'),()=>goto('homework-review/'+a.id),false,'chevron-right',{disabled:!['SUBMITTED','IN_REVIEW','GRADED'].includes(a.status)}),!a.cancelled&&['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION'].includes(a.status)?btn(tr('Annulla','Cancel'),()=>{if(ask(tr('Annullare l’assegnazione?','Cancel assignment?')))mutate(()=>{a.cancelled=true;a.revision++})},false,'x'):null))):h('p',{class:'muted'},tr('Nessuna assegnazione','No assignments'))));
 }
 function review(id){
  load();const a=db.assignments.find(x=>x.id===id),d=documentOf(a||{});if(!a||!d||!['SUBMITTED','IN_REVIEW','GRADED'].includes(a.status))return reviews();
  if(a.status==='SUBMITTED')return stack(heading(d.title,'homework-reviews'),notice(),panel(h('p',{},a.label),btn(tr('Avvia correzione','Start review'),()=>mutate(()=>prepareReview(a,d)),true,'check')));
  const r=a.review,sub=a.submissions.at(-1),locked=r.released||blocked,status=statusNode(),dirty=new Set();
  const items=d.steps.flatMap(s=>s.blocks.filter(b=>b.type!=='text').map(b=>{
   const item=r.items.find(i=>i.id===b.id),pts=h('input',{type:'number',min:0,max:item.max,step:'any',value:item.points===null?'':item.points,disabled:locked,onInput:()=>dirty.add(item.id),'aria-label':tr('Punti','Points')}),feedback=area(item.feedback,()=>dirty.add(item.id),{disabled:locked,'aria-label':tr('Feedback','Feedback')}),reason=input(item.overrideReason,()=>dirty.add(item.id),{disabled:locked,'aria-label':tr('Motivo modifica','Override reason')});
   const key=solutionText(b,sub.lang);
   return h('section',{class:'homework-exercise stack compact'},h('h3',{},b.prompt),h('p',{class:'homework-text'},responseText(b,sub.responses[b.id])),h('p',{class:'small homework-text'},tr('Chiave / rubrica: ','Key / rubric: ')+key),label(tr('Punti','Points')+' / '+item.max,pts),label(tr('Feedback','Feedback'),feedback),item.manual?null:label(tr('Motivo modifica automatica','Reason for automatic grade override'),reason),locked?null:btn(tr('Salva valutazione','Save grade'),()=>{if(pts.value===''){status.textContent=tr('Inserire i punti.','Enter points.');return}if(edit(()=>setGrade(a,item.id,Number(pts.value),feedback.value,reason.value),status))dirty.delete(item.id)},false,'check'));
  }));
  const general=area(r.feedback,v=>edit(()=>{r.feedback=v;a.revision++},status),{disabled:locked});
  const reason=area('',()=>{}),due=h('input',{type:'datetime-local'});
  return stack(heading(d.title,'homework-reviews'),notice(),status,panel(h('h2',{},a.label),items,label(tr('Feedback generale','General feedback'),general),!locked?btn(tr('Rilascia valutazione','Release review'),()=>{if(dirty.size){status.textContent=tr('Salva tutte le valutazioni modificate prima del rilascio.','Save all changed grades before release.');return}if(ask(tr('Rilasciare la valutazione salvata?','Release saved review?')))mutate(()=>releaseReview(a))},true,'check'):h('p',{},r.released?tr('Valutazione rilasciata','Review released'):tr('Archivio bloccato','Archive locked'))),panel(h('h2',{},tr('Richiedi revisione','Request revision')),label(tr('Motivazione','Reason'),reason),label(tr('Nuova scadenza','New due date'),due),btn(tr('Restituisci','Return'),()=>{if(dirty.size){status.textContent=tr('Salva tutte le valutazioni modificate prima della restituzione.','Save all changed grades before returning.');return}mutate(()=>returnForRevision(a,{reason:reason.value,dueAt:localDateTime(due.value)}))},false,'arrow-left',{disabled:blocked})));
 }
 return {overview,calendarEvents,library,editor,assign,learnerList,run,preview:id=>run(id,true),reviews,review,history,manage,responseControl,responseText,solutionText,draftEditor};
}

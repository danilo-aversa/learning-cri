import {createWikiCloud,makeWikiPayload,normalizeCloudPayload} from './wiki-cloud.js?v=3';
import {createWikiUI} from './wiki-ui.js?v=wiki9';
import {renderWikiEditor} from './wiki-editor.js?v=wiki8';
import {buildWiki} from './wiki-core.js?v=wiki3';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const keyOK=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/.test(x)&&!Object.hasOwn(Object.prototype,x)&&x!=='prototype';
export function createWikiCloudUI(ctx,{cloud=createWikiCloud()}={}){
 const {enabled,h,icon,heading,readerHeader,readerDocument,readerStage,loc,language,refresh,goto,createIcons}=ctx;
 const tr=(it,en)=>language()==='en'?en:it;
 const path=()=>location.hash.slice(1);
 const inTeacher=()=>ctx.teacherMode?.()===true;
 const nav=(route,label,ico='arrow-right',primary=false)=>h('a',{class:'btn'+(primary?' primary':'')+(ico==='arrow-left'||label===tr('Indietro','Back')?' teacher-command back-link':''),href:'#'+route},icon(label===tr('Indietro','Back')?'arrow-left':ico),label);
 const button=(label,fn,ico,primary=false)=>h('button',{type:'button',class:'btn'+(primary?' primary':''),onClick:fn},icon(ico),label);
 const frame=(title,body,back='library')=>h('section',{class:'wiki-index reading reader2 lesson-view stack'},heading(inTeacher()?tr('Enciclopedia','Encyclopaedia'):tr('Enciclopedia condivisa','Shared encyclopedia'),inTeacher()&&back==='library'?'teacher':back),readerStage(readerDocument(readerHeader(title),body,{class:'wiki-catalog-main'}),null,null,'wiki-frame'));
 const account=()=>h('a',{class:'btn primary',href:'./account.html'},icon('user-round'),tr('Accedi','Sign in'));
 const statusText=(s)=>({draft:tr('Bozza','Draft'),submitted:tr('In revisione','In review'),approved:tr('Approvata','Approved'),published:tr('Pubblicata','Published')})[s]||s;
 let generation=0,request=null,selection=null,snapshot=null,readers=null,error='',prefs={bookmarks:[],recent:[]};
 function leave(){generation++;request=null;selection=null;snapshot=null;readers?.pub.unmount();readers?.preview?.unmount();readers=null;error='';prefs={bookmarks:[],recent:[]}}
 const refreshIfHere=()=>{if(path().startsWith('wiki-cloud'))refresh()};
 function revalidate(){if(!enabled||!path().startsWith('wiki-cloud')||/\/manage\/(?:edit\/|new$)/.test(path()))return;leave();refreshIfHere()}
 function install(s){
  snapshot=s;prefs={bookmarks:[...s.published.rows].filter(([,r])=>s.bookmarks.includes(r.entry.id)).map(([key])=>key),recent:[]};
  const base='wiki-cloud/'+s.org,local=ctx.localCourse?.(),localModel=local?buildWiki(local):null,entryById=new Map([...s.published.rows].map(([key,row])=>[row.entry.id,key])),aliasByKey=new Map();
  const decorateModel=model=>{if(!localModel)return;model.course={...model.course,modules:local.modules||[],lessons:local.lessons||[],questions:local.questions||[]};for(const ref of s.refs||[]){const key=entryById.get(ref.entry_id),a=model.byId.get(key),old=localModel.byId.get(ref.concept_id);if(!a||!old)continue;aliasByKey.set(key,ref.concept_id);for(const field of ['lessons','modules','questions'])for(const x of old[field])a[field].add(x)}};
  const reader=(cat,routeBase,preview=false)=>createWikiUI({...ctx,routeBase,backRoute:preview?base+'/manage': 'library',course:()=>cat.course,canEdit:false,bookmarksEnabled:!preview,readPrefs:()=>preview?{bookmarks:[],recent:[]}:prefs,writePrefs:async next=>{
   if(preview)return true;if(snapshot!==s)return false;
   const before=new Set(prefs.bookmarks),after=new Set(next.bookmarks),diff=[...new Set([...before,...after])].filter(k=>before.has(k)!==after.has(k));
   if(!diff.length){prefs={...prefs,recent:next.recent};return true}
   try{for(const k of diff){const r=s.published.rows.get(k);if(!r)throw Error('wiki-entry');await cloud.bookmark(s,r.entry,after.has(k))}if(snapshot!==s)return false;prefs={...next};return true}catch{return false}
  },activeBlock:(b,inline)=>ctx.activeBlock(b,inline,false,id=>ctx.sourceDisclosure(id,cat.course.sources)),source:id=>ctx.source(id,false,cat.course.sources),decorateModel:preview?null:decorateModel,practice:id=>{const alias=aliasByKey.get(id);if(alias)ctx.practice?.(alias)},
  catalogueAction:preview?null:()=>h('div',{class:'wiki-cloud-controls'},button(tr('Aggiorna','Refresh'),()=>{leave();refreshIfHere()},'refresh-cw'),s.editorial?nav(base+'/manage',tr('Gestione','Manage'),'pencil'):null)});
  readers={pub:reader(s.published,base),preview:s.editorial?reader(s.editorial,base+'/manage',true):null};
 }
 function load(org){
  const token=++generation;error='';request=org||'organizations';
  (org?cloud.read(org,ctx.localCourse?.()):cloud.organizations()).then(s=>{
   if(token!==generation)return;request=null;
   if(org){if(s.signedOut){selection=s}else install(s)}else selection=s;
   refreshIfHere();
  }).catch(()=>{if(token!==generation)return;request=null;error=tr('Archivio condiviso non disponibile o accesso non autorizzato.','Shared catalogue unavailable or access denied.');refreshIfHere()});
 }
 function chooser(manage=false){
  if(!selection&&!request&&!error)load(null);
  if(error)return frame(tr('Accesso','Access'),[h('p',{role:'alert'},error),button(tr('Riprova','Retry'),()=>{leave();refreshIfHere()},'refresh-cw')]);
  if(!selection)return frame(tr('Archivio condiviso','Shared catalogue'),h('p',{role:'status'},tr('Caricamento…','Loading…')));
  if(selection.signedOut)return frame(tr('Accesso','Access'),[h('p',{},tr('Accedi per consultare le voci autorizzate della tua organizzazione.','Sign in to browse the authorized entries of your organization.')),account()]);
  const rows=selection.organizations||[];
  return frame(tr('Organizzazione','Organization'),rows.length?rows.map(o=>h('a',{class:'resource-heading',href:'#wiki-cloud/'+o.id+(manage&&o.roles.some(r=>['teacher','reviewer','admin'].includes(r))?'/manage':'')},h('span',{class:'symbol'},icon('building-2')),h('span',{class:'resource-name'},o.name),h('span',{class:'resource-arrow'},icon('chevron-right')))):h('p',{},tr('Nessuna organizzazione autorizzata.','No authorized organization.')));
 }
 function management(s,base){
  const cat=s.editorial,roles=s.roles,editor=roles.some(r=>['teacher','admin'].includes(r)),reviewer=roles.some(r=>['reviewer','admin'].includes(r)),admin=roles.includes('admin');
  const notice=h('p',{role:'status','aria-live':'polite',class:'small muted'}),list=h('div',{class:'stack compact'}),search=h('input',{type:'search',class:'search-input','aria-label':tr('Cerca bozze e voci','Search drafts and entries'),placeholder:tr('Cerca…','Search…')});
  let pending=false;
  const courseList=s.courses||[],courseSelect=h('select',{class:'settings-select','aria-label':tr('Corso da importare','Course to import')},courseList.map((c,i)=>h('option',{value:String(i)},loc(c.title)+' · v'+c.course_version)));
  const importer=editor&&courseList.length?h('details',{class:'wiki-filter-details wb-accordion'},h('summary',{},tr('Importa concetti dal corso','Import concepts from course'),icon('chevron-down')),h('div',{class:'accordion-content stack compact'},h('label',{class:'settings-row'},h('span',{},tr('Corso','Course')),courseSelect),button(tr('Importa nuove voci','Import new entries'),async()=>{if(pending||snapshot!==s)return;const c=courseList[Number(courseSelect.value)];if(!c||!confirm(tr('Importare le nuove voci come bozze, senza sovrascrivere quelle esistenti?','Import new entries as drafts without replacing existing entries?')))return;pending=true;try{const n=await cloud.importCourse(s,c);if(snapshot===s){leave();refreshIfHere()}}catch{notice.textContent=tr('Importazione non riuscita: verifica la presenza del corso e gli identificativi in conflitto.','Import failed: check course availability and conflicting identifiers.')}finally{pending=false}},'upload'))):null;
  async function change(row,next){
   if(pending||snapshot!==s)return;
   if(next==='published'&&!confirm(tr('Pubblicare questa revisione nell’enciclopedia condivisa?','Publish this revision in the shared encyclopedia?')))return;
   pending=true;for(const b of list.querySelectorAll('button'))b.disabled=true;notice.textContent=tr('Salvataggio…','Saving…');
   try{
    if(next==='published')normalizeCloudPayload(row.payload,[...s.published.course.concepts,{id:row.entry.entry_key}],row.entry.entry_key,row.revision);
    await cloud.update(s,row,{status:next});if(snapshot===s){leave();refreshIfHere()}
   }catch{notice.textContent=tr('Operazione non riuscita. Controlla riferimenti a voci non pubblicate, permessi e versione corrente.','Operation failed. Check references to unpublished entries, permissions and the current version.')}finally{pending=false;for(const b of list.querySelectorAll('button'))b.disabled=false}
  }
  function draw(){
   const q=search.value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
   const entries=cat.course.concepts.filter(c=>loc(c.title).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().includes(q)).sort((a,b)=>loc(a.title).localeCompare(loc(b.title),language()));
   list.replaceChildren(...entries.map(c=>{const r=cat.rows.get(c.id),status=r.status,encoded=encodeURIComponent(c.id);return h('div',{class:'wiki-cloud-row'+(inTeacher()?' list-row teacher-wiki-row':'')},
    inTeacher()?h('span',{class:'symbol'},icon('file-text')):null,h('div',{class:'wiki-cloud-row-copy'},h('a',{class:'resource-name',href:'#'+base+'/manage/article/'+encoded},loc(c.title)),h('p',{class:'small muted'},statusText(status)+' · v'+r.revision)),
    h('div',{class:'actions'},
     editor&&['draft','published'].includes(status)?nav(base+'/manage/edit/'+encoded,status==='draft'?tr('Modifica','Edit'):tr('Nuova revisione','New revision'),'pencil'):null,
     editor&&status==='draft'?button(tr('Invia in revisione','Submit for review'),()=>change(r,'submitted'),'send'):null,
     reviewer&&status==='submitted'?button(tr('Approva','Approve'),()=>change(r,'approved'),'check'):null,
     (reviewer&&status==='submitted'||admin&&status==='approved')?button(tr('Torna in bozza','Return to draft'),()=>change(r,'draft'),'undo-2'):null,
     admin&&status==='approved'?button(tr('Pubblica','Publish'),()=>change(r,'published'),'check-circle',true):null))}));
   if(!entries.length)list.append(h('p',{class:'muted'},tr('Nessuna voce.','No entries.')));createIcons(list);
  }
  search.addEventListener('input',draw);draw();
  return frame(tr('Gestione delle voci','Manage entries'),[
   h('div',{class:'actions'},nav(base,tr('Catalogo pubblicato','Published catalogue'),'library-big'),editor?nav(base+'/manage/new',tr('Nuova voce','New entry'),'plus',true):null,button(tr('Aggiorna','Refresh'),()=>{leave();refreshIfHere()},'refresh-cw')),
   cat.bad.length?h('p',{role:'alert'},cat.bad.length+' '+tr('voci non valide: escluse dalla consultazione.','invalid entries: excluded from browsing.')):null,
   importer,h('div',{class:'search-box'},h('span',{class:'search-icon'},icon('search')),search),notice,list],inTeacher()?'teacher':base);
 }
 function edit(s,base,k=null){
  if(!s.roles.some(r=>['teacher','admin'].includes(r)))return frame(tr('Accesso negato','Access denied'),nav(base+'/manage',tr('Indietro','Back')));
  const cat=s.editorial,model=buildWiki({...cat.course,sources:{...cat.course.sources}}),row=k?cat.rows.get(k):null;
  if(k&&(!keyOK(k)||!row||!['draft','published'].includes(row.status)))return frame(tr('Voce non modificabile','Entry not editable'),nav(base+'/manage',tr('Indietro','Back')));
  const bi=()=>({it:'',en:''}),article=k?model.byId.get(k):{id:'wiki-'+crypto.randomUUID(),title:bi(),summary:bi(),type:'concept',topics:[],aliases:{it:[],en:[]},fields:[],relations:[],citations:[],blocks:[],revision:0,source:'',conflicts:[]};
  const route=path();
  return renderWikiEditor({...ctx,model,article,isNew:!k,backRoute:base+'/manage',source:id=>ctx.source(id,false,model.course.sources),cloudSave:async(id,title,summary,meta,primary,course)=>{
   if(snapshot!==s||path()!==route)throw Error('wiki-stale');
   const revision=row?.status==='draft'?row.revision:(row?.revision||0)+1;
   const payload=makeWikiPayload(title,summary,meta,primary,course,id,revision);
   if(row?.status==='draft')await cloud.update(s,row,{payload});else await cloud.createDraft(s,id,row?.revision||0,payload);
   if(snapshot===s&&path()===route){leave();goto(base+'/manage')}
  }});
 }
 function render(raw){
  if(!enabled)return frame(tr('Archivio non disponibile offline','Archive unavailable offline'),nav('library',tr('Enciclopedia locale','Local encyclopedia')));
  const parts=String(raw).replace(/^#/,'').split('/'),org=parts[1]?.split('?')[0];
  if(!org){if(snapshot){leave()}return chooser(new URLSearchParams(parts[0].split('?')[1]||'').get('manage')==='1')}
  if(!uuid(org))return frame(tr('Organizzazione non valida','Invalid organization'),nav('wiki-cloud',tr('Scegli organizzazione','Choose organization')));
  if(snapshot&&snapshot.org!==org){leave()}
  if(request&&request!==org){leave()}
  if(!snapshot){
   if(selection?.signedOut)return frame(tr('Accesso','Access'),account());
   if(error)return frame(tr('Accesso','Access'),[h('p',{role:'alert'},error),button(tr('Riprova','Retry'),()=>{leave();refreshIfHere()},'refresh-cw'),nav('wiki-cloud',tr('Cambia organizzazione','Change organization'))]);
   if(!request)load(org);
   return frame(tr('Archivio condiviso','Shared catalogue'),h('p',{role:'status'},tr('Caricamento…','Loading…')));
  }
  const base='wiki-cloud/'+org,s=snapshot;
  if(parts[2]==='manage'){
   if(!s.editorial)return frame(tr('Accesso negato','Access denied'),nav(base,tr('Catalogo','Catalogue')));
   if(parts[3]==='article'&&parts[4])return readers.preview.render(raw);
   if(parts[3]==='new')return edit(s,base);
   if(parts[3]==='edit'&&parts[4]){let k;try{k=decodeURIComponent(parts[4].split('?')[0])}catch{k=''}return edit(s,base,k)}
   return management(s,base)
  }
  const view=readers.pub.render(raw);
  if(s.published.bad.length)view.prepend(h('p',{role:'alert',class:'small muted'},s.published.bad.length+' '+tr('voci non valide escluse.','invalid entries excluded.')));
  return view;
 }
 return {render,leave,revalidate};
}

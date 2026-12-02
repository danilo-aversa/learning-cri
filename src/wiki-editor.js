import {createApplicationUI} from './application-ui.js?v=10';
import {richEditor} from './studio-rich.js?v=canonical-command1';
import {visualEditor} from './studio-visual.js?v=canonical-command1';
import {createSearchPicker} from './wiki-picker.js?v=2';
import {diagramEditor} from './diagram-editor.js?v=canonical-command1';
import {visualTypes} from './reader-visual-schema.js?v=0.5.87';
import {termTypes} from './reader.js?v=0.5.87';
import {createBlock} from './studio-core.js?v=wiki-intro1';
import {componentGroups} from './component-registry.js?v=0.5.95';
import {wikiBlockTypes} from './wiki-core.js?v=wiki3';
import {wikiTopics,wikiTypes,wikiRelations,parseWikiMeta,wikiArticleRoute} from './wiki-core.js?v=wiki3';
const clone=x=>JSON.parse(JSON.stringify(x));
export function renderWikiEditor({h,icon,language,loc,heading,readerHeader,readerDocument,readerStage,t,model,article:a,exportPackage,createIcons,source,isNew=false,cloudSave=null,backRoute=null}){
 const ui=createApplicationUI({h,icon});
 const tr=(it,en)=>language()==='en'?en:it;
 // Editing is isolated: never changes the loaded course, lesson progress or public demo.
 const contentLanguages=['it','en'];
 let editLang=contentLanguages.includes(language())?language():contentLanguages[0],primary=a.source||'';
 const d={title:clone(a.title),text:clone(a.summary),meta:{type:a.type,topics:[...a.topics],aliases:clone(a.wiki?.aliases??a.aliases),fields:clone(a.fields),relations:a.relations.filter(r=>!r.derived).map(r=>({type:r.type,target:r.target})),citations:clone(a.wiki?.citations??a.citations.filter(c=>!c.derived)),blocks:clone(a.blocks),revision:a.revision,...(a.expanded?{expanded:clone(a.expanded)}:{})}};
 const introSegments={title:Object.fromEntries(contentLanguages.map(l=>[l,clone(a.intro?.title?.[l]||[{text:d.title[l]}])])),summary:Object.fromEntries(contentLanguages.map(l=>[l,clone(a.intro?.summary?.[l]||[{text:d.text[l]}])]))};
 const status=h('p',{class:'wiki-editor-status',role:'status','aria-live':'polite'}),blockList=h('div',{class:'studio-block-list stack'}),metaList=h('div',{class:'wiki-editor-metadata stack'}),mainMeta=h('div',{class:'wiki-editor-metadata stack'}),intro=h('div',{class:'wiki-editor-intro stack'});
 const sourceDraft={title:{it:'',en:''},file:'',pages:''};let sourceOpen=false;
 const bi=()=>({it:'',en:''});
 const button=(label,ico,fn,iconOnly=false)=>{const primary=ico==='download',attrs={class:'btn'+(primary?' primary':'')+(iconOnly?' atelier-icon-button':''),'aria-label':label,title:iconOnly?label:null};return iconOnly?ui.iconButton(label,ico,fn,attrs):ui.btn(label,fn,primary,ico,attrs)};
 const blockName=type=>({rich:tr('Testo','Text'),heading:tr('Titolo','Heading'),list:tr('Elenco','List'),table:tr('Tabella','Table'),image:tr('Immagine','Image'),diagram:tr('Schema','Diagram'),timeline:tr('Linea del tempo','Timeline'),hierarchy:tr('Organigramma','Organisation chart'),flowchart:tr('Percorso decisionale','Decision path'),'site-plan':tr('Planimetria esplorabile','Explorable site plan'),formula:tr('Formula interattiva','Interactive formula'),'bar-chart':tr('Grafico quantitativo','Quantitative chart'),gallery:tr('Galleria','Gallery'),reference:tr('Riferimento documentale','Document reference'),flashcards:tr('Schede di ripasso','Flashcards'),checklist:tr('Checklist','Checklist')})[type]||t('block_'+type);
 const field=(label,el)=>{el.setAttribute('aria-label',label);return ui.field(label,el,{variant:'wrapped'})};
 const input=(v,change,multi=false)=>{const e=h(multi?'textarea':'input',{...(multi?{rows:3}:{type:'text'}),onInput:e=>change(e.target.value)});e.value=v??'';return e};
 const localized=(label,obj,multi=false)=>{const lang=editLang;const el=input(obj[lang],v=>obj[lang]=v,multi),wrap=field(label,el);el.setAttribute('aria-label',label+' · '+lang.toUpperCase());return wrap};
 const select=(value,options,change)=>{const s=ui.choice(options,undefined,{onChange:e=>change(e.target.value)});s.value=value;return s};
 const areaJson=(obj,change)=>{const e=h('textarea',{rows:7,spellcheck:'false','aria-label':tr('Dati strutturati JSON','Structured JSON data'),onInput:e=>change(e.target.value)});e.value=JSON.stringify(obj,null,2);return e};
 const rawBlocks=new Map(),historyByBlock=new Map();
 const notify=msg=>{status.textContent=msg};
 const localizedName=v=>v?.[editLang]||loc(v)||'';
 const picker=(label,items,selected,onSelect,onRemove,opts={})=>createSearchPicker({h,icon,tr,createIcons,label,items,selected,onSelect,onRemove,...opts});
 const sourceItems=()=>Object.entries(model.course.sources).map(([id,s])=>({id,label:localizedName(s.title)||id,detail:[s.file,s.pages].filter(Boolean).join(' · '),search:Object.values(s.title||{}).join(' '),icon:'file-text'}));
 const sourcePicker=(label,get,set)=>picker(label,sourceItems,()=>get()?[get()]:[],set,()=>set(''),{placeholder:tr('Cerca titolo, documento o pagina…','Search title, document or page…')});
 const sourceOpts=()=>[['',tr('Seleziona fonte','Select source')],...sourceItems().map(s=>[s.id,s.label])];
 const topicItems=()=>Object.entries(wikiTopics).map(([id,v])=>({id,label:loc(v),search:[v.it,v.en].join(' '),icon:v.icon}));
 const relationItems=()=>model.articles.filter(x=>x.id!==a.id).map(x=>({id:x.id,label:localizedName(x.title),search:[...Object.values(x.title),...Object.values(x.aliases||{}).flat()].join(' '),icon:wikiTypes[x.type]}));
 const rowRemove=(label,fn)=>button(label,'x',fn,true);
 const addAction=(label,fn)=>button(label,'plus',fn);
 const section=(title,body)=>h('section',{class:'wiki-editor-section stack'},h('h3',{class:'reader-content-heading'},title),body);
 function introField(key,label){
  const lang=editLang,plain=key==='title'?d.title:d.text,id='intro/'+key+'/'+lang;let hs=historyByBlock.get(id);if(!hs){hs={undo:[],redo:[]};historyByBlock.set(id,hs)}
  const assign=next=>{introSegments[key][lang]=next;plain[lang]=next.map(s=>s.text).join('')};
  const change=(next,redraw=false)=>{if(JSON.stringify(next)===JSON.stringify(introSegments[key][lang]))return;hs.undo.push(clone(introSegments[key][lang]));if(hs.undo.length>100)hs.undo.shift();hs.redo=[];assign(next);if(redraw)redrawIntro()};
  const editor=richEditor({h,icon,tr,lang,segments:()=>introSegments[key][lang],terms:()=>({}),resources:()=>({concepts:[],sources:{}}),termTypes,onInput:next=>change(next),onEdit:next=>change(next,true),onCreate:()=>null,onHistory:direction=>{const from=direction==='undo'?hs.undo:hs.redo,to=direction==='undo'?hs.redo:hs.undo;if(from.length){to.push(clone(introSegments[key][lang]));assign(from.pop());redrawIntro()}},notify,label:label+' · '+lang.toUpperCase(),allowCreate:false,basic:true,singleLine:key==='title'});
  return h('div',{class:'wiki-intro-field wiki-intro-'+key},h('span',{class:'wiki-intro-label'},label),editor);
 }
 function redrawIntro(){intro.replaceChildren(introField('title',tr('Titolo','Title')),introField('summary',tr('Sintesi','Summary')));createIcons(intro)}
 const terms=Object.fromEntries(model.articles.map(x=>[x.id,{category:Object.hasOwn(termTypes,x.type)?x.type:'concept'}]));
 const resources=()=>({concepts:model.course.concepts,sources:model.course.sources});
 function editRich(b){const lang=editLang,key=b.id+'/'+lang;let hs=historyByBlock.get(key);if(!hs){hs={undo:[],redo:[]};historyByBlock.set(key,hs)}
  const change=(next,redraw=false)=>{if(JSON.stringify(next)===JSON.stringify(b.content[lang]))return;hs.undo.push(clone(b.content[lang]));if(hs.undo.length>100)hs.undo.shift();hs.redo=[];b.content[lang]=next;if(redraw)redrawBlocks()};
  return richEditor({h,icon,tr,lang,segments:()=>b.content[lang],terms:()=>terms,resources,termTypes,onInput:next=>change(next),onEdit:next=>change(next,true),onCreate:()=>null,onHistory:direction=>{const from=direction==='undo'?hs.undo:hs.redo,to=direction==='undo'?hs.redo:hs.undo;if(from.length){to.push(clone(b.content[lang]));b.content[lang]=from.pop();redrawBlocks()}},notify,label:(b.type==='heading'?tr('Titolo','Heading'):tr('Testo','Text'))+' · '+lang.toUpperCase(),allowCreate:false})
 }
 function editStructured(b){
  if(b.type==='diagram')return diagramEditor(b,{h,icon,tr,language:editLang,onChange:next=>Object.assign(b,next)});
  if(visualTypes.has(b.type))return visualEditor(b,{h,icon,tr,lang:editLang,mutate:fn=>{fn();redrawBlocks()},capture:()=>{},persist:()=>{},sourceOpts,sourcePicker,notify,sourceDisclosure:()=>null});
  if(['list','sequence','key-points','recap'].includes(b.type)){return h('div',{class:'stack compact'},b.type==='list'?h('label',{},h('input',{type:'checkbox',checked:b.ordered,onChange:e=>b.ordered=e.target.checked}),tr('Lista numerata','Numbered list')):null,b.items.map((v,i)=>h('div',{class:'wiki-editor-grid'},localized(tr('Voce','Item')+' '+(i+1),v,true),button(tr('Rimuovi','Remove'),'x',()=>{if(b.items.length>1){b.items.splice(i,1);redrawBlocks()}}))),button(tr('Aggiungi voce','Add item'),'plus',()=>{if(b.items.length<12){b.items.push(bi());redrawBlocks()}}))}
  if(b.type==='table')return h('div',{class:'stack compact'},h('h3',{},tr('Colonne','Columns')),b.columns.map((v,i)=>localized(tr('Colonna','Column')+' '+(i+1),v)),h('div',{class:'wiki-editor-meta'},button(tr('Aggiungi colonna','Add column'),'plus',()=>{if(b.columns.length<6){b.columns.push(bi());b.rows.forEach(r=>r.push(bi()));redrawBlocks()}}),button(tr('Rimuovi ultima colonna','Remove last column'),'x',()=>{if(b.columns.length>2){b.columns.pop();b.rows.forEach(r=>r.pop());redrawBlocks()}})),b.rows.map((r,i)=>h('div',{class:'wiki-editor-block stack compact'},h('strong',{},tr('Riga','Row')+' '+(i+1)),r.map((v,j)=>localized(String(j+1),v,true)),button(tr('Rimuovi riga','Remove row'),'x',()=>{if(b.rows.length>1){b.rows.splice(i,1);redrawBlocks()}}))),button(tr('Aggiungi riga','Add row'),'plus',()=>{if(b.rows.length<20){b.rows.push(b.columns.map(()=>bi()));redrawBlocks()}}));
  if(b.type==='comparison')return h('div',{class:'stack compact'},b.items.map((v,i)=>h('div',{class:'wiki-editor-block stack compact'},localized(tr('Titolo','Title'),v.title),localized(tr('Descrizione','Description'),v.text,true),button(tr('Rimuovi','Remove'),'x',()=>{if(b.items.length>1){b.items.splice(i,1);redrawBlocks()}}))),button(tr('Aggiungi confronto','Add comparison'),'plus',()=>{if(b.items.length<6){b.items.push({title:bi(),text:bi()});redrawBlocks()}}));
  if(b.type==='image'){const file=h('input',{type:'file',accept:'image/png,image/jpeg,image/webp',onChange:e=>{const f=e.target.files?.[0];if(!f||!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>250000){notify(tr('Immagine non valida o troppo grande.','Invalid or oversized image.'));return}const reader=new FileReader();reader.onload=()=>{if(!file.isConnected||!d.meta.blocks.includes(b))return;const data=String(reader.result);if(!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(data)||data.length>350000){notify(tr('Immagine non valida.','Invalid image.'));return}b.src=data;redrawBlocks()};reader.onerror=()=>notify(tr('Lettura immagine non riuscita.','Image read failed.'));reader.readAsDataURL(f)}});return h('div',{class:'stack compact'},b.src?h('img',{src:b.src,alt:loc(b.alt),class:'wiki-editor-image'}):null,file,localized(tr('Testo alternativo','Alt text'),b.alt),localized(tr('Didascalia','Caption'),b.caption),sourcePicker(tr('Fonte','Source'),()=>b.source,v=>b.source=v),b.hotspots?.length?h('p',{class:'muted small'},tr('Punti interattivi esistenti conservati.','Existing interactive hotspots preserved.')):null)}
  if(b.text)return localized(tr('Testo','Text'),b.text,true);
  return areaJson(b,v=>rawBlocks.set(b.id,v));
 }
 function redrawBlocks(){
  blockList.replaceChildren(...d.meta.blocks.map((b,i)=>{
   const controls=h('div',{class:'wiki-editor-block-head'},h('strong',{},blockName(b.type)),h('div',{class:'wiki-editor-meta'},button(tr('Sposta in alto','Move up'),'chevron-up',()=>{if(i>0){[d.meta.blocks[i-1],d.meta.blocks[i]]=[b,d.meta.blocks[i-1]];redrawBlocks()}},true),button(tr('Sposta in basso','Move down'),'chevron-down',()=>{if(i<d.meta.blocks.length-1){[d.meta.blocks[i+1],d.meta.blocks[i]]=[b,d.meta.blocks[i+1]];redrawBlocks()}},true),button(tr('Elimina','Delete'),'trash-2',()=>{if(confirm(tr('Eliminare il blocco?','Delete block?'))){rawBlocks.delete(b.id);d.meta.blocks.splice(i,1);redrawBlocks()}},true)));
   const editor=['rich','heading'].includes(b.type)?editRich(b):editStructured(b);
   if(rawBlocks.has(b.id)&&editor.tagName==='TEXTAREA')editor.value=rawBlocks.get(b.id);
   return h('section',{class:'wiki-editor-block studio-block stack compact'},controls,h('div',{class:'studio-block-body','data-block-type':b.type},editor))
  }));
  createIcons(blockList);
 }
 function addBlock(type){if(d.meta.blocks.length>=200){notify(tr('Limite di 200 blocchi raggiunto.','200-block limit reached.'));return}d.meta.blocks.push(createBlock(type));redrawBlocks()}
 function redrawMeta(){
  const m=d.meta,items=[],essential=[];
  const primaryPicker=sourcePicker(tr('Fonte principale','Primary source'),()=>primary,v=>primary=v);
  const typeNames={acronym:tr('Sigla','Acronym'),medical:tr('Sanitario','Medical'),legal:tr('Normativa','Legal'),organization:tr('Organizzazione','Organization'),role:tr('Ruolo','Role'),concept:tr('Concetto','Concept'),'procedure-term':tr('Procedura','Procedure'),event:tr('Evento','Event'),equipment:tr('Attrezzatura','Equipment'),document:tr('Documento','Document')};
  const topics=picker(tr('Argomenti','Topics'),topicItems,()=>m.topics,k=>{if(!m.topics.includes(k))m.topics.push(k)},k=>{m.topics=m.topics.filter(x=>x!==k)},{multiple:true,emptyQuery:true,placeholder:tr('Cerca un argomento…','Search a topic…')});
  essential.push(section(tr('Classificazione','Classification'),[field(tr('Tipologia','Type'),select(m.type,Object.keys(wikiTypes).map(k=>[k,typeNames[k]||k]),v=>m.type=v)),topics]));
  items.push(section(tr('Terminologia','Terminology'),[field(tr('Alias (uno per riga)','Aliases (one per line)')+' · '+editLang.toUpperCase(),input(m.aliases[editLang].join('\n'),v=>m.aliases[editLang]=v.split('\n').map(s=>s.trim()).filter(Boolean),true)),m.expanded?h('div',{class:'wiki-editor-item-row'},localized(tr('Denominazione estesa','Expanded name'),m.expanded),rowRemove(tr('Rimuovi denominazione','Remove expanded name'),()=>{delete m.expanded;redrawMeta()})):addAction(tr('Denominazione estesa','Expanded name'),()=>{m.expanded=bi();redrawMeta()})]));
  essential.push(section(tr('Fonte','Source'),[primaryPicker,cloudSave?(()=>{
   const draft=sourceDraft,details=h('details',{class:'wiki-editor-source-create wiki-filter-details wb-accordion',open:sourceOpen},h('summary',{},tr('Nuova fonte documentale','New documentary source'),icon('chevron-down')),h('div',{class:'accordion-content stack compact'},localized(tr('Titolo della fonte','Source title'),draft.title),field(tr('Documento','Document'),input(draft.file,v=>draft.file=v)),field(tr('Pagine o articolo','Pages or section'),input(draft.pages,v=>draft.pages=v)),addAction(tr('Aggiungi fonte documentale','Add documentary source'),()=>{const missing=contentLanguages.find(l=>!draft.title[l]?.trim());if(missing||!draft.file.trim()||!draft.pages.trim()){if(missing)setLanguage(missing);notify(tr('Compila tutti i campi della fonte, inclusi i titoli nelle lingue richieste.','Complete all source fields, including titles in the required languages.'));return}const key='source-'+crypto.randomUUID();model.course.sources[key]=clone(draft);primary=key;sourceDraft.title=bi();sourceDraft.file='';sourceDraft.pages='';sourceOpen=false;redrawMeta();redrawBlocks()})));
   details.addEventListener('toggle',()=>{if(details.isConnected)sourceOpen=details.open});return details;
  })():null]));
  items.push(section(tr('Riferimenti aggiuntivi','Additional references'),[m.citations.map((c,i)=>h('div',{class:'wiki-editor-item-row wiki-editor-citation'},h('div',{class:'stack compact'},sourcePicker(tr('Fonte','Source'),()=>c.sourceId,v=>c.sourceId=v),field(tr('Pagina o articolo','Page or section'),input(c.locator||'',v=>{if(v.trim())c.locator=v;else delete c.locator}))),rowRemove(tr('Rimuovi fonte','Remove source'),()=>{m.citations.splice(i,1);redrawMeta()}))),addAction(tr('Aggiungi fonte','Add source'),()=>{m.citations.push({sourceId:''});redrawMeta()})]));
  items.push(section(tr('Informazioni essenziali','Key facts'),[m.fields.map((f,i)=>h('div',{class:'wiki-editor-item-row'},h('div',{class:'stack compact'},localized(tr('Etichetta','Label'),f.label),localized(tr('Valore','Value'),f.value,true)),rowRemove(tr('Rimuovi campo','Remove field'),()=>{m.fields.splice(i,1);redrawMeta()}))),addAction(tr('Aggiungi campo','Add field'),()=>{m.fields.push({label:bi(),value:bi()});redrawMeta()})]));
  items.push(section(tr('Relazioni','Relations'),[m.relations.map((r,i)=>h('div',{class:'wiki-editor-item-row'},h('div',{class:'stack compact'},field(tr('Relazione','Relation'),select(r.type,Object.entries(wikiRelations).map(([k,v])=>[k,v[language()==='en'?1:0]]),v=>r.type=v)),picker(tr('Voce','Entry'),relationItems,()=>r.target?[r.target]:[],v=>r.target=v,()=>r.target='',{placeholder:tr('Cerca una voce…','Search an entry…')})),rowRemove(tr('Rimuovi relazione','Remove relation'),()=>{m.relations.splice(i,1);redrawMeta()}))),addAction(tr('Aggiungi relazione','Add relation'),()=>{m.relations.push({type:'related',target:''});redrawMeta()})]));
  mainMeta.replaceChildren(...essential);metaList.replaceChildren(...items);createIcons(mainMeta);createIcons(metaList)
 }
 function setLanguage(next){if(!contentLanguages.includes(next)||next===editLang)return;const openSource=mainMeta.querySelector('.wiki-editor-source-create');if(openSource)sourceOpen=openSource.open;editLang=next;languageSelect.value=next;redrawIntro();redrawMeta();redrawBlocks();createIcons(intro)}
 const languageSelect=ui.choice(contentLanguages.map(l=>[l,l.toUpperCase()]),undefined,{class:'studio-language','aria-label':tr('Lingua del contenuto','Content language'),onChange:e=>setLanguage(e.target.value)});languageSelect.value=editLang;
 redrawIntro();redrawBlocks();redrawMeta();
 const addType=h('select',{'aria-label':tr('Componente','Component')},componentGroups.map(g=>{const types=g.types.filter(x=>wikiBlockTypes.has(x));return types.length?h('optgroup',{label:loc(g)},types.map(x=>h('option',{value:x},blockName(x)))):null}));addType.value='rich';
 let saving=false;
 const save=async()=>{if(saving)return;saving=true;saveButton.disabled=true;try{
  const blocks=d.meta.blocks.map(b=>rawBlocks.has(b.id)?JSON.parse(rawBlocks.get(b.id)):b);
  if(blocks.some((b,i)=>b?.id!==d.meta.blocks[i].id))throw Error(tr('Non modificare gli ID dei blocchi.','Do not change block IDs.'));
  if(!Object.hasOwn(model.course.sources,primary)){mainMeta.querySelector('[aria-label="'+tr('Fonte principale','Primary source')+'"]')?.focus();throw Error(tr('Seleziona la fonte principale.','Select the primary source.'))}
  const concepts=[...model.course.concepts.filter(c=>c.id!==a.id),{id:a.id,title:d.title,text:d.text}];
  const missing=contentLanguages.find(l=>!d.title[l]?.trim()||!d.text[l]?.trim());if(missing){setLanguage(missing);intro.querySelector(d.title[missing]?.trim()?'.wiki-intro-summary [role=textbox]':'.wiki-intro-title [role=textbox]')?.focus();throw Error(tr('Compila titolo e sintesi: ','Complete title and summary: ')+missing.toUpperCase())}
  const formatted=Object.fromEntries(Object.entries(introSegments).map(([k,langs])=>[k,Object.fromEntries(Object.entries(langs).filter(([,segs])=>segs.some(s=>s.bold||s.italic||s.underline)))]));
  const meta=parseWikiMeta({...d.meta,blocks,intro:formatted,revision:a.revision+1,updatedAt:new Date().toISOString()},concepts,model.course.sources,a.id);
  if(cloudSave){await cloudSave(a.id,d.title,d.text,meta,primary,model.course);status.textContent=tr('Bozza salvata.','Draft saved.')}else{exportPackage(a.id,d.title,d.text,meta,primary);status.textContent=tr('Pacchetto esportato. Importalo per consultare la nuova versione.','Package exported. Import it to view the new version.')}
 }catch(e){status.textContent=(cloudSave?tr('Salvataggio non riuscito: ','Save failed: '):tr('Esportazione non riuscita: ','Export failed: '))+e.message}finally{saving=false;saveButton.disabled=false}};
 const saveButton=button(cloudSave?tr('Salva bozza','Save draft'):tr('Esporta pacchetto validato','Export validated package'),cloudSave?'save':'download',save);if(cloudSave)saveButton.classList.add('primary');
 const pageHeading=heading(isNew?tr('Nuova voce','New entry'):tr('Modifica voce','Edit entry'),backRoute||(isNew?'library':wikiArticleRoute(a.id)));
 const toolbar=h('div',{class:'wiki-editor-toolbar studio-toolbar-actions screen-only'},languageSelect,saveButton);
 const metadata=h('details',{class:'wiki-editor-details wiki-filter-details wb-accordion'},h('summary',{},h('span',{class:'wiki-filter-label'},icon('sliders-horizontal'),tr('Informazioni aggiuntive','Additional details')),icon('chevron-down')),h('div',{class:'accordion-content'},metaList));
 const conflicts=a.conflicts?.length?h('p',{class:'small muted',role:'status'},tr('Metadati discordanti nelle lezioni: verifica tipologia, denominazione e campi.','Conflicting lesson metadata: review type, expanded name and fields.')):null;
 const addBar=h('div',{class:'wiki-editor-add'},button(tr('Paragrafo','Paragraph'),'plus',()=>addBlock('rich')),button(tr('Titolo di sezione','Section heading'),'plus',()=>addBlock('heading')),h('div',{class:'wiki-editor-add-component'},addType,button(tr('Aggiungi componente','Add component'),'plus',()=>addBlock(addType.value),true)));
 const doc=readerDocument(readerHeader(tr('Contenuto della voce','Entry content')),[intro,conflicts,mainMeta,metadata,section(tr('Contenuto','Content'),[blockList,addBar])],{class:'wiki-editor-document'});
 return h('section',{class:'wiki-editor studio reading reader2 lesson-view stack'},h('div',{class:'wiki-editor-pagebar'},pageHeading,toolbar),status,readerStage(doc,null,null,'wiki-frame'));
}

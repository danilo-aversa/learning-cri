import {createBlock} from './studio-core.js?v=0.5.97';
import {wikiBlockTypes} from './wiki-core.js?v=wiki1';
import {wikiTopics,wikiTypes,wikiRelations,parseWikiMeta,wikiArticleRoute} from './wiki-core.js?v=wiki1';
const clone=x=>JSON.parse(JSON.stringify(x));
export function renderWikiEditor({h,icon,language,loc,heading,model,article:a,exportPackage,createIcons}){
 const tr=(it,en)=>language()==='en'?en:it;
 // Editing is isolated: never changes the loaded course, lesson progress or public demo.
 const d={title:clone(a.title),text:clone(a.summary),meta:{type:a.type,topics:[...a.topics],aliases:clone(a.aliases),fields:clone(a.fields),relations:a.relations.filter(r=>!r.derived).map(r=>({type:r.type,target:r.target})),citations:clone(a.citations),blocks:clone(a.blocks),revision:a.revision,...(a.expanded?{expanded:clone(a.expanded)}:{})}};
 const status=h('p',{class:'wiki-editor-status',role:'status','aria-live':'polite'}),blockList=h('div',{class:'stack compact'}),metaList=h('div',{class:'stack compact'});
 const bi=()=>({it:'',en:''});
 const button=(label,ico,fn)=>h('button',{type:'button',class:'btn',onClick:fn},icon(ico),label);
 const field=(label,el)=>h('label',{class:'field'},h('span',{},label),el);
 const input=(v,change,multi=false)=>{const e=h(multi?'textarea':'input',{...(multi?{rows:3}:{type:'text'}),onInput:e=>change(e.target.value)});e.value=v??'';return e};
 const bilingual=(label,obj,multi=false)=>h('div',{class:'wiki-editor-grid'},...['it','en'].map(l=>field(label+' · '+l.toUpperCase(),input(obj[l],v=>obj[l]=v,multi))));
 const select=(value,options,change)=>{const s=h('select',{onChange:e=>change(e.target.value)},options.map(([v,n])=>h('option',{value:v},n)));s.value=value;return s};
 const areaJson=(obj,change)=>{const e=h('textarea',{rows:7,spellcheck:'false','aria-label':tr('Dati strutturati JSON','Structured JSON data'),onInput:e=>change(e.target.value)});e.value=JSON.stringify(obj,null,2);return e};
 const rawBlocks=new Map();
 function redrawBlocks(){
  blockList.replaceChildren(...d.meta.blocks.map((b,i)=>{
   const controls=h('div',{class:'wiki-editor-block-head'},h('strong',{},(i+1)+' · '+b.type),h('div',{class:'wiki-editor-meta'},button('↑','chevron-up',()=>{if(i>0){[d.meta.blocks[i-1],d.meta.blocks[i]]=[b,d.meta.blocks[i-1]];redrawBlocks()}}),button('↓','chevron-down',()=>{if(i<d.meta.blocks.length-1){[d.meta.blocks[i+1],d.meta.blocks[i]]=[b,d.meta.blocks[i+1]];redrawBlocks()}}),button(tr('Elimina','Delete'),'trash-2',()=>{if(confirm(tr('Eliminare il blocco?','Delete block?'))){rawBlocks.delete(b.id);d.meta.blocks.splice(i,1);redrawBlocks()}})));
   const plain=['rich','heading'].includes(b.type)&&['it','en'].every(l=>b.content[l].length===1&&Object.keys(b.content[l][0]).length===1&&typeof b.content[l][0].text==='string');
   const editor=plain?h('div',{class:'wiki-editor-grid'},...['it','en'].map(l=>field(l.toUpperCase(),input(b.content[l][0].text,v=>b.content[l][0].text=v,true)))):areaJson(b,v=>rawBlocks.set(b.id,v));
   if(!plain&&rawBlocks.has(b.id))editor.value=rawBlocks.get(b.id);
   return h('section',{class:'wiki-editor-block stack compact'},controls,editor)
  }));
  createIcons(blockList);
 }
 function addBlock(type){d.meta.blocks.push(createBlock(type));redrawBlocks()}
 function redrawMeta(){
  const m=d.meta,items=[];
  items.push(field(tr('Tipologia','Type'),select(m.type,Object.keys(wikiTypes).map(k=>[k,k]),v=>m.type=v)));
  items.push(h('fieldset',{},h('legend',{},tr('Argomenti','Topics')),Object.entries(wikiTopics).map(([k,v])=>h('label',{class:'wiki-editor-meta'},h('input',{type:'checkbox',checked:m.topics.includes(k),onChange:e=>{m.topics=e.target.checked?[...m.topics,k]:m.topics.filter(x=>x!==k)}}),loc(v)))));
  items.push(h('div',{class:'wiki-editor-grid'},...['it','en'].map(l=>field(tr('Alias (uno per riga)','Aliases (one per line)')+' · '+l.toUpperCase(),input(m.aliases[l].join('\n'),v=>m.aliases[l]=v.split('\n').map(s=>s.trim()).filter(Boolean),true)))));
  if(m.expanded)items.push(bilingual(tr('Denominazione estesa','Expanded name'),m.expanded),button(tr('Rimuovi denominazione','Remove expanded name'),'x',()=>{delete m.expanded;redrawMeta()}));else items.push(button(tr('Denominazione estesa','Expanded name'),'plus',()=>{m.expanded=bi();redrawMeta()}));
  items.push(h('h3',{},tr('Informazioni essenziali','Key facts')),m.fields.map((f,i)=>h('div',{class:'wiki-editor-block stack compact'},bilingual(tr('Etichetta','Label'),f.label),bilingual(tr('Valore','Value'),f.value),button(tr('Rimuovi campo','Remove field'),'x',()=>{m.fields.splice(i,1);redrawMeta()}))),button(tr('Aggiungi campo','Add field'),'plus',()=>{m.fields.push({label:bi(),value:bi()});redrawMeta()}));
  items.push(h('h3',{},tr('Relazioni','Relations')),m.relations.map((r,i)=>h('div',{class:'wiki-editor-grid'},field(tr('Relazione','Relation'),select(r.type,Object.entries(wikiRelations).map(([k,v])=>[k,v[language()==='en'?1:0]]),v=>r.type=v)),field(tr('Voce','Entry'),select(r.target,[['','—'],...model.articles.filter(x=>x.id!==a.id).map(x=>[x.id,loc(x.title)])],v=>r.target=v)),button(tr('Rimuovi','Remove'),'x',()=>{m.relations.splice(i,1);redrawMeta()}))),button(tr('Aggiungi relazione','Add relation'),'plus',()=>{m.relations.push({type:'related',target:''});redrawMeta()}));
  items.push(h('h3',{},tr('Fonti','Sources')),m.citations.map((c,i)=>h('div',{class:'wiki-editor-grid'},field(tr('Fonte','Source'),select(c.sourceId,Object.entries(model.course.sources).map(([k,v])=>[k,loc(v.title)]),v=>c.sourceId=v)),field(tr('Pagina o articolo','Page or section'),input(c.locator||'',v=>{if(v.trim())c.locator=v;else delete c.locator})),button(tr('Rimuovi','Remove'),'x',()=>{m.citations.splice(i,1);redrawMeta()}))),button(tr('Aggiungi fonte','Add source'),'plus',()=>{m.citations.push({sourceId:Object.keys(model.course.sources)[0]});redrawMeta()}));
  metaList.replaceChildren(...items.flat(Infinity));ctxIcons(metaList)
 }
 const ctxIcons=el=>createIcons(el);
 redrawBlocks();redrawMeta();
 const addType=select('rich',[...wikiBlockTypes].filter(x=>x!=='flowchart').map(x=>[x,x]),()=>{});
 const save=()=>{try{
  const blocks=d.meta.blocks.map(b=>rawBlocks.has(b.id)?JSON.parse(rawBlocks.get(b.id)):b);
  if(blocks.some((b,i)=>b?.id!==d.meta.blocks[i].id))throw Error(tr('Non modificare gli ID dei blocchi.','Do not change block IDs.'));
  const meta=parseWikiMeta({...d.meta,blocks,revision:a.revision+1,updatedAt:new Date().toISOString()},model.course.concepts,model.course.sources,a.id);
  if(!['it','en'].every(l=>d.title[l].trim()&&d.text[l].trim()))throw Error(tr('Compila titolo e sintesi in entrambe le lingue.','Complete title and summary in both languages.'));
  exportPackage(a.id,d.title,d.text,meta);status.textContent=tr('Pacchetto esportato. Importalo per consultare la nuova versione.','Package exported. Import it to view the new version.');
 }catch(e){status.textContent=tr('Esportazione non riuscita: ','Export failed: ')+e.message}};
 return h('section',{class:'wiki-editor stack'},heading(tr('Modifica voce','Edit entry'),wikiArticleRoute(a.id)),h('p',{class:'muted small'},tr('Bozza locale non pubblicata. L’esportazione crea una nuova versione del pacchetto; il corso caricato rimane invariato.','Unpublished local draft. Export creates a new package version; the loaded course remains unchanged.')),bilingual(tr('Titolo','Title'),d.title),bilingual(tr('Sintesi','Summary'),d.text,true),
  h('details',{class:'wb-accordion'},h('summary',{},tr('Metadati, relazioni e fonti','Metadata, relations and sources')),metaList),
  h('h2',{},tr('Contenuto','Content')),blockList,h('div',{class:'wiki-editor-meta'},button(tr('Paragrafo','Paragraph'),'plus',()=>addBlock('rich')),button(tr('Titolo di sezione','Section heading'),'plus',()=>addBlock('heading')),field(tr('Componente','Component'),addType),button(tr('Aggiungi componente','Add component'),'plus',()=>addBlock(addType.value))),
  h('p',{class:'muted small'},tr('I blocchi strutturati esistenti sono modificabili in JSON e validati con lo stesso schema del Reader.','Existing structured blocks can be edited in JSON and are validated using the Reader schema.')),
  button(tr('Esporta pacchetto validato','Export validated package'),'download',save),status);
}

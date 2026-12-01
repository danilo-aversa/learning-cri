import {buildWiki,wikiTopics,wikiTypes,wikiRelations,wikiArticleRoute,parseWikiRoute,normalizeWikiPreferences,boundedWikiQuery,WIKI_QUERY_LIMIT} from './wiki-core.js?v=wiki3';
import {createWikiSearch,normalize,wikiExcerpt} from './wiki-search.js?v=wiki-intro1';
import {renderWikiEditor} from './wiki-editor.js?v=wiki8';
export function createWikiUI(ctx){
 const {h,icon,t,loc,heading,readerHeader,readerDocument,readerStage,searchBox,course,language,readPrefs,writePrefs,activeBlock,richSegment,source,createIcons,exportPackage,practice}=ctx;
 const tr=(it,en)=>language()==='en'?en:it;
 const base=ctx.routeBase||'library',articleRoute=id=>base+'/article/'+encodeURIComponent(id),canEdit=ctx.canEdit!==false,bookmarksEnabled=ctx.bookmarksEnabled!==false;
 const typeLabel=k=>({event:tr('Evento','Event'),equipment:tr('Attrezzatura','Equipment'),document:tr('Documento','Document')})[k]||t('term_'+k);
 // Reuse the Reader's semantic palette, including for Wiki-only entry types.
 const termClass=type=>'term-'+({event:'organization',equipment:'procedure-term',document:'legal'}[type]||type);
 const link=(route,...children)=>h('a',{href:'#'+route},children);
 const button=(label,ico,fn,attrs={})=>h('button',{type:'button',class:'btn wiki-action'+(attrs['data-label']?'':' atelier-icon-button'),title:label,'aria-label':label,onClick:fn,...attrs},icon(ico),attrs['data-label']?label:null);
 const articleLink=(a,label=loc(a.title))=>h('a',{class:'wiki-article-link',href:'#'+articleRoute(a.id)},label);
 let cache=null,lastIndex=base,observer=null;const positions=new Map();
 function getModel(){const c=course(),lang=language();if(cache?.course!==c||cache.lang!==lang){if(cache?.course!==c){lastIndex=base;positions.clear()}const model=buildWiki(c);ctx.decorateModel?.(model);cache={course:c,lang,model,search:createWikiSearch(model,lang)}}return cache}
 function prefs(model){return normalizeWikiPreferences(readPrefs(),new Set(model.byId.keys()))}
 function search(q){return getModel().search({q,sort:'relevance'})}
 function routeWith(view,params){return base+(view==='index'?'':'/'+view)+(params.toString()?'?'+params:'')}
 function indexView(route){
  const {model,search}=getModel(),p=route.params,view=route.view,personal=prefs(model),bookmarked=new Set(personal.bookmarks),allowed=view==='bookmarks'||view==='recent'?personal[view]:null;
  // Old shared URLs may contain a letter filter: remove it rather than hide an active filter.
  p.delete('letter');
  for(const key of ['module','source']){const value=p.get(key);if(value&&!(key==='module'?(model.course.modules||[]).some(m=>m.id===value):Object.hasOwn(model.course.sources||{},value)))p.delete(key)}
  const list=h('div',{class:'wiki-results settings-group-rows'}),count=h('span',{class:'wiki-count',role:'status','aria-live':'polite'}),more=h('button',{type:'button',class:'btn wiki-more'},tr('Mostra altre voci','Show more entries'));
  let limit=60,results=[],last='';
  const q=h('input',{type:'search',class:'search-input',maxlength:WIKI_QUERY_LIMIT,placeholder:t('search'),'aria-label':t('search'),value:p.get('q')||''});
  const form=h('form',{class:'search-box wiki-search',role:'search',onSubmit:e=>{e.preventDefault();update('q',q.value.trim())}},h('span',{class:'search-icon','aria-hidden':'true'},icon('search')),q,h('button',{type:'submit',class:'search-submit','aria-label':t('searchAction')},icon('arrow-right')));
  const select=(key,label,options)=>{const s=h('select',{class:'settings-select','aria-label':label,onChange:e=>update(key,e.target.value)},options.map(([v,n])=>h('option',{value:v},n)));s.value=options.some(([v])=>v===p.get(key))?p.get(key):options[0][0];return s};
  const all=tr('Tutti','All'),presentTypes=[...new Set(model.articles.map(a=>a.type))],presentTopics=Object.keys(wikiTopics).filter(k=>model.articles.some(a=>a.topics.includes(k)));
  if(p.get('topic')&&!presentTopics.includes(p.get('topic')))p.delete('topic');if(p.get('type')&&!presentTypes.includes(p.get('type')))p.delete('type');
  const topics=select('topic',tr('Argomento','Topic'),[['',all],...presentTopics.map(k=>[k,loc(wikiTopics[k])])]);
  const types=select('type',tr('Tipo di voce','Entry type'),[['',all],...presentTypes.map(k=>[k,typeLabel(k)])]);
  const modules=select('module',tr('Modulo','Module'),[['',all],...(model.course.modules||[]).map(m=>[m.id,loc(m.title)])]);
  const sources=select('source',tr('Fonte','Source'),[['',all],...Object.entries(model.course.sources||{}).map(([k,s])=>[k,loc(s.title)])]);
  const sort=select('sort',tr('Ordinamento','Sort'),[['',tr('Automatico','Automatic')],['az','A–Z'],['za','Z–A'],['relevance',tr('Rilevanza','Relevance')],['updated',tr('Aggiornamento','Updated')],...(view==='recent'?[['recent',tr('Consultazione recente','Recently viewed')]]:[])]);
  const field=(label,el)=>h('label',{class:'settings-row wiki-filter-field'},h('span',{class:'settings-label'},label),el);
  const filters=h('details',{class:'wiki-filter-details wb-accordion'},h('summary',{},h('span',{class:'wiki-filter-label'},tr('Filtri','Filters'),h('span',{class:'wiki-filter-count'})),icon('chevron-down')),h('div',{class:'wiki-filters accordion-content'},field(tr('Argomento','Topic'),topics),field(tr('Tipologia','Type'),types),field(tr('Modulo','Module'),modules),field(tr('Fonte','Source'),sources),field(tr('Ordina','Sort'),sort)));
  if(['topic','type','module','source'].some(k=>p.get(k)))filters.open=true;
  const views=[['index',tr('Tutte le voci','All entries'),'library-big'],['bookmarks',tr('Preferiti','Bookmarks'),'bookmark'],['recent',tr('Recenti','Recent'),'history']].filter(v=>bookmarksEnabled||v[0]==='index');
  const tabs=h('nav',{class:'step-strip gallery-category-nav wiki-tabs screen-only','aria-label':t('library')},h('div',{class:'step-track'},views.map(([v,n,i])=>h('div',{class:'step-slot'},h('a',{href:'#'+routeWith(v,new URLSearchParams()),class:'step-tile completed'+(view===v?' current':''),'aria-current':view===v?'page':null,'aria-label':n,title:n},icon(i))))));
  const viewTitle=views.find(([v])=>v===view)?.[1]||views[0][1];
  const opts=()=>({q:p.get('q')||'',topic:p.get('topic')||'',type:p.get('type')||'',module:p.get('module')||'',source:p.get('source')||'',sort:p.get('sort')||(view==='recent'&&!p.get('q')?'recent':''),ids:allowed});
  function update(key,value){
   if(key==='q')value=boundedWikiQuery(value);if(value)p.set(key,value);else p.delete(key);
   limit=60;const path=routeWith(view,p);history.replaceState(history.state,'','#'+path);lastIndex=path;draw();
  }
  const clear=button(tr('Azzera filtri','Reset filters'),'x',()=>{for(const key of ['q','topic','type','module','source','sort'])p.delete(key);q.value='';limit=60;const path=routeWith(view,p);history.replaceState(history.state,'','#'+path);lastIndex=path;draw()},{'data-label':'true'});
  function highlight(value){
   const s=String(value||''),words=normalize(q.value).split(' ').filter(Boolean);if(!words.length)return s;
   let folded='',offsets=[];for(let i=0;i<s.length;){const ch=String.fromCodePoint(s.codePointAt(i)),part=ch.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase();for(let j=0;j<part.length;j++)offsets.push([i,i+ch.length]);folded+=part;i+=ch.length}
   const ranges=[];for(const w of words){let at=folded.indexOf(w);while(at>=0){ranges.push([offsets[at][0],offsets[at+w.length-1][1]]);at=folded.indexOf(w,at+w.length)}}ranges.sort((a,b)=>a[0]-b[0]);const merged=[];for(const r of ranges){const last=merged.at(-1);if(last&&r[0]<=last[1])last[1]=Math.max(last[1],r[1]);else merged.push(r)}let end=0;const out=[];for(const [a,b] of merged){out.push(s.slice(end,a),h('mark',{},s.slice(a,b)));end=b}out.push(s.slice(end));return out;
  }
  function row(a){
   return h('a',{class:'wiki-result',href:'#'+articleRoute(a.id),'data-wiki-id':a.id,onClick:()=>{positions.delete(lastIndex);positions.set(lastIndex,window.scrollY);if(positions.size>80)positions.delete(positions.keys().next().value)}},
    h('span',{class:'symbol wiki-type-icon '+termClass(a.type)},icon(wikiTypes[a.type]||'file-text')),
    h('div',{class:'wiki-result-body'},h('strong',{class:'resource-name'},highlight(loc(a.title))),a.expanded&&loc(a.expanded)!==loc(a.title)?h('span',{class:'wiki-expanded'},loc(a.expanded)):null,h('p',{class:'wiki-excerpt'},highlight(wikiExcerpt(a,language(),q.value))),h('small',{class:'small muted wiki-meta'},[typeLabel(a.type),...a.topics.map(k=>loc(wikiTopics[k]))].filter(Boolean).join(' · '))),
    h('span',{class:'wiki-result-end'},bookmarked.has(a.id)?icon('bookmark'):null,icon('chevron-right')));
  }
  function draw(){
   for(const [key,el] of [['topic',topics],['type',types],['module',modules],['source',sources],['sort',sort]])el.value=p.get(key)||'';
   results=search(opts());count.textContent=results.length+' '+tr(results.length===1?'voce':'voci',results.length===1?'entry':'entries');
   list.replaceChildren(...results.slice(0,limit).map(row));
   if(!results.length)list.append(h('p',{class:'wiki-empty'},tr(view==='bookmarks'&&!options.q?'Nessuna voce nei preferiti.':view==='recent'&&!options.q?'Nessuna voce consultata.':'Nessun risultato. Prova a modificare la ricerca o i filtri.','No matching entries. Try changing the search or filters.')));
   more.hidden=results.length<=limit;clear.hidden=!['q','type','topic','module','source','sort'].some(k=>p.get(k));
   filters.querySelector('.wiki-filter-count').textContent=String(['type','topic','module','source'].filter(k=>p.get(k)).length||'');
   createIcons(list);
  }
  q.addEventListener('input',()=>update('q',q.value));more.addEventListener('click',()=>{limit+=60;draw()});
  lastIndex=routeWith(view,p);if(location.hash!=='#'+lastIndex)history.replaceState(history.state,'','#'+lastIndex);draw();if(positions.has(lastIndex)){const y=positions.get(lastIndex);requestAnimationFrame(()=>window.scrollTo(0,y))}
  const tools=h('div',{class:'wiki-index-tools'},ctx.catalogueAction?.(),canEdit?h('a',{class:'btn atelier-icon-button primary wiki-action',href:'#'+base+'/new',title:tr('Nuova voce','New entry'),'aria-label':tr('Nuova voce','New entry')},icon('plus')):null);
  const controls=h('div',{class:'wiki-controls screen-only'},form,filters);
  const document=readerDocument(readerHeader(viewTitle),[controls,h('div',{class:'wiki-results-head'},count,clear),list,more],{class:'wiki-catalog-main'});
  const pageHeading=heading(t('library'),ctx.backRoute||'home');pageHeading.firstElementChild.classList.add('wiki-heading-tools');pageHeading.firstElementChild.append(tools);
  return h('section',{class:'wiki-index reading reader2 lesson-view stack'},pageHeading,tabs,readerStage(document,null,null,'wiki-frame'));

 }
 function missing(){return h('section',{class:'wiki-index reading stack'},heading(t('library'),'home'),h('p',{role:'status'},tr('Voce non disponibile nel corso caricato.','Entry not available in the loaded course.')),link(base,tr('Tutte le voci','All entries')))}
 function articleView(route){
  const {model}=getModel(),a=model.byId.get(route.id);if(!a)return missing();
  const prior=prefs(model);if(bookmarksEnabled&&prior.recent[0]!==a.id)writePrefs({...prior,recent:[a.id,...prior.recent.filter(x=>x!==a.id)].slice(0,50)});
  const status=h('span',{class:'wiki-action-status',role:'status','aria-live':'polite'}),book=button(tr('Salva nei preferiti','Save bookmark'),'bookmark',async()=>{if(book.disabled)return;book.disabled=true;const p=prefs(model),has=p.bookmarks.includes(a.id);const next={...p,bookmarks:has?p.bookmarks.filter(x=>x!==a.id):[...p.bookmarks,a.id]};try{if(await writePrefs(next)){book.setAttribute('aria-pressed',String(!has));book.title=!has?tr('Rimuovi dai preferiti','Remove bookmark'):tr('Salva nei preferiti','Save bookmark');book.setAttribute('aria-label',book.title);status.textContent=!has?tr('Voce salvata','Entry saved'):tr('Voce rimossa','Entry removed')}else status.textContent=tr('Salvataggio non riuscito','Save failed')}catch{status.textContent=tr('Salvataggio non riuscito','Save failed')}finally{book.disabled=false}},{'aria-pressed':String(prior.bookmarks.includes(a.id))});
  if(prior.bookmarks.includes(a.id)){book.title=tr('Rimuovi dai preferiti','Remove bookmark');book.setAttribute('aria-label',book.title)}
  const copy=button(tr('Copia collegamento','Copy link'),'link',async()=>{try{await navigator.clipboard.writeText(location.href);status.textContent=tr('Collegamento copiato','Link copied')}catch{status.textContent=tr('Copia non disponibile: usa l’indirizzo del browser.','Copy unavailable: use the browser address.')}});
  const toc=[],section=(id,label)=>{toc.push([id,label]);return h('h2',{id,class:'reader-content-heading wiki-section-heading',tabindex:'-1'},label)};
  const inline=b=>h('p',{class:'reader-paragraph'},b.content[language()].map(s=>s.ref?(model.byId.has(s.ref)?articleLink(model.byId.get(s.ref),s.label):s.label):richSegment(s)));
  const body=a.blocks.map(b=>{if(b.type==='heading'){const label=b.content[language()].map(s=>s.text??s.label).join('');const el=section('wiki-block-'+b.id,label);el.replaceChildren(...inline(b).childNodes);return el}return activeBlock(b,inline)});
  const info=a.fields.length?h('dl',{class:'wiki-infobox'},a.fields.flatMap(f=>[h('dt',{},loc(f.label)),h('dd',{},loc(f.value))])):null;
  const related=a.relations.length||a.backlinks.size?h('section',{class:'wiki-links-section'},section('wiki-related',tr('Voci correlate','Related entries')),
   Object.entries(wikiRelations).map(([type,labels])=>{const rs=a.relations.filter(r=>r.type===type);return rs.length?h('div',{class:'wiki-rel-group'},h('h3',{},labels[language()==='en'?1:0]),h('ul',{},rs.map(r=>h('li',{},articleLink(model.byId.get(r.target)))))):null}),
   a.backlinks.size?h('div',{class:'wiki-rel-group'},h('h3',{},tr('Citata in','Referenced by')),h('ul',{},[...a.backlinks].map(id=>h('li',{},articleLink(model.byId.get(id)))))):null):null;
  const citations=a.citations.length?h('section',{class:'wiki-sources'},section('wiki-sources',tr('Fonti e riferimenti','Sources and references')),h('ol',{},a.citations.map(c=>{const s=model.course.sources[c.sourceId];return h('li',{},source(c.sourceId),s?.file?h('span',{class:'muted small'},s.file):null,s?.pages||c.locator?h('span',{class:'muted small'},[s?.pages,c.locator].filter(Boolean).join(' · ')):null)}))):null;
  const lessonLinks=a.lessons.size?h('section',{class:'wiki-lessons'},h('h3',{},tr('Nelle lezioni','In lessons')),h('ul',{},[...a.lessons].map(id=>{const l=model.course.lessons.find(x=>x.id===id);return l?h('li',{},link('lesson/'+id,icon('book-open'),loc(l.title))):null}))):null;
  const metadata=h('div',{class:'wiki-article-meta'},h('span',{class:'term-category '+termClass(a.type)},icon(wikiTypes[a.type]),typeLabel(a.type)),a.topics.map(k=>h('a',{class:'course-chip wiki-topic-chip',href:'#'+base+'?topic='+encodeURIComponent(k)},loc(wikiTopics[k]))),a.updatedAt?h('span',{class:'small muted'},tr('Aggiornata il ','Updated ')+new Intl.DateTimeFormat(language()).format(new Date(a.updatedAt))):null);
  const formatted=(key,plain)=>{const segs=a.intro?.[key]?.[language()];return segs?.length?segs.map(s=>h('span',{class:'wiki-intro-segment'+(s.bold?' studio-bold':'')+(s.italic?' studio-italic':'')+(s.underline?' studio-underline':'')},s.text)):loc(plain)};
  const summary=h('p',{class:'reader-paragraph wiki-summary'},formatted('summary',a.summary));
  const content=readerDocument(readerHeader(a.intro?.title?.[language()]?h('span',{class:'wiki-formatted-title'},formatted('title',a.title)):loc(a.title),null,null,null,'h1'),[metadata,a.expanded&&loc(a.expanded)!==loc(a.title)?h('p',{class:'small muted wiki-expanded'},loc(a.expanded)):null,summary,info,body,related,citations,lessonLinks,
   a.questions.size?h('div',{class:'actions wiki-study screen-only'},h('button',{type:'button',class:'btn primary',onClick:()=>practice(a.id)},icon('clipboard-check'),tr('Esercitati su questo argomento','Practice this topic'))):null],{class:'wiki-document'});
  const jump=id=>{const el=document.getElementById(id);if(!el)return;const p=new URLSearchParams();p.set('section',id);history.replaceState(history.state,'','#'+articleRoute(a.id)+'?'+p);el.scrollIntoView({block:'start'});el.focus({preventScroll:true})};
  const tocNav=()=>h('nav',{'aria-label':tr('In questa pagina','On this page')},toc.map(([id,label])=>h('a',{href:'#'+articleRoute(a.id)+'?section='+encodeURIComponent(id),onClick:e=>{e.preventDefault();jump(id)}},label)));
  const tocBox=toc.length>1?h('details',{class:'wiki-toc wb-accordion wiki-toc-mobile screen-only'},h('summary',{},tr('In questa pagina','On this page'),icon('chevron-down')),h('div',{class:'accordion-content'},tocNav())):null;
  if(tocBox)summary.after(tocBox);
  const searchPanel=searchBox('',q=>{location.hash=base+(q?'?'+new URLSearchParams({q:boundedWikiQuery(q)}):'')});searchPanel.hidden=true;searchPanel.classList.add('wiki-article-search','screen-only');searchPanel.id='wiki-article-search';
  const searchToggle=button(tr('Cerca nell’enciclopedia','Search encyclopedia'),'search',()=>{searchPanel.hidden=!searchPanel.hidden;searchToggle.setAttribute('aria-expanded',String(!searchPanel.hidden));if(!searchPanel.hidden)searchPanel.querySelector('input').focus();else searchToggle.focus()},{'aria-expanded':'false','aria-controls':searchPanel.id});
  searchPanel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();searchPanel.hidden=true;searchToggle.setAttribute('aria-expanded','false');searchToggle.focus()}});
  content.querySelector('.reader-step-heading')?.prepend(h('a',{href:'#'+lastIndex,class:'btn teacher-command back-link screen-only'},icon('arrow-left'),t('back')));
  const tools=h('div',{class:'wiki-article-tools screen-only'},h('div',{class:'wiki-tools-right'},status,bookmarksEnabled?searchToggle:null,bookmarksEnabled?book:null,copy,button(tr('Stampa','Print'),'printer',()=>window.print()),canEdit?h('a',{class:'btn atelier-icon-button wiki-action',href:'#'+base+'/edit/'+encodeURIComponent(a.id),title:tr('Editor locale','Local editor'),'aria-label':tr('Editor locale','Local editor')},icon('pencil')):null));
  const layout=readerStage(content,null,null,'wiki-frame wiki-article-layout');
  if(tocBox&&typeof IntersectionObserver!=='undefined')requestAnimationFrame(()=>{if(!layout.isConnected)return;observer=new IntersectionObserver(entries=>{const visible=entries.filter(e=>e.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top)[0];if(!visible)return;for(const link of tocBox.querySelectorAll('a')){if(link.getAttribute('href').endsWith('section='+encodeURIComponent(visible.target.id)))link.setAttribute('aria-current','location');else link.removeAttribute('aria-current')}},{rootMargin:'-10% 0px -70% 0px'});toc.forEach(([id])=>{const el=document.getElementById(id);if(el)observer.observe(el)})});
  if(route.params.get('section')&&toc.some(([id])=>id===route.params.get('section')))requestAnimationFrame(()=>jump(route.params.get('section')));
  return h('section',{class:'wiki-article reading reader2 lesson-view stack'},h('div',{class:'page-heading stack'},tools,searchPanel),layout);
 }
 return{search,unmount(){observer?.disconnect();observer=null},render(route){observer?.disconnect();observer=null;const r=parseWikiRoute(String(route).replace(/^#/,'').replace(base,'library'));if(!canEdit&&['edit','new'].includes(r.view))return missing();if(!bookmarksEnabled&&['recent','bookmarks'].includes(r.view))return indexView({...r,view:'index'});if(r.view==='new'){const {model}=getModel();const bi=()=>({it:'',en:''});const a={id:'wiki-'+crypto.randomUUID(),title:bi(),summary:bi(),type:'concept',topics:[],aliases:{it:[],en:[]},fields:[],relations:[],citations:[],blocks:[],revision:0,source:'',conflicts:[]};return renderWikiEditor({...ctx,model,article:a,exportPackage,isNew:true})}if(r.view==='article')return articleView(r);if(r.view==='edit'){const {model}=getModel();const a=model.byId.get(r.id);return a?renderWikiEditor({...ctx,model,article:a,exportPackage}):missing()}return indexView(r)}};
}

// The Classroom renderer accepts authored content and a planned frame; no lesson mutation,
// hidden answers in markup, interactive Reader controls, or generated instructional text.
export function renderPresentationSlide(frames,index,revealed,lessonTitle,ctx){
 const {h,loc,t,language,richSegment,renderVisual,renderLegacy,sourceLabel,concept,engine,icon}=ctx;
 const f=frames[index];if(!f)return h('div',{});
 const tr=(it,en)=>language==='en'?en:it;
 const localized=v=>typeof v==='string'?v:loc(v)||'';
 const label=type=>t('block_'+type);
 const title=v=>v?h('h3',{class:'live-v2-component-title'},localized(v)):null;
 const source=id=>id&&sourceLabel?.(id)?h('p',{class:'live-v2-source-label'},sourceLabel(id)):null;
 const caption=b=>h('figcaption',{},localized(b.caption));
 const image=b=>b.hotspots?.length?renderVisual(b,revealed):h('figure',{class:'live-v2-image'},h('img',{src:b.src,alt:localized(b.alt),loading:'eager'}),caption(b),source(b.source));
 const points=(b,offset=0)=>{
  const ordered=b.ordered===true,tag=ordered?'ol':'ul';
  return h('section',{class:'live-v2-points '+(b.type==='recap'?'live-v2-recap':'')},
   ['list','checklist'].includes(b.type)?null:h('h3',{class:'live-v2-component-title'},label(b.type)),
   h(tag,{class:'live-v2-point-list',start:ordered?offset+1:null,'data-count':b.items.length,'data-ordered':String(ordered)},
    b.items.map((x,i)=>h('li',{},h('span',{class:'live-v2-point-marker','aria-hidden':'true'},ordered?offset+i+1:b.type==='checklist'?'□':'•'),h('span',{},localized(x.text??x))))));
 };
 const stepCards=(values,offset=0,mode='sequence')=>h('ol',{class:'live-v2-step-cards','data-mode':mode,'data-count':values.length},values.map((v,i)=>h('li',{},h('span',{class:'live-v2-step-number'},offset+i+1),h('div',{class:'live-v2-step-content'},v))));
 const options=q=>h('ol',{class:'live-v2-options'},q.options.map((o,i)=>h('li',{'data-correct':revealed&&i===q.correct?'true':null},h('span',{class:'live-v2-option-letter','aria-hidden':'true'},String.fromCharCode(65+i)),h('span',{},localized(o)))));
 function body(frame){
  if(frame.layout==='cover')return h('section',{class:'live-v2-cover'},h('span',{class:'live-v2-cover-eyebrow'},tr('LEZIONE','LESSON')),h('h2',{},localized(frame.title)));
  if(frame.blocks)return h('div',{class:'live-composed live-v2-compose','data-compose':frame.layout},frame.blocks.map(x=>h('div',{class:'live-v2-unit','data-unit':x.block.type},body(x))));
  if(frame.q){const q=frame.q;return h('section',{class:'live-v2-question'},h('h3',{class:'live-v2-prompt'},localized(q.prompt)),options(q),revealed?h('p',{class:'live-v2-correct'},tr('Risposta corretta','Correct answer')+': '+localized(q.options[q.correct])):null)}
  const b=frame.block;if(!b)return null;
  switch(b.type){
   case 'rich':case 'heading':
    if(!b.content)return renderLegacy(b);
    return h('p',{class:'live-v2-rich'},(b.content[language]||b.content.it||[]).map(s=>s.text!==undefined?richSegment(s,true):s.label));
   case 'text':return h('p',{class:'live-v2-rich'},localized(b.text));
   case 'list':case 'key-points':case 'recap':return points(b,frame.offset||0);
   case 'checklist':return h('section',{class:'live-v2-checklist'},title(b.title),points(b,frame.offset||0));
   case 'comparison':
    return h('section',{class:'live-v2-comparison'},h('h3',{class:'live-v2-component-title'},label('comparison')),h('div',{class:'live-v2-comparison-grid','data-count':b.items.length},b.items.map(x=>h('section',{class:'live-v2-comparison-card'},h('h4',{},x.icon&&icon?icon(x.icon):null,localized(x.title)),h('p',{},localized(x.text))))));
   case 'example':case 'warning':
    return h('section',{class:'live-v2-callout','data-kind':b.type},h('h3',{class:'live-v2-component-title'},label(b.type)),h('p',{},localized(b.text)));
   case 'reference':
    return h('section',{class:'live-v2-reference'},title(b.title),h('p',{},localized(b.text)),source(b.source));
   case 'table':
    return h('table',{class:'live-v2-table'},h('thead',{},h('tr',{},b.columns.map(x=>h('th',{scope:'col'},localized(x))))),h('tbody',{},b.rows.map(row=>h('tr',{},row.map(x=>h('td',{},localized(x)))))));
   case 'sequence':
    return stepCards((frame.legacy?(b.refs||[]).map(id=>localized(concept(id)?.title)):b.items.map(localized)),frame.offset||0);
   case 'timeline':
    return h('section',{class:'live-v2-timeline'},title(b.title),stepCards(b.items.map(x=>h('div',{class:'live-v2-event'},h('strong',{class:'live-v2-date'},localized(x.date)),h('h4',{},localized(x.title)),h('p',{},localized(x.text)))),frame.offset||0,'timeline'));
   case 'image':return image(b);
   case 'gallery':return h('section',{class:'live-v2-gallery'},title(b.title),b.items.map(image));
   case 'matching':
    return h('section',{class:'live-v2-exercise'},title(b.title),h('div',{class:'live-match-grid'},h('div',{},b.pairs.map(x=>h('p',{},localized(x.prompt)))),h('div',{},(revealed?b.pairs:[...b.pairs.slice(1),b.pairs[0]]).map(x=>h('p',{},localized(x.answer))))),revealed&&b.feedback?h('p',{class:'live-v2-correct'},localized(b.feedback)):null);
   case 'ordering':
    return h('section',{class:'live-v2-exercise'},title(b.title),stepCards((revealed?b.items:[...b.items].reverse()).map(x=>localized(x.text)),frame.offset||0,'ordering'),revealed&&b.feedback?h('p',{class:'live-v2-correct'},localized(b.feedback)):null);
   case 'flashcards':
    return h('section',{class:'live-v2-exercise'},title(b.title),h('div',{class:'live-v2-flashcards','data-count':b.items.length},b.items.map(x=>h('section',{class:'live-v2-flashcard'},h('h4',{},localized(x.front)),revealed?h('p',{},localized(x.back)):null))));
   case 'completion':
    return h('section',{class:'live-v2-exercise'},title(b.title),h('ol',{class:'live-v2-completion'},b.items.map((x,i)=>h('li',{},h('p',{},localized(x.before)+' '+(revealed?localized(x.options[x.correct]):'________')+' '+localized(x.after)),!revealed?h('p',{class:'live-v2-completion-options'},x.options.map(localized).join(' · ')):null))),revealed&&b.feedback?h('p',{class:'live-v2-correct'},localized(b.feedback)):null);
   default:return h('div',{class:'live-v2-complex'},frame.legacy?renderLegacy(b):renderVisual(b,revealed));
  }
 }
 const cover=f.layout==='cover',lesson=localized(lessonTitle),topic=localized(f.title)||lesson;
 return h('article',{class:'live-slide live-slide-v2','data-engine':engine,'data-layout':f.layout||'content'},
  cover?h('header',{class:'live-v2-cover-header'},h('span',{},'Learning CRI')):h('header',{class:'live-slide-heading'},h('span',{class:'live-slide-kicker'},lesson),h('h2',{},topic),f.total>1?h('span',{class:'live-slide-part'},f.part+' / '+f.total):null),
  h('div',{class:'live-slide-body'},h('div',{class:'live-slide-inner'},body(f))),
  h('footer',{class:'live-slide-footer'},h('span',{},'Learning CRI'),h('span',{},(index+1)+' / '+frames.length)));
}

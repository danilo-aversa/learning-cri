import {projectionImagePlacement} from './presentation-image-size.js?v=hygiene3';
import {normalizePresentationTheme} from './presentation-themes.js?v=hygiene3';
import {GRAPHIC_TYPES,renderProjectionGraphic} from './presentation-graphics.js?v=hygiene3';
// Explicit, testable coverage of the authoring registry, plus historical compatibility.
export const PROJECTION_ELEMENT_TYPES=Object.freeze(['rich','heading','list','table','reference','checklist','key-points','comparison','example','warning','recap','flashcards','sequence','timeline','hierarchy','diagram','site-plan','image','gallery','bar-chart','formula','matching','ordering','completion','flowchart','classification','text','concept','question']);
export function renderPresentationSlide(frames,index,revealed,lessonTitle,ctx){
 const {h,loc,t,language,richSegment,sourceLabel,concept,engine,icon}=ctx;
 const f=frames[index];if(!f)return h('div',{});
 const tr=(it,en)=>language==='en'?en:it,L=v=>v==null?'':typeof v==='string'?v:loc(v)||'';
 const label=type=>t('block_'+type);
 const title=v=>v&&L(v)?h('h3',{class:'live-v2-component-title'},L(v)):null;
 const source=id=>id&&sourceLabel?.(id)?h('p',{class:'live-v2-source-label'},sourceLabel(id)):null;
 const iconFor=(name)=>icon?icon(name):null;
 const figure=(b,offset=0)=>{
  const photo=h('img',{src:b.src,alt:L(b.alt),loading:'eager'});
  const caption=L(b.caption)?h('figcaption',{},L(b.caption)):null;
  if(!b.hotspots?.length)return h('figure',{class:'live-v2-image live-e-photo'},photo,caption,source(b.source));
  const d=projectionImagePlacement(b.src),map=d?h('div',{class:'live-e-hotspot-map',style:'width:'+d.width+'px;height:'+d.height+'px'},photo,b.hotspots.map((p,i)=>h('span',{class:'live-e-hotspot-marker','aria-label':L(p.title),style:'left:'+(p.x*100)+'%;top:'+(p.y*100)+'%'},offset+i+1))):h('div',{class:'live-e-hotspot-map','data-image-unavailable':'true',style:'width:100%;height:240px'},tr('Posizioni non disponibili: immagine non decodificabile','Positions unavailable: image cannot be decoded'));
  return h('figure',{class:'live-e-hotspot-figure'},h('div',{class:'live-e-hotspot-photo'},map,caption,source(b.source)),h('ol',{class:'live-e-hotspot-legend',start:offset+1},b.hotspots.map((p,i)=>h('li',{},h('span',{class:'live-e-index'},offset+i+1),h('div',{},h('strong',{},L(p.title)),h('p',{},L(p.text)),p.fields?.length?h('dl',{},p.fields.flatMap(f=>[h('dt',{},L(f.label)),h('dd',{},L(f.value))])):null)))));
 };
 const points=(b,offset=0)=>{
  const ordered=b.ordered===true,tag=ordered?'ol':'ul';
  const compact=b.items.length>=4&&b.items.every(x=>L(x.text??x).length<=74);
  const marker=(i)=>ordered?String(offset+i+1).padStart(2,'0'):b.type==='checklist'?null:'•';
  return h('section',{class:'live-v2-points '+(b.type==='recap'?'live-v2-recap':''),'data-points':b.type},
   ['list','checklist'].includes(b.type)?null:h('h3',{class:'live-v2-component-title'},label(b.type)),
   h(tag,{class:'live-v2-point-list',start:ordered?offset+1:null,'data-count':b.items.length,'data-ordered':String(ordered),'data-columns':compact&&!ordered&&b.type!=='checklist'?2:1},b.items.map((x,i)=>h('li',{},h('span',{class:'live-v2-point-marker','aria-hidden':'true'},marker(i)),h('span',{},L(x.text??x))))));
 };
 const stepCards=(values,offset=0,mode='sequence',variant)=>h('ol',{class:'live-v2-step-cards','data-mode':mode,'data-count':values.length,'data-axis':mode==='sequence'&&variant!=='vertical'&&values.length<=4&&values.every(x=>String(x).length<=110)?'horizontal':'vertical'},values.map((v,i)=>h('li',{},h('span',{class:'live-v2-step-number'},String(offset+i+1).padStart(2,'0')),h('div',{class:'live-v2-step-content'},v))));
 const options=q=>h('ol',{class:'live-v2-options'},q.options.map((o,i)=>h('li',{'data-correct':revealed&&i===q.correct?'true':null},h('span',{class:'live-v2-option-letter','aria-hidden':'true'},String.fromCharCode(65+i)),h('span',{},L(o)))));
 // Deterministic shuffle preserves a stable projected exercise before reveal; never include
 // hidden category IDs, positions or correct-answer markers in the DOM.
 function shuffled(items){const a=[...items];let seed=2166136261;for(const x of a)for(const c of String(x.id??JSON.stringify(x)))seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;for(let i=a.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[a[i],a[j]]=[a[j],a[i]]}if(a.length>1&&a.every((x,i)=>x===items[i]))a.push(a.shift());return a}
 const feedback=b=>revealed&&L(b.feedback)?h('p',{class:'live-v2-correct'},L(b.feedback)):null;
 function component(frame){
  const b=frame.block,offset=frame.offset||0;
  if(GRAPHIC_TYPES.includes(b.type))return renderProjectionGraphic(b,ctx,frame);
  switch(b.type){
   case 'rich':case 'heading':
    return h(b.type==='heading'?'h3':'p',{class:b.type==='heading'?'live-e-heading':'live-v2-rich'},b.content?(b.content[language]||b.content.it||[]).map(s=>s.text!==undefined?richSegment(s,true):s.label):L(b.text));
   case 'text':return h('p',{class:'live-v2-rich'},L(b.text));
   case 'concept':{const c=concept?.(b.ref);return c?h('section',{class:'live-e-definition'},h('h3',{},L(c.title)),h('p',{},L(c.text)),source(c.source)):null}
   case 'list':case 'key-points':case 'recap':return points(b,offset);
   case 'checklist':return h('section',{class:'live-v2-checklist'},title(b.title),points(b,offset));
   case 'comparison':
    return h('section',{class:'live-v2-comparison'},h('h3',{class:'live-v2-component-title'},label('comparison')),h('div',{class:'live-v2-comparison-grid','data-count':b.items.length},b.items.map(x=>h('section',{class:'live-v2-comparison-card'},h('h4',{},x.icon&&icon?icon(x.icon):null,h('span',{},L(x.title))),h('p',{},L(x.text))))));
   case 'example':case 'warning':
    return h('section',{class:'live-v2-callout','data-kind':b.type},h('h3',{class:'live-v2-component-title'},iconFor(b.type==='warning'?'triangle-alert':'lightbulb'),label(b.type)),h('p',{},L(b.text)));
   case 'reference':
    return h('section',{class:'live-v2-reference'},title(b.title),h('p',{},L(b.text)),source(b.source));
   case 'table':{
    const original=frame.original?.rows||b.rows,weights=b.columns.map((x,i)=>Math.min(3,Math.max(1,Math.sqrt(Math.max(L(x).length,...original.map(row=>L(row[i]).length)))/4))),sum=weights.reduce((a,b)=>a+b,0);
    return h('table',{class:'live-v2-table','data-columns':b.columns.length},h('colgroup',{},weights.map(w=>h('col',{width:(100*w/sum).toFixed(3)+'%'}))),h('thead',{},h('tr',{},b.columns.map(x=>h('th',{scope:'col'},L(x))))),h('tbody',{},b.rows.map(row=>h('tr',{},row.map(x=>h('td',{},L(x)))))))}
   case 'sequence':return stepCards(frame.legacy?(b.refs||[]).map(id=>L(concept(id)?.title)):b.items.map(L),offset,'sequence',frame.variant);
   case 'image':return figure(b,offset);
   case 'gallery':return h('section',{class:'live-v2-gallery'},title(b.title),h('div',{class:'live-e-gallery-grid','data-count':b.items.length},b.items.map(x=>figure(x))));
   case 'matching':{
    const pairs=b.pairs,answers=revealed?pairs:shuffled(pairs);
    return h('section',{class:'live-v2-exercise live-e-matching'},title(b.title),h('div',{class:'live-match-grid','data-revealed':String(revealed)},h('div',{},pairs.map((x,i)=>h('p',{},h('span',{class:'live-e-exercise-index'},i+1),L(x.prompt)))),h('div',{},answers.map((x,i)=>h('p',{},h('span',{class:'live-e-exercise-index'},revealed?i+1:String.fromCharCode(65+i)),L(x.answer))))),feedback(b));
   }
   case 'ordering':return h('section',{class:'live-v2-exercise live-e-ordering'},title(b.title),stepCards((revealed?b.items:shuffled(b.items)).map(x=>L(x.text)),offset,'ordering'),feedback(b));
   case 'classification':{
    const mixed=shuffled(b.groups.flatMap(g=>g.items));
    return h('section',{class:'live-v2-exercise live-e-classification'},title(b.title),revealed?h('div',{class:'live-e-class-groups','data-count':b.groups.length},b.groups.map(g=>h('section',{},h('h4',{},L(g.title)),h('ul',{},g.items.map(x=>h('li',{},L(x.text))))))):h('div',{class:'live-e-class-unsolved'},h('div',{class:'live-e-class-labels'},b.groups.map(g=>h('span',{},L(g.title)))),h('ul',{},mixed.map(x=>h('li',{},L(x.text))))),feedback(b));
   }
   case 'flashcards':
    return h('section',{class:'live-v2-exercise live-e-flash'},title(b.title),h('div',{class:'live-v2-flashcards','data-count':b.items.length},b.items.map(x=>h('section',{class:'live-v2-flashcard'},h('h4',{},L(x.front)),revealed?h('p',{},L(x.back)):null))));
   case 'completion':
    return h('section',{class:'live-v2-exercise live-e-completion'},title(b.title),h('ol',{class:'live-v2-completion',start:offset+1},b.items.map(x=>h('li',{},h('p',{},L(x.before),' ',h('strong',{class:'live-e-gap','data-solved':String(revealed)},revealed?L(x.options[x.correct]):'________'),' ',L(x.after)),!revealed?h('p',{class:'live-v2-completion-options'},shuffled(x.options).map(L).join(' · ')):null))),feedback(b));
   default:throw Error('Missing Classroom projection element: '+b.type);
  }
 }
 function body(frame){
  if(frame.layout==='cover')return h('section',{class:'live-v2-cover'},h('span',{class:'live-v2-cover-eyebrow'},tr('FORMAZIONE','TRAINING')),h('h2',{},L(frame.title)));
  if(frame.blocks)return h('div',{class:'live-composed live-v2-compose','data-compose':frame.layout},frame.blocks.map(x=>h('div',{class:'live-v2-unit','data-unit':x.block.type},body(x))));
  if(frame.q){const q=frame.q;return h('section',{class:'live-v2-question','data-projection-element':'question'},h('h3',{class:'live-v2-prompt'},L(q.prompt)),options(q),revealed?h('p',{class:'live-v2-correct'},tr('Risposta corretta','Correct answer')+': '+L(q.options[q.correct])):null)}
  if(!frame.block)return null;
  return h('div',{class:'live-e-element','data-projection-element':frame.block.type},component(frame));
 }
 const cover=f.layout==='cover',lesson=L(lessonTitle),topic=L(f.title)||lesson,exercise=f.q||f.layout==='exercise';
 const prose=!f.blocks&&f.block?.type==='rich'?(f.block.content?.[language]||f.block.content?.it||[]).map(s=>s.text??s.label??'').join(''):!f.blocks&&f.block?.type==='text'?L(f.block.text):'';
 return h('article',{class:'live-slide live-slide-v2 live-editorial','data-engine':engine,'data-presentation-theme':normalizePresentationTheme(ctx.theme),'data-layout':f.layout||'content','data-density':prose&&prose.length<=320?'short':'normal','data-tone':exercise?'exercise':cover?'cover':'lesson','data-graph-variant':f.variant==='overview'?'overview':null},
  cover?h('header',{class:'live-v2-cover-header'},h('span',{},'Learning CRI')):h('header',{class:'live-slide-heading'},h('span',{class:'live-slide-kicker'},lesson),h('h2',{},topic),f.total>1?h('span',{class:'live-slide-part'},f.part+' / '+f.total):null),
  h('div',{class:'live-slide-body'},h('div',{class:'live-slide-inner'},body(f))),
  h('footer',{class:'live-slide-footer'},h('span',{},'Learning CRI'),h('span',{},String(index+1).padStart(2,'0')+' / '+String(frames.length).padStart(2,'0'))));
}

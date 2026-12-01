// Projection-specific planning, never mutate authored data.
export const LIVE_WIDTH=1280,LIVE_HEIGHT=720;
export const PRESENTATION_ENGINE='2.2', MIN_CONTENT_SCALE=.94;
// A presentation is a fixed logical widescreen slide, independent of the screen resolution.
export function canvasPlacement(width,height){
 const scale=Math.max(0,Math.min(width/LIVE_WIDTH,height/LIVE_HEIGHT));
 const w=LIVE_WIDTH*scale,h=LIVE_HEIGHT*scale;
 return {scale,width:w,height:h,x:(width-w)/2,y:(height-h)/2};
}
export function contentPlacement(width,height,contentWidth,contentHeight){
 const scale=Math.min(1,width/Math.max(1,contentWidth),height/Math.max(1,contentHeight));
 return {scale:Math.max(0,scale),x:Math.max(0,(width-contentWidth*scale)/2)};
}
// Measure the same markup for Gallery, presenter preview and the projector.
export function measureSlide(el){
 const doc=el.ownerDocument;if(!doc?.body)return el;
 const measure=doc.createElement('div');measure.className='live-slide-measure';measure.append(el);doc.body.append(measure);
 try{
  const body=el.querySelector('.live-slide-body'),inner=el.querySelector('.live-slide-inner');
  delete el.dataset.bodyPlacement;delete el.dataset.layoutInvalid;delete el.dataset.headerDensity;
  const heading=el.querySelector('.live-slide-heading h2');if(heading){if(heading.clientHeight>116)el.dataset.headerDensity='long';if(heading.clientHeight>116)el.dataset.headerDensity='extended'}
  if(body&&inner){
   inner.style.removeProperty('--live-fit');inner.style.removeProperty('--live-offset-x');inner.style.removeProperty('width');
   const w=Math.max(inner.clientWidth,inner.scrollWidth);
   if(w>inner.clientWidth)inner.style.width=w+'px';
   const fit=contentPlacement(body.clientWidth,body.clientHeight,Math.max(inner.clientWidth,inner.scrollWidth),Math.max(inner.clientHeight,inner.scrollHeight));
   inner.style.setProperty('--live-fit',String(fit.scale));inner.style.setProperty('--live-offset-x',fit.x+'px');
   el.dataset.fit=String(fit.scale);
   const markers=[...inner.querySelectorAll('.live-e-hotspot-marker')].map(e=>e.getBoundingClientRect());if(markers.some((a,i)=>markers.slice(i+1).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)))el.dataset.layoutInvalid='hotspot-overlap';
   if(fit.scale===1&&el.dataset.tone==='lesson'&&['text','points','comparison','sequence','timeline','chart','formula','image','recap','diagram'].includes(el.dataset.layout)&&inner.clientHeight<body.clientHeight*.65)el.dataset.bodyPlacement='balanced';
   if(fit.scale<MIN_CONTENT_SCALE||el.dataset.layoutInvalid)el.dataset.dense='true';else delete el.dataset.dense;
  }
 }finally{measure.remove()}
 return el;
}
export function planLiveFrames(lesson,pilot,questionBy,{language='it',fits=null,cover=false}={}){
 const frames=[],diagnostics=[];
 const visible=b=>b?.classroomVisible!==false;
 const titleFor=b=>b.content?Object.fromEntries(['it','en'].map(lang=>[lang,(b.content[lang]||[]).map(s=>s.text??s.label??'').join('')])):b.text;
 const keyFor=(b,legacy)=>b.type==='table'?'rows':b.type==='image'&&b.hotspots?.length?'hotspots':b.type==='sequence'&&legacy?'refs':['sequence','timeline','list','gallery','flashcards','checklist','completion','key-points','recap','comparison'].includes(b.type)?'items':null;
 const limits={sequence:3,timeline:3,list:6,table:5,gallery:1,flashcards:4,checklist:6,completion:4,'key-points':6,recap:6,comparison:6,image:20};
 const layouts={rich:'text',heading:'text',text:'text',concept:'text',list:'points','key-points':'points',recap:'recap',comparison:'comparison',example:'example',warning:'warning',reference:'reference',table:'table',sequence:'sequence',timeline:'timeline',image:'image',gallery:'image',diagram:'diagram',hierarchy:'diagram',flowchart:'diagram','site-plan':'diagram','bar-chart':'chart',formula:'formula',matching:'exercise',ordering:'exercise',classification:'exercise',completion:'exercise',flashcards:'exercise',checklist:'checklist'};
 const words=value=>String(value??'').trim().split(/\s+/u).filter(Boolean).length;
 const local=v=>typeof v==='string'?v:v?.[language]??v?.it??'';
 const shortSource=b=>b?.type==='reference'&&/^(fonte|source)$/iu.test(local(b.title).trim())&&words(local(b.text))<=45;
 const textLike=new Set(['rich','list','key-points']);
 const companion=new Set(['example','warning','comparison','table','sequence','checklist']);
 const exercise=new Set(['question','matching','ordering','classification','completion','flashcards']);
 const stackable=new Set([...textLike,...companion]);
 function composeLayout(parts,next){
  const blocks=parts.map(f=>f.block),a=blocks.at(-1),b=next.block;
  if(!a||!b||parts.length>=3||blocks.some(x=>exercise.has(x.type)||x.type==='reference'))return null;
  if(shortSource(b)&&parts.length<=2&&!blocks.some(x=>x.type==='image'||x.type==='gallery')&&stackable.has(a.type))return parts.length===1?'with-source': 'stacked-source';
  if(parts.length!==1)return null;
  if(a.type==='rich'&&b.type==='image'&&!b.hotspots?.length)return 'text-image';
  if(a.type==='image'&&!a.hotspots?.length&&b.type==='rich')return 'image-text';
  if(textLike.has(a.type)&&textLike.has(b.type))return a.type==='rich'&&b.type!=='rich'||b.type==='rich'&&a.type!=='rich'?'text-points':'stacked';
  if(textLike.has(a.type)&&companion.has(b.type)||companion.has(a.type)&&textLike.has(b.type))return 'stacked';
  if((a.type==='comparison'||a.type==='table'||a.type==='sequence'||a.type==='checklist')&&['warning','example'].includes(b.type))return 'stacked';
  return null;
 }
 const fit=f=>!fits||fits(f)!==false;
 const make=(block,title,legacy,step,offset=0)=>({title,block,legacy,stepId:step?.id??null,original:block,offset,part:1,total:1,sourceId:block.id??null,layout:layouts[block.type]||'content'});
 function splitText(b){
  if(b.type!=='rich'||!b.content)return null;
  const segs=b.content[language]||b.content.it||[];
  const length=segs.reduce((n,s)=>n+(s.text??s.label??'').length,0);
  if(length<2)return null;
  let left=[],right=[],used=0,half=Math.ceil(length/2);
  for(const s of segs){
   const value=s.text??s.label??'',end=used+value.length;
   if(end<=half)left.push(s);
   else if(used>=half)right.push(s);
   else if(s.text!==undefined&&!s.href){
    let cut=half-used;const forward=value.slice(cut).search(/\s/u);
    if(forward>=0)cut+=forward+1;
    else {const back=value.slice(0,cut).search(/\s+\S*$/u);if(back>=0)cut=back+1}
    if(cut>0&&cut<value.length&&/\s/u.test(value[cut-1])){left.push({...s,text:value.slice(0,cut)});right.push({...s,text:value.slice(cut)})}
    else if(left.length)right.push(s);else left.push(s);
   }else if(left.length)right.push(s);else left.push(s);
   used=end;
  }
  if(!left.length||!right.length)return null;
  return [left,right].map(content=>({...b,content:{...b.content,[language]:content}}));
 }
 function paginate(b,title,legacy,step,heading){
  const key=keyFor(b,legacy),size=limits[b.type],arr=key&&Array.isArray(b[key])?b[key]:null;
  const parts=[];
  function append(block,offset,depth=0){
   const f={...make(block,title,legacy,step,offset),original:b,...(heading?{headingSourceId:heading.id??null}:{})};
   if(fit(f)){parts.push(f);return}
   if(fits&&['timeline','sequence'].includes(b.type)){const alternate={...f,variant:'vertical'};if(fit(alternate)){parts.push(alternate);return}}
   if(depth<12&&key&&block[key]?.length>1&&b.type!=='gallery'){
    const mid=Math.ceil(block[key].length/2);
    append({...block,[key]:block[key].slice(0,mid)},offset,depth+1);
    append({...block,[key]:block[key].slice(mid)},offset+mid,depth+1);return;
   }
   const text=depth<12&&parts.length<63&&splitText(block);
   if(text){append(text[0],offset,depth+1);append(text[1],offset+1,depth+1);return}
   f.dense=true;diagnostics.push({code:'dense-content',stepId:f.stepId,sourceId:f.sourceId,type:b.type});parts.push(f);
  }
  if(arr?.length&&size){
   // With actual measurement, try the complete list/table first. Galleries and flashcards
   // stay bounded; every fallback divides only at original item boundaries.
   // Gallery previews travel through a bounded private payload; only group small images.
   if(fits&&b.type==='gallery'){let i=0;while(i<arr.length){let end=i+1,bytes=arr[i].src?.length||0;while(end<arr.length&&end-i<3&&bytes+(arr[end].src?.length||0)<300000){bytes+=arr[end].src?.length||0;end++}const group=arr.slice(i,end);const trial=make({...b,items:group},title,legacy,step,i);if(group.length>1&&fit(trial)){append(trial.block,i);i=end}else{append({...b,items:[arr[i]]},i);i++}}}
   else {const cap=fits&&b.type!=='gallery'&&b.type!=='flashcards'&&b.type!=='completion'?arr.length:size;for(let i=0;i<arr.length;i+=cap)append({...b,[key]:arr.slice(i,i+cap)},i);}
  }
  else append(b,0);
  return parts.map((f,i)=>({...f,part:i+1,total:parts.length}));
 }
 function question(ref,title,step){
  const q=questionBy(ref);
  if(!q){diagnostics.push({code:'missing-question',stepId:step?.id??null,ref});return}
  const f={q,title,stepId:step?.id??null,sourceId:ref,layout:'question'};
  if(!fit(f)){f.dense=true;diagnostics.push({code:'dense-question',stepId:f.stepId,ref})}
  frames.push(f);
 }
 function process(blocks,step,legacy=false){
  if(!visible(step))return;
  // A named Reader step is itself a semantic group. Internal headings and hidden
  // blocks are hard barriers. Legacy flat lessons are never merged by proximity.
  let title=step.title,groupOpen=!legacy,heading=null,buffer=null;
  function flush(){if(buffer){frames.push(buffer);buffer=null}}
  function orphan(){if(heading){if(visible(heading))frames.push(...paginate(heading,step.title,legacy,step));heading=null}}
  for(const [sourceIndex,b] of blocks.entries()){
   if(b.type==='heading'){flush();orphan();groupOpen=!legacy&&visible(b);title=visible(b)?titleFor(b):step.title;heading=b;continue}
   if(!visible(b)){flush();continue}
   if(b.type==='question'){flush();orphan();question(b.ref,title,step);continue}
   const sub=paginate(b,title,legacy,step,visible(heading)?heading:null).map(f=>({...f,sourceIndex}));
   if(heading)heading=null;
   const eligible=groupOpen&&sub.length===1&&!sub[0].dense&&!exercise.has(b.type);
   if(eligible&&buffer&&fits){
    const parts=buffer.blocks||[buffer],layout=composeLayout(parts,sub[0]);
    if(layout){
     const members=[...parts,sub[0]];
     const candidate={...parts[0],layout,blocks:members,sourceIds:members.map(x=>x.sourceId),sourceIndexes:members.map(x=>x.sourceIndex)};
     if(fit(candidate)){buffer=candidate;continue}
    }
   }
   flush();
   if(eligible&&fits&&!shortSource(b))buffer=sub[0];else frames.push(...sub);
  }
  flush();orphan();
 }
 if(pilot){
  for(const step of pilot.steps||[]){
   if(!visible(step))continue;
   if(Array.isArray(step.blocks))process(step.blocks,step);
   else for(const ref of step.questions||[step.question]){
    if(ref&&!(step.classroomHiddenQuestions||[]).includes(ref))question(ref,step.title,step);
   }
  }
 }else process(lesson.blocks||[],{title:lesson.title},true);
 if(cover&&frames.length){const opening={layout:'cover',title:lesson.title,stepId:null};if(!fit(opening)){opening.dense=true;diagnostics.push({code:'dense-cover'})}frames.unshift(opening)}
 Object.defineProperty(frames,'diagnostics',{value:diagnostics,enumerable:false});
 return frames;
}
// Preview markup is inert. Permit only structural text/graphics and local data images.
// Both publisher and receiver sanitize, and the receiving iframe is sandboxed without scripts.
const HTML=new Set('article header footer section div span p h1 h2 h3 h4 h5 h6 strong b em i u s small sup sub ol ul li dl dt dd table colgroup col thead tbody tr th td figure figcaption img output br hr blockquote details summary'.split(' '));
const SVG=new Set('svg g path rect circle ellipse line polyline polygon text tspan defs marker lineargradient radialgradient stop clippath title desc'.split(' '));
const ATTR=new Set('class role title lang dir colspan rowspan start scope alt width height viewbox preserveaspectratio d x y x1 y1 x2 y2 cx cy r rx ry points transform fill stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray opacity text-anchor dominant-baseline font-size font-weight marker-end marker-start markerwidth markerheight markerunits refx refy orient offset stop-color stop-opacity clip-path id open'.split(' '));
const STYLE=new Set('left top grid-column grid-row grid-template-columns grid-template-rows inline-size block-size width height max-width max-height min-width min-height font-size font-weight text-align transform transform-origin color background-color fill stroke stroke-width --live-fit --live-offset-x --diagram-paint'.split(' '));
export function sanitizeSlide(markup,doc=globalThis.document){
 const t=doc.createElement('template');t.innerHTML=String(markup??'');
 for(const el of [...t.content.querySelectorAll('*')]){
  const tag=el.localName.toLowerCase(),svg=el.namespaceURI==='http://www.w3.org/2000/svg';
  if(el.hasAttribute('hidden')){el.remove();continue}
  if(!svg&&tag==='a'){const span=doc.createElement('span');span.append(...el.childNodes);el.replaceWith(span);continue}
  if(!(svg?SVG:HTML).has(tag)){el.remove();continue}
  for(const a of [...el.attributes]){
   const k=a.name.toLowerCase(),v=a.value;
   if(k==='src'&&tag==='img'&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v)&&v.length<=350000)continue;
   if(k==='style'){
    const safe=[];for(const prop of Array.from(el.style)){const val=el.style.getPropertyValue(prop);if(STYLE.has(prop)&&!/[;{}<>@\\\\]/.test(val)&&(!/url\s*\(/i.test(val)||/^url\(#[\w-]+\)$/.test(val)))safe.push(prop+':'+val)}
    if(safe.length)el.setAttribute('style',safe.join(';'));else el.removeAttribute(a.name);continue;
   }
   if((ATTR.has(k)||/^aria-[a-z-]+$/.test(k)||/^data-[a-z-]+$/.test(k))&&!/[<>]/.test(v)&&(!/url\s*\(/i.test(v)||/^url\(#[\w-]+\)$/.test(v)))continue;
   el.removeAttribute(a.name);
  }
  if(tag==='img'&&!el.hasAttribute('src'))el.remove();
 }
 return t.innerHTML;
}
export function previewKey(s){return s&&s.phone==='approved'?s.index+'/'+Boolean(s.revealed):null}
export function previewDocument(markup,base,doc=globalThis.document){
 const root=new URL('.',base),origin=root.origin;
 const style=['tokens.css','app.css','diagram.css','live-cloud.css','presentation-themes.css'].map(n=>'<link rel="stylesheet" href="'+new URL('styles/'+n+'?v=hygiene2',root).href+'">').join('');
 const csp="default-src 'none'; script-src 'none'; style-src "+origin+" 'unsafe-inline'; img-src data:; font-src "+origin+"; object-src 'none'; base-uri 'none'; form-action 'none'";
 return '<!doctype html><html class="live-preview-document"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'">'+style+'</head><body class="live-preview-body">'+sanitizeSlide(markup,doc)+'</body></html>';
}
export function makePreviewFrame(host,markup,base=location.href){
 host.replaceChildren();if(!markup)return ()=>{};
 const doc=host.ownerDocument,frame=doc.createElement('iframe');frame.className='live-mini-frame';frame.title='Slide preview';frame.setAttribute('sandbox','');frame.setAttribute('tabindex','-1');frame.setAttribute('aria-hidden','true');frame.srcdoc=previewDocument(markup,base,doc);host.append(frame);
 const resize=()=>{const p=canvasPlacement(host.clientWidth,host.clientHeight);frame.style.left=p.x+'px';frame.style.top=p.y+'px';frame.style.transform='scale('+p.scale+')'};
 const Observer=doc.defaultView?.ResizeObserver||ResizeObserver;const obs=new Observer(resize);obs.observe(host);resize();return ()=>obs.disconnect();
}

// Only the receiving phone uses the opaque server preview version. The teacher's
// publish key remains based on slide index/reveal and local theme, preventing loops.
export function phonePreviewKey(s){const k=previewKey(s);return k&&Object.hasOwn(s,'previewVersion')?s.previewVersion==null?null:k+'/'+String(s.previewVersion):k}

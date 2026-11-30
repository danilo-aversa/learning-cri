// Projection-specific planning, never mutate authored data.
export const LIVE_WIDTH=1280,LIVE_HEIGHT=720;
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
  if(body&&inner){
   inner.style.removeProperty('--live-fit');inner.style.removeProperty('--live-offset-x');inner.style.removeProperty('width');
   const w=Math.max(inner.clientWidth,inner.scrollWidth);
   if(w>inner.clientWidth)inner.style.width=w+'px';
   const fit=contentPlacement(body.clientWidth,body.clientHeight,Math.max(inner.clientWidth,inner.scrollWidth),Math.max(inner.clientHeight,inner.scrollHeight));
   inner.style.setProperty('--live-fit',String(fit.scale||1));inner.style.setProperty('--live-offset-x',fit.x+'px');
   if(fit.scale<.65)el.dataset.dense='true';else delete el.dataset.dense;
  }
 }finally{measure.remove()}
 return el;
}
const chunks=(a,n)=>Array.from({length:Math.ceil(a.length/n)},(_,i)=>({items:a.slice(i*n,(i+1)*n),offset:i*n,part:i+1,total:Math.ceil(a.length/n)}));
export function planLiveFrames(lesson,pilot,questionBy){
 const frames=[];
 const add=(block,title,legacy=false)=>{
  if(block.type==='question'){const q=questionBy(block.ref);if(q)frames.push({q,title});return}
  const sizes={sequence:3,timeline:3,list:6,table:5,gallery:1,'bar-chart':block.mode&&block.mode!=='bar'?0:7,flowchart:3,flashcards:4,checklist:6,completion:4};
  const key=block.type==='table'?'rows':block.type==='flowchart'?'nodes':block.type==='matching'?'pairs':block.type==='sequence'&&legacy?'refs':'items';
  if(sizes[block.type]&&Array.isArray(block[key])&&block[key].length){
   for(const p of chunks(block[key],sizes[block.type]))frames.push({title,block:{...block,[key]:p.items},legacy,original:block,offset:p.offset,part:p.part,total:p.total});
  }else frames.push({title,block,legacy,offset:0,part:1,total:1});
 };
 if(pilot){for(const step of pilot.steps){
  if(Array.isArray(step.blocks)&&step.blocks.length)for(const b of step.blocks)add(b,step.title);
  else for(const ref of step.questions||[step.question]){const q=questionBy(ref);if(q)frames.push({q,title:step.title})}
 }}else for(const b of lesson.blocks||[])add(b,lesson.title,true);
 return frames;
}
// Preview markup is inert. Permit only structural text/graphics and local data images.
// Both publisher and receiver sanitize, and the receiving iframe is sandboxed without scripts.
const HTML=new Set('article header footer section div span p h1 h2 h3 h4 h5 h6 strong b em i u s small ol ul li dl dt dd table thead tbody tr th td figure figcaption img output br hr blockquote details summary'.split(' '));
const SVG=new Set('svg g path rect circle ellipse line polyline polygon text tspan defs marker lineargradient radialgradient stop clippath title desc'.split(' '));
const ATTR=new Set('class role title lang dir colspan rowspan scope alt width height viewbox preserveaspectratio d x y x1 y1 x2 y2 cx cy r rx ry points transform fill stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray opacity text-anchor dominant-baseline font-size font-weight marker-end marker-start markerwidth markerheight markerunits refx refy orient offset stop-color stop-opacity clip-path id open'.split(' '));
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
 const style=['tokens.css','app.css','diagram.css','live-cloud.css'].map(n=>'<link rel="stylesheet" href="'+new URL('styles/'+n+'?v=0.5.75',root).href+'">').join('');
 const csp="default-src 'none'; script-src 'none'; style-src "+origin+" 'unsafe-inline'; img-src data:; font-src "+origin+"; object-src 'none'; base-uri 'none'; form-action 'none'";
 return '<!doctype html><html class="live-preview-document"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'">'+style+'</head><body class="live-preview-body">'+sanitizeSlide(markup,doc)+'</body></html>';
}
export function makePreviewFrame(host,markup,base=location.href){
 host.replaceChildren();if(!markup)return ()=>{};
 const doc=host.ownerDocument,frame=doc.createElement('iframe');frame.className='live-mini-frame';frame.title='Slide preview';frame.setAttribute('sandbox','');frame.setAttribute('tabindex','-1');frame.setAttribute('aria-hidden','true');frame.srcdoc=previewDocument(markup,base,doc);host.append(frame);
 const resize=()=>{const p=canvasPlacement(host.clientWidth,host.clientHeight);frame.style.left=p.x+'px';frame.style.top=p.y+'px';frame.style.transform='scale('+p.scale+')'};
 const Observer=doc.defaultView?.ResizeObserver||ResizeObserver;const obs=new Observer(resize);obs.observe(host);resize();return ()=>obs.disconnect();
}

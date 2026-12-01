// Browser acceptance of every registered element, both localized variants and reveal states.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const root=resolve('.'),mime={'.js':'text/javascript','.css':'text/css'};
const server=createServer(async(req,res)=>{try{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 if(path==='/fixture'){res.setHeader('content-type','text/html');res.end('<!doctype html><html lang="it"><head><meta charset="utf-8"><link rel="stylesheet" href="/styles/tokens.css"><link rel="stylesheet" href="/styles/app.css"><link rel="stylesheet" href="/styles/diagram.css"><link rel="stylesheet" href="/styles/live-cloud.css"><link rel="stylesheet" href="/styles/presentation-themes.css"></head><body><main id="root"></main></body></html>');return}
 const target=resolve(root,'.'+path);if(!target.startsWith(root+sep))throw Error('path');res.setHeader('content-type',mime[extname(target)]||'application/octet-stream');res.end(await readFile(target));
 }catch{res.statusCode=404;res.end('Not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(base+'/fixture');
 const result=await page.evaluate(async()=>{
  const {planLiveFrames,measureSlide,makePreviewFrame,MIN_CONTENT_SCALE,PRESENTATION_ENGINE,sanitizeSlide,presentationFrameFits}=await import('/src/live-cloud-slides.js');
  const {renderPresentationSlide,PROJECTION_ELEMENT_TYPES}=await import('/src/presentation-renderer.js');
  const {componentTypes}=await import('/src/component-registry.js');
  const {PRESENTATION_THEMES}=await import('/src/presentation-themes.js');
  const {visualSamples,gallerySampleId}=await import('/src/reader-visual-demo.js');
  const {diagramSample}=await import('/src/diagram-model.js');
  const {createIcons}=await import('/src/icons.js');
  const h=(tag,attrs={},...children)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))if(v!=null&&v!==false)e.setAttribute(k,String(v));for(const c of children.flat(Infinity))if(c!=null&&c!==false)e.append(c instanceof Node?c:document.createTextNode(String(c)));return e};
  const bi=x=>({it:x,en:x}),rich=(type,s)=>({type,content:{it:[{text:s,bold:true}],en:[{text:s,bold:true}]}});
  const byType=new Map(visualSamples().map(b=>[b.type,b]));
  const samples=[...visualSamples(),rich('rich','Definizione di prova'),rich('heading','Titolo di prova'),diagramSample(),{type:'flowchart',title:bi('Decisione'),start:'a',nodes:[{id:'a',title:bi('Inizio'),text:bi('Valuta'),next:[{to:'b',label:bi('Continua')}]},{id:'b',title:bi('Fine'),text:bi('Completa'),next:[]}]},{type:'classification',title:bi('Classifica'),groups:[{id:'a',title:bi('A'),items:[{id:'one',text:bi('Uno')}]},{id:'b',title:bi('B'),items:[{id:'two',text:bi('Due')}]}],feedback:bi('FEEDBACK ONLY')},{type:'concept',ref:'x'},{type:'text',text:bi('Testo storico')}];
  // Regression: the actual failing timeline structure (unequal date/title lengths).
  const history={type:'timeline',title:bi('Le prime tappe'),items:[
   {date:bi('Antichità / Antiquity'),title:bi('Etruschi'),text:bi('Sacerdoti interpretano segnali naturali, volo degli uccelli e comportamento animale.')},
   {date:bi('Medioevo / Middle Ages'),title:bi('Spiegazione religiosa'),text:bi('Terremoti considerati manifestazioni divine, scongiurate con preghiere.')},
   {date:bi('Illuminismo / Enlightenment'),title:bi('Studio scientifico'),text:bi('Studiare i fenomeni per prevenire e limitare gli effetti.')},
   {date:bi('1908 / 1915'),title:bi('Sicilia e Marsica'),text:bi("Dal XIX secolo emerge l’idea di strutture di tutela. Regi decreti emanati a posteriori.")}]};
  const realLesson=bi('La storia della Protezione Civile'),realTitle=bi('Dalla reazione alla prevenzione');
  const realQuestion={q:{prompt:bi("Quale cambiamento introduce l’Illuminismo?"),options:['Creazione del SNPC','Abolizione dei soccorsi','Studio scientifico dei fenomeni'].map(bi),correct:2},title:bi('Verifica: Dalla reazione alla prevenzione'),layout:'question'};
  const realProse={layout:'text',title:bi('1966–1982: nasce il coordinamento'),block:{type:'rich',content:{it:[{text:"Il caso Vermicino (Alfredino Rampi caduto in un pozzo) mostra anch’esso la necessità di coordinamento. La slide 9 riporta 1980: data da verificare, non usata nelle domande."}]}}};
  const stressText='La procedura richiede attenzione alla sequenza delle operazioni e alle condizioni di sicurezza. ';
  const stress=[
   ['reference-long',{type:'reference',title:bi('Riferimento normativo'),text:bi(stressText.repeat(18)),source:'src'}],
   ['warning-long',{type:'warning',text:bi(stressText.repeat(18))}],
   ['rich-long',rich('rich',stressText.repeat(25))],
   ['table-20',{type:'table',columns:['Codice','Procedura','Condizioni','Esito'].map(bi),rows:Array.from({length:20},(_,i)=>['R'+(i+1),stressText, 'Verifica preliminare '+(i+1),'Conforme'].map(bi))}],
   ['timeline-20',{type:'timeline',title:bi('Cronologia'),items:Array.from({length:20},(_,i)=>({date:bi(String(1900+i)),title:bi('Evento '+(i+1)),text:bi(stressText)}))}],
   ...['bar','line','pie'].map(mode=>['chart-'+mode+'-16',{type:'bar-chart',mode,title:bi('Distribuzione dei valori'),unit:bi('unità'),items:Array.from({length:16},(_,i)=>({label:bi('Categoria '+(i+1)+' — descrizione estesa'),value:1000000-i*37000}))}]),
   ['site-plan-24',{type:'site-plan',title:bi('Mappa dei settori'),caption:bi('Planimetria di riferimento'),cols:6,rows:4,zones:Array.from({length:24},(_,i)=>({id:'z'+i,col:i%6+1,row:Math.floor(i/6)+1,w:1,h:1,title:bi('Settore '+(i+1)),text:bi('Controllo e accesso dedicato.')}))}],
   ['hierarchy-wide',{type:'hierarchy',title:bi('Organigramma'),root:{id:'r',title:bi('Direzione'),text:bi(stressText),children:Array.from({length:12},(_,i)=>({id:'c'+i,title:bi('Responsabile '+(i+1)),text:bi(stressText),children:[]}))}}],
   ['completion-hidden',{type:'completion',title:bi('Completa le frasi'),feedback:bi('Esito della verifica'),items:Array.from({length:4},(_,i)=>({id:'g'+i,before:bi('Prima dell’intervento si verifica'),after:bi('e si procede alla valutazione.'),options:Array.from({length:6},(_,j)=>bi('Alternativa '+(j+1)+' — '+stressText.slice(0,55))),correct:0}))}],
   ['hotspot-near',{...byType.get('image'),...visualSamples().find(b=>b.type==='image'&&b.hotspots),hotspots:[{id:'a',x:.5,y:.5,title:bi('Primo'),text:bi('Punto A')},{id:'b',x:.505,y:.505,title:bi('Secondo'),text:bi('Punto B')}]}]
  ];
  const stressStats=[],stressPlans=new Map();
  const required=[...componentTypes,'flowchart','classification','text','concept'];
  const missing=required.filter(type=>!samples.some(b=>b.type===type)||!PROJECTION_ELEMENT_TYPES.includes(type));
  const stats=[],failures=[],htmls={},root=document.getElementById('root'),planSignatures=new Map(),graphicAudit=[];
  await document.fonts.ready;
  // Actual text rectangles (not parent-box approximations), color contrast and body
  // boundaries in both answer states. SVG topology is checked independently.
  function audit(el,key){
   const mount=h('div',{class:'live-slide-measure'},el);document.body.append(mount);
   try{
    const b=el.getBoundingClientRect(),body=el.querySelector('.live-slide-body').getBoundingClientRect(),head=el.querySelector('.live-slide-heading'),footer=el.querySelector('.live-slide-footer'),errors=[],rects=[];
    const rgb=s=>{const m=s.match(/[\d.]+/g);return m?m.map(Number):[]};
    const luminance=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
    const bg=(e,r)=>{for(let p=e;p;p=p.parentElement){const cs=getComputedStyle(p),c=rgb(cs.backgroundColor);if(c.length===3||c.length===4&&c[3]>=.99)return c;if(p===el){if(el.dataset.tone==='cover'){if(e.closest('.live-slide-footer')&&e===footer.lastElementChild&&el.dataset.presentationTheme!=='essential')return [169,29,53];return el.dataset.presentationTheme==='night'?[23,28,37]:[255,255,255]}break}}return [255,255,255]};
    const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;
    while(n=walk.nextNode()){
     if(!n.nodeValue.trim())continue;const e=n.parentElement;if(!e||e.closest('svg'))continue;
     const css=getComputedStyle(e),range=document.createRange();range.selectNodeContents(n);
     const rr=[...range.getClientRects()].filter(r=>r.width>1&&r.height>1);
     if(!rr.length)continue;
     const where=e.closest('.live-slide-body')?body:b;
     for(const r of rr){
      if(r.left<where.left-2||r.right>where.right+2||r.top<where.top-3||r.bottom>where.bottom+3)errors.push('text outside '+e.tagName+'.'+e.className+': '+n.nodeValue.slice(0,45)+' '+JSON.stringify([Math.round(r.left-where.left),Math.round(r.top-where.top),Math.round(where.right-r.right),Math.round(where.bottom-r.bottom)]));
      rects.push({r,e,txt:n.nodeValue.slice(0,45)});
     }
     const f=rgb(css.color),back=bg(e,rr[0]);if(f.length>=3&&back.length>=3){
      const a=luminance(f),z=luminance(back),ratio=(Math.max(a,z)+.05)/(Math.min(a,z)+.05),size=parseFloat(css.fontSize)*Number(el.dataset.fit||1),weight=parseInt(css.fontWeight),floor=size>=24||size>=18.67&&weight>=700?3:4.5;
      if(ratio+.02<floor)errors.push('contrast '+ratio.toFixed(2)+' '+e.tagName+'.'+e.className+': '+n.nodeValue.slice(0,45));
     }
    }
    for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){const a=rects[i],z=rects[j];if(a.e===z.e||a.e.contains(z.e)||z.e.contains(a.e))continue;const w=Math.min(a.r.right,z.r.right)-Math.max(a.r.left,z.r.left),hh=Math.min(a.r.bottom,z.r.bottom)-Math.max(a.r.top,z.r.top);if(w>4&&hh>Math.min(a.r.height,z.r.height)*.35)errors.push('text collision '+a.txt+' / '+z.txt)}
    if(head){const title=head.querySelector('h2').getBoundingClientRect(),kicker=head.querySelector('.live-slide-kicker').getBoundingClientRect();if(title.top-kicker.bottom<12||body.top-head.getBoundingClientRect().bottom<24)errors.push('header spacing')}
    if(body.bottom>footer.getBoundingClientRect().top-18)errors.push('body/footer spacing');
    const track=el.querySelector('.live-e-timeline-track[data-axis=horizontal]');if(track){const dots=[...track.querySelectorAll('.live-e-timeline-dot')].map(e=>e.getBoundingClientRect());if(dots.some(r=>Math.abs(r.top-dots[0].top)>1))errors.push('timeline node alignment')}
    if(errors.length)graphicAudit.push({key,errors:[...new Set(errors)].slice(0,12)});
    return rects.length;
   }finally{mount.remove()}
  }
  let auditedTextRects=0;
  for(const language of ['it','en'])for(const {id:theme} of PRESENTATION_THEMES){
   const loc=x=>typeof x==='string'?x:x?.[language]||'',ctx={h,loc,t:x=>x.replace('block_',''),language,richSegment:s=>s.bold?h('strong',{},s.text):s.text,sourceLabel:id=>'Fonte '+id,concept:()=>({title:bi('Concept'),text:bi('Concept text')}),engine:PRESENTATION_ENGINE,theme,icon:name=>h('i',{class:'icon','data-lucide':name,'aria-hidden':'true'})};
   const make=(f,show)=>{const el=renderPresentationSlide([f],0,show,bi('Lezione demo'),ctx);createIcons(el);measureSlide(el);return el};
   for(const [sampleIndex,b] of samples.entries()){
    const sample=gallerySampleId(b);
    try{
     const frames=planLiveFrames({title:bi('Lezione demo')},{steps:[{id:'s',title:bi('Argomento dimostrativo'),blocks:[b]}]},()=>null,{language,fits:f=>(()=>{const e=make(f,true);return Number(e.dataset.fit)>=MIN_CONTENT_SCALE&&!e.dataset.layoutInvalid})()});
     if(!frames.length)throw Error('empty plan');
     const signature=JSON.stringify(frames),key=language+'/'+sampleIndex+'/'+sample;
     if(theme==='editorial')planSignatures.set(key,signature);else if(planSignatures.get(key)!==signature)throw Error('theme changed semantic plan');
     for(const f of frames){
      const el=make(f,false),revealed=make(f,true),sanitized=sanitizeSlide(el.outerHTML);
      if(el.dataset.layoutInvalid)throw Error('invalid layout '+el.dataset.layoutInvalid);
      if(!sanitized.includes('data-projection-element="'+b.type+'"'))throw Error('missing projection element');
      if(!sanitized.includes('data-presentation-theme="'+theme+'"'))throw Error('theme not retained in preview');
      if(el.querySelector('.reader-visual,.active-block,button,input,select,textarea'))throw Error('Reader widget/control leaked');
      if(!el.textContent.trim())throw Error('empty content');
      if(b.type==='diagram'&&!el.querySelector('svg.diagram-print-svg'))throw Error('no authored diagram SVG');
      if(b.type==='flowchart'&&!el.querySelector('svg.live-e-flow-svg'))throw Error('no flow SVG');
      if(b.type==='classification'&&el.querySelector('.live-e-class-groups'))throw Error('classification answer leaked');
      if(b.type==='flashcards'&&el.querySelector('.live-v2-flashcard p'))throw Error('flashcard answer leaked');
      if(b.type==='completion'&&el.querySelector('[data-solved=true]'))throw Error('completion answer leaked');
      if(b.type==='matching'&&el.querySelector('[data-revealed=true]'))throw Error('matching answer leaked');
      auditedTextRects+=audit(el,language+'/'+theme+'/'+sample+'/hidden');auditedTextRects+=audit(revealed,language+'/'+theme+'/'+sample+'/revealed');
      const fit=Math.min(Number(el.dataset.fit),Number(revealed.dataset.fit));
      if(!Number.isFinite(fit)||fit<MIN_CONTENT_SCALE)throw Error('readability fit '+fit);
      stats.push({language,theme,sample,fit,diagnostic:!!f.dense});
      const sampleKey=theme+'-'+sample;
      if(language==='it'&&!htmls[sampleKey])htmls[sampleKey]=sanitized;
     }
    }catch(e){failures.push({language,theme,sample,error:String(e)})}
   }
   for(const [name,b] of stress){
    const key=language+'/'+name,original=JSON.stringify(b),frames=planLiveFrames({title:bi('Lezione demo')},{steps:[{id:'stress',title:bi('Approfondimento: procedure, responsabilità e coordinamento delle attività sul territorio'),blocks:[b]}]},()=>null,{language,fits:f=>presentationFrameFits(f,(f,show)=>renderPresentationSlide([f],0,show,bi('Lezione demo'),ctx),createIcons)});
    if(JSON.stringify(b)!==original)throw Error('source mutated '+key);
    if(theme==='editorial')stressPlans.set(key,JSON.stringify(frames));else if(stressPlans.get(key)!==JSON.stringify(frames))throw Error('stress plan differs by theme '+key);
    for(const [i,f] of frames.entries()){
     if(f.dense)throw Error('dense stress '+key+'/'+i);
     for(const show of [false,true]){const e=make(f,show);if(Number(e.dataset.fit)<MIN_CONTENT_SCALE||e.dataset.layoutInvalid)throw Error('bad stress fit '+key+'/'+theme+'/'+i+'/'+show+' '+e.dataset.fit+' '+e.dataset.layoutInvalid);auditedTextRects+=audit(e,'stress/'+key+'/'+theme+'/'+i+'/'+show);}
     if(language==='it'&&(i===0||i===frames.length-1))htmls[theme+'-stress-'+name+(i===0?'':'-last')]=sanitizeSlide(make(f,false).outerHTML);
    }
    const itemKey=b.type==='site-plan'?'zones':b.type==='table'?'rows':'items',payload=frames.flatMap(f=>f.block?.[itemKey]||[]);
    if(['bar-chart','table','timeline','site-plan'].includes(b.type)&&JSON.stringify(payload)!==JSON.stringify(b[itemKey]))throw Error('stress content lost '+key);
    if(['reference','warning'].includes(b.type)&&frames.map(f=>f.block.text[language]).join('')!==b.text[language])throw Error('stress prose lost '+key);
    if(b.type==='hierarchy'){const nodes=frames.flatMap(f=>f.records||[]).filter(r=>r.node).map(r=>r.node.id),edges=frames.flatMap(f=>f.records||[]).filter(r=>r.edge);if(nodes.length!==13||edges.length!==12||new Set(nodes).size!==13)throw Error('graph detail topology lost '+key)}
    if(b.type==='image'&&JSON.stringify(frames.flatMap(f=>f.block.hotspots))!==JSON.stringify(b.hotspots))throw Error('hotspot geometry lost '+key);
    if(b.type==='rich'&&frames.map(f=>f.block.content[language].map(s=>s.text||s.label).join('')).join('')!==b.content[language].map(s=>s.text||s.label).join(''))throw Error('stress rich lost '+key);
    stressStats.push({name,language,theme,pages:frames.length,diagnostics:frames.diagnostics.map(d=>d.code)});
   }
   if(language==='it'){
    const realMake=(f,show=false)=>{const el=renderPresentationSlide([f],0,show,realLesson,ctx);createIcons(el);measureSlide(el);return el};
    const historyFrames=planLiveFrames({title:realLesson},{steps:[{id:'history',title:realTitle,blocks:[history]}]},()=>null,{language,fits:f=>Number(realMake(f,true).dataset.fit)>=MIN_CONTENT_SCALE});
    if(historyFrames.length!==1)throw Error('regression timeline should fit as four milestones');
    for(const [id,f] of [['history-regression',historyFrames[0]],['quiz-regression',realQuestion],['prose-regression',realProse]]){
     const el=realMake(f);if(Number(el.dataset.fit)<MIN_CONTENT_SCALE)throw Error(id+' fit '+el.dataset.fit);
     auditedTextRects+=audit(el,theme+'/'+id);htmls[theme+'-'+id]=sanitizeSlide(el.outerHTML);
    }
    htmls[theme+'-history-vertical-regression']=sanitizeSlide(realMake({...historyFrames[0],variant:'vertical',block:{...history,items:history.items.slice(0,2)}}).outerHTML);
   }
   const q={q:{prompt:bi('Domanda?'),options:[bi('A'),bi('B')],correct:1},title:bi('Verifica'),layout:'question'};
   if(make(q,false).querySelector('[data-correct=true]')||!make(q,true).querySelector('[data-correct=true]'))failures.push({language,sample:'question',error:'reveal'});
   auditedTextRects+=audit(make(q,false),theme+'/question/hidden');auditedTextRects+=audit(make(q,true),theme+'/question/revealed');
   if(language==='it'){htmls[theme+'-question']=sanitizeSlide(make(q,false).outerHTML);htmls[theme+'-cover']=sanitizeSlide(make({layout:'cover',title:bi('Lezione demo')},false).outerHTML)}
  }
  window.__projectionHtmls=htmls;
  window.__mountEditorial=id=>{root.replaceChildren();const host=h('div',{class:'live-preview'});host.style.width='1280px';root.append(host);makePreviewFrame(host,htmls[id],location.href)};
  return {required,missing,stats,failures,graphicAudit,auditedTextRects,stressStats,samples:Object.keys(htmls)};
 });
 assert.deepEqual(result.missing,[]);assert.deepEqual(result.failures,[]);console.log('CLASSROOM STRESS',JSON.stringify({cases:result.stressStats.length,frames:result.stressStats.reduce((n,x)=>n+x.pages,0),details:result.stressStats.filter(x=>x.language==='it'&&x.theme==='editorial')}));console.log('CLASSROOM TEXT AUDIT',JSON.stringify({rects:result.auditedTextRects,failures:result.graphicAudit}));assert.deepEqual(result.graphicAudit,[]);assert.deepEqual(errors,[]);
 await mkdir('qa/classroom-editorial',{recursive:true});
 for(const id of result.samples){
  await page.evaluate(id=>window.__mountEditorial(id),id);
  const iframe=page.frameLocator('iframe.live-mini-frame');await iframe.locator('.live-editorial[data-engine="2.2"][data-presentation-theme="'+id.split('-')[0]+'"]').waitFor();
  const paint=await iframe.locator('.live-editorial').evaluate(el=>({bg:getComputedStyle(el).backgroundColor,color:getComputedStyle(el).color,accent:getComputedStyle(el).getPropertyValue('--e-red').trim()}));
  if(id.endsWith('-rich')){if(id.startsWith('night-'))assert.equal(paint.color,'rgb(245, 247, 250)');else assert.equal(paint.bg,'rgb(255, 255, 255)');}
  await iframe.locator('.live-editorial').evaluate(async e=>{await e.ownerDocument.fonts.ready;await Promise.all([...e.querySelectorAll('img')].map(img=>img.decode().catch(()=>{})))});
  if(id.endsWith('-regression')){
   const actual=await iframe.locator('.live-editorial').evaluate(el=>{
    const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
    const heading=el.querySelector('.live-slide-heading'),kicker=el.querySelector('.live-slide-kicker'),title=heading.querySelector('h2'),body=el.querySelector('.live-slide-body'),inner=el.querySelector('.live-slide-inner');
    const data={bg:getComputedStyle(el).backgroundColor,headerGap:rect(title).y-rect(kicker).bottom,bodyGap:rect(body).y-rect(heading).bottom,body:rect(body),inner:rect(inner),fit:Number(el.dataset.fit)};
    const track=el.querySelector('.live-e-timeline-track');
    if(track){data.axis=track.dataset.axis;data.events=[...track.children].map(li=>{const dot=rect(li.querySelector('.live-e-timeline-dot')),date=li.querySelector('.live-e-date'),entry=rect(li.querySelector('.live-e-timeline-entry')),p=getComputedStyle(li,'::before'),r=rect(li);return {dot,date:rect(date),entry,overflow:date.scrollWidth-date.clientWidth,wrap:getComputedStyle(date).overflowWrap,lineY:r.y+parseFloat(p.top)+parseFloat(p.height)/2,lineH:parseFloat(p.height),lineContent:p.content}})}
    const prose=el.querySelector('.live-v2-rich');if(prose)data.prose=rect(prose);
    return data;
   });
   assert.ok(actual.headerGap>=14,id+' eyebrow gap');assert.ok(actual.bodyGap>=25,id+' body gap');assert.ok(actual.fit>=.94,id+' fit');assert.ok(actual.inner.bottom<=actual.body.bottom+2,id+' body overflow');
   assert.equal(actual.bg,id.startsWith('night-')?'rgb(23, 28, 37)':'rgb(255, 255, 255)',id+' consistent theme');
   if(id.endsWith('-history-regression')){
    assert.equal(actual.axis,'horizontal');assert.equal(actual.events.length,4);
    const y=actual.events[0].dot.y,entry=actual.events[0].entry.y,date=actual.events[0].date.y;
    for(const event of actual.events){assert.ok(Math.abs(event.dot.y-y)<1,id+' shared node baseline');assert.ok(Math.abs(event.entry.y-entry)<1,id+' shared text baseline');assert.ok(Math.abs(event.date.y-date)<1,id+' shared date baseline');assert.ok(event.overflow<=1,id+' date overflow');assert.equal(event.wrap,'normal');assert.ok(event.dot.bottom<event.date.y,id+' axis above text');if(event.lineContent!=='none'){assert.ok(Math.abs(event.lineY-(event.dot.y+event.dot.height/2))<1,id+' line crosses node center');assert.ok(event.lineY<event.date.y,id+' line intersects text')}}
   }
   if(id.endsWith('-history-vertical-regression')){assert.equal(actual.axis,'vertical');assert.ok(Math.abs(actual.events[0].dot.x-actual.events[1].dot.x)<1)}
   if(id.endsWith('-prose-regression')){assert.ok(actual.prose.width<actual.body.width*.9,id+' controlled measure');assert.ok(actual.prose.y>actual.body.y+35,id+' short content breathing room')}
   console.log('CLASSROOM HYGIENE PASS',id,JSON.stringify({headerGap:actual.headerGap,bodyGap:actual.bodyGap,fit:actual.fit,axis:actual.axis}));
  }
  if(id.includes('-stress-')){
   const actual=await iframe.locator('.live-editorial').evaluate(el=>{
    const issues=[],body=el.querySelector('.live-slide-body').getBoundingClientRect();
    for(const svg of el.querySelectorAll('svg.live-e-chart-svg')){
     const vb=svg.viewBox.baseVal;
     for(const t of svg.querySelectorAll('text')){const b=t.getBBox();if(b.x<vb.x-1||b.y<vb.y-1||b.x+b.width>vb.x+vb.width+1||b.y+b.height>vb.y+vb.height+1)issues.push('svg text clipped: '+t.textContent)}
    }
    const inner=el.querySelector('.live-slide-inner').getBoundingClientRect();
    if(inner.bottom>body.bottom+2)issues.push('iframe body overflow');
    return issues;
   });assert.deepEqual(actual,[],id);
  }
  await page.screenshot({path:'qa/classroom-editorial/'+id+'.png'});
  // Small actual screenshot for visual review of regression cases in CI evidence.
  if(id.startsWith('editorial-')&&['editorial-history-regression','editorial-quiz-regression','editorial-prose-regression','editorial-stress-chart-line-16','editorial-stress-site-plan-24','editorial-stress-hierarchy-wide'].includes(id)){
   const host=page.locator('.live-preview');await host.evaluate(e=>{e.style.width='640px'});await page.waitForTimeout(100);
   const img=await host.screenshot({type:'jpeg',quality:55});console.log('CLASSROOM_VISUAL '+id+' '+img.toString('base64'));
  }
 }
 const dense=result.stats.filter(x=>x.diagnostic);
 console.log('CLASSROOM ELEMENTS PASS',JSON.stringify({registered:result.required.length-4,legacy:4,themes:3,variants:result.samples.length,rendered:result.stats.length,minFit:Math.min(...result.stats.map(s=>s.fit)),dense}));
 assert.deepEqual(errors,[]);
}finally{await browser?.close();await new Promise(r=>server.close(r))}

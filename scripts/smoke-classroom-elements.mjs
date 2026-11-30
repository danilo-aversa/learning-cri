// Browser acceptance of every registered element, both localized variants and reveal states.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const root=resolve('.'),mime={'.js':'text/javascript','.css':'text/css'};
const server=createServer(async(req,res)=>{try{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 if(path==='/fixture'){res.setHeader('content-type','text/html');res.end('<!doctype html><html lang="it"><head><meta charset="utf-8"><link rel="stylesheet" href="/styles/tokens.css"><link rel="stylesheet" href="/styles/app.css"><link rel="stylesheet" href="/styles/diagram.css"><link rel="stylesheet" href="/styles/live-cloud.css"></head><body><main id="root"></main></body></html>');return}
 const target=resolve(root,'.'+path);if(!target.startsWith(root+sep))throw Error('path');res.setHeader('content-type',mime[extname(target)]||'application/octet-stream');res.end(await readFile(target));
 }catch{res.statusCode=404;res.end('Not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(base+'/fixture');
 const result=await page.evaluate(async()=>{
  const {planLiveFrames,measureSlide,makePreviewFrame,MIN_CONTENT_SCALE,PRESENTATION_ENGINE,sanitizeSlide}=await import('/src/live-cloud-slides.js');
  const {renderPresentationSlide,PROJECTION_ELEMENT_TYPES}=await import('/src/presentation-renderer.js');
  const {componentTypes}=await import('/src/component-registry.js');
  const {visualSamples,gallerySampleId}=await import('/src/reader-visual-demo.js');
  const {diagramSample}=await import('/src/diagram-model.js');
  const {createIcons}=await import('/src/icons.js');
  const h=(tag,attrs={},...children)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))if(v!=null&&v!==false)e.setAttribute(k,String(v));for(const c of children.flat(Infinity))if(c!=null&&c!==false)e.append(c instanceof Node?c:document.createTextNode(String(c)));return e};
  const bi=x=>({it:x,en:x}),rich=(type,s)=>({type,content:{it:[{text:s,bold:true}],en:[{text:s,bold:true}]}});
  const byType=new Map(visualSamples().map(b=>[b.type,b]));
  const samples=[...visualSamples(),rich('rich','Definizione di prova'),rich('heading','Titolo di prova'),diagramSample(),{type:'flowchart',title:bi('Decisione'),start:'a',nodes:[{id:'a',title:bi('Inizio'),text:bi('Valuta'),next:[{to:'b',label:bi('Continua')}]},{id:'b',title:bi('Fine'),text:bi('Completa'),next:[]}]},{type:'classification',title:bi('Classifica'),groups:[{id:'a',title:bi('A'),items:[{id:'one',text:bi('Uno')}]},{id:'b',title:bi('B'),items:[{id:'two',text:bi('Due')}]}],feedback:bi('FEEDBACK ONLY')},{type:'concept',ref:'x'},{type:'text',text:bi('Testo storico')}];
  const required=[...componentTypes,'flowchart','classification','text','concept'];
  const missing=required.filter(type=>!samples.some(b=>b.type===type)||!PROJECTION_ELEMENT_TYPES.includes(type));
  const stats=[],failures=[],htmls={},root=document.getElementById('root');
  for(const language of ['it','en']){
   const loc=x=>typeof x==='string'?x:x?.[language]||'',ctx={h,loc,t:x=>x.replace('block_',''),language,richSegment:s=>s.bold?h('strong',{},s.text):s.text,sourceLabel:id=>'Fonte '+id,concept:()=>({title:bi('Concept'),text:bi('Concept text')}),engine:PRESENTATION_ENGINE,icon:name=>h('i',{class:'icon','data-lucide':name,'aria-hidden':'true'})};
   const make=(f,show)=>{const el=renderPresentationSlide([f],0,show,bi('Lezione demo'),ctx);createIcons(el);measureSlide(el);return el};
   for(const b of samples){
    const sample=gallerySampleId(b);
    try{
     const frames=planLiveFrames({title:bi('Lezione demo')},{steps:[{id:'s',title:bi('Argomento dimostrativo'),blocks:[b]}]},()=>null,{language,fits:f=>Number(make(f,true).dataset.fit)>=MIN_CONTENT_SCALE});
     if(!frames.length)throw Error('empty plan');
     for(const f of frames){
      const el=make(f,false),revealed=make(f,true),sanitized=sanitizeSlide(el.outerHTML);
      if(!sanitized.includes('data-projection-element="'+b.type+'"'))throw Error('missing projection element');
      if(el.querySelector('.reader-visual,.active-block,button,input,select,textarea'))throw Error('Reader widget/control leaked');
      if(!el.textContent.trim())throw Error('empty content');
      if(b.type==='diagram'&&!el.querySelector('svg.diagram-print-svg'))throw Error('no authored diagram SVG');
      if(b.type==='flowchart'&&!el.querySelector('svg.live-e-flow-svg'))throw Error('no flow SVG');
      if(b.type==='classification'&&el.querySelector('.live-e-class-groups'))throw Error('classification answer leaked');
      if(b.type==='flashcards'&&el.querySelector('.live-v2-flashcard p'))throw Error('flashcard answer leaked');
      if(b.type==='completion'&&el.querySelector('[data-solved=true]'))throw Error('completion answer leaked');
      if(b.type==='matching'&&el.querySelector('[data-revealed=true]'))throw Error('matching answer leaked');
      const fit=Math.min(Number(el.dataset.fit),Number(revealed.dataset.fit));
      if(!Number.isFinite(fit)||fit<MIN_CONTENT_SCALE)throw Error('readability fit '+fit);
      stats.push({language,sample,fit,diagnostic:!!f.dense});
      if(language==='it'&&!htmls[sample])htmls[sample]=sanitized;
     }
    }catch(e){failures.push({language,sample,error:String(e)})}
   }
   const q={q:{prompt:bi('Domanda?'),options:[bi('A'),bi('B')],correct:1},title:bi('Verifica'),layout:'question'};
   if(make(q,false).querySelector('[data-correct=true]')||!make(q,true).querySelector('[data-correct=true]'))failures.push({language,sample:'question',error:'reveal'});
   if(language==='it')htmls.question=sanitizeSlide(make(q,false).outerHTML);
  }
  window.__projectionHtmls=htmls;
  window.__mountEditorial=id=>{root.replaceChildren();const host=h('div',{class:'live-preview'});host.style.width='1280px';root.append(host);makePreviewFrame(host,htmls[id],location.href)};
  return {required,missing,stats,failures,samples:Object.keys(htmls)};
 });
 assert.deepEqual(result.missing,[]);assert.deepEqual(result.failures,[]);assert.deepEqual(errors,[]);
 await mkdir('qa/classroom-editorial',{recursive:true});
 for(const id of result.samples){
  await page.evaluate(id=>window.__mountEditorial(id),id);
  const iframe=page.frameLocator('iframe.live-mini-frame');await iframe.locator('.live-editorial[data-engine="2.2"]').waitFor();
  await iframe.locator('.live-editorial').evaluate(async e=>{await e.ownerDocument.fonts.ready;await Promise.all([...e.querySelectorAll('img')].map(img=>img.decode().catch(()=>{})))});
  await page.screenshot({path:'qa/classroom-editorial/'+id+'.png'});
 }
 const dense=result.stats.filter(x=>x.diagnostic);
 console.log('CLASSROOM ELEMENTS PASS',JSON.stringify({registered:result.required.length-4,legacy:4,variants:result.samples.length,rendered:result.stats.length,minFit:Math.min(...result.stats.map(s=>s.fit)),dense}));
 assert.deepEqual(errors,[]);
}finally{await browser?.close();await new Promise(r=>server.close(r))}

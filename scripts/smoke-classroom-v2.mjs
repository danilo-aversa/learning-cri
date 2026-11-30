// Standalone browser test using actual compiler, renderer, styles and sandboxed preview.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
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
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(base+'/fixture');
 const result=await page.evaluate(async()=>{
  const {planLiveFrames,measureSlide,makePreviewFrame,MIN_CONTENT_SCALE,PRESENTATION_ENGINE}=await import('/src/live-cloud-slides.js');
  const {renderPresentationSlide}=await import('/src/presentation-renderer.js');
  const h=(tag,attrs={},...children)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))if(v!=null&&v!==false)e.setAttribute(k,String(v));for(const c of children.flat(Infinity))if(c!=null&&c!==false)e.append(c instanceof Node?c:document.createTextNode(String(c)));return e};
  const bi=x=>({it:x,en:x}),rich=(id,s)=>({id,type:'rich',content:{it:[{text:s}],en:[{text:s}]}});
  const ctx={h,loc:x=>typeof x==='string'?x:x?.it||'',t:x=>x.replace('block_',''),language:'it',richSegment:s=>s.text,sourceLabel:()=>'',renderVisual:b=>h('div',{},b.type),renderLegacy:b=>h('div',{},b.type),concept:()=>null,engine:PRESENTATION_ENGINE};
  const lesson={title:bi('Lezione di prova')},questions={q1:{prompt:bi('Quale opzione è corretta?'),options:[bi('Uno'),bi('Due'),bi('Tre')],correct:1}};
  const pilot={steps:[{id:'one',type:'theory',title:bi('Argomento uno'),blocks:[rich('r','Questa è una spiegazione breve del concetto.'),{id:'p',type:'key-points',items:[bi('Punto uno'),bi('Punto due')]},{id:'hidden',type:'rich',classroomVisible:false,content:{it:[{text:'TESTO NASCOSTO'}],en:[{text:'HIDDEN'}]}}]},{id:'two',type:'theory',title:bi('Argomento due'),blocks:[{id:'cmp',type:'comparison',items:[{title:bi('Primo'),text:bi('Spiegazione del primo.')},{title:bi('Secondo'),text:bi('Spiegazione del secondo.')}]}]},{id:'check',type:'checkpoint',title:bi('Verifica'),question:'q1'}]};
  const make=(f,show=true)=>measureSlide(renderPresentationSlide([f],0,show,lesson.title,ctx));
  const frames=planLiveFrames(lesson,pilot,id=>questions[id],{cover:true,fits:f=>Number(make(f).dataset.fit)>=MIN_CONTENT_SCALE});
  const composed=frames.find(f=>f.blocks?.length>1),all=frames.map(f=>make(f,false));
  const root=document.querySelector('#root'),host=h('div',{class:'live-preview'});host.style.width='640px';root.append(host);
  const el=make(composed,false);makePreviewFrame(host,el.outerHTML,location.href);
  const hidden=all.some(x=>x.textContent.includes('TESTO NASCOSTO'));
  const question=frames.find(f=>f.q);
  return {count:frames.length,engine:PRESENTATION_ENGINE,cover:frames[0].layout,composed:composed?.layout,sourceOrder:composed?.sourceIndexes,hidden,hasAnswer:make(question,false).querySelector('[data-correct=true]')!==null,revealed:make(question,true).querySelector('[data-correct=true]')!==null,minFit:Math.min(...all.map(x=>Number(x.dataset.fit))),diagnostics:frames.diagnostics.length,sourceMarkup:el.outerHTML};
 });
 assert.equal(result.engine,'2.2');assert.equal(result.cover,'cover');assert.equal(result.composed,'text-points');assert.deepEqual(result.sourceOrder,[0,1]);assert.equal(result.hidden,false);assert.equal(result.hasAnswer,false);assert.equal(result.revealed,true);assert.equal(result.count,4);assert.equal(result.diagnostics,0);assert.ok(result.minFit>=.94);
 const iframe=page.frameLocator('iframe.live-mini-frame');await iframe.locator('.live-slide-v2[data-engine="2.2"]').waitFor();await iframe.locator('.live-v2-compose[data-compose="text-points"]').waitFor();
 const computed=await iframe.locator('.live-v2-compose').evaluate(e=>({display:getComputedStyle(e).display,columns:getComputedStyle(e).gridTemplateColumns.split(' ').length,body:getComputedStyle(e.closest('.live-slide')).fontSize}));
 assert.equal(computed.display,'grid');assert.equal(computed.columns,2);assert.equal(computed.body,'30px');assert.deepEqual(errors,[]);
 console.log('Classroom 2.2 browser smoke PASS',JSON.stringify({count:result.count,composition:result.composed,minFit:result.minFit,columns:computed.columns}));
}finally{await browser?.close();await new Promise(r=>server.close(r))}

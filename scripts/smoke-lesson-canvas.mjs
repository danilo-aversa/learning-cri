import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {demo} from '../src/demo.js';
import {createDraft,createBlock,diagnose,bi,visualPreviewBlock,parseDraft} from '../src/studio-core.js';
import {visualSamples} from '../src/reader-visual-demo.js';
import {visualTypes} from '../src/reader-visual-schema.js';

// Use the real imported draft, compiled Reader preview and application CSS.
// All data is original synthetic material; nothing is written to cloud services.
const d=createDraft(demo,demo.lessons[0],'blank');
d.wizard=null;
d.steps.at(-1).questions=['q2','q3','q4'];
d.sources.synthetic={title:bi('Fonte sintetica QA','Synthetic QA source'),file:'Synthetic fixture',pages:'1'};
const flow=createBlock('flowchart');
flow.title=bi('Percorso di esempio','Example path');
flow.nodes.forEach((n,i)=>{n.title=bi('Nodo '+(i+1),'Node '+(i+1));n.text=bi('Descrizione '+(i+1),'Description '+(i+1));n.next.forEach(e=>e.label=bi('Continua','Continue'))});
const classification=createBlock('classification');
classification.title=bi('Classificazione di esempio','Example classification');
classification.groups.forEach((g,i)=>{g.title=bi('Gruppo '+(i+1),'Group '+(i+1));g.items.forEach((x,j)=>x.text=bi('Voce '+i+'-'+j,'Item '+i+'-'+j))});
const matching={...createBlock('matching'),title:bi('Risposte equivalenti','Equivalent visible answers'),pairs:[{id:'one',prompt:bi('Prima','First'),answer:bi('Uno','Shared answer')},{id:'two',prompt:bi('Seconda','Second'),answer:bi('Due','Shared answer')}]};
const blocks=[...visualSamples().filter(b=>visualTypes.has(b.type)&&b.type!=='diagram'),flow,classification,matching].map((b,i)=>({...b,id:'qa-visual-'+i}));
assert.deepEqual(new Set(blocks.map(b=>b.type)),new Set([...visualTypes].filter(t=>t!=='diagram')),'every structured type except direct diagram workspace');
d.steps[0].blocks=blocks;
assert.deepEqual(diagnose(demo,d).filter(x=>x.severity==='error'),[]);
for(const block of blocks)for(const lang of ['it','en'])assert.ok(visualPreviewBlock(block,lang,{...demo.sources,...d.sources}),block.type+' '+lang);
const fixture=JSON.stringify(d);
assert.equal(parseDraft(fixture,demo).steps[0].blocks.length,blocks.length,'fixture accepted by draft importer');
const directory='qa/lesson-canvas';
await mkdir(directory,{recursive:true});
const server=spawn('python3',['-m','http.server','8766','--directory','dist'],{stdio:'ignore'});
let browser;const report=[];
const base='http://127.0.0.1:8766/';
try{
 let ready=false;
 for(let i=0;i<50;i++){try{if((await fetch(base)).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,200))}
 assert.ok(ready,'offline portal available');
 browser=await chromium.launch({headless:true});
 for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
  const mobile=viewport.width<500;
  const context=await browser.newContext({viewport,locale:'en-GB',reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const rendered=async hash=>{await page.goto(base+hash);await page.waitForFunction(()=>document.querySelector('#app')?.dataset.renderedRoute===(location.hash.slice(1)||'home'))};
  await rendered('#settings');
  await page.getByLabel('Lingua',{exact:true}).selectOption('en');
  await page.locator('html[lang=en]').waitFor();
  await rendered('#studio');
  await page.locator('input[accept*=".json"]').setInputFiles({name:'canvas-fixture.json',mimeType:'application/json',buffer:Buffer.from(fixture)});
  try{
   await page.locator('.studio-step-row').first().waitFor();
   await page.locator('.studio-step-row').first().click();
   await page.locator('.studio-document').waitFor();
  }catch(error){
   await page.screenshot({path:directory+'/'+viewport.width+'-import-error.png',fullPage:true});
   console.error('Draft opening failed',page.url(),await page.locator('main').innerText());
   throw error;
  }
  const canvas=page.locator('.studio-block-body > .reader-visual');
  assert.equal(await canvas.count(),blocks.length);
  assert.equal(await page.locator('.studio-block-body .studio-visual-editor').count(),0);
  const measure=async (elements,mode)=>{
   const metrics=[];
   for(let i=0;i<blocks.length;i++){
    const el=elements.nth(i);await el.scrollIntoViewIfNeeded();
    await el.locator('img').evaluateAll(async images=>{for(const image of images)await image.decode().catch(()=>{})});
    const m=await el.evaluate(e=>{const r=e.getBoundingClientRect();return {type:e.dataset.visual,title:e.querySelector('h3')?.textContent,width:r.width,height:r.height,scroll:e.scrollWidth,client:e.clientWidth,images:[...e.querySelectorAll('img')].every(x=>x.complete&&x.naturalWidth>0)}});
    assert.ok(m.width>0&&m.height>0&&m.images,'readable '+mode+' '+blocks[i].type);
    assert.ok(m.scroll<=m.client+2,'no outer component overflow '+mode+' '+blocks[i].type+' '+viewport.width);
    metrics.push(m);
    await el.screenshot({path:directory+'/'+viewport.width+'-'+mode+'-'+String(i).padStart(2,'0')+'-'+blocks[i].type+'.png',animations:'disabled'});
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),mode+' global overflow');
   return metrics;
  };
  const editor=await measure(canvas,'editor');
  // Preview interactions must never alter authored formula defaults or draft state.
  const snapshot=await page.evaluate(()=>localStorage.getItem('learning-cri-v01'));
  const formula=canvas.filter({has:page.locator('.visual-formula-result')}).first();
  const result=formula.locator('.visual-formula-result'),before=await result.textContent();
  await formula.locator('input[type=number]').first().fill('5');
  assert.notEqual(await result.textContent(),before);
  const equivalent=canvas.filter({has:page.getByRole('heading',{name:'Equivalent visible answers',exact:true})});
  const selects=equivalent.locator('select');assert.equal(await selects.count(),2);
  assert.equal(await selects.first().locator('option').count(),2,'equivalent answers have one visible choice plus placeholder');
  const same=await selects.first().locator('option').nth(1).getAttribute('value');
  await selects.nth(0).selectOption(same);await selects.nth(1).selectOption(same);
  await equivalent.getByRole('button',{name:'Submit',exact:true}).click();
  await equivalent.locator('.practice-feedback[data-outcome=success]').waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('learning-cri-v01')),snapshot,'canvas trial must not write draft or progress');
  if(mobile){
   const timeline=page.locator('.studio-block-body[data-block-type=timeline]');
   await timeline.locator('xpath=..').locator('.studio-block-command').click();
   await page.locator('.studio-dropdown:popover-open').getByRole('button',{name:'Edit content',exact:true}).click();
   const dialog=page.locator('.studio-visual-dialog[open]');await dialog.waitFor();
   assert.ok(await dialog.evaluate(e=>e.getBoundingClientRect().width<=innerWidth&&e.scrollWidth<=e.clientWidth+2),'mobile config fits viewport');
   await dialog.screenshot({path:directory+'/390-config-dialog.png',animations:'disabled'});
   await dialog.getByRole('button',{name:'Return to lesson',exact:true}).click();
   await dialog.waitFor({state:'detached'});
  }
  await page.getByRole('button',{name:'Preview',exact:true}).click();
  await page.locator('.studio-preview-banner').waitFor();
  const actual=page.locator('.screen-only .reader-step[data-reader-step] .reader-step-content > .reader-visual');
  assert.equal(await actual.count(),blocks.length);
  const learner=await measure(actual,'reader');
  for(let i=0;i<blocks.length;i++){
   const a=editor[i],b=learner[i];
   assert.equal(a.type,b.type);assert.equal(a.title,b.title);
   assert.ok(Math.abs(a.width-b.width)<2,blocks[i].type+' canvas width mismatch '+a.width+' vs '+b.width+' at '+viewport.width);
   assert.ok(Math.abs(a.height-b.height)<3,blocks[i].type+' canvas height mismatch '+a.height+' vs '+b.height+' at '+viewport.width);
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('learning-cri-v01')),snapshot,'Reader preview isolated from learner progress');
  assert.deepEqual(errors,[]);
  report.push({viewport,types:blocks.map(b=>b.type),editor,learner});
  console.log('PASS lesson canvas parity: '+blocks.length+' visual variants at '+viewport.width+'px; interactive trials isolated');
  await context.close();
 }
}finally{await writeFile(directory+'/report.json',JSON.stringify(report,null,2));await browser?.close();server.kill()}

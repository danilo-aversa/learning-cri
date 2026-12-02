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
// Exercise scrolling a realistic bank, not only the handful of demo questions.
d.questions=Array.from({length:36},(_,i)=>({id:'qa-question-'+i,prompt:bi('Quesito sintetico '+i+' per la selezione delle domande','Synthetic question '+i+' for question bank selection'),options:[bi('Prima','First'),bi('Seconda','Second')],correct:0,concept:demo.concepts[0].id,explanation:bi('Spiegazione sintetica '+i,'Synthetic explanation '+i),moduleId:d.moduleId}));
d.steps.at(-1).questions=['q2','q3','qa-question-35'];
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
const imageBlocks=visualSamples().filter(b=>b.type==='image').map((b,i)=>({...b,id:'qa-image-'+i}));
assert.equal(imageBlocks.length,2);
const denseImage=imageBlocks.find(b=>b.hotspots?.length);denseImage.hotspots[1].x=denseImage.hotspots[0].x;denseImage.hotspots[1].y=denseImage.hotspots[0].y;
const org=blocks.find(b=>b.type==='hierarchy');org.root.children.push(...Array.from({length:3},(_,i)=>({id:'extra-org-'+i,title:bi('Ruolo '+i,'Role '+i),text:bi('Descrizione sintetica','Synthetic description'),children:[]})));
// Ordinary, directly edited blocks must reflow like their Reader equivalents.
const longText=bi('Descrizione più lunga, con parole che vanno a capo e un testo di esempio per la tabella.','A deliberately long description with enough words to wrap across several lines in the lesson.');
const multiline=bi('Prima riga\nSeconda riga\nTerza riga','First line\nSecond line\nThird line');
const richContent={it:[{text:'Un testo sintetico con '},{text:'enfasi',bold:true},{text:' e una spiegazione che va a capo.'}],en:[{text:'A synthetic paragraph with '},{text:'emphasis',bold:true},{text:' and a long explanation that wraps across multiple lines on smaller screens.'}]};
const ordinary=[
 { ...createBlock('rich'),id:'qa-rich',content:richContent },
 { ...createBlock('heading'),id:'qa-heading',content:{it:[{text:'Titolo della sezione'}],en:[{text:'A synthetic section heading'}]} },
 { ...createBlock('comparison'),id:'qa-comparison',items:[{icon:'target',title:bi('Obiettivo','Objective'),text:longText},{icon:'workflow',title:bi('Attività','Activity'),text:multiline}] },
 { ...createBlock('example'),id:'qa-example',text:longText },
 { ...createBlock('warning'),id:'qa-warning',text:multiline },
 { ...createBlock('list'),id:'qa-unordered',items:[bi('Breve','Short'),longText,multiline],ordered:false },
 { ...createBlock('list'),id:'qa-ordered',items:[longText,multiline],ordered:true },
 { ...createBlock('table'),id:'qa-table',columns:[bi('ID','ID'),bi('Descrizione','Description')],rows:[[bi('A','A'),longText],[bi('B','B'),multiline]] },
 { ...createBlock('sequence'),id:'qa-sequence',items:[bi('Inizio','Start'),longText,multiline] },
 { ...createBlock('key-points'),id:'qa-key-points',items:[longText,multiline] },
 { ...createBlock('recap'),id:'qa-recap',items:[bi('Sintesi','Summary'),multiline] }
];
const diagram={...visualSamples().find(b=>b.type==='diagram'),id:'qa-diagram'};
d.steps[0].blocks=[...blocks,...imageBlocks,...ordinary,diagram];
// Exercise a genuinely long native scroll strip in both reading and editing.
d.steps.splice(d.steps.length-1,0,...Array.from({length:20},(_,i)=>({id:'qa-step-'+i,type:'theory',title:bi('Passaggio '+(i+1),'Step '+(i+1)),blocks:[{...createBlock('rich'),content:{it:[{text:'Contenuto sintetico.'}],en:[{text:'Synthetic content.'}]}}]})));
assert.deepEqual(diagnose(demo,d).filter(x=>x.severity==='error'),[]);
for(const block of blocks)for(const lang of ['it','en'])assert.ok(visualPreviewBlock(block,lang,{...demo.sources,...d.sources}),block.type+' '+lang);
const fixture=JSON.stringify(d);
assert.equal(parseDraft(fixture,demo).steps[0].blocks.length,blocks.length+imageBlocks.length+ordinary.length+1,'fixture accepted by draft importer');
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
 for(const viewport of [{width:1280,height:800},{width:390,height:844},{width:320,height:780}]){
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
  const strip=page.locator('.studio-step-strip');
  assert.ok(await strip.evaluate(el=>el.scrollWidth>el.clientWidth),'long Editor stepper scrolls natively');
  assert.equal(await strip.getAttribute('tabindex'),'0');
  await strip.evaluate(el=>el.scrollLeft=el.scrollWidth);
  assert.ok(await strip.evaluate(el=>el.scrollLeft>0),'end of stepper reachable');
  await strip.evaluate(el=>el.scrollLeft=0);
  const editor=await measure(canvas,'editor');
  assert.equal(await canvas.locator('.visual-org-tree[data-org-dense=true]').evaluate(el=>getComputedStyle(el).display),'grid');
  const plainSpecs=[
   ['qa-rich','.studio-writing',null,':scope > .reader-paragraph'],
   ['qa-heading','.studio-writing',null,':scope > .reader-content-heading'],
   ['qa-comparison','.reader-comparison','.comparison-cell'],
   ['qa-example','.block-example',null],
   ['qa-warning','.block-warning',null],
   ['qa-unordered','ul.reader-content-list','li'],
   ['qa-ordered','ol.reader-content-list','li'],
   ['qa-table','.reader-table','th,td'],
   ['qa-sequence','.reader-sequence','.sequence-piece'],
   ['qa-key-points','.block-key-points .reader-list','li'],
   ['qa-recap','.block-recap .reader-list','li']
  ];
  const plainMeasure=async mode=>{
   const result=[];
   for(const [id,selector,items,readerSelector] of plainSpecs){
    const scope=mode==='editor'?page.locator('[data-studio-block="'+id+'"] .studio-block-body'):page.locator('.screen-only .reader-step[data-reader-step] .reader-step-content');
    const el=scope.locator(mode==='reader'?(readerSelector||selector):selector);await el.scrollIntoViewIfNeeded();
    const geometry=await (items?el.locator(items):el).evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {w:r.width,h:r.height}}));
    assert.ok(geometry.length&&geometry.every(g=>g.w>0&&g.h>0),id+' readable geometry '+mode);
    result.push({id,geometry});
    await el.screenshot({path:directory+'/'+viewport.width+'-'+mode+'-'+id+'.png',animations:'disabled'});
   }
   return result;
  };
  const editorPlain=await plainMeasure('editor');
  assert.ok(await page.locator('[data-studio-block="qa-rich"] .studio-writing,[data-studio-block="qa-heading"] .studio-writing').evaluateAll(nodes=>nodes.every(el=>el.closest('[data-didactic-surface]')&&parseFloat(getComputedStyle(el).borderLeftWidth)===0&&parseFloat(getComputedStyle(el).borderRightWidth)===0)),'rich fields have no management border geometry');
  const diagramScene=async(stage)=>stage.evaluate(el=>{
   // Studio reserves extra work area around the graph. Convert relative node
   // offsets back to the authored logical coordinate system before comparing.
   const [x,y]=el.querySelector('.diagram-lines').getAttribute('viewBox').split(/\s+/).map(Number);
   return {nodes:[...el.querySelectorAll('.diagram-node-label')].map(n=>({id:n.dataset.diagramNode,x:x+parseFloat(n.style.left),y:y+parseFloat(n.style.top),w:n.style.width,h:n.style.height})),edges:[...el.querySelectorAll('.diagram-edge')].map(n=>n.getAttribute('d')),labels:[...el.querySelectorAll('.diagram-edge-label')].map(n=>({text:n.textContent,x:n.getAttribute('x'),y:n.getAttribute('y')}))};
  });
  const editorDiagram=await diagramScene(page.locator('[data-studio-block="qa-diagram"] .diagram-stage'));
  assert.ok(editorDiagram.nodes.length>1&&editorDiagram.edges.length>1);
  await page.locator('[data-studio-block="qa-diagram"] .diagram-viewport').screenshot({path:directory+'/'+viewport.width+'-editor-diagram.png',animations:'disabled'});
  const shortHeader=page.locator('[data-studio-block="qa-table"] th').first();
  assert.ok(await shortHeader.evaluate(el=>{const m=el.querySelector('.studio-inline-mirror');return m.getBoundingClientRect().height<=parseFloat(getComputedStyle(m).lineHeight)+2}),'short header stays on one line');
  const noClip=()=>page.locator('.studio-document .studio-inline-item').evaluateAll(fields=>fields.every(e=>e.closest('[data-didactic-surface]')&&parseFloat(getComputedStyle(e).borderTopWidth)===0&&parseFloat(getComputedStyle(e).borderBottomWidth)===0&&e.scrollHeight<=e.clientHeight+2&&e.scrollWidth<=e.clientWidth+2));
  assert.ok(await noClip(),'inline controls do not clip authored text');
  if(!mobile){
   await page.setViewportSize({width:390,height:844});
   await page.waitForFunction(()=>[...document.querySelectorAll('.studio-document .studio-inline-item')].every(e=>e.closest('[data-didactic-surface]')&&parseFloat(getComputedStyle(e).borderTopWidth)===0&&parseFloat(getComputedStyle(e).borderBottomWidth)===0&&e.scrollHeight<=e.clientHeight+2&&e.scrollWidth<=e.clientWidth+2));
   await page.setViewportSize(viewport);
   assert.ok(await noClip(),'inline fields reflow after a live resize without redraw');
  }
  const media=page.locator('.studio-block-body[data-block-type=image] > figure');
  assert.equal(await media.count(),2,'images render as Reader figures, not forms');
  assert.equal(await page.locator('.studio-document input[type=file]').count(),0);
  const mediaSize=async items=>{
   const rects=[];
   for(let i=0;i<2;i++){
    const el=items.nth(i);await el.scrollIntoViewIfNeeded();
    await el.locator('img').evaluateAll(async images=>{for(const image of images)await image.decode()});
    rects.push(await el.evaluate(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,caption:e.querySelector('figcaption').textContent}}));
   }
   return rects;
  };
  const editorMedia=await mediaSize(media);
  const hotspot=media.filter({has:page.locator('.hotspot-choices')});
  await hotspot.locator('.hotspot-choice').first().click();assert.match(await hotspot.locator('.hotspot-detail').innerText(),/Area A/);
  await hotspot.locator('.hotspot-choice').last().click();assert.match(await hotspot.locator('.hotspot-detail').innerText(),/Area B/);
  await hotspot.locator('.hotspot-close').click();assert.equal(await hotspot.locator('.hotspot-detail').isVisible(),false);
  const initialSnapshot=await page.evaluate(()=>localStorage.getItem('learning-cri-v01'));
  const picture=page.locator('.studio-block-body[data-block-type=image]').last();
  await picture.locator('xpath=..').locator('.studio-block-command').click();
  await page.locator('.studio-dropdown:popover-open').getByRole('button',{name:'Edit content',exact:true}).click();
  const imageConfig=page.locator('.studio-visual-dialog[open]');await imageConfig.waitFor();
  assert.equal(await imageConfig.locator('input[type=file]').count(),1);
  assert.ok(await imageConfig.getByLabel('Caption',{exact:true}).inputValue());
  assert.equal(await imageConfig.locator('.studio-hotspot-map').count(),1);
  await imageConfig.getByRole('button',{name:'Return to lesson',exact:true}).click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('learning-cri-v01')),initialSnapshot);
  // Inspect the actual final question scene, then open its configuration.
  await page.locator('.studio-step-row').last().click();
  const assessment=page.locator('.studio-document .studio-assessment-scene');
  assert.equal(await assessment.locator('.quiz-options').count(),1);
  assert.equal(await assessment.locator('.studio-question-option').count(),0);
  await assessment.locator('.quiz-options input[type=radio]').first().check();
  await assessment.getByRole('button',{name:'Confirm answer',exact:true}).click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('learning-cri-v01')),initialSnapshot);
  await assessment.locator('.studio-assessment-command').click();
  await page.locator('.studio-dropdown:popover-open').getByRole('button',{name:'Manage questions',exact:true}).click();
  const config=page.locator('.studio-assessment-dialog[open]');await config.waitFor();
  assert.equal(await config.locator('.studio-question-option input:checked').count(),3);
  assert.equal(await config.locator('.studio-final-question-row .studio-projection-toggle').count(),3,'one Classroom control per selected question; no duplicate question list');
  assert.equal(await config.locator('.studio-projection-question').count(),0);
  // Search and Classroom toggles share a single row; changing selection must
  // not clear the filter or require scrolling back through the question bank.
  const selectedQuestion=config.locator('.studio-final-question-row[data-selected=true]').first();
  const search=config.getByRole('searchbox',{name:'Search questions',exact:true});
  const prompt=(await selectedQuestion.locator('.studio-question-option span').innerText()).trim();
  const questionId=await selectedQuestion.locator('.studio-question-option input').getAttribute('value');
  await search.fill(prompt);
  const filtered=config.locator('.studio-final-question-row').filter({has:page.locator('.studio-question-option input[value="'+questionId+'"]')});
  assert.equal(await filtered.isVisible(),true);
  const classroom=filtered.getByRole('switch');
  const initialVisibility=await classroom.isChecked();
  await classroom.click();
  await page.waitForFunction(id=>{const el=document.activeElement;return el?.matches('.studio-projection-toggle input')&&el.closest('.studio-final-question-row')?.dataset.questionId===id},questionId);
  assert.equal(await search.inputValue(),prompt);
  assert.equal(await classroom.isChecked(),!initialVisibility);
  await classroom.click();
  assert.equal(await classroom.isChecked(),initialVisibility);
  assert.equal(await search.inputValue(),prompt);
  const selection=filtered.locator('.studio-question-option input');
  await selection.uncheck();
  await page.waitForFunction(id=>{const el=document.activeElement;return el?.matches('.studio-question-option input')&&el.closest('.studio-final-question-row')?.dataset.questionId===id},questionId);
  assert.equal(await search.inputValue(),prompt);
  assert.equal(await filtered.getByRole('switch').count(),0);
  await selection.check();
  assert.equal(await search.inputValue(),prompt);
  assert.equal(await filtered.getByRole('switch').count(),1);
  // A deliberately unmatched query must not look like a broken or empty form.
  await search.fill('zzzz-no-question-qa-zzzz');
  assert.equal(await config.getByText('No matching questions.',{exact:true}).isVisible(),true);
  assert.equal(await config.locator('.studio-final-question-row:visible').count(),0);
  await search.fill('  '+prompt+'  ');
  assert.equal(await filtered.isVisible(),true);
  await search.fill('');
  assert.equal(await config.locator('.studio-question-option input:checked').count(),3);
  const bank=config.locator('.studio-final-question-list');
  const lateRow=bank.locator('[data-question-id="qa-question-35"]');
  await lateRow.scrollIntoViewIfNeeded();
  const lateSwitch=lateRow.getByRole('switch');
  await lateSwitch.scrollIntoViewIfNeeded();
  const bankScroll=await bank.evaluate(el=>el.scrollTop);
  assert.ok(bankScroll>0,'large bank really scrolls');
  const lateVisibility=await lateSwitch.isChecked();
  await lateSwitch.click();
  await page.waitForFunction(()=>document.activeElement?.closest('.studio-final-question-row')?.dataset.questionId==='qa-question-35');
  assert.equal(await lateSwitch.isChecked(),!lateVisibility);
  assert.ok(Math.abs(await bank.evaluate(el=>el.scrollTop)-bankScroll)<=2,'inner question bank scroll is retained');
  await lateSwitch.click();
  assert.equal(await lateSwitch.isChecked(),lateVisibility);
  await bank.evaluate(el=>{el.scrollTop=0});
  await config.screenshot({path:directory+'/'+viewport.width+'-assessment-config.png',animations:'disabled'});
  await config.getByRole('button',{name:'Return to lesson',exact:true}).click();
  await page.locator('.studio-step-row').first().click();
  console.log('PASS image configuration and final question scene at '+viewport.width+'px');
  // Preview interactions must never alter authored formula defaults or draft state.
  const snapshot=await page.evaluate(()=>localStorage.getItem('learning-cri-v01'));
  const formula=canvas.filter({has:page.locator('.visual-formula-result')}).first();
  const result=formula.locator('.visual-formula-result'),before=await result.textContent();
  await formula.locator('input[type=number]').first().fill('5');
  assert.notEqual(await result.textContent(),before);
  await formula.locator('input[type=number]').first().fill('99999');
  assert.equal(await result.textContent(),'—');assert.equal(await formula.locator('input[aria-invalid=true]').count(),1);
  await formula.getByRole('button',{name:'Reset values',exact:true}).click();
  assert.equal(await result.textContent(),before);assert.equal(await formula.locator('input[aria-invalid=true]').count(),0);
  const equivalent=canvas.filter({has:page.getByRole('heading',{name:'Equivalent visible answers',exact:true})});
  const selects=equivalent.locator('select');assert.equal(await selects.count(),2);
  assert.equal(await selects.first().locator('option').count(),2,'equivalent answers have one visible choice plus placeholder');
  const same=await selects.first().locator('option').nth(1).getAttribute('value');
  await selects.nth(0).selectOption(same);await selects.nth(1).selectOption(same);
  await equivalent.getByRole('button',{name:'Submit',exact:true}).click();
  await equivalent.locator('.practice-feedback[data-outcome=success]').waitFor();
  assert.equal(await equivalent.locator('[data-practice-result=correct]').count(),2);
  await equivalent.getByRole('button',{name:'Reset',exact:true}).click();
  assert.equal(await equivalent.locator('[data-practice-result]').count(),0);
  const association=canvas.filter({has:page.getByRole('heading',{name:'Matching exercise',exact:true})});
  const fields=association.locator('select');
  const wrong=await fields.first().locator('option').filter({hasText:'Representation of a space'}).getAttribute('value');
  for(const field of await fields.all())await field.selectOption(wrong);
  await association.getByRole('button',{name:'Submit',exact:true}).click();
  assert.equal(await association.locator('[data-practice-result=correct]').count(),1);
  assert.equal(await association.locator('[data-practice-result=retry]').count(),2);
  assert.equal(await association.locator('select[aria-invalid=true]').count(),2);
  await association.getByRole('button',{name:'Reset',exact:true}).click();
  assert.equal(await association.locator('[data-practice-result]').count(),0);
  const line=canvas.filter({has:page.getByRole('heading',{name:'Line chart',exact:true})});
  assert.ok((await line.locator('.chart-axis-label').allTextContents()).some(x=>x.includes('Day')),'short labels directly associated with chart axis');
  assert.equal(await page.evaluate(()=>localStorage.getItem('learning-cri-v01')),snapshot,'canvas trial must not write draft or progress');
  if(mobile){
   const timeline=page.locator('.studio-block-body[data-block-type=timeline]');
   await timeline.locator('xpath=..').locator('.studio-block-command').click();
   await page.locator('.studio-dropdown:popover-open').getByRole('button',{name:'Edit content',exact:true}).click();
   const dialog=page.locator('.studio-visual-dialog[open]');await dialog.waitFor();
   assert.ok(await dialog.evaluate(e=>e.getBoundingClientRect().width<=innerWidth&&e.scrollWidth<=e.clientWidth+2),'mobile config fits viewport');
   await dialog.screenshot({path:directory+'/'+viewport.width+'-config-dialog.png',animations:'disabled'});
   const eventIcon=dialog.getByRole('button',{name:'Choose icon',exact:true}).first();await eventIcon.click();
   const iconPanel=dialog.locator('.studio-visual-icon-panel:popover-open');await iconPanel.waitFor();
   // Native popover toggle positioning runs after the browser opens the top layer.
   await page.waitForFunction(()=>{const e=document.querySelector('.studio-visual-icon-panel:popover-open');if(!e)return false;const r=e.getBoundingClientRect();return getComputedStyle(e).position==='fixed'&&r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1});
   assert.ok(await iconPanel.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1}),'icon picker fits viewport');
   await iconPanel.getByRole('searchbox').fill('notebook-pen');
   assert.equal(await iconPanel.locator('.studio-visual-icon-grid button:not([hidden])').count(),1);
   await iconPanel.screenshot({path:directory+'/'+viewport.width+'-icon-picker.png',animations:'disabled'});
   await page.keyboard.press('Escape');await iconPanel.waitFor({state:'hidden'});
   await dialog.getByRole('button',{name:'Return to lesson',exact:true}).click();
   await dialog.waitFor({state:'detached'});
  }
  await page.getByRole('button',{name:'Preview',exact:true}).click();
  await page.locator('.studio-preview-banner').waitFor();
  const actual=page.locator('.screen-only .reader-step[data-reader-step] .reader-step-content > .reader-visual:not([data-visual=diagram])');
  assert.equal(await actual.count(),blocks.length);
  const readerStrip=page.locator('.reader2 .step-strip');
  assert.ok(await readerStrip.evaluate(el=>el.scrollWidth>el.clientWidth),'long Reader stepper scrolls natively');
  assert.equal(await readerStrip.getAttribute('tabindex'),'0');
  await readerStrip.evaluate(el=>el.scrollLeft=el.scrollWidth);
  assert.ok(await readerStrip.evaluate(el=>el.scrollLeft>0),'last step can be inspected');
  await readerStrip.evaluate(el=>el.scrollLeft=0);
  const learner=await measure(actual,'reader');
  const readerPlain=await plainMeasure('reader');
  for(let i=0;i<plainSpecs.length;i++){
   const a=editorPlain[i],b=readerPlain[i];assert.equal(a.id,b.id);assert.equal(a.geometry.length,b.geometry.length);
   for(let j=0;j<a.geometry.length;j++){
    assert.ok(Math.abs(a.geometry[j].w-b.geometry[j].w)<2,a.id+' item width parity at '+viewport.width+'px');
    assert.ok(Math.abs(a.geometry[j].h-b.geometry[j].h)<3,a.id+' item height parity at '+viewport.width+'px');
   }
  }
  const readerDiagram=page.locator('.screen-only .reader-step[data-reader-step] .reader-step-content > .diagram-reader .diagram-stage');
  assert.deepEqual(await diagramScene(readerDiagram),editorDiagram,'direct diagram workspace shares logical scene geometry, independent of toolbar and zoom');
  await readerDiagram.locator('xpath=../..').screenshot({path:directory+'/'+viewport.width+'-reader-diagram.png',animations:'disabled'});
  console.log('PASS all ordinary blocks and direct diagram scene parity at '+viewport.width+'px');
  const learnerMedia=await mediaSize(page.locator('.screen-only .reader-step[data-reader-step] .reader-step-content > figure'));
  for(let i=0;i<2;i++){
   assert.equal(learnerMedia[i].caption,editorMedia[i].caption);
   assert.ok(Math.abs(learnerMedia[i].w-editorMedia[i].w)<2,'image width matches');
   assert.ok(Math.abs(learnerMedia[i].h-editorMedia[i].h)<3,'image height matches');
  }
  const readerHotspot=page.locator('.screen-only .reader-step[data-reader-step] .reader-step-content > figure').filter({has:page.locator('.hotspot-choices')});
  await readerHotspot.locator('.hotspot-choice').last().click();assert.match(await readerHotspot.locator('.hotspot-detail').innerText(),/Area B/);
  await readerHotspot.locator('.hotspot-close').click();
  console.log('PASS overlapping hotspot accessibility and image geometry at '+viewport.width+'px');
  const plan=actual.filter({has:page.locator('.visual-plan-grid')});
  await plan.locator('.visual-plan-accordion summary').click();
  const area=plan.locator('.visual-plan-index-button').first();
  assert.match(await area.getAttribute('aria-label'),/^Select area /);
  await area.click();assert.equal(await area.getAttribute('aria-pressed'),'true');
  assert.equal(await plan.locator('.visual-zone').first().getAttribute('aria-pressed'),'true');
  assert.ok(await plan.locator('.visual-plan-info').isVisible());
  await area.click();assert.equal(await area.getAttribute('aria-pressed'),'false');assert.ok(await plan.locator('.visual-plan-info').isHidden());
  await plan.locator('.visual-plan-accordion summary').click();
  for(let i=0;i<blocks.length;i++){
   const a=editor[i],b=learner[i];
   assert.equal(a.type,b.type);assert.equal(a.title,b.title);
   assert.ok(Math.abs(a.width-b.width)<2,blocks[i].type+' canvas width mismatch '+a.width+' vs '+b.width+' at '+viewport.width);
   assert.ok(Math.abs(a.height-b.height)<3,blocks[i].type+' canvas height mismatch '+a.height+' vs '+b.height+' at '+viewport.width);
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('learning-cri-v01')),snapshot,'Reader preview isolated from learner progress');
  assert.deepEqual(errors,[]);
  report.push({viewport,types:blocks.map(b=>b.type),editor,learner,editorMedia,learnerMedia,editorPlain,readerPlain});
  console.log('PASS lesson canvas parity: '+blocks.length+' visual variants at '+viewport.width+'px; interactive trials isolated');
  await context.close();
 }
}finally{await writeFile(directory+'/report.json',JSON.stringify(report,null,2));await browser?.close();server.kill()}

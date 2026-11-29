import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {demo} from '../src/demo.js';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
const server=spawn('python3',['-m','http.server','8765','--directory','dist'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<50;i++){try{const r=await fetch('http://127.0.0.1:8765/');if(r.ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
 browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await mkdir('qa',{recursive:true});await page.goto('http://127.0.0.1:8765/');
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.getByRole('heading',{name:'Continua a studiare'}).waitFor();
 assert.equal(await page.locator('#release-version').textContent(),'v0.5.22');
 assert.equal(await page.locator('meta[name=application-version]').getAttribute('content'),'0.5.22');
 assert.ok(await page.locator('script[type=module]').getAttribute('src').then(x=>x.endsWith('?v=0.5.22')));
 await page.screenshot({path:'qa/home-desktop.png',fullPage:true});
 assert.ok(await page.locator('svg.lucide').count()>0,'Lucide icons rendered');
 await page.locator('.home-layout').waitFor();
 assert.equal(await page.locator('.resource-card').count(),3);
 assert.equal(await page.locator('.metric-ring').count(),1);
 await page.getByRole('searchbox',{name:'Cerca un concetto'}).fill('Prevenzione');
 await page.getByRole('button',{name:'Cerca',exact:true}).click();
 await page.getByRole('heading',{name:'Enciclopedia'}).waitFor();
 assert.ok(await page.locator('.concept-card').count()>0);
 await page.goto('http://127.0.0.1:8765/#home');
 await button('Corsi').click();await button('Apri').click();await button('Apri').first().click();
 const firstDemoQ=demo.questions.find(q=>q.id===demo.lessons[0].blocks.find(b=>b.type==='question').ref);
 await page.locator('.quiz-options').first().locator('input[type=radio][value="'+((firstDemoQ.correct+1)%firstDemoQ.options.length)+'"]').check();await button('Verifica').click();
 await page.locator('.answer-outcome.failure').waitFor();await button('Riprova').click();
 await page.locator('.quiz-options').first().locator('input[type=radio][value="'+firstDemoQ.correct+'"]').check();await button('Verifica').click();await page.locator('.answer-outcome.success').waitFor();
 await button('Completa lezione').click();await page.getByRole('heading',{name:'Le attività di protezione civile'}).waitFor();
 await page.goto('http://127.0.0.1:8765/#practice');await button('Inizia').last().click();
 for(let i=0;i<6;i++){await page.getByRole('radio').first().check();await button('Continua').click()}
 await page.getByRole('heading',{name:'Risultato',exact:true}).waitFor();
 await page.goto('http://127.0.0.1:8765/#settings');
 await page.getByLabel('Lingua',{exact:true}).selectOption('en');
 await page.getByLabel('Text size',{exact:true}).selectOption('200');
 await page.getByLabel('High contrast',{exact:true}).check();
 await page.getByLabel('Reduce motion',{exact:true}).check();
 await page.getByLabel('Theme',{exact:true}).selectOption('dark');
 assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
 await page.goto('http://127.0.0.1:8765/#home');
 await page.screenshot({path:'qa/home-dark.png',fullPage:true});
 await page.setViewportSize({width:320,height:800});
 await page.goto('http://127.0.0.1:8765/#home');
 await page.getByRole('heading',{name:'Continue learning'}).waitFor();
 assert.equal(await page.locator('html').getAttribute('lang'),'en');
 assert.equal(await page.locator('html').getAttribute('data-contrast'),'high');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'320px / 200% zoom must reflow');
 await page.screenshot({path:'qa/home-mobile-200.png',fullPage:true});
 for(const card of await page.locator('.resource-card').all()){
   await card.scrollIntoViewIfNeeded();
   assert.ok(await card.isVisible(),'resource card visible at large text');
   assert.ok(await card.locator('.resource-heading').isVisible(),'resource navigation visible');
 }
 await page.locator('.resource-card').first().scrollIntoViewIfNeeded();
 await page.screenshot({path:'qa/home-mobile-resource.png'});

 for(const route of ['courses','course','lesson/l1','practice','library','profile','settings','editor/l1','manual','present/l1']){
   await page.goto('http://127.0.0.1:8765/#'+route);
   await page.locator(route.startsWith('editor/')?'#studio-lesson-title':'main h1').waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),route+' 320px / 200% must reflow');
 }
 await page.goto('http://127.0.0.1:8765/#home');
 await page.reload();assert.equal(await page.locator('html').getAttribute('lang'),'en');
 await page.setViewportSize({width:1280,height:800});
 await page.goto('http://127.0.0.1:8765/#editor/l1');await page.locator('.studio-workspace').waitFor();
 assert.equal(await page.locator('.editor-view h1,.editor-view .back-link,.studio-sidebar').count(),0);
 await page.setViewportSize({width:1920,height:1000});
 // The 200% accessibility setting intentionally stacks the inspector.
 assert.ok(await page.locator('.studio-properties-atelier').evaluate(e=>e.getBoundingClientRect().top>=document.querySelector('.studio-main').getBoundingClientRect().bottom-1),'Inspector stacks at large text');
 await page.goto('http://127.0.0.1:8765/#settings');await page.getByLabel('Text size',{exact:true}).selectOption('100');await page.goto('http://127.0.0.1:8765/#editor/l1');await page.locator('.studio-properties-atelier').waitFor();
 const atelier=await page.locator('.studio-properties-atelier').evaluate(e=>{const r=e.getBoundingClientRect(),shell=e.closest('.shell').getBoundingClientRect(),main=document.querySelector('.studio-main').getBoundingClientRect();return{width:r.width,shell:shell.width,side:r.x>=main.right,gradient:getComputedStyle(e.querySelector('.studio-properties-header')).backgroundImage}});
 assert.ok(atelier.shell<=1281&&atelier.width>=330&&atelier.width<=350&&atelier.side,JSON.stringify(atelier));assert.ok(await page.locator('.studio-workspace').evaluate(e=>Math.abs(e.querySelector('.studio-main').getBoundingClientRect().top-e.querySelector('.studio-properties').getBoundingClientRect().top)<1));assert.equal(await page.locator('.studio-stepper-row .studio-stepper').count(),1);assert.equal(await page.locator('.studio-block-body:not([hidden])').count(),0);assert.ok(atelier.gradient.includes('linear-gradient'));assert.equal(await page.locator('.studio-property-group').count(),2);assert.equal(await page.locator('.studio-property-commands button').count(),5);
 assert.equal(await page.locator('.studio-properties-header').innerText(),'Properties');assert.equal(await page.locator('.studio-properties-header .icon').count(),1);assert.equal(await page.locator('.studio-property-identity').count(),0);await page.setViewportSize({width:1280,height:800});

 assert.equal(await page.locator('.studio-step-strip .step-tile').count(),4);assert.equal(await page.locator('.studio-step-add').count(),1);assert.equal(await page.locator('.studio-step-strip .step-link').count(),2);assert.equal(await page.locator('.studio-add-slot').locator('xpath=preceding-sibling::*[1]').getAttribute('class'),'step-slot');assert.ok(await page.locator('.studio-step-row').first().evaluate(e=>{const s=getComputedStyle(e),i=e.querySelector('.icon').getBoundingClientRect(),r=e.getBoundingClientRect();return s.display==='grid'&&parseFloat(s.borderTopLeftRadius)>=r.width/2&&Math.abs(i.x+i.width/2-r.x-r.width/2)<1}));
 assert.equal(await page.locator('#studio-save').innerText(),'');await button('Save').click();assert.equal(await page.locator('#studio-save').getAttribute('data-saved'),'true');
 const initialSteps=await page.locator('[data-studio-step]').evaluateAll(es=>es.map(e=>e.dataset.studioStep));
 await page.locator('[data-studio-step]').first().dragTo(page.locator('[data-studio-step]').nth(1));assert.deepEqual(await page.locator('[data-studio-step]').evaluateAll(es=>es.map(e=>e.dataset.studioStep)),[initialSteps[1],initialSteps[0],...initialSteps.slice(2)]);
 await button('Undo').click();assert.deepEqual(await page.locator('[data-studio-step]').evaluateAll(es=>es.map(e=>e.dataset.studioStep)),initialSteps);

 const originalBlock=page.locator('.studio-block').first();
 await originalBlock.locator('.studio-block-header h3').click();
 assert.equal(await originalBlock.locator('.studio-block-toggle').getAttribute('aria-expanded'),'true');
 await originalBlock.locator('.studio-block-header h3').click();
 assert.equal(await originalBlock.locator('.studio-block-toggle').getAttribute('aria-expanded'),'false');
 await page.waitForTimeout(200);assert.equal(await originalBlock.locator('.studio-block-toggle .icon').evaluate(e=>getComputedStyle(e).transform),'matrix(0, -1, 1, 0, 0, 0)');
 await originalBlock.locator('.studio-block-header h3').click();await page.waitForTimeout(200);assert.equal(await originalBlock.locator('.studio-block-toggle .icon').evaluate(e=>getComputedStyle(e).transform),'matrix(1, 0, 0, 1, 0, 0)');await originalBlock.locator('.studio-block-header h3').click();
 const gradients=await page.locator('.studio-workspace').evaluate(e=>[getComputedStyle(e.querySelector('.studio-document-header')).backgroundImage,getComputedStyle(e.querySelector('.studio-properties-header')).backgroundImage]);assert.notEqual(gradients[0],gradients[1]);
 await page.locator('.studio-add').filter({hasText:'Add block'}).locator('summary').click();
 assert.ok(await page.locator('.studio-picker-circle').count()>0);
 await page.locator('.studio-picker').getByRole('button',{name:'Text',exact:true}).click();
 const added=page.locator('.studio-block').last(),count=await page.locator('.studio-block').count();
 const del=added.locator('.studio-block-tools button').last();
 // Same task rapid clicks are deterministic and cannot satisfy the minimum delay.
 await del.evaluate(e=>{e.click();e.click()});assert.equal(await page.locator('.studio-block').count(),count);
 assert.equal(await del.getAttribute('data-delete-armed'),'true');
 await page.waitForTimeout(310);await del.click();assert.equal(await page.locator('.studio-block').count(),count-1);
 await button('Undo').click();assert.equal(await page.locator('.studio-block').count(),count);

 await button('Undo').click();await button('Redo').click();await button('Undo').click();
 await page.locator('.studio-step-row').last().click();for(const id of ['q2','q3','q4'])await page.locator('.studio-question-option input[value="'+id+'"]').check();
 await button('Actions').click();await button('Validate').click();assert.ok((await page.locator('.studio-diagnostics>p').first().innerText()).startsWith('0 errors'));
 const beforePreview=await page.evaluate(()=>localStorage.getItem('learning-cri-v01'));
 await page.screenshot({path:'qa/studio-editor.png',fullPage:true});
 await button('Preview').click();await page.locator('.studio-preview-banner').waitFor();await page.getByRole('heading',{name:'A system, not a single organisation',exact:true}).first().waitFor();
 await button('Continue').click();await page.locator('.reader-step .quiz-options').waitFor();assert.equal(await page.evaluate(()=>localStorage.getItem('learning-cri-v01')),beforePreview);
 await button('Back to editor').click();await page.locator('.studio-workspace').waitFor();assert.equal(await page.locator('.studio-question-option input:checked').count(),3);
 await page.reload();await page.locator('.studio-step-row').last().click();assert.equal(await page.locator('.studio-question-option input:checked').count(),3);
 await page.goto('http://127.0.0.1:8765/#studio');await page.getByRole('heading',{name:'Teaching Studio',exact:true}).waitFor();assert.ok(await page.locator('.studio-draft-row').count()>0);
 await page.locator('.studio-hub-grid button').nth(1).click();await page.locator('.studio-workspace').waitFor();assert.equal(await page.locator('.studio-step-strip .step-tile').count(),1);assert.equal(await page.locator('.studio-step-strip .step-link').count(),0);
 await button('Add step').click();await page.locator('.studio-dropdown:popover-open').waitFor();await page.keyboard.press('Escape');await page.locator('.studio-dropdown:popover-open').waitFor({state:'hidden'});await button('Add step').click();await page.locator('.studio-dropdown:popover-open').getByRole('button',{name:'Theory',exact:true}).click();
 assert.equal(await page.locator('.studio-step-strip .step-tile').count(),2);assert.equal(await page.locator('.studio-step-strip .step-link').count(),0);

 await page.locator('.studio-add').filter({hasText:'Add block'}).locator('summary').click();
 await page.locator('.studio-picker').getByRole('button',{name:'Do not confuse',exact:true}).click();
 const comparison=page.locator('.studio-comparison-editor');
 assert.equal(await comparison.locator('.comparison-cell').count(),2);
 assert.equal(await comparison.locator('.comparison-not-equal').textContent(),'≠');
 await comparison.getByLabel('Title 1',{exact:true}).fill('First');
 await comparison.getByLabel('Explanation 1',{exact:true}).fill('First definition');
 await comparison.getByLabel('Title 2',{exact:true}).fill('Second');
 await comparison.getByLabel('Explanation 2',{exact:true}).fill('Second definition');
 await comparison.getByRole('button',{name:'Choose icon 1',exact:true}).click();
 const iconPicker=page.locator('.studio-comparison-icon-picker:popover-open');
 await iconPicker.waitFor();
 await iconPicker.getByLabel('Search icons',{exact:true}).fill('scale');
 await iconPicker.getByRole('button',{name:'scale',exact:true}).click();
 assert.equal(await comparison.locator('[data-comparison-index="0"] .studio-comparison-icon .lucide-scale').count(),1);
 await comparison.locator('[data-comparison-index="0"]').hover();
 await comparison.locator('[data-comparison-index="0"]').getByRole('button',{name:'Move right',exact:true}).click();
 assert.equal(await comparison.getByLabel('Title 2',{exact:true}).inputValue(),'First');
 assert.equal(await comparison.locator('[data-comparison-index="1"] .studio-comparison-icon .lucide-scale').count(),1);
 await comparison.locator('[data-comparison-index="1"]').hover();
 await comparison.locator('[data-comparison-index="1"] .studio-comparison-grip').dragTo(comparison.locator('[data-comparison-index="0"]'));
 assert.equal(await comparison.getByLabel('Title 1',{exact:true}).inputValue(),'First');
 await comparison.getByRole('button',{name:'Add item',exact:true}).click();
 assert.equal(await comparison.locator('.comparison-cell').count(),3);
 const lastComparison=comparison.locator('[data-comparison-index="2"]');
 await lastComparison.hover();
 const deleteItem=lastComparison.locator('.studio-comparison-tools button').last();
 await deleteItem.click();assert.equal(await comparison.locator('.comparison-cell').count(),3);
 assert.equal(await deleteItem.getAttribute('data-delete-armed'),'true');
 await page.waitForTimeout(310);await deleteItem.click();assert.equal(await comparison.locator('.comparison-cell').count(),2);
 await page.screenshot({path:'qa/studio-comparison-inline.png',fullPage:true});
await button('Actions').click();await button('Back to drafts').click();await page.locator('.studio-hub-grid').waitFor();

 // Exercise a new guided draft, backup/recovery, and author a new resource pair.
 await page.goto('http://127.0.0.1:8765/#settings');await page.getByLabel('Text size',{exact:true}).selectOption('100');await page.getByLabel('High contrast',{exact:true}).uncheck();await page.getByLabel('Theme',{exact:true}).selectOption('light');await page.getByLabel('Reduce motion',{exact:true}).uncheck();
 await page.goto('http://127.0.0.1:8765/#studio');await page.locator('.studio-hub-grid button').first().click();await page.locator('.studio-wizard').waitFor();
 await page.getByLabel('Lesson title',{exact:true}).fill('Authoring test');await page.getByLabel('Content language',{exact:true}).selectOption('it');await page.getByLabel('Lesson title',{exact:true}).fill('Prova editor');await page.getByLabel('Content language',{exact:true}).selectOption('en');
 await button('Actions').click();await button('Knowledge base').click();await button('New concept').click();await page.getByLabel('Concept title',{exact:true}).fill('Synthetic concept');await page.getByLabel('Definition',{exact:true}).fill('Synthetic definition.');await page.getByLabel('Source',{exact:true}).selectOption('system');await page.getByLabel('Content language',{exact:true}).selectOption('it');await page.getByLabel('Concept title',{exact:true}).fill('Concetto sintetico');await page.getByLabel('Definition',{exact:true}).fill('Definizione sintetica.');await page.getByLabel('Content language',{exact:true}).selectOption('en');
 await button('Actions').click();await button('Question bank').click();await button('New question').click();await page.getByLabel('Question',{exact:true}).fill('Synthetic question?');await page.getByLabel('Assessed concept',{exact:true}).selectOption({label:'Synthetic concept'});await page.getByLabel('Option 1',{exact:true}).fill('Option one');await page.getByLabel('Option 2',{exact:true}).fill('Option two');await page.getByLabel('Answer explanation',{exact:true}).fill('Synthetic feedback.');await page.getByLabel('Content language',{exact:true}).selectOption('it');await page.getByLabel('Question',{exact:true}).fill('Domanda sintetica?');await page.getByLabel('Option 1',{exact:true}).fill('Opzione uno');await page.getByLabel('Option 2',{exact:true}).fill('Opzione due');await page.getByLabel('Answer explanation',{exact:true}).fill('Spiegazione sintetica.');await page.getByLabel('Content language',{exact:true}).selectOption('en');
 await page.locator('.studio-step-row').first().click();await page.getByLabel('Step title',{exact:true}).fill('Theory');await page.getByRole('button',{name:'Expand section',exact:true}).first().click();await page.getByRole('textbox',{name:'Text',exact:true}).fill('Synthetic lesson content');
 const writing=page.getByRole('textbox',{name:'Text',exact:true});await writing.evaluate(el=>{const r=document.createRange();r.setStart(el.firstChild,0);r.setEnd(el.firstChild,9);const s=window.getSelection();s.removeAllRanges();s.addRange(r);el.dispatchEvent(new KeyboardEvent('keyup',{key:'Shift',bubbles:true}))});
 await page.locator('.studio-contextual:popover-open').getByRole('button',{name:'Bold',exact:true}).click();
 assert.ok(await writing.locator('.studio-bold').count()>0);
 await writing.evaluate(el=>{const n=el.querySelector('.studio-bold').firstChild,r=document.createRange();r.selectNodeContents(n);const s=window.getSelection();s.removeAllRanges();s.addRange(r);el.dispatchEvent(new KeyboardEvent('keyup',{key:'Shift',bubbles:true}))});
 await page.locator('.studio-contextual:popover-open').getByRole('button',{name:'Create card',exact:true}).click();await page.getByLabel('Search cards',{exact:true}).fill('Synthetic concept');await page.locator('.studio-context-card').first().click();assert.ok(await writing.locator('[data-studio-ref]').count()>0);
await page.getByLabel('Content language',{exact:true}).selectOption('it');await page.getByLabel('Step title',{exact:true}).fill('Teoria');await page.getByRole('textbox',{name:'Text',exact:true}).fill('Contenuto sintetico');await page.getByLabel('Content language',{exact:true}).selectOption('en');
 await page.screenshot({path:'qa/studio-desktop.png',fullPage:true});
 const draftId=await page.evaluate(()=>location.hash.split('/')[1]);await page.reload();await page.locator('.studio-workspace').waitFor();const backed=await page.evaluate(id=>JSON.parse(localStorage.getItem('learning-cri-v01')).studioDrafts[id],draftId);assert.equal(backed.questions.length,1);assert.equal(backed.concepts.length,1);assert.equal(backed.title.it,'Prova editor');
 await page.goto('http://127.0.0.1:8765/#studio');await page.locator('input[accept*=".json"]').setInputFiles({name:'incomplete-draft.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...backed,id:'restored-fixture',lessonId:null}))});await page.locator('.studio-workspace').waitFor();assert.ok((await page.evaluate(()=>location.hash)).includes('restored-fixture'));
 // Fail a local save deliberately. The warning survives a language redraw and recovers on retry.
 await page.evaluate(()=>{window.originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='learning-cri-v01')throw new DOMException('test quota','QuotaExceededError');return window.originalSetItem.call(this,k,v)}});
 await page.getByLabel('Lesson title',{exact:true}).fill('Unsaved change');assert.equal(await page.locator('#studio-save-state').getAttribute('data-error'),'true');await page.getByLabel('Content language',{exact:true}).selectOption('it');assert.equal(await page.locator('#studio-save-state').getAttribute('data-error'),'true');
 await page.evaluate(()=>Storage.prototype.setItem=window.originalSetItem);await page.getByLabel('Lesson title',{exact:true}).fill('Ripristino');assert.equal(await page.locator('#studio-save-state').getAttribute('data-error'),'false');
 // Stale storage snapshot: do not overwrite a competing tab.
 const competing=await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('learning-cri-v01'));s.concurrentMarker='keep';const raw=JSON.stringify(s);localStorage.setItem('learning-cri-v01',raw);return raw});
 await page.getByLabel('Lesson title',{exact:true}).fill('Local conflict');assert.equal(await page.locator('#studio-save-state').getAttribute('data-error'),'true');assert.equal(await page.evaluate(()=>localStorage.getItem('learning-cri-v01')),competing);await page.reload();


 await page.setViewportSize({width:1280,height:800});
 await page.goto('http://127.0.0.1:8765/#manual');await page.getByRole('heading',{name:'Demo handbook'}).waitFor();
 await page.pdf({path:'qa/manual-a4.pdf',format:'A4',preferCSSPageSize:true});
 await page.goto('http://127.0.0.1:8765/#present/l1');await button('Continue').click();await page.getByText('2 / 3',{exact:true}).waitFor();
 await page.goto('http://127.0.0.1:8765/#import');
 const sample=structuredClone(demo);sample.id='local-test';sample.title={it:'Corso locale di prova',en:'Local test course'};sample.description=sample.title;sample.modules=[{id:'m1',title:{it:'Modulo di prova',en:'Test module'}}];sample.lessons.forEach(l=>l.moduleId='m1');sample.questions.forEach(q=>q.moduleId='m1');sample.sources=Object.fromEntries(Object.entries(sample.sources).map(([k,v])=>[k,{...v,file:'fixture.pdf',pages:'1'}]));
 await page.getByLabel('Course file (.json)',{exact:true}).setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(sample))});
 await button('Load course').click();await page.getByRole('heading',{name:'Local test course'}).waitFor();
 await page.reload();await page.getByRole('heading',{name:'Local test course'}).waitFor();
 await page.goto('http://127.0.0.1:8765/#course');await page.getByRole('heading',{name:'Test module',exact:true}).waitFor();
 await page.goto('http://127.0.0.1:8765/#import');page.once('dialog',d=>d.accept());await button('Remove local course').click();await page.getByRole('heading',{name:'Introduction to civil protection'}).waitFor();
 assert.equal(await page.evaluate(()=>localStorage.getItem('learning-cri-local-course-v1')),null);
 // Exercise the Reader 2.0 using synthetic/public fixture only.
 sample.readerPilot={schemaVersion:2,lessonId:'l1',terms:{system:{category:'concept',fields:[]},[sample.concepts[1].id]:{category:'concept',fields:[]}},steps:[
 {id:'theory',type:'theory',title:{it:'Teoria',en:'Pilot theory'},blocks:[{type:'rich',content:{it:[{text:'Il '},{ref:'system',label:'sistema'}],en:[{text:'The '},{ref:'system',label:'system'}]}},{type:'rich',content:{it:[{text:'Altro: '},{ref:sample.concepts[1].id,label:'secondo termine'}],en:[{text:'Another: '},{ref:sample.concepts[1].id,label:'second term'}]}},{type:'key-points',items:[{it:'Punto chiave',en:'Key point'}]},{type:'example',text:{it:'Esempio sintetico',en:'Synthetic example'}},{type:'comparison',items:[{title:{it:'Uno',en:'One'},text:{it:'Testo',en:'Text'}},{title:{it:'Due',en:'Two'},text:{it:'Testo',en:'Text'}}]},{type:'warning',text:{it:'Avviso',en:'Warning example'}},{type:'sequence',items:[{it:'Uno',en:'One'},{it:'Due',en:'Two'}]}]},
 {id:'checkpoint',type:'checkpoint',title:{it:'Verifica',en:'Pilot checkpoint'},question:'q1',recovery:{text:{it:'Rivedi il concetto',en:'Review this concept'},question:'q2'}},
 {id:'recap',type:'recap',title:{it:'Riepilogo',en:'Pilot recap'},blocks:[{type:'recap',items:[{it:'Riepilogo',en:'Recap'}]}]},
 {id:'final',type:'final',title:{it:'Test finale',en:'Final check'},questions:['q3','q4','q5']}]};
 await page.goto('http://127.0.0.1:8765/#import');
 await page.getByLabel('Course file (.json)',{exact:true}).setInputFiles({name:'pilot-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(sample))});
 await button('Load course').click();await page.getByRole('heading',{name:'Local test course'}).waitFor();
 await page.goto('http://127.0.0.1:8765/#settings');await page.getByLabel('Text size',{exact:true}).selectOption('100');
 await page.getByLabel('High contrast',{exact:true}).uncheck();await page.getByLabel('Theme',{exact:true}).selectOption('light');await page.getByLabel('Reduce motion',{exact:true}).uncheck();
 await page.goto('http://127.0.0.1:8765/#lesson/l1');
 await page.getByRole('heading',{name:'Pilot theory'}).waitFor();
 const readerWidths=await page.locator('.reader-step').evaluate(panel=>{const before=panel.getBoundingClientRect().width,body=panel.querySelector('.reader-step-content'),saved=[...body.childNodes];const tiny=document.createElement('p');tiny.textContent='Short';body.replaceChildren(tiny);const after=panel.getBoundingClientRect().width;body.replaceChildren(...saved);return {before,after}});assert.ok(Math.abs(readerWidths.before-readerWidths.after)<1,'Reader width must not depend on step content');
 assert.equal(await page.locator('.reader-step-header #step-title').innerText(),'Pilot theory');assert.equal(await page.locator('.lesson-view>.page-heading h1').evaluate(e=>getComputedStyle(e).textAlign),'center');assert.equal(await page.locator('.reader-step-content #step-title').count(),0);
 const active=page.locator('.reader-step .active-block');assert.equal(await active.count(),4);assert.equal(await active.locator('.block-symbol svg').count(),4);assert.equal(await page.locator('.reader-step .reader-sequence .sequence-piece').count(),2);
 const blockStyles=await active.evaluateAll(els=>els.map(e=>{const s=getComputedStyle(e);return {background:s.backgroundImage,blur:s.backdropFilter,ink:s.getPropertyValue('--block-ink').trim()}}));assert.ok(blockStyles.every(s=>s.background.includes('linear-gradient')&&s.blur.includes('blur')));assert.ok(new Set(blockStyles.map(s=>s.ink)).size>=4);
 const symbols=await active.locator('.block-symbol').evaluateAll(els=>els.map(e=>{const s=getComputedStyle(e);return {color:s.color,bg:s.backgroundColor,radius:parseFloat(s.borderTopLeftRadius),width:e.offsetWidth,height:e.offsetHeight}}));assert.ok(symbols.every(s=>s.color==='rgb(255, 255, 255)'&&s.radius>=s.width/2&&s.width===s.height));assert.ok(new Set(symbols.map(s=>s.bg)).size>=4);
 await page.screenshot({path:'qa/reader-atelier.png',fullPage:true});
 const progressBeforePrint=await page.evaluate(()=>localStorage.getItem('learning-cri-course-state/local-test/1'));
 await page.goto('http://127.0.0.1:8765/#course');await button('Print lesson').first().click();await page.locator('.lesson-print-preview').waitFor();
 assert.equal(await page.locator('[data-print-step]').count(),4);assert.ok(await page.getByText('Review this concept',{exact:true}).isVisible());assert.equal(await page.locator('.step-strip').count(),0);assert.equal(await page.locator('.term-pill').first().count(),0);
 await page.pdf({path:'qa/lesson-complete-a4.pdf',format:'A4',preferCSSPageSize:true});
 assert.equal(await page.evaluate(()=>localStorage.getItem('learning-cri-course-state/local-test/1')),progressBeforePrint);
 await page.goto('http://127.0.0.1:8765/#lesson/l1');await page.getByRole('heading',{name:'Pilot theory'}).waitFor();
 assert.ok(await page.locator('.step-track').evaluate(el=>{const a=el.getBoundingClientRect(),b=el.parentElement.getBoundingClientRect();return Math.abs(a.x+a.width/2-b.x-b.width/2)<2}),'stepper centred');
 assert.equal(await page.locator('.step-link').count(),3);assert.equal(await page.locator('.step-meta').count(),0);assert.ok(await page.locator('.step-tile.current').evaluate(e=>e.offsetWidth>document.querySelector('.step-tile:not(.current)').offsetWidth));
 assert.equal(await page.locator('.term-pill').first().evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');
 const baseline=await page.locator('.reader-paragraph .term-pill').first().evaluate(el=>{
   const html=document.documentElement,oldBg=html.dataset.termBackground,oldBorder=html.dataset.termBorder;
   const before=el.previousSibling,term=[...el.childNodes].find(n=>n.nodeType===Node.TEXT_NODE);
   const rect=n=>{const r=document.createRange();r.selectNodeContents(n);return r.getBoundingClientRect()};
   const results=[];for(const bg of ['false','true'])for(const border of ['false','true']){html.dataset.termBackground=bg;html.dataset.termBorder=border;const a=rect(before),b=rect(term);results.push({bg,border,delta:Math.abs(a.bottom-b.bottom)})}
   html.dataset.termBackground=oldBg;html.dataset.termBorder=oldBorder;return results;
 });assert.ok(baseline.every(x=>x.delta<=1),'term text baseline: '+JSON.stringify(baseline));
 assert.equal(await page.locator('.term-pill').first().evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
 assert.equal(await page.locator('.wb-accordion').count(),0);
 // Extend this synthetic reader page to exercise real scroll tracking.
 await page.locator('.reader-step').evaluate(e=>{for(let i=0;i<18;i++){const p=document.createElement('p');p.textContent='Synthetic reading paragraph for scroll and sticky navigation testing.';e.append(p)}});
 const nav=page.locator('.nav-next');
 assert.equal(await nav.evaluate(e=>getComputedStyle(e).position),'sticky');
 await nav.hover();await page.waitForTimeout(200);assert.ok(await nav.locator('.reader-nav-label').evaluate(e=>Number(getComputedStyle(e).opacity)>.9));
 await page.evaluate(()=>window.scrollTo(0,0));
 assert.equal(await page.locator('.step-tile').count(),4);assert.equal(await page.locator('.step-tile').first().innerText(),'');assert.equal(await page.getByRole('radio').count(),0);
 await page.locator('.term-pill').first().click();await page.getByRole('dialog').waitFor();
 assert.equal(await page.locator('.concept-popover').evaluate(e=>getComputedStyle(e).position),'absolute');
 assert.ok(await page.locator('.concept-popover').evaluate(e=>getComputedStyle(e).backgroundColor.includes('0.78')&&getComputedStyle(e).backdropFilter.includes('blur')));
 assert.equal(await page.locator('.concept-popover>.term-category').count(),0);
 assert.equal(await page.locator('.popover-title').innerText(),'Concept');
 assert.ok(await page.locator('.popover-head').evaluate(e=>{const a=e.getBoundingClientRect(),b=e.parentElement.getBoundingClientRect();return Math.abs(a.width-b.width)<=2&&Math.abs(a.top-b.top)<=1&&getComputedStyle(e).backgroundColor!=='rgba(0, 0, 0, 0)'}),'solid flush title bar');
 assert.equal(await page.locator('.popover-footer .popover-library').evaluate(e=>e.tagName),'A');
 await page.locator('.popover-source summary').click();assert.equal(await page.locator('.popover-source').getAttribute('open'),'');
 await page.locator('.popover-source summary').click();
 await page.screenshot({path:'qa/concept-card-solid.png'});
 const beforeScroll=await page.locator('.concept-popover').boundingBox(), oldY=await page.evaluate(()=>scrollY);
 await page.evaluate(()=>window.scrollBy(0,80));const delta=await page.evaluate(y=>scrollY-y,oldY);
 assert.ok(delta>0,'document can scroll');const afterScroll=await page.locator('.concept-popover').boundingBox();
 assert.ok(Math.abs((beforeScroll.y-afterScroll.y)-delta)<2,'unpin follows document scroll');
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.getByRole('button',{name:'Pin card',exact:true}).click();
 assert.equal(await page.locator('.concept-popover').evaluate(e=>getComputedStyle(e).position),'fixed');
 const pinPos=await page.locator('.concept-popover').boundingBox();
 await page.evaluate(()=>window.scrollBy(0,400));const pinScrolled=await page.locator('.concept-popover').boundingBox();assert.ok(Math.abs(pinScrolled.y-pinPos.y)<2,'pin stays fixed during scroll');
 const rail=await nav.boundingBox();assert.ok(Math.abs(rail.y+rail.height/2-400)<4,'sticky navigation remains centred');
 const textBox=await page.locator('.popover-content>p').first().boundingBox();const beforeTextDrag=await page.locator('.concept-popover').boundingBox();
 await page.mouse.move(textBox.x+4,textBox.y+textBox.height/2);await page.mouse.down();await page.mouse.move(textBox.x+Math.min(textBox.width-4,90),textBox.y+textBox.height/2,{steps:5});await page.mouse.up();
 const afterTextDrag=await page.locator('.concept-popover').boundingBox();assert.ok(Math.abs(beforeTextDrag.x-afterTextDrag.x)<2&&Math.abs(beforeTextDrag.y-afterTextDrag.y)<2,'body drag must not move card');assert.ok(await page.locator('.popover-body').evaluate(e=>getComputedStyle(e).userSelect==='text'));
 const handle=await page.locator('.popover-head').boundingBox();await page.mouse.move(handle.x+4,handle.y+handle.height/2);await page.mouse.down();await page.mouse.move(handle.x+64,handle.y+handle.height/2,{steps:5});await page.mouse.up();const dragged=await page.locator('.concept-popover').boundingBox();assert.ok(Math.abs(dragged.x-pinScrolled.x)>15,'mouse drag moves pinned card');
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.locator('.popover-head').focus();await page.keyboard.press('ArrowLeft');
 const movedPos=await page.locator('.concept-popover').boundingBox();
 assert.ok(movedPos.x<dragged.x,'keyboard moves pinned card');
 const beforeUnpin=await page.locator('.concept-popover').boundingBox();
 await page.getByRole('button',{name:'Unpin card',exact:true}).click();
 assert.equal(await page.locator('.concept-popover').evaluate(e=>getComputedStyle(e).position),'absolute');
 const afterUnpin=await page.locator('.concept-popover').boundingBox();assert.ok(Math.abs(beforeUnpin.x-afterUnpin.x)<2&&Math.abs(beforeUnpin.y-afterUnpin.y)<2,'unpin preserves position');
 await page.mouse.move(2,2);await page.getByRole('dialog').waitFor({state:'detached'});
 await page.locator('.term-pill').first().click();await page.locator('.concept-popover').waitFor();await page.locator('.concept-popover .popover-pin').click();
 const firstCard=page.locator('.concept-popover[data-concept="system"]');
 await firstCard.locator('.popover-head').focus();for(let i=0;i<12;i++)await page.keyboard.press('Shift+ArrowRight');
 await page.locator('.term-pill').nth(1).click();await page.locator('.concept-popover[data-pinned=false]').waitFor();assert.equal(await page.locator('.concept-popover').count(),2);
 await page.locator('.concept-popover[data-pinned=false] .popover-pin').click();assert.equal(await page.locator('.concept-popover[data-pinned=true]').count(),2);
 await page.keyboard.press('Escape');assert.equal(await page.locator('.concept-popover[data-pinned=true]').count(),1);await firstCard.locator('.popover-close').click();assert.equal(await page.locator('.concept-popover').count(),0);

 
 await page.screenshot({path:'qa/reader-theory.png',fullPage:true});
 const motionFrames=await page.locator('.nav-next').evaluate(async e=>{
 const positions=()=>{const t=document.querySelector('.step-track').getBoundingClientRect();return [...document.querySelectorAll('.step-tile')].map(n=>{const r=n.getBoundingClientRect();return [r.x+r.width/2-t.x,r.y+r.height/2-t.y]})};
 const width=()=>document.querySelector('.step-track').getBoundingClientRect().width;
 const before=positions(),beforeWidth=width();
 const outgoing=document.querySelector('.reader-step-content'),panel=outgoing.closest('.reader-step');e.click();
 const panelBefore={opacity:getComputedStyle(panel).opacity,animations:panel.getAnimations().length,background:getComputedStyle(panel).backgroundColor};
 const fadeOut=outgoing.getAnimations().find(a=>a.effect.getKeyframes().some(f=>f.opacity==='0'||f.opacity===0));
 if(!fadeOut)throw Error('missing outgoing opacity animation');const fadeFrames=fadeOut.effect.getKeyframes();
 await fadeOut.finished;while(outgoing.isConnected)await new Promise(r=>setTimeout(r,5));
 const newPanel=document.querySelector('.reader-step');const panelAfter={opacity:getComputedStyle(newPanel).opacity,animations:newPanel.getAnimations().length,background:getComputedStyle(newPanel).backgroundColor};
 const fadeIn=document.querySelector('.reader-step-content').getAnimations().find(a=>a.animationName==='reader-fade-in');if(!fadeIn)throw Error('missing incoming opacity animation');
 const incomingFrames=fadeIn.effect.getKeyframes();
 const snapshot=selector=>{const tile=document.querySelector(selector),glyph=tile.querySelector('.icon');return {ring:getComputedStyle(tile,'::before').animationName,button:getComputedStyle(tile).animationName,tiles:tile.getAnimations().filter(a=>a.effect.target===tile&&!a.effect.pseudoElement&&a.effect.getKeyframes().some(f=>f.minInlineSize)).map(a=>a.effect.getKeyframes()),glyph:glyph.getAnimations().filter(a=>a.effect.getKeyframes().some(f=>f.inlineSize)).map(a=>a.effect.getKeyframes())}};
 const enter=snapshot('.step-tile.current'),leave=snapshot('.step-tile.step-depart'),frames=[];
 for(const delay of [0,70,70,160]){await new Promise(r=>setTimeout(r,delay));frames.push({centres:positions(),width:width()})}
 return {enter,leave,before,beforeWidth,frames,fadeFrames,incomingFrames,panelBefore,panelAfter};
 });
 assert.ok(motionFrames.frames.every(f=>Math.abs(f.width-motionFrames.beforeWidth)<.5&&f.centres.every((p,i)=>p.every((v,k)=>Math.abs(v-motionFrames.before[i][k])<.75))),'fixed step centres and track width throughout transition: '+JSON.stringify(motionFrames.frames));
 assert.equal(motionFrames.panelBefore.opacity,'1');assert.equal(motionFrames.panelAfter.opacity,'1');assert.equal(motionFrames.panelBefore.animations,0);assert.equal(motionFrames.panelAfter.animations,0);assert.equal(motionFrames.panelBefore.background,motionFrames.panelAfter.background);
 assert.ok([motionFrames.fadeFrames,motionFrames.incomingFrames].every(fs=>fs.every(f=>!('transform' in f)&&!('translate' in f))),'reader transition opacity only');
 assert.equal(motionFrames.enter.ring,'none');assert.equal(motionFrames.leave.ring,'none');
 assert.equal(motionFrames.enter.button,'none');assert.equal(motionFrames.leave.button,'none');
 for(const [key,from,to,iconFrom,iconTo] of [['enter',44,56,20,28],['leave',56,44,28,20]]){
   const f=motionFrames[key];assert.equal(f.tiles.length,1);assert.equal(f.glyph.length,1);
   const near=(a,b)=>Math.abs(parseFloat(a)-b)<1;
   assert.ok(near(f.tiles[0][0].minInlineSize,from)&&near(f.tiles[0].at(-1).minInlineSize,to),'tile size interpolation '+key);
   assert.ok(near(f.glyph[0][0].inlineSize,iconFrom)&&near(f.glyph[0].at(-1).inlineSize,iconTo),'glyph size interpolation '+key);
 }
 await page.getByRole('heading',{name:'Pilot checkpoint'}).waitFor();
 assert.ok(await page.locator('.step-link').first().evaluate(e=>e.classList.contains('completed')));
 const solid=await page.locator('.step-tile.current').evaluate(e=>{const s=getComputedStyle(e),c=getComputedStyle(document.querySelector('.step-tile.completed:not(.current)'));return {bg:s.backgroundColor,ink:s.color,completedBg:c.backgroundColor,completedInk:c.color,completedBorder:c.borderTopColor,completedBorderWidth:c.borderTopWidth,ring:getComputedStyle(e,'::before').content,shadow:s.boxShadow}});assert.equal(solid.bg,'rgb(181, 29, 53)');assert.equal(solid.ink,'rgb(255, 255, 255)');assert.equal(solid.ring,'none');assert.equal(solid.shadow,'none');assert.notEqual(solid.completedBg,solid.bg);assert.notEqual(solid.completedInk,solid.ink);assert.equal(solid.completedBorderWidth,'0px');assert.equal(solid.completedBg,'rgb(255, 255, 255)');
 const steps=page.locator('.step-tile');assert.ok(await steps.evaluateAll(els=>els.every(e=>{const s=getComputedStyle(e);return s.borderTopWidth==='0px'&&s.filter==='drop-shadow(rgb(0, 0, 0) 0px 0px 3px)'})));
 const previous=page.locator('.step-tile.completed:not(.current)').first();const centres=()=>steps.evaluateAll(els=>els.map(e=>{const r=e.getBoundingClientRect();return r.x+r.width/2}));const beforeHover=await centres();await previous.hover();await page.waitForTimeout(320);assert.ok(await previous.evaluate(e=>e.offsetWidth===56&&getComputedStyle(e.querySelector('.icon')).inlineSize==='28px'&&getComputedStyle(e).borderTopWidth==='0px'));assert.ok((await centres()).every((v,i)=>Math.abs(v-beforeHover[i])<.75));await page.locator('.reader-step-header').hover();await page.waitForTimeout(320);
 assert.ok(await page.locator('.reader-step-content').evaluate(e=>e.classList.contains('step-enter')));
 // Force a wrong answer and then answer the alternate recovery question.
 const checkOrder=await page.locator('.reader-step .quiz-options input').evaluateAll(es=>es.map(e=>e.value));await page.reload();assert.deepEqual(await page.locator('.reader-step .quiz-options input').evaluateAll(es=>es.map(e=>e.value)),checkOrder);await page.locator('.reader-step input[type=radio][value="'+((sample.questions[0].correct+1)%sample.questions[0].options.length)+'"]').check();
 await button('Check').click();await page.locator('.answer-outcome.failure.is-new').waitFor();
 assert.ok(await page.locator('.answer-outcome.failure .outcome-symbol').evaluate(e=>{const s=getComputedStyle(e),p=getComputedStyle(e,'::after');return s.backgroundColor==='rgb(185, 28, 60)'&&s.boxShadow!=='none'&&p.animationName==='reader-outcome-pulse'&&p.animationIterationCount==='2'}),'strong failure badge and finite glow pulse');
 assert.equal(await page.locator('.answer-outcome.failure .outcome-label').innerText(),'Incorrect!');assert.ok(await page.locator('.feedback').evaluate(e=>{const s=getComputedStyle(e);return s.borderTopWidth==='0px'&&s.backgroundColor==='rgba(0, 0, 0, 0)'&&s.paddingTop==='0px'}),'flat explanation');assert.ok(await page.locator('.feedback-footer .popover-source').count());await page.screenshot({path:'qa/reader-answer-failure.png'});
 await page.reload();await page.locator('.answer-outcome.failure').waitFor();assert.equal(await page.locator('.answer-outcome.is-new').count(),0);await button('Continue').click();await page.locator('.reader-step').getByText('Review this concept',{exact:true}).waitFor();
 await page.reload();await page.locator('.reader-step').getByText('Review this concept',{exact:true}).waitFor();
 await page.locator('.reader-step input[type=radio][value="'+sample.questions[1].correct+'"]').check();await button('Check').click();await page.locator('.answer-outcome.success.is-new').waitFor();assert.equal(await page.locator('.answer-outcome.success .outcome-label').innerText(),'Correct!');assert.ok(await page.locator('.answer-outcome.success .outcome-symbol').evaluate(e=>getComputedStyle(e).backgroundColor==='rgb(22, 118, 68)'));await page.screenshot({path:'qa/reader-answer-success.png'});
 await button('Continue').click();await page.getByRole('heading',{name:'Pilot recap'}).waitFor();
 await button('Continue').click();
 const seenFinal=[],givenFinal=[];
 for(let i=0;i<3;i++){
   await page.locator('[data-final-question="'+i+'"]').waitFor();assert.equal(await page.locator('.nav-next').count(),0);
   const id=await page.locator('.reader-step .quiz-options').getAttribute('data-question-id'),q=sample.questions.find(q=>q.id===id);seenFinal.push(id);const picked=i===1?(q.correct+1)%q.options.length:q.correct;givenFinal.push({q,picked});const order=await page.locator('.reader-step .quiz-options input').evaluateAll(es=>es.map(e=>e.value));await page.reload();assert.equal(await page.locator('.reader-step .quiz-options').getAttribute('data-question-id'),id);assert.deepEqual(await page.locator('.reader-step .quiz-options input').evaluateAll(es=>es.map(e=>e.value)),order);await page.locator('.reader-step input[type=radio][value="'+picked+'"]').check();await button('Confirm answer').click();
   assert.equal(await page.locator('.answer-outcome').count(),0);
   if(i<2){await page.locator('[data-final-question="'+(i+1)+'"]').waitFor();assert.equal(await page.locator('.feedback').count(),0);assert.equal(await page.locator('.answer-outcome').count(),0)}
 }
 await page.getByRole('heading',{name:'Lesson result'}).waitFor();
 assert.deepEqual([...seenFinal].sort(),['q3','q4','q5']);assert.deepEqual(await page.locator('.review-prompt').allTextContents(),givenFinal.map(x=>x.q.prompt.en));assert.equal(await page.locator('.review-score-count').innerText(),'2 / 3');assert.equal(await page.locator('.review-card').count(),3);assert.equal(await page.locator('.review-card.is-incorrect').count(),1);assert.equal(await page.locator('.review-card.is-correct').count(),2);assert.equal(await page.locator('.review-solution').count(),1);assert.equal(await page.locator('.review-card.is-incorrect .review-answer:not(.review-solution) .review-answer-text>span:last-child').innerText(),givenFinal[1].q.options[givenFinal[1].picked].en);assert.equal(await page.locator('.review-solution .review-answer-text>span:last-child').innerText(),givenFinal[1].q.options[givenFinal[1].q.correct].en);assert.equal(await page.locator('.review-card .feedback-footer,.review-card .popover-source').count(),0);assert.equal(await page.locator('.reader-step-header .review-score-count').innerText(),'2 / 3');assert.equal(await page.locator('.reader-step-header .reader-step-heading h2').innerText(),'Final check');assert.equal(await page.locator('.reader-step-header .reader-step-subtitle').innerText(),'Lesson result');assert.ok(await page.locator('.reader-step-header').evaluate(e=>{const h=e.querySelector('.reader-step-heading').getBoundingClientRect(),s=e.querySelector('.review-score').getBoundingClientRect();return s.x>=h.x+h.width-1&&getComputedStyle(e).backgroundImage===getComputedStyle(document.querySelector('.topbar')).backgroundImage}),'score aligned right in shared gradient header');assert.ok(await page.locator('.reader-step-header .metric-ring').evaluate(e=>{
 const center=e.querySelector('.ring-center'),number=center.querySelector('strong'),previous=number.textContent;number.textContent='100';
 const rects=[...center.children].map(n=>n.getBoundingClientRect());const t={left:Math.min(...rects.map(r=>r.left)),right:Math.max(...rects.map(r=>r.right))},c=center.getBoundingClientRect();
 const clearance=Math.min(t.left-c.left,c.right-t.right);number.textContent=previous;
 return e.getBoundingClientRect().width>=88&&clearance>=8;
 }),'100% fits inside score ring with at least 8px side clearance');await page.screenshot({path:'qa/reader-result-compact.png',fullPage:true});
 await page.reload();await page.getByRole('heading',{name:'Lesson result'}).waitFor();assert.equal(await page.locator('.review-score-count').innerText(),'2 / 3');assert.equal(await page.locator('.review-card').count(),3);
 await page.goto('http://127.0.0.1:8765/#settings');
 await page.getByLabel('Show term backgrounds',{exact:true}).check();await page.getByLabel('Show term borders',{exact:true}).check();await page.reload();
 assert.ok(await page.getByLabel('Show term backgrounds',{exact:true}).isChecked());assert.ok(await page.getByLabel('Show term borders',{exact:true}).isChecked());
 await page.goto('http://127.0.0.1:8765/#lesson/l1');await page.locator('.step-tile').first().click();
 assert.notEqual(await page.locator('.term-pill').first().evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');assert.notEqual(await page.locator('.term-pill').first().evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');
 await page.goto('http://127.0.0.1:8765/#settings');await page.getByLabel('Show term backgrounds',{exact:true}).uncheck();await page.getByLabel('Show term borders',{exact:true}).uncheck();await page.getByLabel('Reduce motion',{exact:true}).check();await page.getByLabel('Text size',{exact:true}).selectOption('200');await page.getByLabel('High contrast',{exact:true}).check();await page.getByLabel('Theme',{exact:true}).selectOption('dark');
 await page.goto('http://127.0.0.1:8765/#lesson/l1');await page.locator('.step-tile').first().click();
 await page.setViewportSize({width:320,height:800});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'reader reflows at 320px/200%');
 await page.locator('.term-pill').first().click();await page.getByRole('dialog').waitFor();
 assert.ok(await page.evaluate(()=>{const r=document.querySelector('.concept-popover').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1}));
 await page.screenshot({path:'qa/reader-popover-mobile.png',fullPage:true});
 await page.keyboard.press('Escape');

 // Visual gallery uses the same validated components as imported lessons.
 await page.setViewportSize({width:1280,height:800});
 await page.goto('http://127.0.0.1:8765/#settings');
 await page.getByLabel('Text size',{exact:true}).selectOption('100');
 await page.getByLabel('High contrast',{exact:true}).uncheck();
 await page.getByLabel('Theme',{exact:true}).selectOption('light');
 await page.getByLabel('Reduce motion',{exact:true}).uncheck();
 await page.goto('http://127.0.0.1:8765/#reader-gallery');
 await page.getByRole('heading',{name:'Reader component gallery',exact:true}).waitFor();
 const gallery=page.locator('.reader-gallery-page .lesson-document.screen-only');
 assert.equal(await gallery.locator('.visual-gallery-section').count(),21);
 assert.equal(await gallery.locator('[data-gallery-group]').count(),5);
 for(const id of ['rich','heading','list-unordered','list-ordered','key-points','comparison','example','warning','sequence','recap','table','image'])assert.equal(await gallery.locator('[data-sample="'+id+'"]').count(),1);
 assert.equal(await gallery.locator('[data-sample="rich"] .reader-paragraph strong').count(),1);
 assert.equal(await gallery.locator('[data-sample="rich"] .reader-paragraph em').count(),1);
 assert.equal(await gallery.locator('[data-sample="list-unordered"] ul.reader-content-list').count(),1);
 assert.equal(await gallery.locator('[data-sample="list-ordered"] ol.reader-content-list').count(),1);
 assert.equal(await gallery.locator('[data-sample="list-ordered"] ol.reader-content-list').evaluate(el=>getComputedStyle(el).listStyleType),'decimal');
 assert.equal(await gallery.locator('[data-sample="list-unordered"] ul.reader-content-list').evaluate(el=>getComputedStyle(el).listStyleType),'disc');
 await page.getByRole('button',{name:/Study aids/}).click();
 assert.ok(await page.locator('#gallery-group-learning').evaluate(el=>document.activeElement===el),'category navigation moves keyboard focus');
 assert.equal(await gallery.locator('[data-visual]').count(),9);
 const split=gallery.locator('[data-sample="comparison"] .block-comparison');
 assert.equal(await split.locator('.comparison-intro').count(),0);
 assert.equal(await split.locator('.comparison-cell').count(),2);
 assert.equal(await split.locator('.comparison-not-equal').textContent(),'≠');
 assert.equal(await split.locator('.comparison-concept-icon svg').count(),2);
 assert.ok(await split.evaluate(el=>{const symbol=el.querySelector('.block-symbol').getBoundingClientRect(),body=el.querySelector('.reader-comparison').getBoundingClientRect(),header=el.querySelector('.comparison-header').getBoundingClientRect();return Math.abs(body.left-symbol.left)<2&&body.top>=Math.max(symbol.bottom,header.bottom)}),'comparison spans both header columns');
 const seq=gallery.locator('[data-sample="sequence"] .reader-sequence');
 assert.equal(await seq.locator('.sequence-piece').count(),7);
 assert.equal(await seq.locator('.sequence-piece').first().getAttribute('data-inlet'),'none');
 assert.equal(await seq.locator('.sequence-piece').last().getAttribute('data-outlet'),'none');
 assert.equal(await gallery.locator('[data-sample="sequence"] .active-block').count(),0);
 await seq.evaluate(el=>el.style.inlineSize='min(100%,32rem)');
 await page.waitForFunction(()=>{const el=document.querySelector('.gallery-catalog.screen-only .reader-sequence');return Number(el.dataset.columns)>1&&Number(el.dataset.columns)<7});
 assert.ok(await seq.locator('[data-outlet="bottom"]').count()>0);
 await seq.evaluate(el=>el.style.removeProperty('inline-size'));
 const styledTable=gallery.locator('[data-sample="table"] .reader-table');
 assert.equal(await styledTable.getAttribute('data-striped'),'true');
 assert.equal(await styledTable.locator('tbody tr').count(),5);
 const stripes=await styledTable.locator('tbody tr').evaluateAll(rows=>rows.map(row=>getComputedStyle(row.cells[0]).backgroundColor));
 assert.notEqual(stripes[0],stripes[1]);
 for(const i of [0,1]){
  const row=styledTable.locator('tbody tr').nth(i);
  await row.hover();
  const colors=await row.evaluate(row=>[...row.cells].map(cell=>getComputedStyle(cell).backgroundColor));
  assert.equal(new Set(colors).size,1,'hover highlights every cell of the row');
  assert.notEqual(colors[0],stripes[i],'hover overrides both regular and striped rows');
 }
 const warning=gallery.locator('[data-sample="warning"] .block-symbol');
 assert.equal(await warning.evaluate(el=>getComputedStyle(el).animationIterationCount),'infinite');
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await warning.evaluate(el=>getComputedStyle(el).animationName),'none');
 await page.emulateMedia({reducedMotion:'no-preference'});
 const timeline=gallery.locator('[data-visual="timeline"]');
 assert.equal(await timeline.locator('.visual-timeline-marker svg').count(),3);
 const timelineMarkers=await timeline.locator('.visual-timeline-marker').evaluateAll(markers=>markers.map(el=>{
  const style=getComputedStyle(el),rect=el.getBoundingClientRect();
  const ref=document.createElement('span');ref.className='step-tile completed studio-step-row current';el.parentElement.append(ref);
  const selected=getComputedStyle(ref),bg=selected.backgroundColor,ink=selected.color;ref.remove();
  return {square:Math.abs(rect.width-rect.height)<.5,round:parseFloat(style.borderTopLeftRadius)>=rect.width/2,bg:style.backgroundColor,ink:style.color,expectedBg:bg,expectedInk:ink,shadow:style.boxShadow,filter:style.filter,border:style.borderTopWidth};
 }));
 assert.ok(timelineMarkers.every(m=>m.square&&m.round&&m.bg===m.expectedBg&&m.ink===m.expectedInk&&m.shadow==='none'&&m.filter==='none'&&m.border==='0px'),'timeline markers match selected studio steps without shadows');
 assert.equal(await timeline.locator('.lucide-notebook-pen').count(),1);
 assert.equal(await timeline.locator('.lucide-workflow').count(),1);
 assert.equal(await timeline.locator('.lucide-clipboard-check').count(),1);
 const plan=gallery.locator('[data-visual="site-plan"]');
 await plan.getByRole('button',{name:'3. Area A',exact:true}).click();
 assert.equal(await plan.getByRole('button',{name:'3. Area A',exact:true}).getAttribute('aria-pressed'),'true');
 assert.match(await plan.locator('.visual-plan-info').textContent(),/Demo space A/);
 const flow=gallery.locator('[data-visual="flowchart"]');
 await flow.getByRole('button',{name:'No, review',exact:true}).click();
 assert.match(await flow.locator('.visual-flow-current h4').textContent(),/Review/);
 await flow.getByRole('button',{name:'Back',exact:true}).click();
 assert.match(await flow.locator('.visual-flow-current h4').textContent(),/Check/);
 const calc=gallery.locator('[data-visual="formula"]');
 await calc.locator('input').first().fill('4');
 assert.equal(await calc.locator('output').textContent(),'20 people');
 await calc.locator('input').first().fill('0');
 assert.equal(await calc.locator('output').textContent(),'Invalid value');
 await calc.locator('input').first().fill('3');
 const zoom=gallery.locator('.visual-zoom').first();
 await zoom.click();await page.locator('dialog.visual-image-dialog').waitFor();
 await page.keyboard.press('Escape');
 await page.locator('dialog.visual-image-dialog').waitFor({state:'detached'});
 assert.ok(await zoom.evaluate(el=>document.activeElement===el),'image dialog restores focus');
 const match=gallery.locator('[data-visual="matching"]');
 for(const [i,v] of ['a','b','c'].entries())await match.locator('select').nth(i).selectOption(v);
 await match.getByRole('button',{name:'Check',exact:true}).click();
 assert.equal(await match.locator('.visual-status').getAttribute('data-outcome'),'success');
 const order=gallery.locator('[data-visual="ordering"]');
 await order.getByRole('button',{name:'Move up: Define the objective',exact:true}).click();
 await order.getByRole('button',{name:'Move up: Define the objective',exact:true}).click();
 await order.getByRole('button',{name:'Move up: Complete the exercise',exact:true}).click();
 await order.getByRole('button',{name:'Check',exact:true}).click();
 assert.equal(await order.locator('.visual-status').getAttribute('data-outcome'),'success');
 await page.screenshot({path:'qa/reader-components-desktop.png',fullPage:true});
 await page.emulateMedia({media:'print'});
 assert.equal(await page.locator('.reader-gallery-page .print-only [data-gallery-group]').count(),5);
 assert.equal(await page.locator('.reader-gallery-page .print-only [data-sample]').count(),21);
 const printGallery=page.locator('.reader-gallery-page .gallery-catalog.print-only');
 assert.equal(await printGallery.locator('[data-sample="key-points"] h3').count(),1);
 assert.equal(await printGallery.locator('[data-sample="ordering"] ol').evaluate(el=>getComputedStyle(el).listStyleType),'decimal');
 assert.equal(await printGallery.locator('img').count(),3);
 assert.ok(await printGallery.locator('img').evaluateAll(async imgs=>{await Promise.all(imgs.map(img=>img.decode()));return imgs.every(img=>img.complete&&img.naturalWidth>0)}),'all print images decode');
 assert.ok(await page.locator('.reader-gallery-page .print-only .visual-solutions').first().isVisible());
 await page.pdf({path:'qa/reader-components.pdf',format:'A4',printBackground:true});
 await page.emulateMedia({media:'screen'});
 await page.goto('http://127.0.0.1:8765/#settings');
 await page.getByLabel('Text size',{exact:true}).selectOption('200');
 await page.getByLabel('High contrast',{exact:true}).check();
 await page.getByLabel('Theme',{exact:true}).selectOption('dark');
 await page.goto('http://127.0.0.1:8765/#reader-gallery');
 await page.setViewportSize({width:320,height:800});
 await page.waitForFunction(()=>document.querySelector('.gallery-catalog.screen-only .reader-sequence')?.dataset.columns==='1');
 assert.equal(await gallery.locator('.reader-sequence [data-outlet="bottom"]').count(),6);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'visual gallery reflows at 320px/200%');
 await page.screenshot({path:'qa/reader-components-mobile-contrast.png',fullPage:true});

 assert.deepEqual(errors,[],'no page errors');
 console.log('PASS: real browser smoke, responsive reflow, language, contrast, quiz, draft and PDF generation');
}finally{await browser?.close();server.kill()}

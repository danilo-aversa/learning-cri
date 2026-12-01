import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {galleryComponents} from '../src/application-ui-registry.js';
const base='http://127.0.0.1:8779/',server=spawn('python3',['-m','http.server','8779','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});let browser;
try{
 for(let i=0;i<60;i++){try{if((await fetch(base+'design-system.html')).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
 await mkdir('qa/design-system',{recursive:true});browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],external=[];
 page.on('pageerror',e=>errors.push(String(e)));await page.route(url=>url.origin!==new URL(base).origin,r=>{external.push(r.request().url());return r.abort()});
 await page.goto(base+'design-system.html');await page.locator('.ui-gallery-specimen').first().waitFor();
 const ids=await page.locator('[data-ui-specimen]').evaluateAll(nodes=>nodes.map(n=>n.dataset.uiSpecimen));assert.deepEqual(ids,galleryComponents.map(c=>c.id));
 const sample=id=>page.locator('[data-ui-specimen="'+id+'"]'),pref=key=>page.locator('[data-gallery-pref="'+key+'"]');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))});
 await settle();
 const button=sample('commands').getByRole('button',{name:'Salva',exact:true});await button.click();assert.equal(await page.locator('#qa-action-result').textContent(),'Save');assert.equal(await button.locator('svg.lucide').count(),1);
 assert.ok(await sample('commands').getByRole('button',{name:'Pubblica',exact:true}).isDisabled());
 const forward=sample('commands').getByRole('button',{name:'Continua',exact:true});assert.equal(await forward.getAttribute('data-command-icon-side'),'end');assert.equal(await forward.locator('svg').evaluate(e=>getComputedStyle(e).order),'1');
 const search=sample('search').getByRole('searchbox',{name:'Cerca esempio',exact:true});await search.fill('  Test  ');await search.press('Enter');assert.equal(await page.locator('#qa-action-result').textContent(),'Test');
 const picker=sample('course-picker').locator('.cri-type-picker').first();await picker.locator('summary').click();await picker.getByRole('searchbox').fill('tssa');await picker.getByRole('searchbox').press('Enter');await page.waitForFunction(()=>document.querySelector('[data-ui-specimen="course-picker"] summary').getAttribute('aria-label').includes('TSSA'));assert.equal(await picker.locator('.cri-type-option').count(),0);
 const step=sample('stepper').getByRole('button',{name:'Edizioni',exact:true});await step.click();assert.equal(await step.getAttribute('aria-current'),'page');assert.ok(await sample('stepper').getByRole('button',{name:'Impostazioni',exact:true}).isDisabled());
 const disclosure=sample('accordion').locator('summary').first();await disclosure.focus();await page.keyboard.press('Enter');assert.equal(await disclosure.locator('..').getAttribute('open'),'');
 const multiline=sample('fields').getByRole('textbox',{name:'Descrizione multilinea',exact:true}),short=sample('fields').getByRole('textbox',{name:'Descrizione breve',exact:true});
 await settle();assert.equal(await short.getAttribute('data-control-single-line'),'true');assert.equal(await multiline.getAttribute('data-control-single-line'),'false');assert.equal(await page.locator('#qa-didactic').getAttribute('data-control-single-line'),null);
 const invalid=sample('fields').getByRole('textbox',{name:'Valore non valido',exact:true});assert.equal(await invalid.getAttribute('aria-invalid'),'true');
 const feedback=sample('feedback');await feedback.getByRole('button',{name:'Loading inline',exact:true}).click();await feedback.locator('[data-loading-state=inline]').waitFor();await feedback.getByRole('button',{name:'Loading inline',exact:true}).click();await feedback.locator('[data-loading-state]').waitFor({state:'detached'});
 await feedback.getByRole('button',{name:'Loading pagina',exact:true}).click();await page.locator('body[data-page-loading=true]').waitFor();await feedback.getByRole('button',{name:'Loading pagina',exact:true}).click();await page.locator('body[data-page-loading=true]').waitFor({state:'detached'});
 await pref('category').selectOption('search');assert.equal(await page.locator('[data-ui-specimen]').count(),1);await page.getByRole('searchbox',{name:'Cerca esempio'}).fill('Filtered');await page.getByRole('searchbox',{name:'Cerca esempio'}).press('Enter');assert.equal(await page.locator('#qa-action-result').textContent(),'Filtered');await pref('category').selectOption('all');
 const geometry=async(width,scale,theme,language,contrast)=>{await page.setViewportSize({width,height:900});await pref('language').selectOption(language);await pref('theme').selectOption(theme);await pref('scale').selectOption(scale);await pref('contrast').setChecked(contrast);await settle();const sizes=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth,offenders:[...document.querySelectorAll('.ui-gallery-specimen,.ui-gallery-demo,.page-heading,.topbar')].filter(e=>e.getBoundingClientRect().right>document.documentElement.clientWidth+2).map(e=>e.className)}));assert.ok(sizes.scroll<=sizes.client+2,'horizontal overflow '+JSON.stringify({width,scale,theme,language,contrast,sizes}));assert.deepEqual(sizes.offenders,[]);await page.screenshot({path:'qa/design-system/'+width+'-'+scale+'-'+theme+'-'+language+'-'+contrast+'.png',fullPage:true});};
 for(const args of [[1440,'100','light','it',false],[768,'100','dark','en',false],[390,'100','light','it',false],[320,'200','dark','en',true]])await geometry(...args);
 await pref('motion').check();await sample('feedback').getByRole('button',{name:'Inline loading',exact:true}).click();await sample('feedback').locator('[data-loading-state=inline]').waitFor();assert.equal(await sample('feedback').locator('[data-loading-state=inline]').evaluate(e=>getComputedStyle(e,'::before').animationName),'none');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
 console.log('PASS application UI: '+ids.length+' shared specimens, real CSS and modules, keyboard/native semantics, explicit feedback, didactic exclusion, themes/languages/contrast and 320px/200%');
}finally{await browser?.close();server.kill()}

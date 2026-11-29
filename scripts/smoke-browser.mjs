import assert from 'node:assert/strict';
import {chromium} from 'playwright';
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
 assert.equal(await page.locator('#release-version').textContent(),'v0.2.1');
 assert.equal(await page.locator('meta[name=application-version]').getAttribute('content'),'0.2.1');
 assert.ok(await page.locator('script[type=module]').getAttribute('src').then(x=>x.endsWith('?v=0.2.1')));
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
 await page.getByRole('radio').first().check();await button('Verifica').click();
 await page.getByText('Risposta da rivedere',{exact:true}).waitFor();await button('Riprova').click();
 await page.getByRole('radio').last().check();await button('Verifica').click();await page.getByText('Risposta corretta',{exact:true}).waitFor();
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
   await page.locator('main h1').waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),route+' 320px / 200% must reflow');
 }
 await page.goto('http://127.0.0.1:8765/#home');
 await page.reload();assert.equal(await page.locator('html').getAttribute('lang'),'en');
 await page.setViewportSize({width:1280,height:800});
 await page.goto('http://127.0.0.1:8765/#editor/l1');
 await page.getByText('Add block',{exact:true}).click();await button('Text').click();await button('Undo').click();await button('Redo').click();
 await button('Preview').click();await page.getByRole('heading',{name:'A system, not a single organisation'}).waitFor();
 await page.setViewportSize({width:1280,height:800});
 await page.goto('http://127.0.0.1:8765/#manual');await page.getByRole('heading',{name:'Demo handbook'}).waitFor();
 await page.pdf({path:'qa/manual-a4.pdf',format:'A4',preferCSSPageSize:true});
 await page.goto('http://127.0.0.1:8765/#present/l1');await button('Continue').click();await page.getByText('2 / 3',{exact:true}).waitFor();
 assert.deepEqual(errors,[],'no page errors');
 console.log('PASS: real browser smoke, responsive reflow, language, contrast, quiz, draft and PDF generation');
}finally{await browser?.close();server.kill()}

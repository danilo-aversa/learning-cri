// Isolated presenter fixture, using the exact portal styles loaded by Chromium.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
export async function testClassroomLayout(browser){
 const page=await browser.newPage({viewport:{width:1920,height:900}});
 try{
  const styles=await Promise.all(['tokens','app','tailwind-preview','live-cloud'].map(n=>readFile(new URL('../styles/'+n+'.css',import.meta.url),'utf8')));
  const icon='<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16" stroke="currentColor"/></svg>';
  const tool=(name,cls='')=>'<button class="reader-nav-button nav-prev live-desktop-tool '+cls+'"><span class="reader-nav-label live-desktop-tool-label"><span>'+name+'</span></span>'+icon+'</button>';
  const opt=(name,primary=false)=>'<button class="reader-nav-button '+(primary?'nav-next':'nav-prev')+' live-desktop-option">'+name+'</button>';
  const group=(name,items)=>'<div class="live-desktop-tool-group">'+tool(name)+'<div class="live-desktop-options">'+items+'</div></div>';
  const panel=n=>'<section class="panel stack"><h2>'+n+'</h2><div class="live-preview"></div></section>';
  await page.setContent('<!doctype html><html lang="it" dir="ltr"><head><style>'+styles.join('\n')+'</style></head><body><div id="app" data-page="live"><header class="topbar"><div class="top-inner"><span class="brand"><span class="brand-mark"></span>Learning CRI</span><button class="header-button">Area personale</button></div></header><main class="shell"><div class="stack live-classroom"><div class="live-desktop-heading"><div class="page-heading stack"><a>Indietro</a><h1>Classroom — Introduzione alla Croce Rossa Italiana e ai Principi Fondamentali</h1></div><div class="live-desktop-header-actions"><div class="live-session-icons">'+[1,2,3].map(()=>'<button class="btn live-icon-button">'+icon+'</button>').join('')+'</div></div></div><section class="stack"><aside class="live-desktop-dock">'+tool('Strumenti','live-desktop-tool-toggle')+'<div class="live-desktop-cascade">'+tool('Mostra elementi nascosti','reveal-probe')+group('Timer',opt('Avvia timer',true)+opt('Azzera timer'))+group('Pausa',opt('2 min')+opt('5 min')+opt('10 min'))+tool('Schermo nero','blank-probe')+'</div></aside><nav class="live-desktop-nav"><div class="live-desktop-nav-inner"><button class="btn">Precedente</button><strong class="live-desktop-position">1 / 9</strong><button class="btn primary">Continua</button></div></nav><div class="live-present-grid">'+panel('Corrente')+panel('Successiva')+'</div><label class="field">Note docente (solo in questa finestra)<textarea rows="3"></textarea></label></section></div><div id="status"></div></main><footer class="footer"><span class="release-version">v0.5.89</span></footer></div></body></html>');
  const geometry=()=>page.locator('.live-desktop-option').evaluateAll(nodes=>nodes.map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}));
  for(const height of [1080,900]){
   await page.setViewportSize({width:1920,height});
   await page.waitForTimeout(200);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),'Classroom default must fit '+height+'px');
   assert.ok(await page.evaluate(()=>document.querySelector('.footer').getBoundingClientRect().bottom<=document.querySelector('.live-desktop-nav').getBoundingClientRect().top+1),'Footer must clear navigation');
  }
  for(const theme of ['light','dark']){
   await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
   await page.mouse.move(0,0);await page.waitForTimeout(200);
   const before=await geometry();
   for(const option of await page.locator('.live-desktop-option').all()){
    await option.hover();await page.waitForTimeout(200);assert.deepEqual(await geometry(),before,'Hover must not move any option');
    await option.focus();await page.waitForTimeout(200);assert.deepEqual(await geometry(),before,'Focus must not move any option');
   }
   for(const selector of ['.blank-probe','.reveal-probe']){
   await page.locator(':focus').evaluateAll(nodes=>nodes.forEach(n=>n.blur()));await page.mouse.move(0,0);await page.waitForTimeout(220);
   const probe=page.locator(selector),closed=(await probe.boundingBox()).width;
   await probe.hover();
   const widths=await probe.evaluate(async e=>{const values=[];for(let i=0;i<6;i++){values.push(e.getBoundingClientRect().width);await new Promise(r=>requestAnimationFrame(r))}return values});
   await page.waitForTimeout(200);const expanded=(await probe.boundingBox()).width;
   assert.ok(widths.some(w=>w>closed+1&&w<expanded-1),'Expansion must contain intermediate widths');
   await page.mouse.move(0,0);
   const shrinking=await probe.evaluate(async e=>{const values=[];for(let i=0;i<6;i++){values.push(e.getBoundingClientRect().width);await new Promise(r=>requestAnimationFrame(r))}return values});
   assert.ok(shrinking.some(w=>w>closed+1&&w<expanded-1),'Collapse must contain intermediate widths');
   await page.waitForTimeout(220);assert.ok(Math.abs((await probe.boundingBox()).width-closed)<1);
   await probe.hover();await page.waitForTimeout(220);
   const fits=await page.locator(selector).evaluate(e=>{
    const label=e.querySelector('.reader-nav-label'),icon=e.querySelector('.icon'),s=getComputedStyle(e);
    const expected=label.getBoundingClientRect().width+icon.getBoundingClientRect().width+parseFloat(s.columnGap)+parseFloat(s.paddingLeft)+parseFloat(s.paddingRight)+parseFloat(s.borderLeftWidth)+parseFloat(s.borderRightWidth);
    return Math.abs(e.getBoundingClientRect().width-expected)<2&&label.scrollWidth<=label.clientWidth+1;
   });assert.ok(fits,'Expanded button must fit the entire label and icon');
   }
  }
  await page.locator('textarea').evaluate(e=>e.style.height='800px');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight>innerHeight),'Extended notes must remain scrollable');
 }finally{await page.close()}
}

export async function testPhoneToolbar(browser){
 const page=await browser.newPage({viewport:{width:375,height:812},hasTouch:true,isMobile:true});
 try{
  const styles=await Promise.all(['tokens','account','live-cloud'].map(n=>readFile(new URL('../styles/'+n+'.css',import.meta.url),'utf8')));
  let html=await readFile(new URL('../live-phone.html',import.meta.url),'utf8');
  html=html.replace(/<link rel="stylesheet"[^>]*>/g,'').replace(/<script type="module"[^>]*><\/script>/g,'').replace('</head>','<style>'+styles.join('\n')+'</style></head>');
  await page.setContent(html);
  await page.evaluate(()=>{document.getElementById('controller').hidden=false;document.getElementById('ink-actions').hidden=false});
  assert.equal(await page.locator('#tools-toggle').count(),0);
  for(const width of [320,375,430]){
   await page.setViewportSize({width,height:812});
   const result=await page.evaluate(()=>{
    const rect=id=>document.getElementById(id).getBoundingClientRect();
    const p=rect('laser-pad'),buttons=['reveal-tool','timer-tool','break-tool','undo-ink','clear-ink'].map(rect);
    return {below:buttons.every(r=>r.top>=p.bottom),row:buttons.every(r=>Math.abs(r.top-buttons[0].top)<1),within:buttons.every(r=>r.left>=0&&r.right<=innerWidth),width:document.documentElement.scrollWidth,viewport:innerWidth};
   });
   assert.ok(result.below&&result.row&&result.within&&result.width<=result.viewport+1,'Mobile tools must fit one row beneath preview at '+width+'px');
  }
  await page.evaluate(()=>document.getElementById('ink-actions').hidden=true);
  assert.equal(await page.locator('#reveal-tool').isVisible(),true);assert.equal(await page.locator('#undo-ink').isVisible(),false);
 }finally{await page.close()}
}

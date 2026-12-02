import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../src/course-type-picker.js',import.meta.url),'utf8');
const css=(await Promise.all(['tokens','app','text-entry'].map(n=>readFile(new URL('../styles/'+n+'.css',import.meta.url),'utf8')))).join('\n');
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 await page.setContent('<style>'+css+'</style><main><div id="target" data-management-ui="true"></div><button id="outside">Continua</button></main>');
 await page.addScriptTag({type:'module',content:source+`
 const h=(tag,attrs={},...children)=>{const el=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(v==null||v===false)continue;if(k.startsWith('on'))el.addEventListener(k.slice(2).toLowerCase(),v);else if(k==='hidden')el.hidden=!!v;else el.setAttribute(k,String(v))}el.append(...children.flat(Infinity).filter(x=>x!=null&&x!==false));return el};
 const types=[{code:'opem',label:'OPEM — Attività di Emergenza'},{code:'other',label:'Corso non ufficiale'},{code:'opem',label:'Duplicate'},...Array.from({length:300},(_,i)=>({code:'qa'+i,label:'QA — Corso '+String(i).padStart(3,'0')}))];
 const changes=[];const picker=createCourseTypePicker({h,icon:n=>h('span',{'aria-hidden':'true'},n),tr:it=>it,types,shortLabel:true,onChange:v=>changes.push(v)});
 document.querySelector('#target').append(picker.node);window.qa={picker,changes};
 `});
 const options=page.locator('.cri-type-option'),summary=page.locator('.cri-type-picker summary'),search=page.getByRole('searchbox',{name:'Cerca nel catalogo CRI'});
 await summary.waitFor();assert.equal(await options.count(),0,'closed picker must not render catalogue options');
 await summary.click();await search.waitFor();await page.waitForFunction(()=>document.querySelectorAll('.cri-type-option').length===302);
 assert.equal(await options.locator('[tabindex="0"]').count(),0); // children are not tab stops
 assert.equal(await page.locator('.cri-type-option[tabindex="0"]').count(),1);
 await search.fill('attivita opem');assert.equal(await options.count(),1);
 await search.press('Enter');assert.equal(await page.evaluate(()=>qa.picker.value),'opem');assert.deepEqual(await page.evaluate(()=>qa.changes),['opem']);
 await page.waitForFunction(()=>document.querySelectorAll('.cri-type-option').length===0);
 assert.match(await summary.getAttribute('aria-label'),/OPEM/);
 await summary.click();await page.waitForFunction(()=>document.querySelectorAll('.cri-type-option').length===302);await search.fill('qa');await search.press('ArrowDown');await page.keyboard.press('End');
 assert.ok(await options.last().evaluate(el=>document.activeElement===el));await page.keyboard.press('Home');assert.ok(await options.first().evaluate(el=>document.activeElement===el));
 await page.keyboard.press('Escape');assert.ok(await summary.evaluate(el=>document.activeElement===el));assert.equal(await page.evaluate(()=>qa.picker.value),'opem');
 await summary.click();await page.waitForFunction(()=>document.querySelectorAll('.cri-type-option').length===302);await search.fill('no matching course');assert.equal(await options.count(),0);assert.ok(await page.locator('.cri-type-empty').isVisible());
 await search.press('Tab');assert.ok(await page.locator('#outside').evaluate(el=>document.activeElement===el));assert.equal(await page.locator('.cri-type-picker').evaluate(el=>el.open),false);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),'no mobile horizontal overflow');
 console.log('PASS shared searchable course picker: lazy DOM, accent search, single tab stop, keyboard selection and dismissal');
 const desktop=await browser.newPage({viewport:{width:1280,height:800}});
 await desktop.setContent('<style>'+css+'</style><body data-management-ui="true"><main><button id="outside">Outside</button><label class="field">Title<input id="plain" value="OPEM"></label><label class="field">Description<textarea id="multi" rows="3">Two lines</textarea></label><div class="search-box"><input class="search-input" type="search" id="search"></div><label class="field">Invalid<input id="invalid" aria-invalid="true"></label><label class="field" for="empty-title"><span id="field-title-label">Title of course</span></label><input id="empty-title"><textarea id="empty-description" aria-label="Course description"></textarea><input id="custom-hint" placeholder="Specific example"><input id="untitled"><input id="read-only" readonly><input id="check" type="checkbox"><div class="reader-stage"><label class="field">Didactic<input id="didactic"></label></div><label class="field">Dropdown<select id="select"><option>OPEM</option></select></label></main></body>');
 const controls=await readFile(new URL('../src/management-controls.js',import.meta.url),'utf8');await desktop.addScriptTag({content:controls});
 await desktop.waitForFunction(()=>document.querySelector('#empty-title').placeholder==='Title of course');
 assert.equal(await desktop.locator('#empty-description').getAttribute('placeholder'),'Course description');
 assert.equal(await desktop.locator('#custom-hint').getAttribute('placeholder'),'Specific example');
 assert.ok(await desktop.locator('#untitled').getAttribute('placeholder'));
 for(const id of ['didactic','read-only','check'])assert.equal(await desktop.locator('#'+id).getAttribute('placeholder'),null);
 assert.equal(await desktop.locator('#empty-title').inputValue(),'');
 assert.equal(await desktop.locator('#empty-title').evaluate(e=>e.matches(':placeholder-shown')),true);
 await desktop.locator('#empty-title').fill('User input');assert.equal(await desktop.locator('#empty-title').evaluate(e=>e.matches(':placeholder-shown')),false);
 await desktop.locator('#empty-title').fill('');assert.equal(await desktop.locator('#empty-title').evaluate(e=>e.matches(':placeholder-shown')),true);
 await desktop.evaluate(()=>{document.documentElement.lang='en';document.querySelector('#field-title-label').textContent='New course title'});
 await desktop.waitForFunction(()=>document.querySelector('#empty-title').placeholder==='New course title'&&document.querySelector('#untitled').placeholder==='Enter text…');
 await desktop.evaluate(()=>{const el=document.createElement('input');el.id='late-field';el.setAttribute('aria-label','Edition name');document.querySelector('main').append(el)});
 await desktop.waitForFunction(()=>document.querySelector('#late-field').placeholder==='Edition name');
 assert.equal(await desktop.locator('#late-field').inputValue(),'');
 console.log('PASS management field placeholders: labels, localization, dynamic insertion, custom examples and unchanged values');
 const wait=()=>desktop.waitForTimeout(220);
 const styleOf=selector=>desktop.locator(selector).evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {bg:s.backgroundColor,border:s.borderTopColor,outline:s.outlineStyle,outlineWidth:s.outlineWidth,width:r.width,height:r.height,shadow:s.boxShadow}});
 for(const theme of ['light','dark']){
  await desktop.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  for(const [input,surface] of [['#plain','#plain'],['#multi','#multi'],['#search','.search-box']]){
   const field=desktop.locator(input);
   await desktop.locator('#outside').click();await desktop.mouse.move(0,0);await wait();
   const idle=await styleOf(surface);
   await field.hover();await wait();const hover=await styleOf(surface);
   await field.click();await wait();const focus=await styleOf(surface);
   const clear='rgba(0, 0, 0, 0)';
   assert.equal(idle.bg,clear,theme+' transparent rest '+surface);
   assert.notEqual(hover.bg,clear,theme+' hover '+surface);
   assert.notEqual(focus.bg,clear,theme+' focus '+surface);
   assert.notEqual(hover.bg,focus.bg,theme+' distinct focus shade '+surface);
   for(const state of [idle,hover,focus]){assert.equal(state.border,clear);assert.equal(state.width,idle.width);assert.equal(state.height,idle.height)}
   assert.equal(focus.shadow,'none');assert.equal(focus.outline,'none');
  }
  await desktop.locator('#outside').click();await desktop.keyboard.press('Tab');await wait();
  const keyboard=await styleOf('#plain');assert.equal(keyboard.outline,'solid');assert.ok(parseFloat(keyboard.outlineWidth)>0);
  assert.notEqual((await styleOf('#invalid')).border,'rgba(0, 0, 0, 0)');
  assert.notEqual((await styleOf('#didactic')).border,'rgba(0, 0, 0, 0)');
  await desktop.evaluate(()=>document.documentElement.dataset.contrast='high');await desktop.locator('#outside').click();await wait();
  assert.notEqual((await styleOf('#plain')).border,'rgba(0, 0, 0, 0)');
  await desktop.evaluate(()=>delete document.documentElement.dataset.contrast);
 }
 await desktop.close();
 console.log('PASS borderless text entry: hover/focus fills, stable dimensions, keyboard outline, validation, themes, contrast and didactic exclusion');
 const modules=await browser.newPage({viewport:{width:1280,height:800}});
 await modules.setContent('<style>'+css+'</style><main><button id="outside">Outside</button><div class="personal-program-static"><section class="teacher-module"><details class="programme-module-disclosure"><summary class="teacher-module-head">Read-only module</summary><p>Lesson</p></details></section></div><section class="teacher-module"><div class="teacher-module-head" id="edit-head"><button id="toggle" type="button" aria-expanded="false">Toggle module</button></div></section></main>');
 const summaryModule=modules.locator('.programme-module-disclosure>summary'),editHead=modules.locator('#edit-head'),toggle=modules.locator('#toggle');
 await toggle.evaluate(e=>e.addEventListener('click',()=>e.setAttribute('aria-expanded',String(e.getAttribute('aria-expanded')!=='true'))));
 const bg=el=>el.evaluate(e=>getComputedStyle(e).backgroundColor);
 for(const theme of ['light','dark']){
  await modules.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  for(const [header,control] of [[summaryModule,summaryModule],[editHead,toggle]]){
   await modules.locator('#outside').click();await modules.mouse.move(0,0);
   await modules.waitForFunction(e=>getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)',await header.elementHandle());
   await control.hover();await modules.waitForFunction(e=>getComputedStyle(e).backgroundColor!=='rgba(0, 0, 0, 0)',await header.elementHandle());
   await control.click();await modules.mouse.move(0,0);
   assert.ok(await control.evaluate(e=>document.activeElement===e),'click retains native focus');
   await modules.waitForFunction(e=>getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)',await header.elementHandle());
   assert.equal(await bg(header),'rgba(0, 0, 0, 0)',theme+' header clears after pointer leaves despite focus');
  }
  await modules.locator('#outside').click();await modules.keyboard.press('Tab');assert.ok(await summaryModule.evaluate(e=>e.matches(':focus-visible')),'keyboard focus remains visible');
  const before=await summaryModule.evaluate(e=>e.parentElement.open);await modules.keyboard.press('Enter');assert.notEqual(await summaryModule.evaluate(e=>e.parentElement.open),before,'keyboard can still toggle module');
 }
 await modules.close();
 console.log('PASS module headers: hover clears after click and mouse leave in read and edit mode, light and dark, keyboard disclosure preserved');
 const questionRows=await browser.newPage({viewport:{width:1280,height:800}});
 await questionRows.setContent('<style>'+css+'</style><main><button id="outside">Outside</button><div id="radius-reference" style="border-radius:var(--br-standard)"></div><div class="teacher-question-groups"><section class="teacher-module"><details class="programme-module-disclosure" open><summary class="teacher-module-head">Module</summary><div class="teacher-module-lessons"><button class="teacher-lesson-row teacher-question-row">Course question</button></div></details></section></div><div class="teacher-question-import-list"><button class="teacher-lesson-row teacher-question-row">Imported question</button></div><div class="course-question-option"><input type="radio" checked><textarea>Answer</textarea></div></main>');
 const corners=e=>{const s=getComputedStyle(e);return ['borderTopLeftRadius','borderTopRightRadius','borderBottomLeftRadius','borderBottomRightRadius'].map(k=>s[k])};
 const expected=await questionRows.locator('#radius-reference').evaluate(corners);
 assert.ok(expected.every(r=>parseFloat(r)>0),'design system radius must be positive');
 for(const theme of ['light','dark']){
  await questionRows.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  for(const width of [1280,390]){
   await questionRows.setViewportSize({width,height:800});
   for(const row of await questionRows.locator('button.teacher-question-row').all()){
    await questionRows.locator('#outside').click();await questionRows.mouse.move(0,0);
    assert.deepEqual(await row.evaluate(corners),expected,theme+' idle '+width);
    await row.hover();assert.deepEqual(await row.evaluate(corners),expected,theme+' hover '+width);
    await row.click();assert.deepEqual(await row.evaluate(corners),expected,theme+' click '+width);
    await questionRows.mouse.move(0,0);assert.deepEqual(await row.evaluate(corners),expected,theme+' retained focus '+width);
    await questionRows.keyboard.press('Shift+Tab');await questionRows.keyboard.press('Tab');assert.ok(await row.evaluate(e=>e.matches(':focus-visible')));
    assert.deepEqual(await row.evaluate(corners),expected,theme+' keyboard '+width);
   }
   assert.deepEqual(await questionRows.locator('.course-question-option').evaluate(corners),expected,'correct answer surface is rounded');
  }
 }
 await questionRows.close();
 console.log('PASS question rows: all four computed radii match the standard design token in idle, hover, click and keyboard focus; desktop/mobile, light/dark, course/import and selected answer');
}finally{await browser.close()}

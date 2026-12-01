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
}finally{await browser.close()}

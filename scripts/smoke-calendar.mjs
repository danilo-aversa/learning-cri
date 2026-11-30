import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
const port=8767,base='http://127.0.0.1:'+port,server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});let browser;
try{
 for(let i=0;i<60;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
 await mkdir('qa',{recursive:true});browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>localStorage.setItem('learning-cri-calendar/v1/pc-demo',JSON.stringify({version:1,events:[{id:'legacy',type:'personal',title:'Private legacy event'}]})));
 await page.goto(base+'/#home');await page.locator('.calendar-home .resource-heading').waitFor();
 assert.equal(await page.locator('.calendar-home .calendar-event-row').count(),0);
 await page.locator('.calendar-home .resource-heading').click();await page.getByRole('heading',{name:'Calendario corsi',exact:true}).waitFor();
 assert.equal(await page.locator('.calendar-filter,.calendar-editor,.calendar-event-row').count(),0);
 assert.equal(await page.getByRole('button',{name:'Nuovo appuntamento personale'}).count(),0);
 assert.ok(await page.evaluate(()=>localStorage.getItem('learning-cri-calendar/v1/pc-demo').includes('Private legacy event')));
 for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:820});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2));await page.screenshot({path:'qa/calendar-offline-'+width+'.png',fullPage:true})}
 assert.deepEqual(errors,[]);console.log('PASS offline course calendar: no personal events or actions, legacy archive untouched, responsive');
}finally{await browser?.close();server.kill()}

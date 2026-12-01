// Offline Homework is intentionally unavailable: the authoritative lifecycle is
// exercised in authenticated-local QA, and domain fixtures remain native unit tests.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
const base='http://127.0.0.1:8768/',server=spawn('python3',['-m','http.server','8768','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});let browser;
try{
 for(let i=0;i<60;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
 const html=await (await fetch(base)).text();assert.ok(!html.includes('name="cloud-auth" content="enabled"'),'run offline build first');
 browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[],requests=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route(url=>url.origin!==new URL(base).origin,r=>{requests.push(r.request().url());return r.abort()});
 await page.goto(base+'#studio');
 await page.locator('#main h1').first().waitFor();
 assert.equal(await page.getByRole('button',{name:'Compiti',exact:true}).count(),0,'offline Studio must not offer local assignment');
 const snapshot=()=>page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.includes('homework')).sort().map(k=>[k,localStorage.getItem(k)])));
 const before=await snapshot();
 for(const route of ['homework-studio','homework-reviews','homework','homework-assign/fixture','homework-run/fixture']){
  await page.goto(base+'#'+route);await page.getByRole('heading',{name:'Il tuo percorso',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Pubblica versione demo',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Assegna (demo)',exact:true}).count(),0);
 }
 for(const route of ['homework-cloud','homework-cloud-studio','homework-cloud-run/fixture','homework-cloud-new/fixture']){
  await page.goto(base+'#'+route);await page.getByText('Il pilota cloud non è abilitato.',{exact:true}).waitFor();
  assert.equal(await page.locator('#main form').count(),0);
 }
 assert.deepEqual(await snapshot(),before,'offline routes must not write a Homework archive');
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 console.log('PASS offline Homework isolation: legacy demo routes retired, cloud operations disabled, no local archive changes or external requests');
}finally{await browser?.close();server.kill()}

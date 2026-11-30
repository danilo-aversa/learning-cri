import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
const port=8768,base='http://127.0.0.1:'+port,server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});let browser;
try{
 for(let i=0;i<60;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
 const html=await (await fetch(base)).text();assert.ok(html.includes('name="cloud-auth" content="enabled"'),'run npm run build:cloud first');
 await mkdir('qa',{recursive:true});browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 // Entire SDK is simulated. Never send test identities or writes to the real project.
 await page.route('https://prcsqoiewfxjglwwipbi.supabase.co/**',r=>r.abort());
 await page.addInitScript(()=>{
  const d=new Date();d.setDate(d.getDate()+1);const date=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const listeners=[],data={cri_course_editions:[{id:'edition1',organization_id:'org1',course_id:'pc-demo',course_version:1,title:'Edizione ufficiale QA'}],cri_calendar_events:[{id:'event1',edition_id:'edition1',type:'exam',title:'Evento ufficiale QA',event_date:date,start_time:'15:00:00',end_time:'16:00:00',place:'Sede Ravenna',notes:'Presentarsi 15 minuti prima',lesson_ids:[],repeat_count:1,revision:1,delivery_mode:'in_person',meeting_url:'',equipment:'Scarpe antinfortunistiche'}]};
  let mode='admin',enrolled=true,seq=0;const user=()=>mode==='signed-out'?null:{id:mode+'-user',email:mode+'@example.invalid',email_confirmed_at:'2026-01-01',is_anonymous:false};
  const getRows=t=>t==='cri_memberships'?(user()?[{organization_id:'org1',user_id:user().id,role:mode,active:true}]:[]):t==='cri_organizations'?(user()?[{id:'org1',name:'Comitato QA'}]:[]):t==='cri_profiles'?[{display_name:'QA'}]:t==='cri_course_editions'&&mode==='learner'?data[t].filter(e=>e.id==='edition1'&&enrolled):t==='cri_calendar_events'&&mode==='learner'?data[t].filter(e=>e.edition_id==='edition1'&&enrolled):data[t]||[];
  function from(t){let operation='read',payload=null,filters=[],range=null,single=false;const q={select(){return q},eq(k,v){filters.push(r=>r[k]===v);return q},in(k,vs){filters.push(r=>vs.includes(r[k]));return q},order(){return q},range(a,b){range=[a,b];return q},limit(){return q},maybeSingle(){single=true;return q},insert(v){operation='insert';payload=v;return q},update(v){operation='update';payload=v;return q},delete(){operation='delete';return q}};
   q.then=(resolve,reject)=>Promise.resolve().then(()=>{
    const matching=getRows(t).filter(r=>filters.every(f=>f(r)));
    if(operation==='read'){const rows=range?matching.slice(range[0],range[1]+1):matching;return {data:single?rows[0]||null:rows,error:null}}
    if(mode!=='admin'&&mode!=='teacher')return {data:null,error:{code:'42501'}};
    if(t==='cri_course_enrollments'){enrolled=operation==='insert';return {data:[{user_id:'learner-user'}],error:null}}
    if(operation==='insert'){const row={...payload,id:'new'+(++seq),revision:1};if(t==='cri_calendar_events'){row.start_time+=':00';row.end_time+=':00'}data[t].push(row);return {data:[row],error:null}}
    if(operation==='update'){for(const row of matching){Object.assign(row,payload);if(t==='cri_calendar_events'){row.start_time=row.start_time.slice(0,5)+':00';row.end_time=row.end_time.slice(0,5)+':00';row.revision++}}return {data:matching,error:null}}
    data[t]=data[t].filter(r=>!matching.includes(r));return {data:matching,error:null};
   }).then(resolve,reject);return q}
  globalThis.__calendarQA={data,changeRole(next){mode=next;for(const cb of listeners)cb(next==='signed-out'?'SIGNED_OUT':'SIGNED_IN',user()?{user:user()}:null)}};
  globalThis.supabase={createClient:()=>({auth:{getUser:async()=>({data:{user:user()},error:null}),stopAutoRefresh:async()=>{},onAuthStateChange(cb){listeners.push(cb);queueMicrotask(()=>cb('INITIAL_SESSION',user()?{user:user()}:null));return {data:{subscription:{unsubscribe(){}}}}}},from,rpc:async(name)=>({data:name==='cri_account_access'?true:name==='cri_calendar_roster'?[{user_id:'learner-user',display_name:'Corsista QA',enrolled}]:null,error:null})})};
 });
 await page.goto(base+'/#home');const button=n=>page.getByRole('button',{name:n,exact:true});
 await page.locator('.calendar-home .calendar-event-row').filter({hasText:'Evento ufficiale QA'}).waitFor();
 await page.locator('.calendar-home .calendar-event-row').filter({hasText:'Evento ufficiale QA'}).click();await page.locator('.calendar-detail').waitFor();
 assert.ok(await page.locator('.calendar-detail').getByText('Sede Ravenna',{exact:true}).isVisible());
 assert.ok(await page.locator('.calendar-detail').getByText('Scarpe antinfortunistiche',{exact:true}).isVisible());
 assert.ok(await button('Modifica serie').isVisible());await button('Chiudi').click();
 await button('Gestione corsi').click();await button('Nuovo incontro · Edizione ufficiale QA').click();
 const form=page.locator('.calendar-editor form');await form.getByLabel('Titolo',{exact:true}).fill('Nuovo evento QA');
 assert.equal(await form.getByLabel('Tipo',{exact:true}).locator('option[value=personal]').count(),0);
 await form.getByLabel('Tipo',{exact:true}).selectOption('practice');
 await form.getByLabel('Modalità',{exact:true}).selectOption('online');
 await form.getByLabel('Link videolezione (facoltativo)',{exact:true}).fill('https://example.invalid/lesson');
 await form.getByLabel('Materiale e attrezzatura da portare',{exact:true}).fill('Quaderno');
 await button('Salva').click();await button('Nuovo incontro · Edizione ufficiale QA').waitFor();await button('Chiudi').click();
 await page.locator('.calendar-agenda .calendar-event-row').filter({hasText:'Nuovo evento QA'}).click();
 assert.equal(await page.getByRole('link',{name:'Accedi alla videolezione'}).getAttribute('href'),'https://example.invalid/lesson');
 await button('Modifica serie').click();await form.getByLabel('Titolo',{exact:true}).fill('Evento rinominato QA');await button('Salva').click();
 await button('Nuovo incontro · Edizione ufficiale QA').waitFor();await button('Chiudi').click();
 await page.locator('.calendar-agenda .calendar-event-row').filter({hasText:'Evento rinominato QA'}).click();page.once('dialog',d=>d.accept());await button('Elimina').click();await page.locator('.calendar-detail').waitFor({state:'detached'});
 assert.equal(await page.evaluate(()=>__calendarQA.data.cri_calendar_events.length),1);
 await button('Gestione corsi').click();await button('Iscrizioni · Edizione ufficiale QA').click();
 await page.getByText('Corsista QA',{exact:true}).waitFor();await button('Rimuovi').click();await button('Iscrivi').waitFor();await button('Iscrivi').click();await button('Rimuovi').waitFor();await button('Chiudi').click();
 await button('Nuova edizione').click();await form.getByLabel('Nome edizione',{exact:true}).fill('Seconda edizione QA');await button('Salva').click();await page.getByText('Seconda edizione QA',{exact:true}).waitFor();await button('Chiudi').click();
 await page.evaluate(()=>__calendarQA.changeRole('learner'));
 await page.waitForFunction(()=>!document.querySelector('[aria-label="Gestione corsi"]'));
 await page.locator('.calendar-agenda .calendar-event-row').filter({hasText:'Evento ufficiale QA'}).waitFor();
 assert.equal(await page.locator('.calendar-filter,.calendar-source-select').count(),0);
 await page.locator('.calendar-agenda .calendar-event-row').filter({hasText:'Evento ufficiale QA'}).click();
 assert.equal(await button('Modifica serie').count(),0);assert.equal(await button('Elimina').count(),0);
 for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:820});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2));await page.screenshot({path:'qa/calendar-course-'+width+'.png',fullPage:true})}
 await page.evaluate(()=>__calendarQA.changeRole('signed-out'));await page.getByText('Accedi per consultare i tuoi corsi',{exact:true}).waitFor();
 assert.equal(await page.locator('.calendar-detail,.calendar-event-row').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS calendar cloud browser with simulated SDK: edition creation, official CRUD, enrollment, learner read-only, sign-out data clearing');
}finally{await browser?.close();server.kill()}

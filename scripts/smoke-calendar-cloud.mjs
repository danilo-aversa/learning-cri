import {captureVisual} from './visual-audit.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
const port=8768,base='http://127.0.0.1:'+port,server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});let browser,page;
try{
 for(let i=0;i<60;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
 const html=await (await fetch(base)).text();assert.ok(html.includes('name="cloud-auth" content="enabled"'),'run npm run build:cloud first');
 await mkdir('qa',{recursive:true});browser=await chromium.launch();
 page=await browser.newPage({viewport:{width:1280,height:800}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 // Entire SDK is simulated. Never send test identities or writes to the real project.
 await page.route('https://prcsqoiewfxjglwwipbi.supabase.co/**',r=>r.abort());
 await page.addInitScript(()=>{
  const d=new Date();d.setDate(d.getDate()+1);const date=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const org='a0000000-0000-4000-8000-000000000001',admin='a0000000-0000-4000-8000-000000000002',learner='a0000000-0000-4000-8000-000000000003',teacher='a0000000-0000-4000-8000-000000000007';
  const edition='a0000000-0000-4000-8000-000000000005',version='a0000000-0000-4000-8000-000000000006',courseUid='a0000000-0000-4000-8000-000000000004',bi=x=>({it:x,en:x});
  const release={id:version,organization_id:org,course_id:'qa-calendar',course_version:1,title:bi('Corso calendario QA'),description:bi('QA'),modules:[{id:'m1',title:bi('Modulo QA')}],unit_count:1,status:'published'};
  const unit={version_id:version,position:1,lesson_id:'l1',lesson:{id:'l1',version:1,moduleId:'m1',title:bi('Lezione QA'),blocks:[{id:'b1',type:'concept',ref:'c1'}]},reader:{schemaVersion:2,lessonId:'l1',terms:{},steps:[{id:'s1',type:'theory',title:bi('Theory'),blocks:[{type:'rich',content:{it:[{text:'QA'}],en:[{text:'QA'}]}}]},{id:'s2',type:'final',title:bi('Final'),questions:['q1']}]},concepts:[{id:'c1',title:bi('Concept'),text:bi('QA'),source:'src'}],questions:[{id:'q1',prompt:bi('Question'),options:[bi('A'),bi('B')],correct:0,concept:'c1',moduleId:'m1'}],sources:{src:{title:bi('Source'),file:'fixture',pages:'1'}}};
  const listeners=[],data={cri_course_versions:[release],cri_course_units:[unit],cri_course_progress:[],cri_course_types:[{code:'other',label:'Altro'}],cri_course_editions:[{id:edition,organization_id:org,course_id:'qa-calendar',course_version:1,title:'Edizione ufficiale QA'}],cri_calendar_events:[{id:'event1',edition_id:edition,type:'exam',title:'Evento ufficiale QA',event_date:date,start_time:'15:00:00',end_time:'16:00:00',place:'Sede Ravenna',notes:'Presentarsi 15 minuti prima',lesson_ids:[],repeat_count:1,revision:1,delivery_mode:'in_person',meeting_url:'',equipment:'Scarpe antinfortunistiche'}]};
  let mode='admin',enrolled=true,seq=0;const user=()=>mode==='signed-out'?null:{id:mode==='admin'?admin:mode==='teacher'?teacher:learner,email:mode+'@example.invalid',email_confirmed_at:'2026-01-01',is_anonymous:false};
  const getRows=t=>t==='cri_course_enrollments'?(enrolled?[{edition_id:edition,user_id:learner}]:[]):t==='cri_memberships'?(user()?[{organization_id:org,user_id:user().id,role:mode,active:true}]:[]):t==='cri_organizations'?(user()?[{id:org,name:'Comitato QA'}]:[]):t==='cri_profiles'?[{display_name:'QA'}]:t==='cri_course_editions'&&mode==='learner'?data[t].filter(e=>e.id===edition&&enrolled):t==='cri_calendar_events'&&mode==='learner'?data[t].filter(e=>e.edition_id===edition&&enrolled):data[t]||[];
  function from(t){let operation='read',payload=null,filters=[],range=null,single=false;const q={select(){return q},eq(k,v){filters.push(r=>r[k]===v);return q},is(k,v){filters.push(r=>(r[k]??null)===v);return q},in(k,vs){filters.push(r=>vs.includes(r[k]));return q},order(){return q},range(a,b){range=[a,b];return q},limit(){return q},maybeSingle(){single=true;return q},insert(v){operation='insert';payload=v;return q},update(v){operation='update';payload=v;return q},delete(){operation='delete';return q}};
   q.then=(resolve,reject)=>Promise.resolve().then(()=>{
    const matching=getRows(t).filter(r=>filters.every(f=>f(r)));
    if(operation==='read'){const rows=range?matching.slice(range[0],range[1]+1):matching;return {data:single?rows[0]||null:rows,error:null}}
    if(mode!=='admin'&&mode!=='teacher')return {data:null,error:{code:'42501'}};
    if(t==='cri_course_enrollments'){if(operation!=='delete')return {data:null,error:{code:'42501'}};enrolled=false;return {data:[{user_id:learner}],error:null}}
    if(operation==='insert'){const row={...payload,id:'new'+(++seq),revision:1};if(t==='cri_calendar_events'){row.start_time+=':00';row.end_time+=':00'}data[t].push(row);return {data:[row],error:null}}
    if(operation==='update'){for(const row of matching){Object.assign(row,payload);if(t==='cri_calendar_events'){row.start_time=row.start_time.slice(0,5)+':00';row.end_time=row.end_time.slice(0,5)+':00';row.revision++}}return {data:matching,error:null}}
    data[t]=data[t].filter(r=>!matching.includes(r));return {data:matching,error:null};
   }).then(resolve,reject);return q}
  globalThis.__calendarQA={data,reenroll(){enrolled=true},changeRole(next){mode=next;for(const cb of listeners)cb(next==='signed-out'?'SIGNED_OUT':'SIGNED_IN',user()?{user:user()}:null)}};
  globalThis.supabase={createClient:()=>({auth:{getUser:async()=>({data:{user:user()},error:null}),stopAutoRefresh:async()=>{},onAuthStateChange(cb){listeners.push(cb);queueMicrotask(()=>cb('INITIAL_SESSION',user()?{user:user()}:null));return {data:{subscription:{unsubscribe(){}}}}}},from,rpc:async(name,args)=>({data:name==='cri_account_access'?true:name==='cri_calendar_roster'?(enrolled?[{user_id:learner,display_name:'Corsista QA',enrolled:true}]:[]):name==='cri_course_personal_catalog'?(mode==='signed-out'||mode==='learner'&&!enrolled?[]:[{id:courseUid,organization_id:org,course_id:release.course_id,type_code:'other',staff:mode!=='learner',owner:mode==='admin',archived:false,organization_name:'Comitato QA',teacher_name:'Docente QA'}]):name==='cri_course_access_scope'?(args.p_version===version?{course_uid:courseUid,organization:org,status:'published',staff:mode!=='learner',owner:mode==='admin',archived:false,edition:args.p_edition,edition_title:args.p_edition?'Edizione ufficiale QA':null}:null):name==='cri_homework_learner_list'?[]:null,error:null})})};
 });
 await page.goto(base+'/#home');const button=n=>page.getByRole('button',{name:n,exact:true});
 await page.locator('.calendar-home .calendar-event-row').filter({hasText:'Evento ufficiale QA'}).waitFor();
 await page.locator('.calendar-home .calendar-event-row').filter({hasText:'Evento ufficiale QA'}).click();await page.locator('.calendar-detail').waitFor();
 await captureVisual(page,'calendar-event-detail');
 assert.ok(await page.locator('.calendar-detail').getByText('Sede Ravenna',{exact:true}).isVisible());
 assert.ok(await page.locator('.calendar-detail').getByText('Scarpe antinfortunistiche',{exact:true}).isVisible());
 assert.equal(await button('Modifica serie').count(),0,'global schedule is read-only');
 await page.evaluate(()=>location.hash='courses');
 await page.locator('#teacher-workspace-link').waitFor();
 await page.locator('.personal-catalogue-open').first().waitFor();await page.locator('.personal-catalogue-open').first().click();
 await page.locator('.teacher-course-stepper').waitFor();
 assert.equal(await page.locator('.teacher-area-stepper').isVisible(),false,'parent navigation is intentionally hidden in course detail');
 await button('Anteprima').waitFor();await button('Anteprima').click();
 await page.getByText('Lezione QA',{exact:true}).first().waitFor();
 await page.getByText('Anteprima docente. I progressi e le risposte non vengono salvati.',{exact:true}).waitFor();
 await page.locator('.lesson-row').filter({hasText:'Lezione QA'}).locator('.lesson-open').click();
 await page.locator('.reader-step').waitFor();await captureVisual(page,'teacher-course-preview-reader');
 await button('Continua').click();
 assert.equal(await page.evaluate(()=>__calendarQA.data.cri_course_progress.length),0,'teacher preview must not persist study progress');
 assert.equal(await page.locator('#cloud-progress-status').count(),0);
 // Keep the course preview active: the global home/calendar is intentionally read-only.
 await page.evaluate(()=>location.hash='calendar');
 const scopedEvent=page.locator('.calendar-agenda .calendar-event-row').filter({hasText:'Evento ufficiale QA'});
 await scopedEvent.or(button('Prossimo incontro')).first().waitFor();
 if(await scopedEvent.isVisible())await scopedEvent.click();else await button('Prossimo incontro').click();
 await page.locator('.calendar-detail').waitFor();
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
 await page.getByText('Corsista QA',{exact:true}).waitFor();await button('Rimuovi').click();await page.getByText('Nessuno studente iscritto. Invita studenti da I miei corsi.',{exact:true}).waitFor();assert.equal(await button('Iscrivi').count(),0);await button('Chiudi').click();
 await button('Nuova edizione').click();await form.getByLabel('Nome edizione',{exact:true}).fill('Seconda edizione QA');await button('Salva').click();await page.getByText('Seconda edizione QA',{exact:true}).waitFor();await button('Chiudi').click();
 await page.evaluate(()=>{__calendarQA.reenroll();__calendarQA.changeRole('learner')});
 await page.getByRole('heading',{name:'I miei corsi',exact:true}).waitFor();
 // The next event may fall in the next month. Enter from the upcoming-events list.
 await page.evaluate(()=>location.hash='home');
 await page.locator('.calendar-home .calendar-event-row').filter({hasText:'Evento ufficiale QA'}).waitFor();
 await page.locator('.calendar-home .calendar-event-row').filter({hasText:'Evento ufficiale QA'}).click();
 await page.locator('.calendar-detail').waitFor();
 assert.equal(await button('Gestione corsi').count(),0);
 assert.equal(await page.locator('.calendar-filter,.calendar-source-select').count(),0);
 assert.equal(await button('Modifica serie').count(),0);assert.equal(await button('Elimina').count(),0);
 for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:820});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2));await page.screenshot({path:'qa/calendar-course-'+width+'.png',fullPage:true})}
 await page.evaluate(()=>__calendarQA.changeRole('signed-out'));await page.getByText('Accedi per consultare i tuoi corsi',{exact:true}).waitFor();
 assert.equal(await page.locator('.calendar-detail,.calendar-event-row').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS calendar cloud browser with simulated SDK: personal course preview, official CRUD, enrollment revocation, learner read-only, sign-out data clearing');
}catch(e){if(page){console.error('Calendar smoke failure at',await page.url());console.error((await page.locator('#main').innerText().catch(()=>'' )).slice(0,4000));await page.screenshot({path:'qa/calendar-failure.png',fullPage:true}).catch(()=>{})}throw e}finally{await browser?.close();server.kill()}

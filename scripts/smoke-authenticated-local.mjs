import {captureVisual} from './visual-audit.mjs';
// Real Auth, PostgREST, Edge Function and Chromium on a disposable LOCAL stack.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {resolve,sep,extname} from 'node:path';
import {chromium} from 'playwright';
const {API_URL,ANON_KEY,SERVICE_ROLE_KEY,DB_URL}=process.env;
const origin=new URL(API_URL);
assert.equal(origin.protocol,'http:');assert.ok(['127.0.0.1','localhost'].includes(origin.hostname));assert.ok(origin.port);
assert.ok(['127.0.0.1','localhost'].includes(new URL(DB_URL).hostname));
assert.ok(ANON_KEY&&SERVICE_ROLE_KEY&&ANON_KEY!==SERVICE_ROLE_KEY,'local credentials required');
const portalOrigin='http://127.0.0.1:18765';
const base=origin.origin,uuid=()=>randomUUID(),run=uuid().slice(0,8),org=uuid(),foreignOrg=uuid(),actors={};
async function http(path,{token=ANON_KEY,key=ANON_KEY,body,method=body===undefined?'GET':'POST',expected=200,headers={}}={}){
 const response=await fetch(base+path,{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 const raw=await response.text();let data;try{data=JSON.parse(raw)}catch{data=raw}
 const accepted=Array.isArray(expected)?expected:[expected];
 if(!accepted.includes(response.status))throw Error(path.split('?')[0]+' HTTP '+response.status+' expected '+accepted.join('/')+' code '+(typeof data==='object'&&data?.code||'none')+' message '+String(data?.message||'').slice(0,300));
 return data;
}
const rpc=(actor,name,body,expected=200)=>http('/rest/v1/rpc/'+name,{token:actor.token,body,expected});
const hw=(actor,name,body,expected=200)=>rpc(actor,'cri_homework_'+name,body,expected);
const query=(actor,path)=>http('/rest/v1/'+path,{token:actor.token});
const signIn=async actor=>{const session=await http('/auth/v1/token?grant_type=password',{body:{email:actor.email,password:actor.password}});assert.equal(session.user.id,actor.id);assert.equal(session.user.is_anonymous,false);actor.token=session.access_token;return actor};
const make=async name=>{
 const email='qa-'+run+'-'+name+'@example.com',password=randomBytes(24).toString('hex')+'Aa9!';
 const user=await http('/auth/v1/admin/users',{key:SERVICE_ROLE_KEY,token:SERVICE_ROLE_KEY,body:{email,password,email_confirm:true},expected:[200,201]});
 return signIn({id:user.id,email,password});
};
for(const name of ['teacher','reviewer','admin','learner','peer','otherTeacher','otherAdmin'])actors[name]=await make(name);
const {teacher,reviewer,admin,learner,peer,otherTeacher,otherAdmin}=actors;
const roles=[['teacher','teacher'],['reviewer','reviewer'],['admin','admin'],['learner','learner'],['peer','learner'],['otherTeacher','teacher']];
const memberships=roles.map(([name,role])=>"('"+org+"','"+actors[name].id+"','"+role+"')").concat("('"+foreignOrg+"','"+otherAdmin.id+"','admin')");
execFileSync('psql',[DB_URL,'-v','ON_ERROR_STOP=1','-c',"insert into public.cri_organizations(id,slug,name) values ('"+org+"','qa-"+run+"','Synthetic QA'),('"+foreignOrg+"','foreign-"+run+"','Foreign QA'); insert into public.cri_memberships(organization_id,user_id,role) values "+memberships.join(',')],{stdio:['ignore','ignore','pipe']});
const fixture=await readFile('supabase/tests/teacher_workspace_review_release.sql','utf8');
const payload=JSON.parse(fixture.match(/set_config\('twqa.payload','([\s\S]*?)'::jsonb::text,true\)/)[1]);
payload.id='qa-'+run;payload.title={it:'Corso sintetico QA',en:'Synthetic QA course'};
for(const question of payload.questions)question.explanation={it:'Spiegazione QA',en:'QA explanation'};
const courseId=payload.id;
const draft=(await rpc(teacher,'cri_teacher_create_draft',{p_expected_user:teacher.id,p_org:org,p_course_id:courseId,p_base_version:null,p_payload:payload}))[0];
assert.ok(draft.id);
assert.deepEqual(await query(otherTeacher,'cri_course_drafts?select=id&id=eq.'+draft.id),[]);
// Test the exact browser origin before any browser authoring. Never bypass CORS.
const publisherUrl=base+'/functions/v1/course-publish';
const preflight=await fetch(publisherUrl,{method:'OPTIONS',headers:{Origin:portalOrigin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,apikey,content-type,x-client-info'}});
// Kong may answer OPTIONS itself with 200 and a wildcard. The function's
// origin authorization must be verified on actual POST, not gateway preflight.
assert.ok(preflight.ok,'local publisher preflight HTTP '+preflight.status);
assert.ok([portalOrigin,'*'].includes(preflight.headers.get('access-control-allow-origin')),'local publisher preflight origin');
const command={draftId:draft.id,revision:1,confirmPracticeRights:true};
const rejected=await http('/functions/v1/course-publish',{token:teacher.token,body:command,headers:{Origin:'https://invalid.example'},expected:403});
assert.equal(rejected.code,'forbidden');
assert.deepEqual(await query(teacher,'cri_course_versions?select=id&organization_id=eq.'+org+'&course_id=eq.'+courseId),[],'foreign origin cannot publish even with valid teacher JWT');
const publish=(actor,expected)=>http('/functions/v1/course-publish',{token:actor.token,body:command,headers:{Origin:portalOrigin},expected});
await publish(reviewer,403);await publish(admin,403);await publish(otherTeacher,403);await publish(otherAdmin,403);await publish(learner,403);
const release=await publish(teacher,200);assert.ok(release.releaseId);
console.log('PASS local publisher CORS: actual authenticated POST allowed for loopback and denied for foreign origin');
assert.deepEqual(await publish(teacher,200),release);
const version=release.releaseId;
assert.equal((await query(teacher,'cri_course_units?select=lesson_id&version_id=eq.'+version)).length,2);
assert.deepEqual(await query(otherTeacher,'cri_course_versions?select=id&id=eq.'+version),[]);
assert.deepEqual(await query(learner,'cri_course_versions?select=id&id=eq.'+version),[]);
const registry=(await query(teacher,'cri_courses?select=id&organization_id=eq.'+org+'&course_id=eq.'+courseId))[0];
// Independent course from another teacher: one duplicate and one distinct item.
const foreignPayload=JSON.parse(JSON.stringify(payload));foreignPayload.id='qa-import-'+run;
foreignPayload.title={it:'Corso importazione QA',en:'QA import course'};
foreignPayload.questions[1].prompt={it:'Quale procedura di verifica si utilizza nel test di importazione QA?',en:'Which verification procedure is used in the QA import test?'};
foreignPayload.questions[1].tags=['Tag condiviso QA','Sicurezza QA'];delete foreignPayload.questions[1].concept;
const foreignDraft=(await rpc(otherTeacher,'cri_teacher_create_draft',{p_expected_user:otherTeacher.id,p_org:org,p_course_id:foreignPayload.id,p_base_version:null,p_payload:foreignPayload}))[0];
const foreignRegistry=(await query(otherTeacher,'cri_courses?select=id&organization_id=eq.'+org+'&course_id=eq.'+foreignPayload.id))[0];
const importParams={p_course:registry.id,p_query:'',p_after:null,p_limit:30,p_include_similar:false};
const visibleImports=await rpc(teacher,'cri_qb_course_import_catalog',importParams);
assert.equal(visibleImports.length,1);assert.equal(visibleImports[0].prompt.it,foreignPayload.questions[1].prompt.it);
assert.equal(visibleImports[0].similar,false);assert.ok(!('correct' in visibleImports[0])&&!('explanation' in visibleImports[0]));
const allImports=await rpc(teacher,'cri_qb_course_import_catalog',{...importParams,p_include_similar:true});
assert.equal(allImports.length,2);assert.ok(allImports.some(q=>q.similar&&q.prompt.it===foreignPayload.questions[0].prompt.it));
await rpc(learner,'cri_qb_course_import_catalog',importParams,403);
await rpc(otherTeacher,'cri_qb_course_import_catalog',importParams,403);
const pick=visibleImports[0],copyParams={p_course:registry.id,p_question:pick.id,p_revision:pick.revisionId};
await rpc(learner,'cri_qb_copy_course_question',copyParams,403);
await rpc(otherTeacher,'cri_qb_copy_course_question',copyParams,403);
const copyReceipt=await rpc(teacher,'cri_qb_copy_course_question',copyParams);
assert.match(copyReceipt.id,/^question-[0-9a-f-]{36}$/);assert.equal(copyReceipt.correct,foreignPayload.questions[1].correct);
assert.equal(copyReceipt.prompt.it,foreignPayload.questions[1].prompt.it);assert.deepEqual(copyReceipt.tags,foreignPayload.questions[1].tags);
const sharedTags=await rpc(teacher,'cri_qb_course_tag_suggestions',{p_course:registry.id,p_query:'tag condiviso'});assert.deepEqual(sharedTags,['Tag condiviso QA']);
await rpc(learner,'cri_qb_course_tag_suggestions',{p_course:registry.id,p_query:'tag'},403);await rpc(otherTeacher,'cri_qb_course_tag_suggestions',{p_course:registry.id,p_query:'tag'},403);
const taggedRelease=await http('/functions/v1/course-publish',{token:otherTeacher.token,body:{draftId:foreignDraft.id,revision:foreignDraft.revision,confirmPracticeRights:true},headers:{Origin:portalOrigin}});
const taggedUnits=await query(otherTeacher,'cri_course_units?select=questions&version_id=eq.'+taggedRelease.releaseId);const tagQuestion=taggedUnits.flatMap(u=>u.questions).find(q=>q.id===foreignPayload.questions[1].id);assert.deepEqual(tagQuestion.tags,foreignPayload.questions[1].tags);assert.equal('concept' in tagQuestion,false);
console.log('PASS tag-only question indexing, cross-course tag suggestions, import receipt, permissions and immutable release');
console.log('PASS automatic draft index, private import discovery, duplicate suppression and authorized editable copy');
const ed=(await http('/rest/v1/cri_course_editions?select=id',{token:teacher.token,body:{organization_id:org,course_id:courseId,course_version:1,title:'Edizione sintetica QA'},headers:{Prefer:'return=representation'},expected:201}))[0];
const edition=ed.id;
const progressPath='/rest/v1/cri_course_progress';
const progressFilter='version_id=eq.'+version+'&edition_id=eq.'+edition+'&kind=eq.reader';
const readerProgress=()=>query(learner,'cri_course_progress?'+progressFilter+'&select=revision,payload');
// Real JWT-bound Classroom session, restricted to this teacher-owned version.
const live=(actor,action,session,data,expected=200)=>rpc(actor,'cri_live_teacher',{p_action:action,p_session:session,p_data:data},expected);
const launch={organization:org,count:2,course_version_id:version};
await live(otherTeacher,'start',null,launch,403);await live(learner,'start',null,launch,403);
const session=await live(teacher,'start',null,launch);assert.ok(session.id);assert.equal(session.index,0);
await live(otherTeacher,'state',session.id,{},403);
await live(teacher,'end',session.id,{});
console.log('PASS real JWT-bound Classroom session and foreign teacher denial');
await http('/rest/v1/cri_course_enrollments',{token:learner.token,body:{edition_id:edition,user_id:learner.id},expected:[401,403]});
const invite=await rpc(teacher,'cri_course_invite',{p_course:registry.id,p_edition:edition,p_email:learner.email,p_kind:'learner'});
assert.deepEqual(await query(peer,'cri_course_invitations?select=id&id=eq.'+invite),[]);
await rpc(peer,'cri_course_invite_accept',{p_invite:invite},403);
console.log('PASS real Auth, private teacher draft, direct teacher Edge publication, replay, enrollment denial');
// Adapt ONLY the generated dist config to the isolated local API.
const root=resolve('dist');
const cfg=root+'/src/supabase-config.js',foundation=root+'/src/supabase-foundation.js';
await writeFile(cfg,'export const supabaseConfig=Object.freeze('+JSON.stringify({environment:'development',url:base,publishableKey:ANON_KEY,foundationVersion:1})+');\n');
const original=await readFile(foundation,'utf8'),start=original.indexOf('export function validateConfig('),end=original.indexOf('export async function checkFoundation');
assert.ok(start>=0&&end>start);
await writeFile(foundation,original.slice(0,start)+'export function validateConfig(config){if(config.url!== '+JSON.stringify(base)+' || config.publishableKey!== '+JSON.stringify(ANON_KEY)+')throw Error("local-config-only");return new URL(config.url).origin;}\n'+original.slice(end));
for(const file of ['index.html','account.html','live-phone.html']){const path=root+'/'+file;await writeFile(path,(await readFile(path,'utf8')).replaceAll('https://prcsqoiewfxjglwwipbi.supabase.co',base))}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);const target=resolve(root,'.'+(path.endsWith('/')?path+'index.html':path));if(!target.startsWith(root+sep))throw Error('path');res.setHeader('content-type',mime[extname(target)]||'application/octet-stream');res.end(await readFile(target))}catch{res.statusCode=404;res.end('Not found')}});
await new Promise(r=>server.listen(18765,'127.0.0.1',r));const portal='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:800},locale:'it-IT'}),errors=[];
 page.on('pageerror',()=>errors.push('pageerror'));
 await page.route('https://prcsqoiewfxjglwwipbi.supabase.co/**',r=>r.abort());
 await page.goto(portal+'/account.html');
 await page.locator('#login-view').waitFor({state:'visible'});
 await page.locator('#email').fill(learner.email);await page.locator('#password').fill(learner.password);
 await page.getByRole('button',{name:'Accedi',exact:true}).click();
 await page.locator('#account-view').waitFor({state:'visible'});assert.equal(await page.locator('#account-email').textContent(),learner.email);
 await page.getByRole('button',{name:'Accetta',exact:true}).waitFor();
 await page.getByRole('button',{name:'Accetta',exact:true}).click();
 await page.getByRole('button',{name:'Accetta',exact:true}).waitFor({state:'hidden'});
 await page.goto(portal+'/#courses');
 await page.getByRole('button',{name:'Apri corso',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Gestisci',exact:true}).count(),0);
 await page.getByRole('button',{name:'Apri corso',exact:true}).click();
 await page.getByText('l1',{exact:true}).first().waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS Chromium real SDK login, invitation acceptance, course access');
 // Use the real browser SDK and RLS, but inject two deterministic transport faults.
 // A failed request must retain the learner's state; a lost response must reconcile
 // the committed revision without overwriting a newer state or creating a duplicate.
 let fault='before-write',lostStatus=null;
 const progressRoute=url=>url.origin===base&&url.pathname===progressPath;
 await page.route(progressRoute,async route=>{
  const method=route.request().method();
  if(!['POST','PATCH'].includes(method)||!fault)return route.continue();
  if(fault==='before-write')return route.abort('failed');
  if(fault==='lost-ack'){fault=null;const response=await route.fetch();lostStatus=response.status();return route.abort('failed')}
  return route.continue();
 });
 const failedSave=()=>page.waitForFunction(()=>document.querySelector('#cloud-progress-status')?.textContent.includes('Salvataggio cloud non riuscito'));
 const synced=()=>page.waitForFunction(()=>document.querySelector('#cloud-progress-status')?.textContent==='Avanzamento sincronizzato');
 const retry=page.getByRole('button',{name:'Riprova salvataggio',exact:true});
 await page.locator('.lesson-row').filter({hasText:'l1'}).locator('.lesson-open').click();
 await failedSave();assert.equal((await readerProgress()).length,0);assert.ok(await retry.isVisible());
 fault=null;await retry.click();await synced();
 const firstProgress=await readerProgress();assert.equal(firstProgress.length,1);assert.equal(firstProgress[0].payload.last,'l1');assert.deepEqual(firstProgress[0].payload.completed,[]);
 fault='lost-ack';await page.evaluate(()=>location.hash='lesson/l2');await failedSave();
 assert.ok(lostStatus>=200&&lostStatus<300,'the write was committed before the acknowledgement was lost');
 const committed=await readerProgress();assert.equal(committed.length,1);assert.equal(committed[0].payload.last,'l2');assert.ok(committed[0].revision>firstProgress[0].revision);
 await retry.click();await synced();const recovered=await readerProgress();assert.equal(recovered.length,1);assert.equal(recovered[0].payload.last,'l2');assert.ok(recovered[0].revision>=committed[0].revision);assert.deepEqual(recovered[0].payload.completed,[]);
 await page.unroute(progressRoute);
 console.log('PASS Chromium real SDK progress retry and lost acknowledgement reconciliation');
 await page.goto(portal+'/account.html');await page.locator('#logout').click();await page.locator('#login-view').waitFor();
 await page.goto(portal+'/#courses');await page.getByText('Accedi per consultare i tuoi corsi.',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Apri corso',exact:true}).count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS Chromium logout removes private course catalogue');
 const signIn=page.locator('[data-portal-login]');await signIn.click();
 const login=page.getByRole('dialog',{name:'Accedi',exact:true});await login.waitFor();
 const loginBounds=await login.boundingBox(),loginViewport=page.viewportSize();
 assert.ok(Math.abs(loginBounds.x+loginBounds.width/2-loginViewport.width/2)<3&&Math.abs(loginBounds.y+loginBounds.height/2-loginViewport.height/2)<3,'login dialog is centered');
 await login.getByRole('button',{name:'Annulla',exact:true}).click();assert.equal(new URL(page.url()).hash,'#courses');
 await signIn.click();await login.waitFor();
 await login.getByLabel('Email',{exact:true}).fill(teacher.email);await login.getByLabel('Password',{exact:true}).fill(teacher.password);
 await Promise.all([page.waitForNavigation(),login.getByRole('button',{name:'Accedi',exact:true}).click()]);
 assert.equal(new URL(page.url()).hash,'#courses');await page.locator('.personal-catalogue-open').first().waitFor();
 console.log('PASS real same-route login dialog and catalogue refresh');
 await page.goto(portal+'/#home');
 await page.getByRole('button',{name:'Area docente',exact:true}).waitFor();
 await page.getByRole('button',{name:'Area docente',exact:true}).click();
 const menu=page.getByRole('navigation',{name:'Sezioni dell’Area docente',exact:true});await menu.waitFor();
 assert.equal(await menu.locator('.step-track .step-slot .step-tile').count(),4);
 assert.equal(await menu.locator('.step-tile.current').getAttribute('aria-label'),'Corsi');
 assert.equal(await page.locator('.teacher-tool-menu,.teacher-tool-menu .resource-card').count(),0);
 assert.equal(new URL(page.url()).hash,'#teacher/courses');
 await page.getByRole('heading',{name:'I miei corsi',exact:true}).waitFor();await page.getByRole('heading',{name:'Corso sintetico QA',exact:true}).waitFor();await captureVisual(page,'teacher-courses');
 await page.getByRole('heading',{name:'Corso sintetico QA',exact:true}).waitFor();
 await page.locator('#app[data-heading-band]').waitFor();
 assert.ok(await page.evaluate(()=>{const app=document.querySelector('#app'),bar=app.querySelector('.topbar'),heading=app.querySelector('[data-page-band-heading]'),surface=getComputedStyle(app,'::before');return surface.backgroundImage.startsWith('linear-gradient(')&&surface.clipPath.startsWith('path(')&&getComputedStyle(bar).backgroundImage===surface.backgroundImage&&getComputedStyle(bar).backgroundSize===surface.backgroundSize&&heading.getBoundingClientRect().top<=bar.getBoundingClientRect().bottom+1&&heading.getBoundingClientRect().bottom>bar.getBoundingClientRect().bottom}));
 await page.evaluate(()=>document.fonts.ready);
 for(const width of [1440,1280,1024,768,390,320]){await page.setViewportSize({width,height:800});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.ok(await page.evaluate(()=>{const app=document.querySelector('#app'),heading=app.querySelector('[data-page-band-heading]'),b=app.querySelector('.brand').getBoundingClientRect(),a=app.querySelector('.header-actions').getBoundingClientRect(),h=heading.getBoundingClientRect();const title=heading.querySelector('h1').getBoundingClientRect();return Math.abs((title.left+title.right-h.left-h.right)/2)<1&&document.documentElement.scrollWidth<=document.documentElement.clientWidth+2&&(!app.hasAttribute('data-heading-band-compact')||h.left>=Math.min(b.right,a.right)-1&&h.right<=Math.max(b.left,a.left)+1)}),'header collision or overflow at '+width)}
 await page.setViewportSize({width:1280,height:800});
 for(const name of ['Corsi','Compiti','Calendario','Enciclopedia'])assert.equal(await menu.getByRole('button',{name,exact:true}).count(),1);
 assert.equal(await page.getByRole('button',{name:'Panoramica',exact:true}).count(),0);
 await page.reload();await menu.waitFor();await page.getByRole('heading',{name:'Corso sintetico QA',exact:true}).waitFor();assert.equal(new URL(page.url()).hash,'#teacher/courses');
 await page.goto(portal+'/#courses');await page.getByRole('heading',{name:'Corso sintetico QA',exact:true}).waitFor();assert.equal(await menu.count(),0);
 await page.getByRole('button',{name:'Area docente',exact:true}).click();await menu.waitFor();
 // Deliberately leave while the initial read is pending: no write/discard dialog is justified.
 let releaseHomework;const homeworkGate=new Promise(r=>releaseHomework=r);let held=false;const homeworkRead=url=>url.origin===base&&/\/rest\/v1\/rpc\/.*homework/.test(url.pathname);await page.route(homeworkRead,async route=>{held=true;await homeworkGate;await route.continue().catch(()=>{})});
 let leavePrompt=false;const rejectPrompt=async dialog=>{leavePrompt=true;await dialog.dismiss()};page.on('dialog',rejectPrompt);
 try{await menu.getByRole('button',{name:'Compiti',exact:true}).click();await page.getByRole('heading',{name:'Compiti — Area docente',exact:true}).waitFor();assert.equal(new URL(page.url()).hash,'#homework-cloud-studio');await menu.getByRole('button',{name:'Corsi',exact:true}).click();await page.waitForURL(/#teacher\/courses$/);assert.equal(leavePrompt,false)}finally{releaseHomework();page.off('dialog',rejectPrompt);await page.unroute(homeworkRead)}
 console.log('PASS leaving Homework during read without false unsaved-change prompt',held);await page.getByRole('heading',{name:'Corso sintetico QA',exact:true}).waitFor();assert.equal(new URL(page.url()).hash,'#teacher/courses');assert.equal(await menu.locator('.step-tile.current').getAttribute('aria-label'),'Corsi');
 await page.getByRole('button',{name:'Area docente',exact:true}).click();await menu.waitFor();
 await menu.getByRole('button',{name:'Calendario',exact:true}).click();await page.getByRole('heading',{name:'Calendario corsi',exact:true}).waitFor();assert.equal(new URL(page.url()).hash,'#teacher/calendar');
 await page.getByRole('button',{name:'Area docente',exact:true}).click();await menu.waitFor();
 await menu.getByRole('button',{name:'Enciclopedia',exact:true}).click();await page.waitForURL(/#wiki-cloud.*manage/);
 await page.goto(portal+'/#teacher');await menu.waitFor();
 const assertIcons=async locator=>assert.ok(await locator.evaluateAll(nodes=>nodes.length>0&&nodes.every(n=>n.querySelector('svg.lucide'))),'all navigation/row symbols must render SVGs');
 for(const width of [390,320]){await page.setViewportSize({width,height:800});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),'home overflow '+width)}
 await page.setViewportSize({width:1280,height:800});
 await page.goto(portal+'/#courses');
 await page.getByRole('heading',{name:'Corso sintetico QA',exact:true}).waitFor();
 assert.equal(new URL(page.url()).hash,'#courses');
 assert.equal(await page.getByRole('heading',{name:'I miei corsi',exact:true}).count(),1);
 assert.equal(await page.getByRole('heading',{name:'Corsi che gestisco',exact:true}).count(),1);
 assert.equal(await page.getByRole('button',{name:'Nuovo corso',exact:true}).count(),1);
 await assertIcons(page.locator('.personal-catalogue-row .symbol'));
 assert.equal(await page.locator('#teacher-organization').count(),0);
 await page.goto(portal+'/#teacher/courses');
 await page.getByRole('heading',{name:'Corso sintetico QA',exact:true}).waitFor();
 assert.equal(new URL(page.url()).hash,'#teacher/courses');await menu.waitFor();
 // Test the reported route, not only the teacher catalogue alias.
 await page.goto(portal+'/#courses');
 await page.getByRole('heading',{name:'Corso sintetico QA',exact:true}).waitFor();
 await page.locator('.page-heading[data-page-band-heading] .page-back-slot').waitFor();
 const chromeGeometry=()=>page.evaluate(()=>{
  const heading=document.querySelector('[data-page-band-heading]'),bar=document.querySelector('.topbar'),back=heading?.querySelector('.page-back-slot'),title=heading?.querySelector('h1');
  const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
  return heading&&bar&&back&&title?{bar:box(bar),heading:box(heading),back:box(back),title:box(title)}:null;
 });
 const initialChrome=await chromeGeometry();
 await page.evaluate(()=>{window.__chromeFrames=[];window.__chromeTrace=true;function sample(){const bar=document.querySelector('.topbar'),h=document.querySelector('[data-page-band-heading]'),title=h?.querySelector('h1'),back=h?.querySelector('.page-back-slot');if(bar&&h&&title&&back){const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};window.__chromeFrames.push({bar:box(bar),heading:box(h),title:box(title),back:box(back)})}if(window.__chromeTrace)requestAnimationFrame(sample)}requestAnimationFrame(sample)});
 await page.locator('.personal-catalogue-row').filter({has:page.getByRole('heading',{name:'Corso sintetico QA',exact:true})}).locator('.personal-catalogue-open').click();
 await page.getByRole('navigation',{name:'Gestione del corso',exact:true}).waitFor();
 await page.locator('.page-heading[data-page-band-heading] h1').filter({hasText:'Corso sintetico QA'}).waitFor();
 await page.locator('.personal-program-static').waitFor();
 await captureVisual(page,'teacher-programme-collapsed');
 const headerOrder=await page.locator('.topbar .header-actions').evaluate(e=>Array.from(e.children).map(c=>c.querySelector('#header-profile-label')?'account':c.id==='teacher-workspace-link'?'teacher':c.id==='header-settings'?'settings':c.id));assert.deepEqual(headerOrder,['account','teacher','settings']);
 const programmeFields=await page.locator('.personal-program-data').evaluate(e=>{const a=e.querySelector('.personal-program-classification'),b=e.querySelector('.personal-program-title');return [a.getBoundingClientRect().x,a.getBoundingClientRect().y,b.getBoundingClientRect().x,b.getBoundingClientRect().y]});assert.ok(programmeFields[0]<programmeFields[2]&&Math.abs(programmeFields[1]-programmeFields[3])<1,'classification precedes title on same row');
 const moduleRadius=await page.locator('.programme-module-disclosure>summary').first().evaluate(e=>{const s=getComputedStyle(e);return [s.borderBottomLeftRadius,s.borderBottomRightRadius]});assert.ok(moduleRadius.every(r=>parseFloat(r)>0),'closed module has rounded bottom corners');assert.equal(await page.locator('.programme-module-disclosure .teacher-module-recap:visible').count(),0,'closed module has no recap');
 const finalChrome=await chromeGeometry();
 const frames=await page.evaluate(()=>{window.__chromeTrace=false;return window.__chromeFrames});
 assert.ok(frames.length>2,'sample rendered route transition');
 for(const frame of [...frames,finalChrome])for(const field of ['bar','heading','title','back'])assert.ok(Math.abs(frame[field].y-initialChrome[field].y)<=1.5,'stable vertical '+field+' '+JSON.stringify({initial:initialChrome[field],actual:frame[field]}));
 assert.ok(Math.abs(finalChrome.back.x-initialChrome.back.x)<=1.5,'stable horizontal back slot');
 console.log('PASS stable portal chrome across courses to managed programme, '+frames.length+' animation frames');
 assert.match(new URL(page.url()).hash,/^#teacher\/course\//);
 const tools=page.getByRole('navigation',{name:'Gestione del corso',exact:true});
 assert.equal(await tools.locator('.step-track .step-slot .step-tile').count(),4);
 for(const name of ['Programma','Domande','Edizioni','Impostazioni'])assert.equal(await tools.getByRole('button',{name,exact:true}).count(),1);
 assert.equal(await tools.locator('.step-tile.current').getAttribute('aria-label'),'Programma');
 await assertIcons(tools.locator('.step-tile'));
 // Compare the actual programme and questions section chrome, including loading and hover.
 const sectionHeader=()=>page.locator('.teacher-course-detail>.teacher-reader-section>.reader-step-header>.reader-step-header-content');
 const sectionHeight=()=>sectionHeader().evaluate(e=>e.getBoundingClientRect().height);
 for(const width of [1280,390,320]){
  await page.setViewportSize({width,height:900});
  await tools.getByRole('button',{name:'Programma',exact:true}).click();
  await page.locator('.personal-program-static').waitFor();
  const programmeHeight=await sectionHeight();
  await tools.getByRole('button',{name:'Domande',exact:true}).click();
  await page.locator('.teacher-questions-section').waitFor();
  assert.ok(Math.abs((await sectionHeight())-programmeHeight)<.5,'same section height while questions load at '+width);
  await page.locator('.teacher-questions-section .question-list').waitFor();
  assert.ok(Math.abs((await sectionHeight())-programmeHeight)<.5,'same section height after questions load at '+width);
  const title=sectionHeader().locator('.reader-step-heading h2'),original=await title.textContent();
  const long='Titolo estremamente lungo della sezione delle domande '.repeat(30).trim();
  await title.evaluate((e,t)=>e.textContent=t,long);
  await page.waitForFunction(()=>document.querySelector('.teacher-questions-section .reader-step-heading h2')?.dataset.pageTitleTruncated==='true');
  const metrics=await title.evaluate(e=>{const s=getComputedStyle(e);return {font:parseFloat(s.fontSize),min:1.25*parseFloat(getComputedStyle(document.documentElement).fontSize),whiteSpace:s.whiteSpace,ellipsis:s.textOverflow,full:e.textContent,tooltip:e.title}});
  assert.ok(Math.abs(metrics.font-metrics.min)<.2&&metrics.whiteSpace==='nowrap'&&metrics.ellipsis==='ellipsis'&&metrics.full===long&&metrics.tooltip===long,'long section title truncation '+JSON.stringify(metrics));
  assert.ok(Math.abs((await sectionHeight())-programmeHeight)<.5,'long title does not enlarge section header');
  await title.evaluate((e,t)=>e.textContent=t,original);
  await page.waitForFunction(()=>document.querySelector('.teacher-questions-section .reader-step-heading h2')?.dataset.pageTitleTruncated!=='true');
 }
 await page.setViewportSize({width:1280,height:900});
 await page.getByRole('button',{name:'Nuova domanda',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Gestisci',exact:true}).count(),0);
 assert.equal(await page.getByText('Domande del programma selezionato. Gestisci e condividi le domande nella banca del corso.',{exact:true}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Modifica nel Teaching Studio',exact:true}).count(),0);
 assert.ok(await page.locator('.teacher-questions-section .teacher-question-row strong').evaluateAll(nodes=>nodes.length>0&&nodes.every(n=>getComputedStyle(n).fontWeight==='400')));assert.ok(await page.locator('.teacher-question-groups .teacher-module-head').count()>0);
 console.log('PASS actual Programme/Questions equal fixed section heights and adaptive ellipsis at 1280/390/320');
 // Direct editing is part of the course tab, with no standalone bank route.
 const firstQuestionGroup=page.locator('.teacher-question-groups .programme-module-disclosure').first();await firstQuestionGroup.locator('summary').click();
 const assertQuestionCorners=async locator=>{const radii=await locator.evaluateAll(nodes=>{const probe=document.createElement('span');probe.style.borderRadius='var(--br-standard)';document.body.append(probe);const radius=getComputedStyle(probe).borderTopLeftRadius;probe.remove();return {radius,rows:nodes.map(n=>{const s=getComputedStyle(n);return [s.borderTopLeftRadius,s.borderTopRightRadius,s.borderBottomLeftRadius,s.borderBottomRightRadius]})}});assert.ok(parseFloat(radii.radius)>0&&radii.rows.length>0&&radii.rows.every(row=>row.every(r=>r===radii.radius)),'all question row corners match standard radius '+JSON.stringify(radii))};
 await captureVisual(page,'teacher-questions-expanded');
 const firstQuestion=firstQuestionGroup.locator('.teacher-question-row').first();await assertQuestionCorners(firstQuestionGroup.locator('.teacher-question-row'));await firstQuestion.hover();await assertQuestionCorners(firstQuestion);await firstQuestion.click();
 const questionDialog=page.getByRole('dialog',{name:'Modifica domanda'});await questionDialog.waitFor();assert.ok(await firstQuestionGroup.evaluate(e=>e.open));assert.ok(await firstQuestionGroup.locator('.teacher-question-row').first().evaluate(e=>e.classList.contains('teacher-lesson-row')));await questionDialog.locator('.course-question-dialog-footer').waitFor({state:'visible'});assert.equal(await questionDialog.locator('.course-question-editor-section').count(),4);assert.ok(await questionDialog.locator('.course-question-dialog-head').evaluate(e=>getComputedStyle(e).backgroundImage.includes('linear-gradient')));assert.ok(await questionDialog.locator('.course-question-dialog-body').evaluate(e=>e.scrollHeight<=e.clientHeight+2),'ordinary question fits desktop editor');assert.ok(await questionDialog.getByRole('combobox',{name:'Modulo',exact:true}).isVisible());
 assert.ok(await questionDialog.getByRole('textbox',{name:'Domanda',exact:true}).inputValue());
 await captureVisual(page,'teacher-question-edit');
 const equalHeaders=async()=>{const heights=await questionDialog.locator('.course-question-editor-section>.teacher-builder-section-head').evaluateAll(nodes=>nodes.map(e=>e.getBoundingClientRect().height));assert.equal(heights.length,4);assert.ok(Math.max(...heights)-Math.min(...heights)<.5,'same red header heights '+heights)};
 await equalHeaders();assert.equal(await questionDialog.getByRole('combobox',{name:'Concetto verificato',exact:true}).count(),0);
 assert.deepEqual(await questionDialog.locator('.course-question-editor-main h3').allTextContents(),['Domanda','Risposte','Spiegazione']);
 assert.equal(await questionDialog.locator('.course-question-editor-side h3').textContent(),'Classificazione');
 const geometry=await questionDialog.locator('.course-question-editor-fields').evaluate(e=>{const [main,side]=[...e.children].map(c=>c.getBoundingClientRect());return {main:main.width,side:side.width,offset:Math.abs(main.top-side.top)}});
 assert.ok(geometry.main>geometry.side*1.5&&geometry.offset<1,'content-first desktop geometry');
 assert.ok(await questionDialog.locator('.course-question-text').evaluateAll(nodes=>nodes.every(e=>getComputedStyle(e).resize==='none')),'no resize handles');
 assert.ok(await questionDialog.locator('.course-question-add-answer').evaluate(e=>e.getBoundingClientRect().height<e.closest('.teacher-builder-section-head').getBoundingClientRect().height-5),'compact add control');
 assert.ok(await questionDialog.locator('.course-question-tag-field').evaluate(e=>!!e.querySelector('.course-question-tag')&&!!e.querySelector('input')),'pills and input share one surface');
 assert.ok(await questionDialog.locator('.course-question-text--prompt').evaluate(e=>getComputedStyle(e).backgroundColor!=='rgba(0, 0, 0, 0)'),'visible prompt editing surface');
 assert.equal(await questionDialog.getByText(/^Fonte:/).count(),0);
 const tagBox=questionDialog.getByRole('combobox',{name:'Tag',exact:true});await tagBox.fill('Tag condiviso');
 await questionDialog.getByRole('option',{name:'Tag condiviso QA',exact:true}).waitFor();await captureVisual(page,'teacher-question-tag-suggestions');assert.ok(await questionDialog.locator('.course-question-tag-suggestions').evaluate(e=>getComputedStyle(e).position==='absolute'),'suggestions do not reflow the editor');await tagBox.press('ArrowDown');await tagBox.press('Enter');
 await questionDialog.getByRole('button',{name:'Rimuovi tag Tag condiviso QA',exact:true}).waitFor();
 await tagBox.fill('Tag appena creato QA');await tagBox.press('Enter');
 await questionDialog.getByRole('button',{name:'Rimuovi tag Tag appena creato QA',exact:true}).click();assert.equal(await questionDialog.getByRole('button',{name:'Rimuovi tag Tag appena creato QA',exact:true}).count(),0);
 await page.setViewportSize({width:1366,height:768});
 assert.ok(await questionDialog.locator('.course-question-dialog-body').evaluate(e=>e.scrollHeight<=e.clientHeight+2),'ordinary question fits 1366x768 without vertical scroll');
 assert.ok(await questionDialog.locator('.course-question-dialog-body').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'no desktop horizontal overflow');
 const desktopColumns=await questionDialog.locator('.course-question-editor-fields').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length);assert.equal(desktopColumns,2);
 const growing=questionDialog.locator('.course-question-text');const originalValues=await growing.evaluateAll(nodes=>nodes.map(e=>e.value));const initialHeights=await growing.evaluateAll(nodes=>nodes.map(e=>e.getBoundingClientRect().height));
 for(let i=0;i<originalValues.length;i++){await growing.nth(i).fill(('Riga di prova con testo esteso per il collaudo del campo.\n').repeat(5));assert.ok(await growing.nth(i).evaluate((e,h)=>e.getBoundingClientRect().height>h+3,initialHeights[i]),'field grows with multiline content');await growing.nth(i).fill(('Testo molto lungo.\n').repeat(100));assert.ok(await growing.nth(i).evaluate(e=>e.scrollHeight>e.clientHeight&&e.getBoundingClientRect().height<=parseFloat(getComputedStyle(e).maxBlockSize)+2),'long field scrolls within bounded height');}
 await equalHeaders();assert.ok(await questionDialog.getByRole('button',{name:'Salva',exact:true}).evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight));
 await captureVisual(page,'teacher-question-long-text');
 for(let i=0;i<originalValues.length;i++)await growing.nth(i).fill(originalValues[i]);
 await page.setViewportSize({width:390,height:844});assert.ok(await questionDialog.locator('.course-question-dialog-body').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'no mobile horizontal overflow');assert.equal(await questionDialog.locator('.course-question-editor-fields').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1);
 await captureVisual(page,'teacher-question-mobile');
 await page.setViewportSize({width:1280,height:900});
 console.log('PASS grouped Programme rows and compact question editor: red headers, no desktop scrolling, responsive mobile layout');
 await questionDialog.getByRole('button',{name:'Annulla',exact:true}).click();
 await page.getByRole('button',{name:'Importa domanda',exact:true}).click();
 const importDialog=page.getByRole('dialog',{name:'Importa domanda'});await importDialog.waitFor();
 await importDialog.getByRole('checkbox',{name:'Mostra anche domande simili'}).waitFor();
 const candidate=importDialog.getByRole('button',{name:/Quale procedura di verifica si utilizza/});await candidate.waitFor();await captureVisual(page,'teacher-question-import');await assertQuestionCorners(importDialog.locator('.teacher-question-row'));await candidate.hover();await assertQuestionCorners(candidate);await candidate.click();
 const importedEditor=page.getByRole('dialog',{name:'Nuova domanda'});await importedEditor.waitFor();await captureVisual(page,'teacher-question-new');
 await importedEditor.getByRole('combobox',{name:'Modulo',exact:true}).selectOption('m1');
 await importedEditor.getByRole('button',{name:'Rimuovi tag Tag condiviso QA',exact:true}).waitFor();const importTags=importedEditor.getByRole('combobox',{name:'Tag',exact:true});await importTags.fill('Tag locale QA');await importTags.press('Enter');
 await importedEditor.getByRole('textbox',{name:'Domanda',exact:true}).fill('Domanda importata e modificata QA');
 await importedEditor.getByRole('button',{name:'Salva',exact:true}).click();
 await importedEditor.waitFor({state:'detached'});
 await page.getByText('Domanda importata e modificata QA',{exact:true}).waitFor();
 const editedDraft=(await query(teacher,'cri_course_drafts?select=payload&id=eq.'+draft.id))[0].payload;
 const edited=editedDraft.questions.find(q=>q.prompt.it==='Domanda importata e modificata QA');
 assert.match(edited.id,/^question-[0-9a-f-]{36}$/);assert.deepEqual(edited.tags,['Tag condiviso QA','Sicurezza QA','Tag locale QA']);assert.equal('concept' in edited,false);
 assert.equal(editedDraft.questions.length,payload.questions.length+1);
 const originalDraft=(await query(otherTeacher,'cri_course_drafts?select=payload&id=eq.'+foreignDraft.id))[0].payload;
 assert.deepEqual(originalDraft.questions,foreignPayload.questions,'import edit never changes source course');
 const releaseUnits=await query(teacher,'cri_course_units?select=questions&version_id=eq.'+version);
 assert.ok(!releaseUnits.flatMap(u=>u.questions).some(q=>q.id===edited.id),'draft edit never rewrites published release');
 console.log('PASS real browser import, direct editable copy, draft persistence, source isolation and immutable published course');
 assert.match(new URL(page.url()).hash,/^#teacher\/course\//);
 assert.equal(await page.getByRole('heading',{name:'Banca domande',exact:true}).count(),0);
 await tools.getByRole('button',{name:'Edizioni',exact:true}).click();
 await page.getByText('Edizione sintetica QA',{exact:true}).first().waitFor();
 await captureVisual(page,'teacher-editions');
 await page.getByRole('button',{name:'Gestisci edizione',exact:true}).click();
 await page.getByRole('button',{name:'Risultati',exact:true}).click();
 await page.getByText(/0 \/ 2 lezioni/).waitFor();
 await captureVisual(page,'teacher-edition-results');
 await page.getByRole('button',{name:'Torna alle edizioni',exact:true}).click();
 await tools.getByRole('button',{name:'Impostazioni',exact:true}).click();
 await captureVisual(page,'teacher-course-settings');
 await page.getByRole('button',{name:'Storico delle versioni',exact:true}).click();
 await page.getByRole('heading',{name:'Versioni pubblicate',exact:true}).waitFor();
 await captureVisual(page,'teacher-published-versions');
 await page.getByRole('heading',{name:'Corso sintetico QA',exact:true}).waitFor();
 assert.equal(await page.locator('#teacher-organization').count(),0);
 assert.equal(await page.getByRole('button',{name:'Revisioni',exact:true}).count(),0);
 await page.getByRole('link',{name:'Indietro',exact:true}).first().click();
 await tools.getByRole('button',{name:'Programma',exact:true}).click();
 await page.locator('.personal-program-static').waitFor();await page.locator('.personal-program-static .teacher-module-recap').first().waitFor({state:'attached'});assert.equal(await page.locator('.personal-program-static .teacher-module-recap:visible').count(),0);assert.equal(await page.locator('.personal-program-static button').count(),0);
 assert.equal(await page.locator('.personal-program-static details[open]').count(),0);
 const disclosure=page.locator('.programme-module-disclosure').first();await disclosure.locator('summary').click();await page.locator('.programme-module-disclosure[open]').first().waitFor();await disclosure.locator('.teacher-module-lessons').waitFor({state:'visible'});await disclosure.locator('.teacher-module-recap').waitFor({state:'visible'});await disclosure.locator('summary').click();await disclosure.locator('.teacher-module-lessons').waitFor({state:'hidden'});await disclosure.locator('.teacher-module-recap').waitFor({state:'hidden'});
 assert.equal(await page.getByText('Lingua principale',{exact:true}).count(),0);assert.equal(await page.getByText('Dati del corso',{exact:true}).count(),0);
 await page.getByRole('button',{name:'Crea un’edizione',exact:true}).click();await page.getByRole('textbox',{name:'Nome edizione',exact:true}).waitFor();await page.locator('.teacher-programme-section .personal-edition-create').getByRole('button',{name:'Annulla',exact:true}).click();
 const previewButton=page.getByRole('button',{name:'Anteprima',exact:true}),editSwitch=page.locator('.teacher-programme-section > .reader-step-header button[data-programme-mode]');
 assert.ok(await previewButton.evaluate(e=>e.classList.contains('teacher-command')));
 assert.equal(await previewButton.evaluate(e=>getComputedStyle(e.parentElement).justifyContent),'flex-end');
 assert.equal((await editSwitch.getAttribute('data-programme-mode'))==='edit',false);
 const programmeRoute=new URL(page.url()).hash;
 const headingBefore=await sectionHeight();
 await sectionHeader().evaluate(el=>el.dataset.qaProgrammeHeader='stable');
 await tools.evaluate(el=>el.dataset.qaCourseStepper='stable');
 await disclosure.locator('summary').click();
 await editSwitch.scrollIntoViewIfNeeded();
 await page.mouse.move(0,0);
 await page.waitForFunction(()=>{const e=document.querySelector('button[data-programme-mode]'),r=e?.getBoundingClientRect();return r&&Math.abs(r.width-r.height)<2});
 assert.equal(await editSwitch.locator('svg.lucide-notebook-pen').count(),1);
 await editSwitch.hover();
 await page.waitForFunction(()=>{const e=document.querySelector('button[data-programme-mode]'),r=e?.getBoundingClientRect();return r&&r.width>r.height+15&&Number(getComputedStyle(e.querySelector('.command-expand-label')).opacity)>.98});
 const initialPill=await editSwitch.boundingBox();
 await editSwitch.evaluate(el=>{window.__qaProgrammeButton=el;window.__qaProgrammeSlot=el.parentElement;window.__qaProgrammeFrames=[];window.__qaProgrammeTracing=true;function sample(){const r=el.getBoundingClientRect();window.__qaProgrammeFrames.push({w:r.width,h:r.height,opacity:Number(getComputedStyle(el.querySelector('.command-expand-label')).opacity)});if(window.__qaProgrammeTracing)requestAnimationFrame(sample)}requestAnimationFrame(sample)});
 // Click toward the left edge, where shortening the label used to lose hover.
 await page.mouse.click(initialPill.x+8,initialPill.y+initialPill.height/2);
 await page.locator('.teacher-editor-form').waitFor();
 await page.waitForFunction(()=>document.querySelector('button[data-programme-mode]')?.getAttribute('aria-label')==='Salva');
 assert.equal(await editSwitch.locator('svg.lucide-save').count(),1);
 const transition=await editSwitch.evaluate(el=>{window.__qaProgrammeTracing=false;return {same:el===window.__qaProgrammeButton&&el.parentElement===window.__qaProgrammeSlot,hover:el.matches(':hover'),frames:window.__qaProgrammeFrames}});
 assert.ok(transition.same&&transition.hover,'same button and slot stay hovered');
 assert.ok(transition.frames.length>0&&transition.frames.every(f=>f.w>f.h+10&&f.opacity>.95),'no collapsed frame during Modifica to Salva');
 await page.mouse.move(0,0);
 await page.waitForFunction(()=>{const e=document.querySelector('button[data-programme-mode]'),r=e?.getBoundingClientRect();return r&&Math.abs(r.width-r.height)<2});
 const addModule=page.getByRole('button',{name:'Aggiungi modulo',exact:true});
 await addModule.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>{const e=document.querySelector('.teacher-builder-modules button[data-expand-command=true]'),r=e?.getBoundingClientRect();return r&&Math.abs(r.width-r.height)<2});
 await addModule.hover();
 await page.waitForFunction(()=>{const e=document.querySelector('.teacher-builder-modules button[data-expand-command=true]'),r=e?.getBoundingClientRect();return r&&r.width>r.height+15});
 await page.mouse.move(0,0);
 console.log('PASS circular programme command keeps expansion through mode transition; Add module expands');
 assert.equal(new URL(page.url()).hash,programmeRoute,'edit never changes route');
 assert.equal(await sectionHeader().getAttribute('data-qa-programme-header'),'stable');
 assert.equal(await tools.getAttribute('data-qa-course-stepper'),'stable');
 assert.ok(Math.abs((await sectionHeight())-headingBefore)<.5,'same Programme header height while editing');
 assert.equal(await page.locator('.teacher-builder-bar').count(),0,'no duplicate editor heading');
 assert.equal(await page.locator('.teacher-module-toggle').first().getAttribute('aria-expanded'),'true','open module stays open when enabling editing');
 assert.equal(await page.locator('.personal-program-static').count(),0,'only one programme content region');
 await captureVisual(page,'teacher-programme-edit');
 // Save-and-lock persists edits without publishing and keeps the existing page chrome.
 const originalDescription=await page.locator('#teacher-description').inputValue();
 const changedDescription=originalDescription+' QA switch';
 await page.locator('#teacher-description').fill(changedDescription);
 await editSwitch.click();
 await page.locator('.personal-program-static').waitFor();
 assert.equal((await editSwitch.getAttribute('data-programme-mode'))==='edit',false);
 assert.equal(new URL(page.url()).hash,programmeRoute);
 assert.equal(await sectionHeader().getAttribute('data-qa-programme-header'),'stable');
 assert.notEqual(await disclosure.getAttribute('open'),null,'expanded module remains open in read mode');
 assert.ok((await page.locator('.personal-program-data').innerText()).includes(changedDescription),'read-only programme reflects saved draft');
 assert.equal(await page.locator('.teacher-editor-form').count(),0);
 await editSwitch.click();await page.locator('#teacher-description').waitFor();
 assert.equal(await page.locator('#teacher-description').inputValue(),changedDescription,'reopening uses cloud-saved values');
 // Inject one rejected CAS write; the switch must stay on with unsaved edits intact.
 const isSave=url=>url.pathname.endsWith('/rpc/cri_teacher_save_draft');
 await page.route(isSave,route=>route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:'40001',message:'synthetic save refusal'})}));
 try{
  await page.locator('#teacher-description').fill(originalDescription);
  await editSwitch.click();
  await page.locator('.teacher-builder-status').filter({hasText:/Operazione non riuscita|revisione è cambiata/i}).waitFor();
  assert.equal((await editSwitch.getAttribute('data-programme-mode'))==='edit',true,'failed save keeps editing enabled');
  assert.equal(await page.locator('#teacher-description').inputValue(),originalDescription,'failed save keeps typed content');
 }finally{await page.unroute(isSave)}
 await editSwitch.click();await page.locator('.personal-program-static').waitFor();
 assert.equal((await editSwitch.getAttribute('data-programme-mode'))==='edit',false);
 await editSwitch.click();await page.locator('.teacher-editor-form').waitFor();
 for(const width of [1280,390,320]){
  await page.setViewportSize({width,height:900});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),'unified programme editor has no page overflow '+width);
  assert.ok(await editSwitch.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1}));
 }
 await page.setViewportSize({width:1280,height:900});
 console.log('PASS unified Programme command, stable chrome, module disclosure, persisted save, failed save and responsive bounds');
 await page.locator('.teacher-builder-footer').waitFor();
 assert.equal(await page.locator('.teacher-builder-bar button[type=submit]').count(),0);
 assert.equal(await page.locator('.teacher-builder-footer .actions-end').evaluate(e=>getComputedStyle(e).justifyContent),'flex-end');
 assert.ok(await page.locator('.teacher-builder-footer button[type=submit]').isVisible());
 await page.locator('.teacher-editor-form').waitFor();
 // Open an actual teacher draft and exercise the cloud leave guard.
 // The programme intentionally opens with collapsed modules and hover-only row tools.
 // Follow the same visible path on every return; the form is rebuilt after leaving Studio.
 const studioLesson=payload.lessons[0];
 assert.ok(studioLesson?.id&&studioLesson?.moduleId,'fixture must contain an editable lesson');
 async function openFixtureLesson(){
  const form=page.locator('.teacher-editor-form');await form.waitFor();
  const moduleToggle=form.locator('#teacher-module-toggle-'+studioLesson.moduleId);
  await moduleToggle.waitFor();
  if(await moduleToggle.getAttribute('aria-expanded')==='false')await moduleToggle.click();
  assert.equal(await moduleToggle.getAttribute('aria-expanded'),'true');
  const row=form.locator('.teacher-lesson-row[data-teacher-item="'+studioLesson.id+'"]');
  await row.waitFor();await row.hover();
  await row.getByRole('button',{name:'Modifica lezione',exact:true}).click();
  await page.locator('#studio-lesson-title').waitFor();
 await captureVisual(page,'teacher-lesson-editor');
  assert.equal(new URL(page.url()).hash,'#teacher-studio/'+studioLesson.id);
 }
 await openFixtureLesson();
 await page.locator('.editor-view').waitFor();
 const lessonTitle=page.locator('#studio-lesson-title');
 const originalTitle=await lessonTitle.inputValue();
 assert.equal(await page.locator('#studio-save').textContent(),'');
 assert.equal(await page.locator('.studio-check-command').textContent(),'');
 assert.equal(await page.getByRole('button',{name:'Salva e torna',exact:true}).count(),0);
 await lessonTitle.fill(originalTitle+' QA uscita');
 await page.locator('.editor-view .page-heading .back-link').click();
 const leave=page.getByRole('dialog',{name:'Salvare le modifiche?'});
 await leave.waitFor();const bounds=await leave.boundingBox(),viewport=page.viewportSize();assert.ok(Math.abs(bounds.x+bounds.width/2-viewport.width/2)<3&&Math.abs(bounds.y+bounds.height/2-viewport.height/2)<3,'leave dialog is centered');await leave.getByRole('button',{name:'Annulla',exact:true}).click();
 assert.equal(await lessonTitle.inputValue(),originalTitle+' QA uscita');
 await page.locator('.editor-view .page-heading .back-link').click();await leave.waitFor();
 await leave.getByRole('button',{name:'Non salvare',exact:true}).click();
 await page.locator('.teacher-editor-form').waitFor();
 await openFixtureLesson();
 await lessonTitle.waitFor();assert.equal(await lessonTitle.inputValue(),originalTitle);
 // Explicit save stays in the editor and survives later discarded changes.
 await lessonTitle.fill(originalTitle+' QA saved');
 const editingRoute=new URL(page.url()).hash;
 // Commit the actual CAS write, but discard its HTTP response. The editor must
 // reconcile the exact authoritative payload instead of issuing a second write.
 let studioLostStatus=null,studioWrites=0;
 await page.route(isSave,async route=>{
  studioWrites++;
  if(studioWrites===1){const response=await route.fetch();studioLostStatus=response.status();return route.abort('failed')}
  return route.continue()
 });
 try{
  await page.locator('#studio-save').click();
  await page.locator('#studio-save-state').filter({hasText:'Salvato su cloud'}).waitFor({state:'attached'});
  assert.ok(studioLostStatus>=200&&studioLostStatus<300,'real Studio write succeeded before loss of acknowledgement');
  assert.equal(studioWrites,1,'confirmed write was not sent twice');
 }finally{await page.unroute(isSave)}
 assert.equal(new URL(page.url()).hash,editingRoute);
 console.log('PASS real authenticated Studio save reconciles a lost acknowledgement without a duplicate write');
 await lessonTitle.fill(originalTitle+' QA discarded');
 await page.locator('.editor-view .page-heading .back-link').click();await leave.waitFor();
 await leave.getByRole('button',{name:'Non salvare',exact:true}).click();
 await page.locator('.teacher-editor-form').waitFor();
 await openFixtureLesson();
 await lessonTitle.waitFor();assert.equal(await lessonTitle.inputValue(),originalTitle+' QA saved');
 // Restore the original title using Save in the exit dialog.
 await lessonTitle.fill(originalTitle);
 await page.locator('.editor-view .page-heading .back-link').click();await leave.waitFor();
 await leave.getByRole('button',{name:'Salva',exact:true}).click();
 await page.locator('.teacher-editor-form').waitFor();
 console.log('PASS teacher Studio icon toolbar, cancel, discard, save in place and save on exit');
 assert.equal(new URL(page.url()).hash,programmeRoute,'lesson editor returns to the same programme');
 await editSwitch.click();await page.locator('.personal-program-static').waitFor();
 await tools.getByRole('button',{name:'Programma',exact:true}).waitFor();
 for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:800});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),'teacher responsive overflow '+width)}
 assert.deepEqual(errors,[]);
 await page.setViewportSize({width:1280,height:800});
 // This course was opened through #courses, so its contextual Back returns there.
 await page.locator('.page-heading[data-page-band-heading]').getByRole('button',{name:'I miei corsi',exact:true}).click();
 await page.waitForURL(/#courses$/);await page.getByRole('heading',{name:'Corsi che gestisco',exact:true}).waitFor();
 assert.equal(await menu.count(),0,'personal catalogue has no teacher navigation');
 await page.locator('#teacher-workspace-link').click();await page.waitForURL(/#teacher\/courses$/);await menu.waitFor();
 await menu.getByRole('button',{name:'Compiti',exact:true}).click();
 await page.getByRole('heading',{name:'Documenti',exact:true}).waitFor();
 await captureVisual(page,'teacher-homework');
 assert.equal(await page.locator('.teacher-reader-section .reader-step-header').count(),2);
 await assertIcons(page.locator('.teacher-reader-section .teacher-action-row .symbol'));
 await menu.getByRole('button',{name:'Calendario',exact:true}).click();
 await page.getByRole('heading',{name:'Programmazione',exact:true}).waitFor();
 await captureVisual(page,'teacher-calendar');
 assert.equal(await page.locator('.teacher-calendar-document .reader-step-header').count(),1);
 await menu.getByRole('button',{name:'Enciclopedia',exact:true}).click();
 await page.getByRole('heading',{name:'Gestione delle voci',exact:true}).waitFor();
 await captureVisual(page,'teacher-wiki-management');
 assert.equal(await page.locator('.wiki-catalog-main .reader-step-header').count(),1);
 assert.deepEqual(errors,[]);
 console.log('PASS Chromium authenticated Teacher Area navigation, results, version scope, contextual editor return, registered icons, uniform action widths and shared Reader sections');

}finally{await browser?.close();await new Promise(r=>server.close(r))}
await signIn(learner);
assert.equal((await query(learner,'cri_course_versions?select=id&id=eq.'+version)).length,1);
await rpc(learner,'cri_course_invite_accept',{p_invite:invite},403);
assert.deepEqual(await query(peer,'cri_course_versions?select=id&id=eq.'+version),[]);
const progress=await readerProgress();assert.equal(progress.length,1);const previousRevision=progress[0].revision;assert.ok(previousRevision>=2);
const saved=await http(progressPath+'?'+progressFilter+'&revision=eq.'+previousRevision+'&select=revision',{token:learner.token,method:'PATCH',body:{revision:previousRevision+1,payload:{...progress[0].payload,completed:['l1']}},headers:{Prefer:'return=representation'}});assert.equal(saved[0].revision,previousRevision+1);
assert.deepEqual(await http(progressPath+'?'+progressFilter+'&revision=eq.'+previousRevision+'&select=revision',{token:learner.token,method:'PATCH',body:{revision:previousRevision+1,payload:{}},headers:{Prefer:'return=representation'}}),[]);
assert.equal((await query(learner,'cri_course_progress?'+progressFilter+'&select=payload'))[0].payload.completed[0],'l1');
assert.deepEqual(await query(peer,'cri_course_progress?'+progressFilter+'&select=revision'),[]);
assert.deepEqual(await query(admin,'cri_course_progress?'+progressFilter+'&select=revision'),[]);
console.log('PASS real HTTP edition-scoped progress, CAS persistence and privacy');
const hwFixture=await readFile('supabase/tests/homework_personal_course.sql','utf8');
const doc=JSON.parse(hwFixture.match(/doc jsonb:='([\s\S]*?)';/)[1]);doc.courseId=courseId;
const docId=(await hw(teacher,'document_create',{p_edition:edition,p_draft:doc})).id;
await hw(reviewer,'document_publish',{p_document:docId,p_expected:1},403);
const homeworkVersion=(await hw(teacher,'document_publish',{p_document:docId,p_expected:1})).versionId;
const assigned=await hw(teacher,'assignment_create',{p_edition:edition,p_version:homeworkVersion,p_event:null,p_recipients:null,p_available:new Date(Date.now()-60000).toISOString(),p_due:new Date(Date.now()+86400000).toISOString(),p_allow_late:false,p_late_until:null,p_request:uuid()});
assert.equal(assigned.recipients,1);
const list={p_course:courseId,p_course_version:1,p_organization:org,p_edition:edition};
assert.deepEqual(await hw(peer,'learner_list',list),[]);
const recipient=(await hw(learner,'learner_list',list))[0].id;
const detail=await hw(learner,'learner_get',{p_recipient:recipient});
assert.ok(!JSON.stringify(detail).includes('SECRET'));
await hw(peer,'learner_get',{p_recipient:recipient},403);
const responses={b1:'o1',b2:'Synthetic answer',b3:'2,5',b4:{r1:'A',r2:'B'}};
await hw(learner,'responses_save',{p_recipient:recipient,p_expected:0,p_responses:responses,p_op:uuid()});
const submitted=await hw(learner,'submission_create',{p_recipient:recipient,p_expected:1,p_op:uuid(),p_language:'it'});
assert.equal(submitted.state,'SUBMITTED');
const reviewing=await hw(teacher,'review_start',{p_recipient:recipient,p_expected:2,p_correction_reason:null});
const grading=reviewing.review;grading.items[1].points=2;
await hw(teacher,'review_save',{p_recipient:recipient,p_review:grading.id,p_expected:1,p_items:grading.items,p_feedback:'Synthetic feedback'});
await hw(teacher,'review_release',{p_recipient:recipient,p_review:grading.id,p_expected:2});
const history=await hw(learner,'learner_history',{p_recipient:recipient});
assert.equal(history[0].review.feedback,'Synthetic feedback');
assert.ok(!JSON.stringify(history).includes('SECRET'));
console.log('PASS real HTTP Homework authoring, direct publication, assignment, private responses, submission, grading and feedback');

 // Real Question Bank RPCs on the same disposable local stack, with no production credentials.
 const qb=(actor,name,body,expected=200)=>rpc(actor,'cri_qb_'+name,body,expected);
 const manifest=await qb(teacher,'classroom_manifest',{p_version:version,p_lesson:'l1'});
 assert.equal(manifest.status,'pinned');assert.ok(manifest.items.length>0);
 assert.ok(!JSON.stringify(manifest).includes('"correct"'));
 await qb(learner,'classroom_manifest',{p_version:version,p_lesson:'l1'},403);
 await qb(otherTeacher,'classroom_manifest',{p_version:version,p_lesson:'l1'},403);
 const qbPrompt={it:'Domanda sintetica per la banca?',en:'Synthetic bank question?'};
 const newQuestion=await qb(teacher,'save_question',{p_course:registry.id,p_question:null,p_expected:null,p_payload:{prompt:qbPrompt,options:[{it:'Corretta',en:'Correct'},{it:'Errata',en:'Wrong'}],correct:0,explanation:{it:'QA',en:'QA'}},p_objective:null,p_objective_title:{it:'Obiettivo QA',en:'QA objective'},p_source:'Fixture QA',p_difficulty:3});
 assert.equal(newQuestion.revision,1);
 const searched=await qb(teacher,'search_course_bank',{p_course:registry.id,p_query:'Synthetic bank question',p_after:null,p_limit:50});
 assert.equal(searched.length,1);assert.equal(searched[0].revisionId,newQuestion.revisionId);
 await qb(otherTeacher,'search_course_bank',{p_course:registry.id,p_query:'Synthetic bank question',p_after:null,p_limit:50},403);
 await qb(otherTeacher,'course_bank',{p_course:registry.id,p_after:null,p_limit:50},403);
 // Course questions now enter the pool automatically. The independently
 // authored fixture is still private until its historical share RPC is called.
 const automaticPool=await qb(learner,'practice_pool',{p_edition:edition,p_after:null,p_limit:50});
 assert.ok(automaticPool.length>0&&automaticPool.every(x=>x.id!==newQuestion.id),'automatic course pool excludes unrelated unshared legacy authoring');
 const shareParams={p_question:newQuestion.id,p_revision:newQuestion.revisionId,p_confirm_rights:true};
 await qb(reviewer,'share_direct',shareParams,403);
 await qb(otherTeacher,'share_direct',shareParams,403);
 await qb(learner,'share_direct',shareParams,403);
 const share=await qb(teacher,'share_direct',shareParams);
 assert.equal(await qb(teacher,'share_direct',shareParams),share);
 const legacyRow=searched[0];
 const practiceRequest={p_edition:edition,p_request:uuid(),p_mode:'training',p_count:10,p_filters:{objectives:[legacyRow.objectiveId]}};
 const attempt=await qb(learner,'start_filtered_practice',practiceRequest);
 assert.equal(attempt.itemCount,1);assert.equal(attempt.shortfall,9);assert.ok(!('correctIndex' in attempt.items[0]));assert.equal(attempt.items[0].revisionId,newQuestion.revisionId);
 await qb(peer,'attempt',{p_attempt:attempt.id},403);
 assert.deepEqual(await qb(learner,'start_filtered_practice',practiceRequest),attempt);
 const correct=attempt.items[0].options.findIndex(o=>o.it==='Corretta');assert.ok(correct>=0);
 await qb(learner,'answer_practice',{p_attempt:attempt.id,p_position:1,p_selected:correct});
 const result=await qb(learner,'finish_practice',{p_attempt:attempt.id});
 assert.equal(result.correctCount,1);assert.equal(result.items[0].correctIndex,correct);
 assert.deepEqual(await qb(learner,'latest_practice',{p_edition:edition}),result);
 const bankDocKey='qb-homework-'+run;
 const scope={p_edition:edition,p_document:null,p_key:bankDocKey};
 const catalog=await qb(teacher,'homework_catalog',{...scope,p_query:'Domanda sintetica',p_after:null});
 assert.ok(catalog.some(q=>q.id===newQuestion.id&&q.own));
 await qb(learner,'homework_catalog',{...scope,p_query:'',p_after:null},403);
 const adopt=await qb(teacher,'adopt_homework',{...scope,p_question:newQuestion.id,p_revision:newQuestion.revisionId,p_language:'it'});
 const adoptedDoc={schema:1,id:bankDocKey,courseId,title:'QB homework QA',instructions:'',minutes:10,modules:[],scored:true,steps:[{id:'step1',title:'QA',blocks:[adopt.block]}]};
 const tampered=structuredClone(adoptedDoc);tampered.steps[0].blocks[0].prompt='Changed';
 await hw(teacher,'document_create',{p_edition:edition,p_draft:tampered},400);
 const adoptedId=(await hw(teacher,'document_create',{p_edition:edition,p_draft:adoptedDoc})).id;
 await hw(reviewer,'document_publish',{p_document:adoptedId,p_expected:1},403);
 const adoptedVersion=(await hw(teacher,'document_publish',{p_document:adoptedId,p_expected:1})).versionId;
 await hw(teacher,'assignment_create',{p_edition:edition,p_version:adoptedVersion,p_event:null,p_recipients:null,p_available:new Date(Date.now()-60000).toISOString(),p_due:new Date(Date.now()+86400000).toISOString(),p_allow_late:false,p_late_until:null,p_request:uuid()});
 const adoptedRecipient=(await hw(learner,'learner_list',list)).find(a=>a.title==='QB homework QA');
 assert.ok(adoptedRecipient);
 const adoptedDetail=await hw(learner,'learner_get',{p_recipient:adoptedRecipient.id});
 assert.equal(adoptedDetail.document.steps[0].blocks[0].id,adopt.block.id);
 assert.ok(!('correct' in adoptedDetail.document.steps[0].blocks[0]));
 await hw(learner,'responses_save',{p_recipient:adoptedRecipient.id,p_expected:0,p_responses:{[adopt.block.id]:adopt.block.correct[0]},p_op:uuid()});
 await hw(learner,'submission_create',{p_recipient:adoptedRecipient.id,p_expected:1,p_op:uuid(),p_language:'it'});
 const auto=await hw(teacher,'review_start',{p_recipient:adoptedRecipient.id,p_expected:2,p_correction_reason:null});
 assert.equal(auto.review.items[0].points,1);
 console.log('PASS real HTTP Question Bank privacy, direct sharing, server grading, Classroom manifest and pinned Homework adoption/automatic grading');

 // Advanced shared practice and topic metadata are checked against real Auth.
 const classified=await qb(teacher,'save_classified_question',{p_course:registry.id,p_question:null,p_expected:null,p_payload:{prompt:{it:'Domanda avanzata QA?',en:'Advanced QA question?'},options:[{it:'Giusta',en:'Right'},{it:'Sbagliata',en:'Wrong'}],correct:0,explanation:{it:'QA',en:'QA'}},p_objective:null,p_objective_title:{it:'Obiettivo avanzato QA',en:'Advanced QA objective'},p_source:'Fixture QA',p_difficulty:4,p_topic_ids:[],p_new_topics:[{it:'Argomento avanzato QA',en:'Advanced QA topic'}]});
 const classifiedRow=(await qb(teacher,'course_bank',{p_course:registry.id,p_after:null,p_limit:50})).find(q=>q.id===classified.id);
 assert.equal(classifiedRow.topics.length,1);const topicId=classifiedRow.topics[0].id,objectiveId=classifiedRow.objectiveId;
 const before=await qb(learner,'practice_facets',{p_edition:edition});assert.ok(!before.topics.some(x=>x.id===topicId));
 await qb(peer,'practice_facets',{p_edition:edition},403);
 await qb(teacher,'share_direct',{p_question:classified.id,p_revision:classified.revisionId,p_confirm_rights:true});
 const after=await qb(learner,'practice_facets',{p_edition:edition});assert.ok(after.topics.some(x=>x.id===topicId));assert.ok(after.objectives.some(x=>x.id===objectiveId));
 assert.ok(after.difficulty.some(x=>x.level===4));
 const filterParams={p_edition:edition,p_request:uuid(),p_mode:'training',p_count:5,p_filters:{minDifficulty:4,maxDifficulty:4,includeUnclassified:false,objectives:[objectiveId],topics:[topicId]}};
 const filtered=await qb(learner,'start_filtered_practice',filterParams);
 assert.equal(filtered.itemCount,1);assert.equal(filtered.shortfall,4);assert.equal(filtered.items[0].revisionId,classified.revisionId);assert.deepEqual(filtered.filters.topics,[topicId]);assert.ok(!('correctIndex' in filtered.items[0]));
 assert.deepEqual(await qb(learner,'start_filtered_practice',filterParams),filtered);
 await qb(learner,'finish_practice',{p_attempt:filtered.id});
 const recovered=await qb(learner,'start_filtered_practice',{p_edition:edition,p_request:uuid(),p_mode:'training',p_count:10,p_filters:{recoveryFrom:filtered.id}});
 assert.equal(recovered.itemCount,1);assert.equal(recovered.items[0].revisionId,classified.revisionId);
 await qb(learner,'finish_practice',{p_attempt:recovered.id});
 const hist=await qb(learner,'practice_history',{p_edition:edition,p_before:null,p_before_id:null,p_limit:2});
 assert.equal(hist.length,2);assert.equal(hist[0].id,recovered.id);assert.equal(hist[1].id,filtered.id);
 assert.ok(hist.every(x=>!('items' in x)&&!('answer_key' in x)));
 const older=await qb(learner,'practice_history',{p_edition:edition,p_before:hist[1].finishedAt,p_before_id:hist[1].id,p_limit:2});
 assert.equal(older.length,1);assert.equal(older[0].id,attempt.id);
 await qb(peer,'practice_history',{p_edition:edition,p_before:null,p_before_id:null,p_limit:2},403);
 assert.equal((await qb(learner,'attempt',{p_attempt:older[0].id})).correctCount,1);
 console.log('PASS real HTTP course-wide search and edition-scoped paginated practice history');
 await qb(learner,'start_filtered_practice',{p_edition:edition,p_request:uuid(),p_mode:'training',p_count:5,p_filters:{minDifficulty:5,maxDifficulty:5,includeUnclassified:false}},400);
 console.log('PASS real HTTP topic privacy/direct sharing, shared facets, filtered attempts, idempotency, shortfall and targeted recovery');

 // End-to-end mixed formats through real Auth/PostgREST, not client-side grading.
 const typedLabels=['multiple','boolean','matching','ordering','completion'];
 const typedReceipts={};const bi=v=>({it:v,en:v});const opts=[bi('A'),bi('B'),bi('C')];
 for(const type of typedLabels){
  const payload={type,prompt:bi('HTTP QA '+type),explanation:bi('QA'),
   ...(type==='multiple'?{options:opts,correct:[0,2]}:type==='boolean'?{options:[{it:'Vero',en:'True'},{it:'Falso',en:'False'}],correct:1}:type==='matching'?{options:opts,left:[bi('X'),bi('Y'),bi('Z')],correct:[1,2,0]}:type==='ordering'?{options:opts,correct:[2,1,0]}:{accepted:{it:['Croce Rossa','CRI'],en:['Red Cross']}})};
  const args={p_course:registry.id,p_question:null,p_expected:null,p_payload:payload,p_objective:null,p_objective_title:bi('QA typed '+type),p_source:'Fixture QA',p_difficulty:3,p_topic_ids:[],p_new_topics:[]};
  await qb(teacher,'save_classified_question',{...args,p_payload:{...payload,solution:'secret'}},400);
  const rec=await qb(teacher,'save_classified_question',args);typedReceipts[type]=rec;
  await qb(teacher,'share_direct',{p_question:rec.id,p_revision:rec.revisionId,p_confirm_rights:true});
 }
 const typedParams={p_edition:edition,p_request:uuid(),p_mode:'exam',p_count:5,p_filters:{types:typedLabels}};
 let mixed=await qb(learner,'start_filtered_practice',typedParams);
 assert.equal(mixed.itemCount,5);assert.equal(mixed.shortfall,0);
 assert.deepEqual(await qb(learner,'start_filtered_practice',typedParams),mixed);
 await qb(peer,'answer_typed_practice',{p_attempt:mixed.id,p_position:1,p_response:0},403);
 for(const q of mixed.items){
  assert.ok(!('correctResponse' in q)&&!('accepted' in q)&&!('isCorrect' in q)&&!('explanation' in q));assert.equal(q.revisionId,typedReceipts[q.type].revisionId);
  assert.equal(q.response,null);
  await qb(learner,'answer_practice',{p_attempt:mixed.id,p_position:q.position,p_selected:0},400);
  let response;
  if(q.type==='completion')response={language:'it',text:'  CROCE   ROSSA '};
  else if(q.type==='boolean')response=q.options.findIndex(x=>x.it==='Falso');
  else {const ix=s=>q.options.findIndex(x=>x.it===s);response=q.type==='multiple'?[ix('C'),ix('A')]:q.type==='matching'?[ix('B'),ix('C'),ix('A')]:[ix('C'),ix('B'),ix('A')]}
  await qb(learner,'answer_typed_practice',{p_attempt:mixed.id,p_position:q.position,p_response:{bad:'payload'}},400);
  assert.equal(await qb(learner,'answer_typed_practice',{p_attempt:mixed.id,p_position:q.position,p_response:response}),true);
 }
 mixed=await qb(learner,'attempt',{p_attempt:mixed.id});assert.ok(mixed.items.every(q=>q.response!==null&&!('correctResponse' in q)));
 mixed=await qb(learner,'finish_practice',{p_attempt:mixed.id});assert.equal(mixed.correctCount,5);assert.ok(mixed.items.every(q=>q.isCorrect&&'correctResponse' in q));
 assert.deepEqual(await qb(learner,'latest_practice',{p_edition:edition}),mixed);
 console.log('PASS real HTTP five advanced question types, shuffled answers, mixed simulation, strict responses and exact server grading');

 // Adopt all typed items into one separately assigned Homework document.
 const typedHomeworkKey='qb-typed-homework-'+run;
 const typedScope={p_edition:edition,p_document:null,p_key:typedHomeworkKey};
 const typedCatalog=await qb(teacher,'homework_catalog',{...typedScope,p_query:'HTTP QA',p_after:null});
 assert.equal(typedCatalog.length,5);assert.ok(typedCatalog.every(x=>typedLabels.includes(x.type)&&!('correct' in x)&&!('accepted' in x)));
 const typedBlocks=[],typedResponses={};
 for(const type of typedLabels){
  const rec=typedReceipts[type];const a=await qb(teacher,'adopt_homework',{...typedScope,p_question:rec.id,p_revision:rec.revisionId,p_language:'it'});
  assert.equal(a.revisionId,rec.revisionId);assert.equal(a.block.type,type);
  const b=a.block;typedBlocks.push(b);
  typedResponses[b.id]=type==='completion'?'Croce Rossa':type==='boolean'?b.correct[0]:type==='matching'?Object.fromEntries(b.pairs.map(p=>[p.id,p.answer])):b.correct;
 }
 const typedDoc={schema:1,id:typedHomeworkKey,courseId,title:'QB mixed Homework QA',instructions:'',minutes:10,modules:[],scored:true,steps:[{id:'step-mixed',title:'QA',blocks:typedBlocks}]};
 const typedDocId=(await hw(teacher,'document_create',{p_edition:edition,p_draft:typedDoc})).id;
 await hw(reviewer,'document_publish',{p_document:typedDocId,p_expected:1},403);
 const typedVersion=(await hw(teacher,'document_publish',{p_document:typedDocId,p_expected:1})).versionId;
 await hw(teacher,'assignment_create',{p_edition:edition,p_version:typedVersion,p_event:null,p_recipients:null,p_available:new Date(Date.now()-60000).toISOString(),p_due:new Date(Date.now()+86400000).toISOString(),p_allow_late:false,p_late_until:null,p_request:uuid()});
 const mixedHomework=(await hw(learner,'learner_list',list)).find(a=>a.title==='QB mixed Homework QA');
 assert.ok(mixedHomework);
 const detailTyped=await hw(learner,'learner_get',{p_recipient:mixedHomework.id});
 assert.equal(detailTyped.document.steps[0].blocks.length,5);
 assert.ok(detailTyped.document.steps[0].blocks.every(b=>!('correct' in b)&&!('accepted' in b)&&!(b.pairs||[]).some(p=>'answer' in p)));
 await hw(learner,'responses_save',{p_recipient:mixedHomework.id,p_expected:0,p_responses:typedResponses,p_op:uuid()});
 await hw(learner,'submission_create',{p_recipient:mixedHomework.id,p_expected:1,p_op:uuid(),p_language:'it'});
 const gradedTyped=await hw(teacher,'review_start',{p_recipient:mixedHomework.id,p_expected:2,p_correction_reason:null});
 assert.equal(gradedTyped.review.items.length,5);assert.ok(gradedTyped.review.items.every(x=>x.points===1));
 console.log('PASS real HTTP five-format immutable Homework adoption, direct publication/assignment, secret-free learner projection and automatic grading');


// Integrated acceptance: independent browser contexts, actual UI and real server receipts.
// All identities and documents belong to this disposable, loopback-only stack.
const browserDoc={schema:1,id:'acceptance-'+run,courseId,title:'Compito browser QA',instructions:'Compito sintetico',minutes:5,scored:true,modules:[],steps:[{id:'acceptance-step',title:'Sezione QA',blocks:[{id:'acceptance-answer',type:'single',prompt:'Scegli una risposta QA',required:true,points:1,options:[{id:'yes',text:'Risposta QA corretta'},{id:'no',text:'Risposta QA errata'}],correct:['yes']}]}]};
const browserDocId=(await hw(teacher,'document_create',{p_edition:edition,p_draft:browserDoc})).id;
const errorsAcceptance=[];
const acceptedBrowser=await chromium.launch({headless:true});
await new Promise(r=>server.listen(18765,'127.0.0.1',r));
const acceptancePortal='http://127.0.0.1:'+server.address().port;
const newActorPage=async(actor,viewport)=>{
 const ctx=await acceptedBrowser.newContext({viewport,locale:'it-IT',reducedMotion:'reduce'});
 const p=await ctx.newPage();p.on('pageerror',()=>errorsAcceptance.push('pageerror'));
 await p.route('https://prcsqoiewfxjglwwipbi.supabase.co/**',r=>r.abort());
 await p.goto(acceptancePortal+'/account.html');await p.locator('#login-view').waitFor();
 await p.locator('#email').fill(actor.email);await p.locator('#password').fill(actor.password);
 await p.getByRole('button',{name:'Accedi',exact:true}).click();
 await p.locator('#account-view').waitFor();assert.equal(await p.locator('#account-email').textContent(),actor.email);
 await captureVisual(p,'account-authenticated',{variant:actor===teacher?'teacher':'learner'});
 return {ctx,p};
};
const acceptConfirm=async(p,button,expected)=>{
 const confirmation=p.waitForEvent('dialog').then(async d=>{assert.equal(d.type(),'confirm');assert.match(d.message(),expected);await d.accept()});
 await Promise.all([confirmation,button.click()]);
};
try{
 const {p:t}=await newActorPage(teacher,{width:1280,height:800});
 await t.goto(acceptancePortal+'/#homework-cloud-document/'+browserDocId);
 const publishBtn=t.getByRole('button',{name:'Pubblica',exact:true});
 await publishBtn.waitFor();
 await captureVisual(t,'teacher-homework-document');
 const publishedResponse=t.waitForResponse(r=>r.url().startsWith(base+'/rest/v1/rpc/cri_homework_document_publish')&&r.request().method()==='POST');
 await acceptConfirm(t,publishBtn,/Pubblicare questa versione/);assert.ok((await publishedResponse).ok(),'publish RPC rejected');
 await publishBtn.waitFor({state:'detached'});
 const publishedBrowser=await hw(teacher,'document_get',{p_document:browserDocId});assert.equal(publishedBrowser.state,'PUBLISHED');
 // The studio list is the supported entry point for a scoped edition.
 await t.getByRole('link',{name:'Indietro',exact:true}).first().click();
 await t.waitForURL(/#homework-cloud-studio$/);
 const editionRow=t.locator('.teacher-action-row').filter({hasText:'Edizione sintetica QA'});await editionRow.waitFor();await editionRow.getByRole('button',{name:'Apri',exact:true}).click();
 await t.waitForURL(/#homework-cloud-edition\//);
 const selectVersion=t.locator('label.homework-field').filter({has:t.getByText('Versione pubblicata',{exact:true})}).locator('select');
 await selectVersion.waitFor();await selectVersion.selectOption({label:browserDoc.title+' · v1'});
 await acceptConfirm(t,t.getByRole('button',{name:'Assegna',exact:true}),/Assegnare il compito/);
 const assignmentRow=t.locator('.homework-row').filter({hasText:browserDoc.title});await assignmentRow.waitFor();
 await captureVisual(t,'teacher-homework-edition');
 assert.match(await assignmentRow.innerText(),/0 \/ 1/);
 if(process.env.CRI_VISUAL_AUDIT){await assignmentRow.getByRole('button',{name:'Apri',exact:true}).click();await t.getByRole('heading',{name:'Corsisti assegnati',exact:true}).waitFor();await captureVisual(t,'teacher-homework-recipients');}
 const receipt=(await hw(learner,'learner_list',list)).find(a=>a.title===browserDoc.title);assert.ok(receipt?.id);
 await hw(peer,'learner_get',{p_recipient:receipt.id},403);
 console.log('PASS acceptance browser: teacher direct Homework publication and assignment, real learner receipt and foreign denial');

 const {ctx:firstContext,p:l}=await newActorPage(learner,{width:1280,height:800});
 await l.goto(acceptancePortal+'/#courses');
 await l.getByRole('button',{name:/^(Apri corso|Continua)$/}).first().click();
 await l.locator('.course-summary').waitFor();assert.match(await l.locator('.course-summary').innerText(),/1 \/ 2/);
 await captureVisual(l,'learner-course');
 assert.equal(await l.locator('.lesson-row .lesson-index.is-complete').count(),1);
 await l.getByRole('button',{name:'Compiti',exact:true}).click();
 await l.locator('.homework-row').filter({hasText:browserDoc.title}).waitFor();await captureVisual(l,'learner-homework-list');await l.locator('.homework-row').filter({hasText:browserDoc.title}).getByRole('button',{name:'Apri',exact:true}).click();
 const answer=l.getByRole('radio',{name:'Risposta QA corretta',exact:true});
 await answer.check();
 await l.getByRole('button',{name:'Salva risposte',exact:true}).click();
 await l.getByText('Risposte salvate sul server',{exact:true}).waitFor();
 const persisted=await hw(learner,'learner_get',{p_recipient:receipt.id});
 assert.equal(persisted.responses['acceptance-answer'],'yes');
 await firstContext.close();

 const {p:mobile}=await newActorPage(learner,{width:390,height:844});
 await mobile.goto(acceptancePortal+'/#homework-cloud-run/'+receipt.id);
 const restored=mobile.getByRole('radio',{name:'Risposta QA corretta',exact:true});await restored.waitFor();assert.ok(await restored.isChecked());
 await captureVisual(mobile,'learner-homework-run');
 assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),'mobile Homework overflow');
 await mobile.getByRole('navigation',{name:'Sezioni'}).getByRole('button',{name:'Riepilogo',exact:true}).click();
 await mobile.getByText('0 obbligatori mancanti',{exact:true}).waitFor();
 await acceptConfirm(mobile,mobile.getByRole('button',{name:'Consegna',exact:true}),/Confermare la consegna/);
 await mobile.getByRole('heading',{name:'Consegnato',exact:true}).waitFor();
 await captureVisual(mobile,'learner-homework-receipt');
 const submittedBrowser=await hw(learner,'learner_get',{p_recipient:receipt.id});
 assert.equal(submittedBrowser.state,'SUBMITTED');assert.ok(submittedBrowser.receipt.id);
 console.log('PASS acceptance browser: persisted course progress, saved Homework answer in separate mobile session, immutable submission receipt');

 await t.goto(acceptancePortal+'/#homework-cloud-review/'+receipt.id);
 await t.getByRole('button',{name:'Avvia correzione',exact:true}).click();
 const general=t.getByLabel('Feedback generale',{exact:true});await general.waitFor();
 await captureVisual(t,'teacher-homework-review');
 await general.fill('Restituzione browser QA');
 await t.getByRole('button',{name:'Salva valutazione',exact:true}).click();
 const releaseReview=t.getByRole('button',{name:'Rilascia valutazione',exact:true});
 await releaseReview.waitFor();await acceptConfirm(t,releaseReview,/Rilasciare la valutazione/);
 await t.getByText('Valutato',{exact:true}).waitFor();
 const historyBrowser=await hw(learner,'learner_history',{p_recipient:receipt.id});
 assert.equal(historyBrowser[0].review.feedback,'Restituzione browser QA');assert.equal(historyBrowser[0].review.items[0].points,1);
 await mobile.reload();await mobile.getByText('Restituzione browser QA',{exact:true}).waitFor();
 console.log('PASS acceptance browser: teacher grading and release, automatic points and learner feedback readback');
 if(process.env.CRI_VISUAL_AUDIT){const {ctx:auditCtx,p:auditPage}=await newActorPage(teacher,{width:1280,height:800});try{await auditPage.goto(acceptancePortal+'/#homework-cloud-new/'+edition);await auditPage.getByRole('heading',{name:'Nuovo compito',exact:true}).waitFor();await auditPage.locator('.homework-field').first().waitFor();await captureVisual(auditPage,'teacher-homework-new');}finally{await auditCtx.close()}}

 await mobile.goto(acceptancePortal+'/#courses');
 await mobile.getByRole('button',{name:/^(Apri corso|Continua)$/}).first().click();
 await mobile.locator('.course-summary').waitFor();
 // Enter the registered shared exam route from an activated course, not a local fallback.
 await mobile.evaluate(()=>location.hash='practice-level/exam');
 await mobile.getByRole('heading',{name:'Esercitazioni condivise',exact:true}).waitFor();
 await mobile.getByRole('button',{name:'Personalizza',exact:true}).click();
 await mobile.getByLabel('Numero domande',{exact:true}).waitFor();await captureVisual(mobile,'learner-shared-practice');
 await mobile.getByLabel('Numero domande',{exact:true}).fill('1');await mobile.getByLabel('Numero domande',{exact:true}).press('Tab');
 await mobile.getByRole('checkbox',{name:/^Obiettivo QA · /}).check();
 await mobile.getByRole('button',{name:'Avvia test configurato',exact:true}).click();
 await mobile.getByText('Domanda sintetica per la banca?',{exact:true}).waitFor();
 await captureVisual(mobile,'learner-shared-question');
 const answerRadio=mobile.getByRole('radio',{name:'Corretta',exact:true});await answerRadio.click();await mobile.waitForFunction(()=>[...document.querySelectorAll('input[type=radio]')].some(e=>e.checked&&!e.disabled));assert.ok(await answerRadio.isChecked());
 await mobile.getByRole('button',{name:'Concludi',exact:true}).click();
 await mobile.getByRole('heading',{name:'Risultato',exact:true}).waitFor();
 await captureVisual(mobile,'learner-shared-result');
 const examBrowser=await qb(learner,'latest_practice',{p_edition:edition});
 assert.equal(examBrowser.mode,'exam');assert.equal(examBrowser.itemCount,1);assert.equal(examBrowser.correctCount,1);assert.equal(examBrowser.items[0].revisionId,newQuestion.revisionId);
 await qb(peer,'attempt',{p_attempt:examBrowser.id},403);
 assert.deepEqual(errorsAcceptance,[]);
 console.log('PASS acceptance browser: filtered exam from shared pool, server grading, private immutable result');

 // New course acceptance: no course/lesson fixtures or authoring API writes.
 // The UI performs every authoring action; HTTP reads independently verify the receipts.
 const newTitle='Corso creato da zero '+run, newLessonTitle='Lezione creata da zero '+run;
 const newEditionTitle='Edizione authoring '+run;
 await t.goto(acceptancePortal+'/#teacher/courses');
 await t.getByRole('button',{name:'Nuovo corso',exact:true}).click();
 const creation=t.locator('.personal-course-create');
 await captureVisual(t,'teacher-course-create');await creation.getByPlaceholder('Nome del corso',{exact:true}).fill(newTitle);
 await creation.locator('.cri-type-picker summary').click();
 await creation.getByRole('button',{name:'Corso non ufficiale',exact:true}).click();
 await creation.getByRole('button',{name:'Crea corso',exact:true}).click();
 await t.waitForURL(/#teacher\/course\//);
 const authoredCourseId=new URL(t.url()).hash.split('/')[2];
 await t.locator('button[data-programme-mode=read]').click();
 const editor=t.locator('.teacher-editor-form');await editor.waitFor();
 assert.equal(await editor.locator('#teacher-title').inputValue(),newTitle);
 await editor.locator('#teacher-description').fill('Corso sintetico per il collaudo di authoring.');
 await editor.getByRole('button',{name:'Aggiungi modulo',exact:true}).click();
 await editor.getByRole('textbox',{name:'Titolo modulo 1',exact:true}).fill('Modulo sintetico');
 // Publication must be refused while the course is incomplete, without a publisher request.
 await editor.locator('button[type=submit]').click();
 await editor.locator('.teacher-builder-status').filter({hasText:'Programma salvato.'}).waitFor();
 const authoredCourse=(await query(teacher,'cri_courses?select=id,course_id&id=eq.'+authoredCourseId))[0];assert.ok(authoredCourse?.id);
 assert.deepEqual(await query(otherTeacher,'cri_courses?select=id&id=eq.'+authoredCourse.id),[]);
 assert.deepEqual(await query(teacher,'cri_course_versions?select=id&organization_id=eq.'+org+'&course_id=eq.'+authoredCourse.course_id),[]);
 await editor.getByRole('button',{name:'Pubblica',exact:true}).click();
 await editor.getByText('Aggiungi almeno una lezione completa.',{exact:true}).waitFor();
 const authoredModule=editor.locator('.teacher-module-toggle').first();
 if(await authoredModule.getAttribute('aria-expanded')==='false')await authoredModule.click();
 await editor.getByRole('button',{name:'Nuova lezione',exact:true}).click();
 await t.locator('#studio-lesson-title').waitFor();
 await t.locator('#studio-lesson-title').fill(newLessonTitle);
 const studio=t.locator('.editor-view'), stepRows=studio.locator('.studio-step-row');
 const goMenu=async(name)=>{await studio.getByRole('button',{name:'Azioni',exact:true}).click();await studio.locator('.studio-dropdown:popover-open').getByRole('button',{name,exact:true}).click()};
 await studio.getByRole('button',{name:'Passa all’editor',exact:true}).click();
 assert.equal(await stepRows.count(),4);
 // The guided draft begins with theory, checkpoint, recap and final assessment.
 await stepRows.nth(0).click();
 await studio.getByRole('textbox',{name:'Titolo dello step',exact:true}).fill('Teoria QA');
 await studio.getByRole('textbox',{name:'Testo',exact:true}).fill('La verifica sintetica controlla che il testo sia pubblicato senza perdita.');
 await goMenu('Fonti');
 await studio.getByRole('button',{name:'Nuova fonte',exact:true}).click();
 await studio.getByRole('textbox',{name:'Titolo fonte',exact:true}).fill('Fonte sintetica QA');
 await studio.getByRole('textbox',{name:'Documento / riferimento',exact:true}).fill('Fixture originale QA');
 await studio.getByRole('textbox',{name:'Pagine / sezione',exact:true}).fill('1');
 await goMenu('Enciclopedia');
 await studio.getByRole('button',{name:'Nuovo concetto',exact:true}).click();
 await studio.getByRole('textbox',{name:'Titolo concetto',exact:true}).fill('Concetto QA authoring');
 await studio.getByRole('textbox',{name:'Definizione',exact:true}).fill('Definizione sintetica creata nella UI.');
 await studio.getByLabel('Fonte',{exact:true}).selectOption({label:'Fonte sintetica QA'});
 const fillQuestion=async(n)=>{
   const resource=studio.locator('.studio-resource-editor');
   await resource.getByRole('textbox',{name:'Domanda',exact:true}).fill('Domanda authoring '+n+'?');
   await resource.getByLabel('Concetto verificato',{exact:true}).selectOption({label:'Concetto QA authoring'});
   await resource.getByRole('textbox',{name:'Opzione 1',exact:true}).fill('Corretta '+n);
   await resource.getByRole('textbox',{name:'Opzione 2',exact:true}).fill('Errata '+n);
   await resource.getByRole('textbox',{name:'Spiegazione della risposta',exact:true}).fill('Spiegazione sintetica '+n);
 };
 await stepRows.nth(1).click();
 await studio.getByRole('textbox',{name:'Titolo dello step',exact:true}).fill('Verifica QA');
 await studio.locator('.studio-assessment-command').click();await studio.locator('.studio-dropdown:popover-open').getByRole('button',{name:/^(Gestisci domande|Configura verifica)$/}).click();await studio.getByRole('button',{name:'Crea una domanda',exact:true}).click();await fillQuestion(1);
 await stepRows.nth(2).click();
 await studio.getByRole('textbox',{name:'Titolo dello step',exact:true}).fill('Riepilogo QA');
 await studio.getByRole('textbox',{name:'Voce 1',exact:true}).fill('Riepilogo sintetico.');
 for(let n=2;n<=4;n++){
   await stepRows.nth(3).click();
   await studio.locator('.studio-assessment-command').click();await studio.locator('.studio-dropdown:popover-open').getByRole('button',{name:/^(Gestisci domande|Configura verifica)$/}).click();await studio.getByRole('button',{name:'Crea una domanda',exact:true}).click();await fillQuestion(n);
 }
 await stepRows.nth(3).click();
 await studio.locator('.studio-check-command').click();
 await studio.locator('.studio-diagnostics>p').first().filter({hasText:/^0 errori/}).waitFor();
 await studio.getByRole('button',{name:'Anteprima',exact:true}).click();
 await t.getByText('Anteprima lezione',{exact:true}).waitFor();await captureVisual(t,'teacher-lesson-preview');
 await t.getByRole('button',{name:'Torna allo Studio',exact:true}).click();
 await studio.locator('.page-heading .back-link').click();
 await t.getByRole('dialog',{name:'Salvare le modifiche?'}).getByRole('button',{name:'Salva',exact:true}).click();
 await editor.locator('.teacher-validation-ready').waitFor();
 // Reopen the persisted course rather than relying on browser-local editor state.
 await t.locator('button[data-programme-mode=edit]').click();await t.locator('.personal-program-static').waitFor();
 await t.locator('button[data-programme-mode=read]').click();
 await editor.locator('.teacher-validation-ready').waitFor();
 const publicationResponse=t.waitForResponse(res=>res.url()===publisherUrl&&res.request().method()==='POST');
 await acceptConfirm(t,editor.getByRole('button',{name:'Pubblica',exact:true}),/Confermi che il materiale è autorizzato/);
 const published=await publicationResponse;
 const publicationReceipt=await published.json().catch(()=>({}));
 assert.ok(published.ok(),'Browser publication HTTP '+published.status()+' code '+(publicationReceipt.code||'none'));
 assert.ok(publicationReceipt.releaseId);
 await t.getByText(/Versione pubblicata\. Le edizioni esistenti/).waitFor();
 const authoredVersions=await query(teacher,'cri_course_versions?select=id,status,unit_count&organization_id=eq.'+org+'&course_id=eq.'+authoredCourse.course_id);
 assert.equal(authoredVersions.length,1);assert.equal(authoredVersions[0].status,'published');assert.equal(authoredVersions[0].unit_count,1);
 const authoredVersion=authoredVersions[0].id;
 const authoredUnits=await query(teacher,'cri_course_units?select=lesson_id,lesson,reader&version_id=eq.'+authoredVersion);
 assert.equal(authoredUnits.length,1);assert.equal(authoredUnits[0].lesson.title.it,newLessonTitle);
 assert.deepEqual(authoredUnits[0].reader.steps.map(s=>s.type),['theory','checkpoint','recap','final']);
 assert.equal(authoredUnits[0].reader.steps.at(-1).questions.length,3);
 assert.deepEqual(await query(peer,'cri_course_versions?select=id&id=eq.'+authoredVersion),[]);
 await t.locator('.personal-program-static').waitFor();assert.equal((await t.locator('button[data-programme-mode]').getAttribute('data-programme-mode'))==='edit',false);
 const nav=t.getByRole('navigation',{name:'Gestione del corso',exact:true});
 await nav.getByRole('button',{name:'Edizioni',exact:true}).click();
 // Delay only the detail read, not catalogue or publication operations.
 const isProgrammeRead=url=>url.pathname==='/rest/v1/cri_course_units'||(url.pathname==='/rest/v1/cri_course_drafts'&&url.searchParams.has('id')&&url.searchParams.get('select')?.split(',').includes('payload'));
 let releaseProgramme;const programmeGate=new Promise(resolve=>{releaseProgramme=resolve});
 let markRead;const readHeld=new Promise(resolve=>{markRead=resolve});
 await t.route(isProgrammeRead,async route=>{markRead();await programmeGate;await route.continue()});
 try{
  await nav.getByRole('button',{name:'Programma',exact:true}).click();
  await t.getByText('Caricamento programma…',{exact:true}).waitFor();
  await t.getByRole('button',{name:'Crea un’edizione',exact:true}).click();
  const editionName=t.getByRole('textbox',{name:'Nome edizione',exact:true});
  await editionName.fill(newEditionTitle);
  await editionName.evaluate(el=>{el.dataset.qaSameInput='true'});
  await Promise.race([readHeld,new Promise((_,reject)=>setTimeout(()=>reject(Error('Programme detail request not intercepted')),10000))]);
  releaseProgramme();
  await t.locator('.personal-program-static').waitFor();
  assert.equal(await editionName.inputValue(),newEditionTitle,'async programme read must preserve edition name');
  assert.equal(await editionName.getAttribute('data-qa-same-input'),'true','async programme read must preserve form node');
  console.log('PASS edition input survives delayed programme detail read');
 }finally{releaseProgramme();await t.unroute(isProgrammeRead)}
 await t.getByRole('button',{name:'Crea edizione',exact:true}).click();
 await t.getByRole('button',{name:'Invita studente',exact:true}).waitFor();
 await t.getByLabel('E-mail account',{exact:true}).fill(peer.email);
 await t.getByRole('button',{name:'Invita studente',exact:true}).click();
 await t.getByText(peer.email,{exact:true}).waitFor();
 const authoredEdition=(await query(teacher,'cri_course_editions?select=id&course_id=eq.'+authoredCourse.course_id))[0];assert.ok(authoredEdition?.id);
 const {p:student}=await newActorPage(peer,{width:390,height:844});
 await student.getByRole('button',{name:'Accetta',exact:true}).click();
 await student.getByRole('button',{name:'Accetta',exact:true}).waitFor({state:'hidden'});
 await student.goto(acceptancePortal+'/#courses');
 await student.locator('.personal-catalogue-row').filter({hasText:newEditionTitle}).getByRole('button',{name:'Apri corso',exact:true}).click();
 await student.locator('.lesson-row').filter({hasText:newLessonTitle}).locator('.lesson-open').click();
 const visibleReaderParagraph=student.locator('.reader-step-content .reader-paragraph:visible').filter({hasText:'La verifica sintetica controlla che il testo sia pubblicato senza perdita.'});
 await visibleReaderParagraph.waitFor();await captureVisual(student,'learner-published-reader');assert.equal(await visibleReaderParagraph.count(),1);assert.equal(await visibleReaderParagraph.innerText(),'La verifica sintetica controlla che il testo sia pubblicato senza perdita.');
 assert.equal((await query(peer,'cri_course_versions?select=id&id=eq.'+authoredVersion)).length,1);
 assert.ok(await student.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),'authored Reader mobile overflow');
 assert.deepEqual(errorsAcceptance,[]);
 console.log('PASS acceptance browser: complete new course, guided lesson, source, concept, four questions, publication, edition, invitation, independent mobile Reader');

 {
 // Exercise the real session across independent presenter, projector and mobile
 // browser contexts. Pairing capability URLs never appear in diagnostics.
 const {p:presenter,ctx:presenterContext}=await newActorPage(teacher,{width:1280,height:800});
 await presenter.goto(acceptancePortal+'/#teacher/courses');
 await presenter.locator('.personal-catalogue-row').filter({has:presenter.getByRole('heading',{name:'Corso sintetico QA',exact:true})}).locator('.personal-catalogue-open').click();
 await presenter.getByRole('navigation',{name:'Gestione del corso',exact:true}).getByRole('button',{name:'Edizioni',exact:true}).click();
 await presenter.getByRole('button',{name:'Gestisci edizione',exact:true}).click();
 await presenter.getByRole('button',{name:'Apri lezioni',exact:true}).click();
 await presenter.locator('.lesson-row .lesson-open').first().click();
 const started=presenter.waitForResponse(res=>res.url()===base+'/rest/v1/rpc/cri_live_teacher'&&res.request().method()==='POST'&&res.request().postDataJSON()?.p_action==='start');
 await presenter.getByRole('button',{name:'Classroom',exact:true}).click();
 const liveStart=await started;assert.ok(liveStart.ok(),'Classroom session start rejected');
 const realSession=await liveStart.json();assert.ok(realSession.id);
 const position=presenter.locator('.live-desktop-position');
 await presenter.waitForFunction(()=>{const match=document.querySelector('.live-desktop-position')?.textContent?.match(/^1 \/ (\d+)$/);return match&&Number(match[1])>=2});
 assert.equal(presenterContext.pages().length,1,'no projector before explicit user command');
 await captureVisual(presenter,'classroom-presenter');
 const popupPromise=presenter.waitForEvent('popup');
 await presenter.getByRole('button',{name:'Apri proiezione',exact:true}).click();
 const projector=await popupPromise;
 await projector.locator('.live-screen-content iframe').waitFor();
 await projector.frameLocator('.live-screen-content iframe').locator('.live-slide').first().waitFor({state:'visible'});await projector.waitForFunction(()=>[...document.querySelectorAll('link[rel=stylesheet]')].every(l=>l.sheet));await captureVisual(projector,'classroom-projection');
 await presenter.getByRole('button',{name:'Collega smartphone',exact:true}).click();
 const pairLink=presenter.getByRole('link',{name:'Apri collegamento',exact:true});
 await pairLink.waitFor();
 const pairUrl=await pairLink.getAttribute('href');
 assert.equal(new URL(pairUrl).origin,portalOrigin);
 const phoneContext=await acceptedBrowser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'it-IT',reducedMotion:'reduce'});
 const phone=await phoneContext.newPage();phone.on('pageerror',()=>errorsAcceptance.push('classroom-phone-pageerror'));
 await phone.route('https://prcsqoiewfxjglwwipbi.supabase.co/**',r=>r.abort());
 await phone.goto(pairUrl);
 await phone.getByText('In attesa di approvazione dal computer.',{exact:true}).first().waitFor();
 assert.equal(await phone.locator('#controller').isVisible(),false);
 await presenter.getByRole('button',{name:'Approva smartphone',exact:true}).click();
 await phone.locator('#controller').waitFor();
 await phone.locator('#current-preview iframe').waitFor();
 await captureVisual(phone,'classroom-phone');
 assert.equal(await phone.locator('#position').textContent(),await position.textContent());
 // A second login by the same teacher must not take over a JWT-bound lease.
 await live(teacher,'state',realSession.id,{},403);
 await live(otherTeacher,'state',realSession.id,{},403);
 // Observe actual successful responses to the owning presenter (not a different
 // login, service role, or browser-side synthetic state). Never export JWTs.
 const observeSession=predicate=>presenter.waitForResponse(async res=>{
  if(res.url()!==base+'/rest/v1/rpc/cri_live_teacher'||!res.ok()||res.request().method()!=='POST'||res.request().postDataJSON()?.p_session!==realSession.id)return false;
  const snapshot=await res.json().catch(()=>null);return snapshot?.id===realSession.id&&predicate(snapshot);
 });
 const advanced=observeSession(x=>x.index===1);
 await phone.locator('[data-command="next"]').click();
 await advanced;
 await presenter.waitForFunction(()=>document.querySelector('.live-desktop-position')?.textContent?.startsWith('2 / '));
 await phone.waitForFunction(()=>document.querySelector('#position')?.textContent?.startsWith('2 / '));
 const blackout=observeSession(x=>x.index===1&&x.blank===true);
 await phone.locator('.live-switch').click();
 await blackout;
 await projector.locator('.live-screen-content iframe').waitFor({state:'detached'});
 assert.ok(await phone.locator('#blank-switch').isChecked());
 const restored=observeSession(x=>x.index===1&&x.blank===false);
 await phone.locator('.live-switch').click();
 await restored;
 await projector.locator('.live-screen-content iframe').waitFor();
 assert.equal(await phone.locator('#blank-switch').isChecked(),false);
 const revoked=observeSession(x=>x.phone==='none');
 await presenter.getByRole('button',{name:'Revoca smartphone',exact:true}).click();
 await revoked;
 await phone.locator('#controller').waitFor({state:'hidden'});
 const ended=observeSession(x=>x.closed===true),closed=projector.waitForEvent('close');
 await acceptConfirm(presenter,presenter.getByRole('button',{name:'Termina sessione',exact:true}),/Terminare la sessione/);
 await ended;await presenter.waitForURL(/#lesson\//);await closed;
 await phoneContext.close();await presenterContext.close();
 assert.deepEqual(errorsAcceptance,[]);
 console.log('PASS real Classroom presenter, explicit projector, independent mobile pairing/approval, slide navigation, blackout, revocation and closure');
 }


}catch(e){for(const context of acceptedBrowser.contexts())for(const p of context.pages()){const url=new URL(p.url());const route=url.pathname.endsWith('live-phone.html')?'phone-redacted':url.hash;const visible=await p.locator('main').innerText({timeout:1500}).catch(()=>'(no main)');console.error('Acceptance diagnostic route '+route+': '+visible.slice(0,1200))}throw e}finally{await acceptedBrowser.close();await new Promise(r=>server.close(r))}

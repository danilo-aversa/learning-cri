import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{const p=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);const target=resolve(root,'.'+(p.endsWith('/')?p+'index.html':p));if(!target.startsWith(root+sep))throw Error('path');res.setHeader('content-type',mime[extname(target)]||'application/octet-stream');res.end(await readFile(target))}catch{res.statusCode=404;res.end('Not found')}});
const publicBase=process.env.CRI_PUBLIC_BASE?.replace(/\/$/,'');
if(publicBase){
 const expected=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
 const deadline=Date.now()+180000;let verified=false;
 while(Date.now()<deadline){
  try{const response=await fetch(publicBase+'/?qa='+encodeURIComponent(expected)+'-'+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(10000)});const body=await response.text();if(response.ok&&body.includes('name="application-version" content="'+expected+'"')){verified=true;break}}catch{}
  await new Promise(r=>setTimeout(r,5000));
 }
 assert.ok(verified,'GitHub Pages did not serve expected release '+expected);
 console.log('Verified public GitHub Pages HTML release '+expected);
}
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=publicBase||'http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:800},locale:'it-IT',...(publicBase?{recordVideo:{dir:'qa/public-route-video',size:{width:1280,height:800}}}:{})}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('https://prcsqoiewfxjglwwipbi.supabase.co/**',r=>r.abort());
 await page.addInitScript(()=>{
  const uuid=n=>'a0000000-0000-4000-8000-'+String(n).padStart(12,'0'),org=uuid(1),student=uuid(2),teacher=uuid(3),course=uuid(4),edition=uuid(5),version=uuid(6),inv=uuid(7),recipient=uuid(8);
  let enrolled=false;const bi=x=>({it:x,en:x}),calls=[];
  const user={id:student,email:'student@example.invalid',email_confirmed_at:'2026-01-01',is_anonymous:false};
  const release={id:version,organization_id:org,course_id:'qa-private',course_version:1,title:bi('OPEM personale QA'),description:bi('QA'),modules:[{id:'m1',title:bi('Modulo QA')}],unit_count:1,status:'published'};
  const unit={version_id:version,position:1,lesson_id:'l1',lesson:{id:'l1',version:1,moduleId:'m1',title:bi('Lezione QA'),blocks:[{id:'b1',type:'concept',ref:'c1'}]},reader:{schemaVersion:2,lessonId:'l1',terms:{},steps:[{id:'s1',type:'theory',title:bi('Theory'),blocks:[{type:'rich',content:{it:[{text:'QA'}],en:[{text:'QA'}]}}]},{id:'s2',type:'final',title:bi('Final'),questions:['q1']}]},concepts:[{id:'c1',title:bi('Concept'),text:bi('QA'),source:'src'}],questions:[{id:'q1',prompt:bi('Question'),options:[bi('A'),bi('B')],correct:0,concept:'c1',moduleId:'m1'}],sources:{src:{title:bi('Source'),file:'fixture',pages:'1'}}};
  const catalogue={id:course,organization_id:org,course_id:release.course_id,type_code:'opem',archived:false,staff:false,owner:false,teacher_name:'Docente QA',organization_name:'Comitato QA'};
  const ed={id:edition,organization_id:org,course_id:release.course_id,course_version:1,title:'Edizione QA Ravenna'};
  const invitation={id:inv,course_uid:course,edition_id:edition,kind:'learner',recipient_email:user.email,invited_by:teacher,course_label:'OPEM personale QA',edition_label:ed.title,organization_label:'Comitato QA',teacher_label:'Docente QA',status:'pending',expires_at:new Date(Date.now()+86400000).toISOString()};
  const assignment={id:recipient,editionId:edition,editionTitle:ed.title,title:'Compito privato QA',state:'ASSIGNED',dueAt:new Date(Date.now()+86400000).toISOString()};
  const rows=t=>({cri_memberships:[{organization_id:org,user_id:student,role:'learner',active:true}],cri_organizations:[{id:org,name:'Comitato QA'}],cri_profiles:[{display_name:'QA'}],cri_course_types:[{code:'opem',label:'OPEM'}],cri_course_invitations:[{...invitation,status:enrolled?'accepted':'pending'}],cri_course_versions:enrolled?[release]:[],cri_course_editions:enrolled?[ed]:[],cri_course_enrollments:enrolled?[{edition_id:edition,user_id:student}]:[],cri_course_units:enrolled?[unit]:[],cri_course_progress:[]}[t]||[]);
  const ok=data=>({data,error:null});
  const from=t=>{let filters=[],a=0,b=Infinity,single=false;const q={select(){return q},eq(k,v){filters.push(r=>r[k]===v);return q},is(k,v){filters.push(r=>(r[k]??null)===v);return q},in(k,vs){filters.push(r=>vs.includes(r[k]));return q},order(){return q},limit(n){b=n;return q},range(x,y){a=x;b=y+1;return q},maybeSingle(){single=true;return q},then(resolve,reject){const r=rows(t).filter(x=>filters.every(f=>f(x))).slice(a,b);return Promise.resolve(ok(single?r[0]||null:r)).then(resolve,reject)}};return q};
  const rpc=async(name,args)=>{calls.push({name,args});if(name==='cri_account_access')return ok(true);if(name==='cri_course_personal_catalog'){if(globalThis.__qa.delayCatalogue)await new Promise(r=>setTimeout(r,globalThis.__qa.delayCatalogue));return ok(enrolled?[catalogue]:[])}if(name==='cri_course_invite_accept'){if(args.p_invite!==inv)return {error:{code:'42501'}};enrolled=true;return ok(course)}if(name==='cri_course_access_scope')return ok(enrolled&&args.p_version===version&&args.p_edition===edition?{course_uid:course,organization:org,status:'published',staff:false,owner:false,archived:false,edition,edition_title:ed.title}:null);if(name==='cri_homework_learner_list')return ok(enrolled?[assignment]:[]);return ok(null)};
  globalThis.__qa={calls,delayCatalogue:0};
  globalThis.supabase={createClient:()=>({auth:{getUser:async()=>ok({user}),stopAutoRefresh:async()=>{},onAuthStateChange(cb){queueMicrotask(()=>cb('INITIAL_SESSION',{user}));return {data:{subscription:{unsubscribe(){}}}}}},from,rpc})};
 });
 // Public demo lesson permits Classroom preview, even without an enrolled course.
 // Exercise the real heading and action geometry; no session is created.
 await page.goto(base+'/#lesson/l1');
 const lessonHeader=page.locator('.lesson-view > .page-heading[data-page-band-heading]');
 try{await lessonHeader.waitFor()}catch(e){console.error('Published lesson diagnostic',JSON.stringify({route:new URL(page.url()).hash,errors,main:await page.locator('main').innerText({timeout:1500}).catch(()=>null),heading:await page.locator('.page-heading').count(),appPage:await page.locator('#app').getAttribute('data-page').catch(()=>null),scripts:await page.locator('script[src]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('src')))}));throw e}
 assert.equal(await page.getByRole('button',{name:'Esercitati su questa lezione',exact:true}).count(),0,'no redundant lesson practice command');
 const back=lessonHeader.locator('.page-back-slot:not(.page-command-end) > .back-link');
 const classroom=lessonHeader.locator('.page-command-end > .page-classroom-command');
 await classroom.waitFor();await back.waitFor();
 await page.waitForFunction(()=>document.querySelector('.page-command-end')?.dataset.backCanExpand==='true');
 const geometry=()=>lessonHeader.evaluate(el=>{
  const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right}};
  const title=box(el.querySelector('h1')),header=box(el),left=box(el.querySelector('.page-back-slot:not(.page-command-end)>.back-link')),right=box(el.querySelector('.page-command-end>.back-link'));
  return {title,header,left,right,color:getComputedStyle(el.querySelector('h1')).color};
 });
 const initial=await geometry();
 assert.ok(Math.abs(initial.right.w-initial.right.h)<2&&Math.abs(initial.left.w-initial.right.w)<1,'Classroom and Back use same circular geometry');
 assert.ok(Math.abs(initial.title.x+initial.title.w/2-initial.header.x-initial.header.w/2)<1&&initial.left.right<=initial.title.x&&initial.right.x>=initial.title.right,'title centered between both actions');
 await classroom.hover();
 await page.waitForFunction(()=>{const e=document.querySelector('.page-command-end>.back-link');return e&&e.getBoundingClientRect().width>e.getBoundingClientRect().height+12});
 await page.waitForTimeout(250);
 const expanded=await geometry();
 assert.ok(expanded.right.w>initial.right.w+12&&Math.abs(expanded.right.x-initial.right.x)<1&&Math.abs(expanded.right.y-initial.right.y)<1&&Math.abs(expanded.title.x-initial.title.x)<1&&Math.abs(expanded.title.y-initial.title.y)<1,'Classroom opens outward without title movement');
 await page.mouse.move(0,0);
 // Check the stable collapsed state before comparing static responsive geometry.
 await page.waitForFunction(()=>{const e=document.querySelector('.page-command-end>.back-link');const r=e?.getBoundingClientRect();return r&&r.width<=r.height+1});
 for(const width of [768,390,320]){
  await page.setViewportSize({width,height:800});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const q=await geometry();
  assert.ok(q.right.right<=width+1&&q.left.x>=0&&q.right.x>=q.title.right&&Math.abs(q.title.x+q.title.w/2-q.header.x-q.header.w/2)<1,'responsive symmetric lesson header '+width+' '+JSON.stringify(q));
 }
 await page.setViewportSize({width:1280,height:800});
 console.log('PASS lesson header: same circular actions, Classroom expands right with fixed title, narrow responsive layout');
 await page.goto(base+'/#courses');
 assert.equal(new URL(page.url()).hash,'#courses');
 const expectedRelease=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
 await page.waitForFunction(v=>document.querySelector('#release-version')?.textContent==='v'+v,expectedRelease);
 await page.getByRole('heading',{name:'I miei corsi',exact:true}).waitFor();
 await page.locator('#account-invitation-count:not([hidden])').waitFor();
 assert.equal(await page.getByRole('button',{name:'Apri corso',exact:true}).count(),0,'no course before invitation acceptance');
 await page.evaluate(async()=>{await globalThis.supabase.createClient().rpc('cri_course_invite_accept',{p_invite:'a0000000-0000-4000-8000-000000000007'});location.hash='home'});
 await page.locator('.home-carousel').waitFor();
 // Test the real cloud route, including asynchronously materialized catalogue rows.
 // Measure effective painted opacity (ancestor chain), not merely animation calls.
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.locator('.home-courses .home-tile').waitFor();
 await page.waitForTimeout(500);
 await page.evaluate(()=>{globalThis.__qa.delayCatalogue=650});
 await page.evaluate(()=>{
  window.__pageTrace=[];window.__traceBar=document.querySelector('.topbar');window.__traceGradient=getComputedStyle(window.__traceBar).backgroundImage;
  const end=performance.now()+7000;
  function sample(){
   const app=document.querySelector('#app'),bar=document.querySelector('.topbar');
   const route=app.dataset.page,target=app.querySelector(route==='home'?'.home-courses .home-tile':'.personal-catalogue-row');
   let opacity=1;if(target){for(let el=target;el&&el!==app;el=el.parentElement)opacity*=Number(getComputedStyle(el).opacity)}
   const surface=getComputedStyle(app,'::before');
   window.__pageTrace.push({route,opacity,target:!!target,bar:bar===window.__traceBar&&getComputedStyle(bar).opacity==='1',morph:app.dataset.headerMorph||null,path:surface.clipPath,height:parseFloat(surface.blockSize),gradient:surface.backgroundImage===window.__traceGradient&&surface.opacity==='1'});
   if(performance.now()<end)requestAnimationFrame(sample)
  }requestAnimationFrame(sample)
 });
 await page.locator('.home-courses .home-tile').click();
 await page.getByRole('button',{name:'Apri corso',exact:true}).waitFor();
 await page.waitForTimeout(500);
 let trace=await page.evaluate(()=>window.__pageTrace);
 assert.ok(trace.some(f=>f.route==='home'&&f.target&&f.opacity>.05&&f.opacity<.85),'outgoing Home actually fades');
 assert.ok(trace.some(f=>f.route==='courses'&&f.target&&f.opacity>.05&&f.opacity<.85),'loaded catalogue actually fades');
 assert.ok(trace.every(f=>f.bar),'persistent fully opaque top bar');
 await page.locator('.topbar .brand').click();
 await page.locator('.home-courses .home-tile').waitFor();
 await page.waitForTimeout(500);
 trace=await page.evaluate(()=>window.__pageTrace);
 const returnIndex=trace.findIndex(f=>f.route==='courses');
 assert.ok(returnIndex>=0&&trace.slice(returnIndex).some(f=>f.route==='home'&&f.target&&f.opacity>.05&&f.opacity<.85),'return to Home actually fades');
 assert.ok(trace.slice(returnIndex).every(f=>f.bar),'persistent fully opaque bar on return');
 for(const [kind,route] of [['heading','courses'],['home','home']]){
  const frames=trace.filter(f=>f.morph===kind&&f.route===route);
  assert.ok(new Set(frames.map(f=>f.path)).size>=5,'continuous '+kind+' silhouette, not a jump');
  assert.ok(frames.every(f=>f.gradient&&f.path.startsWith('path(')&&f.bar),'opaque unchanged gradient and persistent toolbar');
  assert.ok(new Set(frames.map(f=>f.height)).size>=5,'intermediate '+kind+' heights');
 }
 console.log('PASS header morph: distinct sampled geometry in both directions; fixed opaque gradient and toolbar');
 const visibleFrames=trace.filter(f=>f.target&&f.opacity>.05&&f.opacity<.85);
 console.log('PASS route dissolve: sampled '+trace.length+' frames, '+visibleFrames.filter(f=>f.route==='home').length+' intermediate Home frames, '+visibleFrames.filter(f=>f.route==='courses').length+' intermediate Courses frames; 650ms async catalogue latency; fully opaque persistent topbar.');
 await page.evaluate(()=>{globalThis.__qa.delayCatalogue=0});
 // Restore catalogue for the remaining enrollment assertions.
 await page.locator('.home-courses .home-tile').click();
 await page.getByRole('button',{name:'Apri corso',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Accetta',exact:true}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Gestisci',exact:true}).count(),0,'learner cannot manage');
 assert.equal(await page.getByRole('heading',{name:'Corsi che frequento',exact:true}).count(),1);
 assert.equal(await page.getByRole('heading',{name:'Corsi che gestisco',exact:true}).count(),0);
 assert.equal(await page.getByRole('heading',{name:'Edizione QA Ravenna',exact:true}).count(),1);
 for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:800});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),'catalogue overflow '+width)}
 await page.setViewportSize({width:1280,height:800});
 await page.getByRole('button',{name:'Apri corso',exact:true}).click();
 await page.getByText('Lezione QA',{exact:true}).first().waitFor();
 assert.equal(await page.getByRole('button',{name:'Classroom',exact:true}).count(),0);
 await page.evaluate(()=>location.hash='homework-cloud');
 await page.getByText('Compito privato QA',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Gestisci',exact:true}).count(),0);
 for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:800});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),'responsive overflow '+width)}
 assert.deepEqual(errors,[]);
 console.log('PASS: Chromium invitation acceptance, course access and Homework listing (mock SDK; no live account)');
}finally{await browser?.close();await new Promise(r=>server.close(r))}

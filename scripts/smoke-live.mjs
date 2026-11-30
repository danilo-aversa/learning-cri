// Real browser smoke against the local host and the actual public demo. No restricted content.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {networkInterfaces} from 'node:os';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
import {demo} from '../src/demo.js';
import {pilotFor} from '../src/studio-core.js';
import {liveFrames} from '../src/live-frames.js';
const lan=process.env.CRI_LIVE_SMOKE_LAN==='1',ip=Object.values(networkInterfaces()).flat().find(x=>x&&x.family==='IPv4'&&!x.internal)?.address;
if(lan&&!ip)throw Error('LAN smoke requires a non-loopback IPv4 interface');
const listener=createServer();listener.listen(0,'127.0.0.1');await once(listener,'listening');const port=listener.address().port;await new Promise(r=>listener.close(r));
const base='http://127.0.0.1:'+port,host=spawn(process.execPath,['server/live-server.js'],{env:{...process.env,CRI_LIVE_PORT:String(port),CRI_LIVE_LAN:lan?'1':'0'},stdio:['ignore','pipe','pipe']});
let log='',browser=null,checks=0;host.stdout.on('data',d=>log+=d);host.stderr.on('data',d=>log+=d);
const ok=label=>{checks++;console.log('PASS '+label)};
async function waitReady(){for(let i=0;i<100;i++){if(log.includes('Presenter:'))return;if(host.exitCode!==null)break;await delay(50)}throw Error('Host did not start: '+log)}
async function snapshot(){const response=await fetch(base+'/api/live/state',{headers:{'X-Learning-Live':'v1'},signal:AbortSignal.timeout(4000)});assert.equal(response.status,200);return response.json()}
async function until(fn,label){for(let i=0;i<60;i++){if(await fn()){ok(label);return}await delay(100)}throw Error('Timed out: '+label)}
try{
 await waitReady();browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
 const context=await browser.newContext({viewport:{width:1366,height:768}}),errors=[];
 const lesson=demo.lessons[0],qBy=id=>demo.questions.find(q=>q.id===id),plan=liveFrames(lesson,pilotFor(demo,lesson.id),qBy);
 const questionIndex=plan.findIndex(f=>f.kind==='question');assert(questionIndex>=0,'Demo has no question frame');
 const teacher=await context.newPage();teacher.on('pageerror',e=>errors.push(String(e)));await teacher.goto(base+'/#live/'+lesson.id);await teacher.getByRole('button',{name:'Avvia sessione',exact:true}).click();
 await teacher.getByRole('button',{name:'Apri proiezione',exact:true}).waitFor();ok('actual app starts live session');
 const [screen]=await Promise.all([teacher.waitForEvent('popup'),teacher.getByRole('button',{name:'Apri proiezione',exact:true}).click()]);screen.on('pageerror',e=>errors.push(String(e)));await screen.locator('.live-stage').waitFor();ok('separate projection loads actual Reader content');
 const notes=teacher.getByRole('textbox',{name:'Note private del docente'});await notes.fill('SMOKE PRIVATE NOTE');assert.equal(await screen.getByText('SMOKE PRIVATE NOTE',{exact:true}).count(),0);ok('notes excluded from projection');
 const progress=await teacher.evaluate(()=>localStorage.getItem('learning-cri-v01'));
 await teacher.getByRole('combobox',{name:'Schermata',exact:true}).selectOption(String(questionIndex));await until(async()=>(await snapshot()).session.index===questionIndex,'direct frame selection');
 const question=qBy(plan[questionIndex].ref);await screen.getByText(question.prompt.it,{exact:true}).waitFor();assert.equal(await screen.locator('.live-frame-inner .feedback').count(),0);ok('question shown without solution');
 await teacher.getByRole('button',{name:'Mostra risposta',exact:true}).click();await screen.locator('.live-frame-inner .feedback').waitFor();ok('explicit reveal');
 await teacher.getByRole('button',{name:'Nascondi risposta',exact:true}).click();await until(async()=>await screen.locator('.live-frame-inner .feedback').count()===0,'answer removed from audience DOM');
 await teacher.getByRole('button',{name:'Oscura schermo',exact:true}).click();await screen.locator('.live-audience.is-blank').waitFor();assert.equal(await screen.locator('.live-stage').count(),0);ok('blank screen removes content');
 await teacher.getByRole('button',{name:'Riattiva schermo',exact:true}).click();await screen.locator('.live-stage').waitFor();ok('screen restored');
 await teacher.getByRole('button',{name:'Avvia timer',exact:true}).click();await until(async()=>(await snapshot()).session.elapsed>=1000,'authoritative timer');await teacher.getByRole('button',{name:'Pausa timer',exact:true}).click();await teacher.getByRole('button',{name:'Azzera',exact:true}).click();await until(async()=>(await snapshot()).session.elapsed===0,'timer reset');
 if(lan){
  const mobileContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),phone=await mobileContext.newPage();phone.on('pageerror',e=>errors.push(String(e)));await teacher.getByRole('button',{name:'Genera codice',exact:true}).click();await teacher.locator('svg.live-qr').first().waitFor();const pin=await teacher.locator('.live-phone-count').innerText();assert.match(pin,/^\d{6}$/);await phone.goto('http://'+ip+':'+port+'/live-companion');await phone.getByRole('textbox',{name:'Codice di associazione'}).fill(pin);await phone.getByRole('button',{name:'Associa',exact:true}).click();await teacher.getByRole('button',{name:'Conferma dispositivo',exact:true}).click();await phone.getByText('Connesso',{exact:true}).waitFor();ok('real LAN phone pairing');
  const current=(await snapshot()).session.index,dir=current>0?'Indietro':'Avanti';await phone.getByRole('button',{name:dir,exact:true}).click();await until(async()=>(await snapshot()).session.index!==current,'remote navigation');
  const pad=phone.getByRole('group',{name:/Puntatore:/});await pad.focus();await pad.press('Home');await screen.locator('#live-pointer').waitFor({state:'visible',timeout:3000});ok('remote pointer visible');await pad.press('Escape');await screen.locator('#live-pointer').waitFor({state:'hidden',timeout:3000});ok('remote pointer hidden');
  await teacher.getByRole('button',{name:'Revoca accesso',exact:true}).click();await phone.getByRole('textbox',{name:'Codice di associazione'}).waitFor();ok('revocation returns phone to pairing');
  await mobileContext.close();
 }else console.log('SKIP LAN browser path; set CRI_LIVE_SMOKE_LAN=1 on a trusted network');
 assert.equal(await teacher.evaluate(()=>localStorage.getItem('learning-cri-v01')),progress);ok('no learner progress written');
 teacher.on('dialog',d=>d.accept());await teacher.getByRole('button',{name:'Termina sessione',exact:true}).click();await screen.getByText('In attesa della lezione…',{exact:true}).waitFor();ok('session end clears projection');
 assert.deepEqual(errors,[]);ok('no page errors');
 console.log('LIVE SMOKE PASS: '+checks+' assertions; LAN='+lan);
}finally{if(browser)await browser.close();if(host.exitCode===null&&host.signalCode===null){host.kill();await once(host,'exit')}}

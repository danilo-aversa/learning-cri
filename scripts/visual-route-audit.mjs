import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {captureVisual} from './visual-audit.mjs';
process.env.CRI_VISUAL_AUDIT='1';
const base='http://127.0.0.1:8782/',server=spawn('python3',['-m','http.server','8782','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});
let browser;
// Direct routes are sampled only on the offline build. Authenticated/stateful
// variants are captured from their actual established flows, not fake deep links.
const routes=['home','courses','course','lesson/l1','calendar','library','library/article/prevent','library/bookmarks','library/recent','practice','practice-level/training','practice-level/exam','assessment','assessment-history','assessment-mastery','assessment-analytics','assessment-bank','assessment-class','profile','settings','manual','studio','editor/l1','reader-gallery','studio-gallery/content','studio-gallery/practice','studio-gallery/structure','present/l1','print-lesson/l1','import'];
try{
 for(let i=0;i<60;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
 browser=await chromium.launch();
 for(const [name,width,height,theme] of [['desktop',1440,900,'light'],['mobile',390,844,'light'],['dark',1440,900,'dark']]){
  const context=await browser.newContext({viewport:{width,height},locale:'it-IT',reducedMotion:'reduce'}),page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  for(const route of routes){
   await page.goto(base+'#'+route);
   await page.waitForFunction(()=>document.querySelector('#app')?.dataset.renderedRoute===(location.hash.slice(1)||'home')&&!document.querySelector('main[data-page-leaving]'));
   await page.evaluate(theme=>{document.documentElement.dataset.theme=theme},theme);
   await captureVisual(page,'offline-'+route,{variant:name,expectedRoute:route.split('/')[0]});
  }
  await page.goto(base+'design-system.html');await page.locator('.ui-gallery-specimen').first().waitFor();
  await page.evaluate(theme=>{document.documentElement.dataset.theme=theme},theme);
  await captureVisual(page,'design-system-gallery',{variant:name});
  if(errors.length)console.log('VISUAL PAGE ERRORS '+JSON.stringify({name,count:errors.length,errors:errors.slice(0,5)}));
  await context.close();
 }
}finally{await browser?.close();server.kill()}

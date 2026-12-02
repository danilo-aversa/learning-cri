import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {captureVisual} from './visual-audit.mjs';
process.env.CRI_VISUAL_AUDIT='1';
const base='http://127.0.0.1:8782/',server=spawn('python3',['-m','http.server','8782','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'});
let browser;const missed=[];
// Direct routes are sampled only on the offline build. Authenticated/stateful
// variants are captured from their actual established flows, not fake deep links.
const routes=['home','courses','course','lesson/l1','calendar','library','library/article/prevent','library/bookmarks','library/recent','practice','practice-level/training','practice-level/exam','assessment','assessment-history','assessment-mastery','assessment-analytics','assessment-bank','assessment-class','assessment-report','quiz','result','profile','settings','manual','studio','editor/l1','draft/l1','studio-preview/l1','reader-gallery','studio-gallery/content','studio-gallery/practice','studio-gallery/structure','present/l1','print-lesson/l1','import'];
try{
 for(let i=0;i<60;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
 browser=await chromium.launch();
 for(const [name,width,height,theme] of [['desktop',1440,900,'light'],['mobile',390,844,'light'],['dark',1440,900,'dark']]){
  const context=await browser.newContext({viewport:{width,height},locale:'it-IT',reducedMotion:'reduce'}),page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  for(const route of routes){
   try{
    // Fresh document avoids stale SPA route markers on in-place wiki/gallery navigation.
    await page.goto(base+'?visual-audit='+encodeURIComponent(route)+'#'+route);
    await page.waitForFunction(()=>!!document.querySelector('#app')?.dataset.renderedRoute&&!!document.querySelector('#main'),{},{timeout:8000});
    await page.evaluate(theme=>{document.documentElement.dataset.theme=theme},theme);
    await captureVisual(page,'offline-'+route,{variant:name,expectedRoute:route.split('/')[0]});
    if(['studio','reader-gallery'].includes(route)&&!await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2))throw Error('Studio hub horizontal overflow');
   }catch(e){missed.push({route,variant:name,error:String(e).slice(0,200)});console.log('VISUAL MISSED '+JSON.stringify(missed.at(-1)));}

  }
  await page.goto(base+'design-system.html');await page.locator('.ui-gallery-specimen').first().waitFor();
  await page.evaluate(theme=>{document.documentElement.dataset.theme=theme},theme);
  await captureVisual(page,'design-system-gallery',{variant:name});
  if(errors.length)console.log('VISUAL PAGE ERRORS '+JSON.stringify({name,count:errors.length,errors:errors.slice(0,5)}));
  await context.close();
 }
}finally{await browser?.close();server.kill();await mkdir('qa/visual-audit',{recursive:true});await writeFile('qa/visual-audit/missed.json',JSON.stringify(missed,null,2));if(missed.length)process.exitCode=1}

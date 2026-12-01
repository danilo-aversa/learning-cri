// Standalone visual regression: no QR, Supabase connection or external network needed.
// Run with node scripts/smoke-live-phone.mjs (Playwright installed locally).
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const html=await readFile(new URL('../live-phone.html',import.meta.url),'utf8');
const css=(await Promise.all(['tokens.css','live-phone.css','live-cloud.css','text-entry.css'].map(n=>readFile(new URL('../styles/'+n,import.meta.url),'utf8')))).join('\n');
const fixture=html.replace(/<meta http-equiv="Content-Security-Policy"[^>]+>/g,'').replace(/<link[^>]+>/g,'').replace(/<script[\s\S]*?<\/script>/g,'').replace('</head>','<style>'+css+'</style></head>');
const browser=await chromium.launch();
try{
 for(const [width,height] of [[320,568],[360,800],[390,844],[430,932],[844,390],[768,1024]]){
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  await page.setContent(fixture);
  await page.evaluate(()=>{document.querySelector('#controller').hidden=false;document.querySelector('#initial-status').hidden=true});
  const result=await page.evaluate(()=>{
   const box=id=>document.querySelector(id).getBoundingClientRect();
   const style=id=>getComputedStyle(document.querySelector(id));
   const nav=box('.live-mobile-nav'),preview=box('#laser-pad'),main=box('.live-phone');
   return {scroll:document.documentElement.scrollWidth,viewport:innerWidth,navLeft:nav.left,navRight:nav.right,navBottom:nav.bottom,height:innerHeight,mainLeft:main.left,mainRight:main.right,previewRatio:preview.width/preview.height,navPosition:style('.live-mobile-nav').position,primary:style('.live-mobile-nav .primary').backgroundColor,body:style('body').backgroundColor,inkHidden:style('#ink-actions').display,buttonBox:style('.live-mobile-nav .primary').boxSizing};
  });
  assert.ok(result.scroll<=result.viewport+1,JSON.stringify({width,result}));
  assert.ok(result.navLeft>=-1&&result.navRight<=width+1&&Math.abs(result.navBottom-height)<=1);
  assert.ok(result.mainLeft>=0&&result.mainRight<=width+1);
  assert.ok(Math.abs(result.previewRatio-16/9)<0.06);
  assert.equal(result.navPosition,'fixed');assert.equal(result.buttonBox,'border-box');
  assert.equal(result.body,'rgb(255, 255, 255)');assert.notEqual(result.primary,result.body);
  assert.equal(result.inkHidden,'none');
  await page.evaluate(()=>document.querySelector('#connection-dialog').showModal());
  const dialog=await page.locator('#connection-dialog').boundingBox();assert.ok(dialog&&dialog.x>=0&&dialog.x+dialog.width<=width+1);
  await page.close();
  console.log('PASS '+width+'x'+height);
 }
}finally{await browser.close()}

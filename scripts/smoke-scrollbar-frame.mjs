// Classic native scrollbar regression: the production portal CSS must not
// leave an artificial gutter in full-width bands or shift inner content.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
export async function testScrollbarFrame(chromium){
 const browser=await chromium.launch({headless:true,ignoreDefaultArgs:['--hide-scrollbars'],args:['--disable-features=OverlayScrollbar']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const styles=await Promise.all(['tokens','app','live-cloud'].map(n=>readFile(new URL('../styles/'+n+'.css',import.meta.url),'utf8')));
  const source=await readFile(new URL('../src/scrollbar-layout.js',import.meta.url),'utf8');
  for(const width of [1280,800,400]){
   await page.setViewportSize({width,height:800});
   await page.setContent('<!doctype html><html lang="it"><head><style>'+styles.join('\n')+'</style></head><body><div id="app" data-page="live"><header class="topbar"><div class="top-inner">Learning CRI</div></header><main class="shell" style="min-height:0"><div id="height" style="height:40px"></div></main><footer class="footer">Versione</footer><nav class="live-desktop-nav"><div class="live-desktop-nav-inner"><button class="btn">Precedente</button><strong>1 / 9</strong><button class="btn">Continua</button></div></nav></div></body></html>');
   await page.addScriptTag({content:source});
   const read=()=>page.evaluate(()=>{
    const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.width]};
    return {viewport:innerWidth,client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,reserve:parseFloat(document.documentElement.style.getPropertyValue('--page-scrollbar-size')),bands:['.topbar','.live-desktop-nav'].map(rect),toolbar:rect('.top-inner'),wideToolbar:matchMedia('(min-width:48.001rem)').matches,frames:['.shell','.footer','.live-desktop-nav-inner'].map(rect)};
   });
   const short=await read();
   assert.ok(short.reserve>0,'classic scrollbar required for this regression');
   assert.equal(short.client,width);
   await page.locator('#height').evaluate(e=>e.style.height='1600px');
   const tall=await read();
   assert.equal(tall.client,width-short.reserve);
   await page.locator('#height').evaluate(e=>e.style.height='40px');
   const shortAgain=await read();
   for(const state of [short,tall,shortAgain]){
    assert.deepEqual(state.frames,short.frames,'content frame must never shift or resize');
    // The background fills the viewport, while toolbar controls retain the classic scrollbar reserve.
    if(state.wideToolbar)assert.ok(Math.abs(state.toolbar[0])<1&&Math.abs(state.toolbar[1]-(width-short.reserve))<1,'desktop toolbar is stable without overflow');
    else assert.deepEqual(state.toolbar,short.toolbar,'narrow toolbar keeps stable inner frame');
    assert.equal(state.scroll,state.client,'no horizontal overflow');
    assert.ok(state.bands.every(([left,w])=>left===0&&w===state.client),'bands must fill available width');
   }
  }
 }finally{await browser.close()}
}

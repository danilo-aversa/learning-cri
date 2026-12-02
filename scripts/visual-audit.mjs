// Visual audit of actual rendered screens; synthetic data only. This is evidence,
// not an aesthetic score. Existing targeted regression assertions remain gates.
import {mkdir,writeFile} from 'node:fs/promises';
const dir='qa/visual-audit';
const safe=s=>s.replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,'').slice(0,100);
export async function captureVisual(page,label,{variant='',expectedRoute=null}={}){
 if(!process.env.CRI_VISUAL_AUDIT)return;
 const key=safe(label+(variant?'-'+variant:'')),viewport=page.viewportSize();
 await mkdir(dir,{recursive:true});
 // Wait for fonts/layout, not arbitrary network idleness (live pages poll).
 await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
 const data=await page.evaluate(()=>{
  const root=document.documentElement,app=document.querySelector('#app'),modal=document.querySelector('dialog[open]'),area=modal||document.querySelector('main')||document.body;
  const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&!e.closest('[hidden],[inert]');
  const describe=e=>({tag:e.tagName.toLowerCase(),classes:typeof e.className==='string'?e.className.slice(0,160):'',label:(e.getAttribute('aria-label')||e.textContent||'').trim().replace(/\s+/g,' ').slice(0,80)});
  const rect=e=>{const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};
  const style=e=>{const s=getComputedStyle(e);return {radii:[s.borderTopLeftRadius,s.borderTopRightRadius,s.borderBottomLeftRadius,s.borderBottomRightRadius],background:s.backgroundColor,gradient:s.backgroundImage,font:s.fontSize,weight:s.fontWeight,box:rect(e)}};
  const findings=[],metrics={};const add=(code,e,extra={})=>findings.push({code,...(e?describe(e):{}),...extra});
  if(root.scrollWidth>root.clientWidth+2)add('page-horizontal-overflow',null,{scrollWidth:root.scrollWidth,clientWidth:root.clientWidth,offenders:[...document.querySelectorAll('body *')].filter(e=>visible(e)&&e.getBoundingClientRect().right>root.clientWidth+2&&getComputedStyle(e).position!=='fixed').sort((a,b)=>b.getBoundingClientRect().right-a.getBoundingClientRect().right).slice(0,6).map(e=>({...describe(e),box:rect(e),position:getComputedStyle(e).position}))});
  const probe=document.createElement('span');probe.style.cssText='position:absolute;visibility:hidden;border-radius:var(--br-standard)';document.body.append(probe);const radius=getComputedStyle(probe).borderTopLeftRadius;probe.remove();
  for(const [family,selector] of Object.entries({commands:'.btn',rows:'.personal-catalogue-row,.teacher-action-row,.teacher-question-row',fields:'textarea,select,input[type=text],input[type=search]',headers:'.reader-step-header,.teacher-builder-section-head',dialogs:'dialog[open]',accordions:'.programme-module-disclosure>summary,.wb-accordion>summary'})){
   const items=[...area.querySelectorAll(selector)].filter(visible);metrics[family]={count:items.length,styles:items.slice(0,24).map(e=>({...describe(e),...style(e)}))};
  }
  for(const e of area.querySelectorAll('.teacher-question-row'))if(visible(e)&&style(e).radii.some(r=>r!==radius))add('question-row-radius',e,{expected:radius,actual:style(e).radii});
  for(const e of area.querySelectorAll('.btn:not(.back-link):not(.step-tile)'))if(visible(e)&&!e.closest('.reader-stage,.studio-slide-preview-frame,.diagram-editor,[data-didactic-surface],.live-screen-content')){
   const s=getComputedStyle(e),r=e.getBoundingClientRect();
   if(r.width>=24&&r.height>=24&&parseFloat(s.borderTopLeftRadius)===0)add('square-command-review',e,{box:rect(e)});
   if(e.scrollWidth>e.clientWidth+4&&s.overflowX==='visible')add('command-content-overflow',e,{box:rect(e)});
  }
  if(modal){
   const r=modal.getBoundingClientRect();if(r.left<-2||r.right>innerWidth+2||r.top<-2||r.bottom>innerHeight+2)add('dialog-outside-viewport',modal,{box:rect(modal)});
   const headers=[...modal.querySelectorAll('.course-question-editor-section>.teacher-builder-section-head')].filter(visible);
   if(headers.length>1){const heights=headers.map(e=>e.getBoundingClientRect().height);if(Math.max(...heights)-Math.min(...heights)>1)add('question-header-height',modal,{heights});}
   const body=modal.querySelector('.course-question-dialog-body');if(body&&body.scrollWidth>body.clientWidth+2)add('question-modal-horizontal-overflow',body);
   if(body&&body.scrollHeight>body.clientHeight+2)add('question-modal-scroll-review',body,{scrollHeight:body.scrollHeight,clientHeight:body.clientHeight});
  }
  for(const e of area.querySelectorAll('h1,h2,h3'))if(visible(e)&&getComputedStyle(e).textOverflow==='ellipsis'&&e.scrollWidth>e.clientWidth+2)add('truncated-heading-review',e,{box:rect(e)});
  const headings=[...area.querySelectorAll('h1,h2,h3')].filter(visible).slice(0,18).map(e=>({...describe(e),...style(e)}));
  return {route:location.hash.split('?')[0].replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,':id'),entry:location.pathname.split('/').pop()||'index.html',renderedPage:app?.dataset.page||null,renderedRoute:app?.dataset.renderedRoute?.split('?')[0]?.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,':id')||null,theme:root.dataset.theme||'default',language:root.lang,modal:modal?.getAttribute('aria-label')||null,headings,metrics,findings,scrollHeight:root.scrollHeight,viewport:{width:innerWidth,height:innerHeight}};
 });
 if(expectedRoute&&data.renderedPage!==expectedRoute)data.findings.push({code:'route-fallback-review',expected:expectedRoute,actual:data.renderedPage});
 const file=key+'-'+(viewport?.width||data.viewport.width)+'x'+(viewport?.height||data.viewport.height)+'.png';
 await page.screenshot({path:dir+'/'+file,animations:'disabled',caret:'hide',fullPage:false});
 const fullScreenshot=!data.modal&&data.scrollHeight>data.viewport.height+40&&data.scrollHeight<=5000?file.replace(/\.png$/, '-full.png'):null;
 if(fullScreenshot)await page.screenshot({path:dir+'/'+fullScreenshot,animations:'disabled',caret:'hide',fullPage:true});
 await writeFile(dir+'/'+file.replace(/\.png$/,'.json'),JSON.stringify({label,variant,screenshot:file,fullScreenshot,...data},null,2)+'\n');
 console.log('VISUAL '+JSON.stringify({label,variant,viewport:data.viewport,route:data.route,page:data.renderedPage,heading:data.headings[0]?.label||null,findings:data.findings.map(f=>f.code),overflow:data.findings.find(f=>f.code==='page-horizontal-overflow')||null,screenshot:file}));
}

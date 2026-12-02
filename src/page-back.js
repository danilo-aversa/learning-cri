// Isolate this deferred classic script from all other page helpers.
(()=>{
'use strict';
// Progressive enhancement of page-level back links only; retain native links and handlers.
const selectors=[
 '.page-heading-actions>.back-link',
 '.personal-course-detail-heading>.back-link',
 '.personal-course-learner-heading>.back-link',
 '.teacher-builder-heading>.back-link',
 '.account-title>.back-link',
 '.studio-toolbar-title>.back-link',
 '.wiki-article .reader-step-heading>.back-link'
].join(',');
function measure(slot){
 const btn=slot.firstElementChild,label=btn?.querySelector('.page-back-label');
 if(!label||!slot.getClientRects().length)return;
 const rect=slot.getBoundingClientRect(),rtl=getComputedStyle(slot).direction==='rtl';
 const end=slot.classList.contains('page-command-end'),expandRight=end!==rtl;
 let edge=expandRight?document.documentElement.clientWidth:0;
 // Do not expand across a clipping or scrolling ancestor.
 for(let p=slot.parentElement;p&&p!==document.body;p=p.parentElement){
   if(/hidden|clip|auto|scroll/.test(getComputedStyle(p).overflowX)){
     const bounds=p.getBoundingClientRect();edge=expandRight?Math.min(edge,bounds.right):Math.max(edge,bounds.left);
   }
 }
 const rem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;
 const tail=getComputedStyle(btn).getPropertyValue('--compact-command-tail').trim();
 // Resolve the common tail token via a measured length (tokens use rem).
 const padding=(parseFloat(tail)||.75)*(tail.endsWith('px')?1:rem);
 const required=Math.ceil(rect.width+label.scrollWidth+padding);
 const available=expandRight?edge-rect.left-6:rect.right-edge-6;
 slot.style.setProperty('--page-back-expanded',required+'px');
 // Clamp immediately on viewport resize, including while inline-size is animating.
 slot.style.setProperty('--page-back-available',Math.max(rect.width,available)+'px');
 slot.dataset.backCanExpand=String(available>=required);
 btn.title=label.textContent.trim();
}
function enhance(){
 for(const btn of document.querySelectorAll(selectors)){
   const existing=Array.from(btn.children).find(el=>!el.matches('.icon,svg,i[data-lucide]'));
   const raw=Array.from(btn.childNodes).filter(n=>n.nodeType===Node.TEXT_NODE);
   const name=btn.textContent.trim()||btn.getAttribute('aria-label')||btn.title;
   if(!name)continue;
   const label=existing||document.createElement('span');
   if(!existing){label.textContent=name;for(const node of raw)node.remove();btn.append(label)}
   label.classList.add('page-back-label');
   const slot=document.createElement('span');slot.className='page-back-slot screen-only'+(btn.classList.contains('page-classroom-command')?' page-command-end':'');
   btn.before(slot);slot.append(btn);
   measure(slot);
 }
}
function measureCommand(slot){
 const btn=slot.firstElementChild,label=btn?.querySelector('.command-expand-label'),glyph=btn?.querySelector('.icon,svg,i[data-lucide]');
 if(!label||!glyph||!slot.getClientRects().length)return;
 const rect=slot.getBoundingClientRect(),style=getComputedStyle(btn),rtl=style.direction==='rtl';
 let available=rtl?document.documentElement.clientWidth-rect.left:rect.right;
 for(let p=slot.parentElement;p&&p!==document.body;p=p.parentElement){
   if(/hidden|clip|auto|scroll/.test(getComputedStyle(p).overflowX)){
     const bounds=p.getBoundingClientRect();available=Math.min(available,rtl?bounds.right-rect.left:rect.right-bounds.left);
   }
 }
 // The real label and glyph determine the natural width. Resolve the common
 // spacing tokens without changing styles or inserting a second button.
 const range=document.createRange();range.selectNodeContents(label);
 const naturalWidth=Math.max(label.scrollWidth,range.getBoundingClientRect().width),iconWidth=glyph.getBoundingClientRect().width;
 // A mode-changing command must not shrink out from under the pointer when
 // its new label is shorter. Reuse the expanded width until pointer exit.
 const retained=btn.dataset.expandStable==='true'&&slot.matches(':hover')?parseFloat(slot.style.getPropertyValue('--expand-label-width'))||0:0;
 const width=Math.max(naturalWidth,retained);
 const set=(key,value)=>{if(slot.style.getPropertyValue(key)!==value)slot.style.setProperty(key,value)};
 set('--expand-label-width',Math.ceil(width)+'px');set('--expand-icon-width',iconWidth+'px');
 // Resolve the expanded CSS width using a temporary measurement property on
 // the slot itself, not a visual variant or a duplicate DOM control.
 const rem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;
 const length=key=>{const v=style.getPropertyValue(key).trim();return (parseFloat(v)||0)*(v.endsWith('rem')?rem:1)};
 const required=Math.ceil(width)+iconWidth+2*length('--command-padding-inline')+length('--command-gap')+parseFloat(style.borderInlineStartWidth)+parseFloat(style.borderInlineEndWidth);
 const can=String(available>=required+2);if(slot.dataset.canExpand!==can)slot.dataset.canExpand=can;
}
function enhanceCommands(){
 for(const btn of document.querySelectorAll('.btn[data-expand-command=true]:not(.command-expand-slot>*)')){
   const name=btn.textContent.trim();if(!name)continue;
   const label=document.createElement('span');label.className='command-expand-label';
   for(const node of [...btn.childNodes])if(node.nodeType===Node.TEXT_NODE){label.append(node)}
   if(!label.textContent.trim())continue;
   btn.append(label);
   const slot=document.createElement('span');slot.className='command-expand-slot screen-only';
   btn.before(slot);slot.append(btn);measureCommand(slot);
 }
}
function refresh(){enhance();enhanceCommands();document.querySelectorAll('.page-back-slot').forEach(measure);document.querySelectorAll('.command-expand-slot').forEach(measureCommand)}
let queued=false;
function schedule(){if(!queued){queued=true;queueMicrotask(()=>{queued=false;refresh()})}}
new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','dir','lang']});
window.addEventListener('resize',schedule);
document.addEventListener('pointerover',e=>{const slot=e.target.closest?.('.page-back-slot');if(slot&&!slot.contains(e.relatedTarget))measure(slot)},true);
document.addEventListener('focusin',e=>{const slot=e.target.closest?.('.page-back-slot');if(slot)measure(slot)});
document.addEventListener('pointerover',e=>{const slot=e.target.closest?.('.command-expand-slot');if(slot&&!slot.contains(e.relatedTarget))measureCommand(slot)},true);
document.addEventListener('focusin',e=>{const slot=e.target.closest?.('.command-expand-slot');if(slot)measureCommand(slot)});
document.addEventListener('pointerout',e=>{const slot=e.target.closest?.('.command-expand-slot');if(slot&&slot.firstElementChild?.dataset.expandStable==='true'&&!slot.contains(e.relatedTarget))schedule()},true);
document.fonts?.ready.then(schedule);
refresh();
})();

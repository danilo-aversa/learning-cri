// Isolate this deferred classic script from all other page helpers.
(()=>{
'use strict';
// Progressive enhancement of page-level back links only; retain native links and handlers.
const selectors=[
 '.page-heading-actions>.back-link',
 '.personal-course-detail-heading>.back-link',
 '.personal-course-learner-heading>.back-link',
 '.teacher-builder-heading>.back-link',
 '[data-expand-command=true]:not(.page-back-slot>*)',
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
function refresh(){enhance();document.querySelectorAll('.page-back-slot').forEach(measure)}
let queued=false;
function schedule(){if(!queued){queued=true;queueMicrotask(()=>{queued=false;refresh()})}}
new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','dir','lang']});
window.addEventListener('resize',schedule);
document.addEventListener('pointerover',e=>{const slot=e.target.closest?.('.page-back-slot');if(slot&&!slot.contains(e.relatedTarget))measure(slot)},true);
document.addEventListener('focusin',e=>{const slot=e.target.closest?.('.page-back-slot');if(slot)measure(slot)});
document.fonts?.ready.then(schedule);
refresh();
})();

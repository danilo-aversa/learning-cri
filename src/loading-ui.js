// Isolate this deferred classic script from all other page helpers.
(()=>{
'use strict';
// data-load-scope is set only while a request is actually pending.
// Include prior marks so removing the explicit attribute also clears the spinner.
const statusSelector='[data-load-scope],[data-loading-state]';
const didactic='.live-slide,.live-slide-measure,.live-preview,.live-screen-body,[data-didactic-surface]';
const active=new Map();
let pagePending=false;
const entered=new WeakSet();
// Page chrome is already available; never animate it or any ancestor that contains it.
const stableChrome='.topbar,.page-heading,.home-title,.personal-course-detail-heading,.personal-course-learner-heading,.teacher-builder-heading,.studio-toolbar-title,.wiki-article .reader-step-heading,.teacher-parent-navigation,.teacher-area-stepper,.step-strip,.page-back-slot,.back-link,h1';
const noFade=stableChrome+',[data-loading-state],'+didactic;
const fixedSurfaces='.reader-step,.reader-step-header,.home-carousel-stage';
const visible=el=>!el.closest('[hidden],[inert],'+didactic)&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden';
const running=new WeakMap(),exiting=new Set();
const main=()=>document.querySelector('#main,#account-main');
function fade(el,duration=420,leaving=false){
 if(!el?.isConnected||!visible(el)||typeof el.animate!=='function'||document.documentElement.dataset.motion==='reduce'||matchMedia('(prefers-reduced-motion: reduce)').matches)return false;
 if(el.matches(noFade))return false;
 // Never fade the carousel backing, reader surface or an ancestor containing protected chrome.
 if(el.matches(fixedSurfaces)||el.querySelector(noFade+','+fixedSurfaces)){
  let animated=false;for(const child of el.children)if(fade(child,duration,leaving))animated=true;return animated;
 }
 if(running.has(el)&&!leaving)return false;
 const start=leaving?Number(getComputedStyle(el).opacity):0;
 if(leaving)running.get(el)?.cancel();
 const animation=el.animate([{opacity:start},{opacity:leaving?0:1}],{duration,easing:leaving?'ease-in':'ease-out',fill:leaving?'forwards':'both'});
 running.set(el,animation);
 if(leaving)exiting.add(animation);
 const release=()=>{if(running.get(el)===animation)running.delete(el);if(!leaving)animation.cancel()};
 animation.finished.then(release,()=>{if(running.get(el)===animation)running.delete(el);exiting.delete(animation)});
 return true;
}
function cancelExit(){for(const animation of exiting)animation.cancel();exiting.clear()}
document.addEventListener('cri:page-leave',event=>{
 cancelExit();const request=event.detail;
 if(!request?.root?.isConnected)return;
 for(const child of request.root.children)if(fade(child,request.duration,true))request.animated=true;
});
document.addEventListener('cri:page-exit-cancel',cancelExit);
function refresh(){
 const root=main();
 const pending=new Map();
 for(const el of document.querySelectorAll(statusSelector)){
  if(!root?.contains(el)||el.getAttribute('role')==='alert'||el.dataset.error==='true'||!['page','inline'].includes(el.dataset.loadScope)){
   if(el.hasAttribute('data-loading-state'))el.removeAttribute('data-loading-state');
   continue;
  }
  const scope=el.dataset.loadScope;
  if(el.dataset.loadingState!==scope)el.dataset.loadingState=scope;
  if(!visible(el)){el.removeAttribute('data-loading-state');continue}
  const previous=active.get(el);
  pending.set(el,previous?.scope===scope?previous:{scope,parent:el.parentElement,children:new Set(el.parentElement.children)});
 }
 const nextPage=[...pending.values()].some(x=>x.scope==='page');
 document.body.toggleAttribute('data-page-loading',nextPage);
 if(nextPage)document.body.dataset.pageLoading='true';
 const entering=!!root&&root.classList.contains('page-enter')&&!entered.has(root);
 if(entering)entered.add(root);
 // Explicit entry runs in the same task as the DOM swap, before the next paint.
 // Page requests keep chrome/spinners visible; resolved content gets its own entrance.
 if((entering||!nextPage&&pagePending)&&root)for(const child of root.children)fade(child);
 if(!nextPage&&!pagePending&&!entering){
  const doneParents=new Set();
  for(const [el,info] of active){
   if(info.scope!=='inline'||pending.has(el)||!info.parent.isConnected||doneParents.has(info.parent))continue;
   if([...pending.values()].some(x=>x.parent===info.parent))continue;
   doneParents.add(info.parent);
   const inserted=[...info.parent.children].filter(child=>!info.children.has(child));
   if(inserted.length)inserted.forEach(child=>fade(child,180));
   else if(el.isConnected&&el.textContent.trim())fade(el,180);
  }
 }
 active.clear();for(const [el,info] of pending)active.set(el,info);
 pagePending=nextPage;
}
let queued=false;
function schedule(){if(!queued){queued=true;queueMicrotask(()=>{queued=false;refresh()})}}
document.addEventListener('cri:page-enter',()=>{cancelExit();refresh()});
new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','data-load-scope','data-error','role']});
refresh();
})();

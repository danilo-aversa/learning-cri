// Isolate this deferred classic script from all other page helpers.
(()=>{
'use strict';
// Loading presentation only: existing fetch lifecycles, retry and error handling stay intact.
// Match complete localized status messages, not arbitrary content or save confirmations.
const loadingText=/^(?:Caricamento(?: (?:classificazione|bozze|versioni|revisioni|risultati|domande|corsi))?|Loading(?: (?:classification|drafts|versions|reviews|results|questions|courses))?|Verifica (?:accesso|account)|Checking access|Verifying account)(?:…|\.\.\.)$/iu;
const statusSelector='[role="status"],[data-load-scope]';
const didactic='.live-slide,.live-slide-measure,.live-preview,.live-screen-body,[data-didactic-surface]';
const active=new Map();
let pagePending=false;
const entered=new WeakSet();
// Page chrome is already available; never animate it or any ancestor that contains it.
const stableChrome='.page-heading,.personal-course-detail-heading,.personal-course-learner-heading,.teacher-builder-heading,.studio-toolbar-title,.wiki-article .reader-step-heading,.teacher-parent-navigation,.teacher-area-stepper,.page-back-slot,.back-link,h1';
const noFade=stableChrome+',[data-loading-state]';
const visible=el=>!el.closest('[hidden],'+didactic)&&el.getClientRects().length>0;
const main=()=>document.querySelector('#main,#account-main');
function fade(el){
 if(!el?.isConnected||!visible(el)||typeof el.animate!=='function'||document.documentElement.dataset.motion==='reduce'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 if(el.matches(noFade))return;
 if(el.querySelector(noFade)){for(const child of el.children)fade(child);return}
 el.animate([{opacity:0.15},{opacity:1}],{duration:180,easing:'ease-out'});
}
function refresh(){
 const root=main();
 const pending=new Map();
 for(const el of document.querySelectorAll(statusSelector)){
  if(!root?.contains(el)||el.getAttribute('role')==='alert'||el.dataset.error==='true'||!loadingText.test(el.textContent.trim())){
   if(el.hasAttribute('data-loading-state'))el.removeAttribute('data-loading-state');
   continue;
  }
  const scope=el.dataset.loadScope==='page'?'page':'inline';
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
 if(!nextPage&&(pagePending||entering)&&root)for(const child of root.children)fade(child);
 if(!nextPage&&!pagePending){
  const doneParents=new Set();
  for(const [el,info] of active){
   if(info.scope!=='inline'||pending.has(el)||!info.parent.isConnected||doneParents.has(info.parent))continue;
   if([...pending.values()].some(x=>x.parent===info.parent))continue;
   doneParents.add(info.parent);
   const inserted=[...info.parent.children].filter(child=>!info.children.has(child));
   if(inserted.length)inserted.forEach(fade);
   else if(el.isConnected&&el.textContent.trim())fade(el);
  }
 }
 active.clear();for(const [el,info] of pending)active.set(el,info);
 pagePending=nextPage;
}
let queued=false;
function schedule(){if(!queued){queued=true;queueMicrotask(()=>{queued=false;refresh()})}}
new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','data-load-scope','data-error']});
refresh();
})();

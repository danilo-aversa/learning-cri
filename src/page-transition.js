// Explicit route animation; independent of request/loading observers.
export const PAGE_EXIT_MS=200;
export const PAGE_ENTER_MS=440;
const protectedChrome='.topbar,.page-heading,.home-title,.personal-course-detail-heading,.personal-course-learner-heading,.teacher-builder-heading,.studio-toolbar-title,.wiki-article .reader-step-heading,.teacher-parent-navigation,.teacher-area-stepper,.step-strip,.page-back-slot,.back-link,h1';
const excluded=protectedChrome+', [hidden], [inert], [data-load-scope], [data-loading-state], .live-slide,.live-slide-measure,.live-preview,.live-screen-body,[data-didactic-surface]';
const surfaces='.reader-step,.reader-step-header,.home-carousel-stage';
export function pageTransitionTargets(main){
 const targets=[];
 function visit(el){
  if(el.matches(excluded)||el.getClientRects().length===0||getComputedStyle(el).visibility==='hidden')return;
  if(el.matches(surfaces)||el.querySelector(excluded+','+surfaces)){for(const child of el.children)visit(child);return}
  targets.push(el);
 }
 for(const child of main.children)visit(child);
 return targets;
}
export function clearPageTransition(main){
 if(!main)return;
 delete main.dataset.routePhase;main.classList.remove('page-enter');
 main.style.removeProperty('--route-delay');
 for(const el of main.querySelectorAll('[data-route-fade]')){delete el.dataset.routeFade;el.style.removeProperty('--route-start-opacity')}
}
export function markPageTransition(main,phase,elapsed=0){
 const targets=pageTransitionTargets(main),starts=phase==='exit'?targets.map(el=>getComputedStyle(el).opacity):[];
 clearPageTransition(main);
 if(!targets.length)return false;
 main.style.setProperty('--route-delay',phase==='enter'?'-'+Math.max(0,elapsed)+'ms':'0ms');
 targets.forEach((el,i)=>{el.dataset.routeFade='true';if(phase==='exit')el.style.setProperty('--route-start-opacity',starts[i])});
 main.dataset.routePhase=phase;
 if(phase==='enter')main.classList.add('page-enter');
 return true;
}

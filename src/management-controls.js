// Isolate this deferred classic script from all other page helpers.
(()=>{
'use strict';
// Shared management field geometry and light dismissal for the CRI catalogue.
// A single delegated handler survives SPA redraws without per-picker listeners.
const candidates='textarea,[contenteditable=true],[contenteditable=plaintext-only],.cri-type-picker>summary';
const scope="body[data-management-ui=true],#app [data-management-ui=true]"; // generated scope
const excluded=".reader-stage,.inline-quiz,.live-preview,.live-hold-preview,.live-mobile-preview,.studio-slide-preview-frame,[data-didactic-surface],.lesson-view:not(.wiki-index,.wiki-article,.wiki-editor) .lesson-document,.lesson-print-preview .lesson-document,.reader-visual:not(.studio-visual-editor),.gallery-specimen-preview,.live-slide,.live-slide-measure,.live-preview-body,.live-screen-body,.studio-step-title-input,.diagram-inline-text,.diagram-edge-input"; // generated exclusions
const eligible=el=>el.closest(scope)&&!el.closest(excluded);
function measure(el){
  if(!el.isConnected||!eligible(el)||!el.getClientRects().length)return;
  const target=el.matches('summary')?el.querySelector('.cri-type-current'):el;
  if(!target)return;
  const style=getComputedStyle(target);
  const font=parseFloat(style.fontSize)||16;
  const line=parseFloat(style.lineHeight)||font*1.2;
  const padding=(parseFloat(style.paddingTop)||0)+(parseFloat(style.paddingBottom)||0);
  let height=target.scrollHeight-padding;
  // Textareas intentionally configured as multi-row editors keep their existing shape.
  const single=(!el.matches('textarea')||el.rows===1)&&height<=line+1;
  const value=String(single);
  if(el.dataset.controlSingleLine!==value)el.dataset.controlSingleLine=value;
}
let frame=0;const observed=new Set();
const resize=new ResizeObserver(entries=>{for(const entry of entries){const el=entry.target.closest('summary')||entry.target;measure(el)}});
function refresh(){
  frame=0;
  for(const el of observed){if(!el.isConnected||!eligible(el)){resize.unobserve(el);observed.delete(el)}}
  for(const el of document.querySelectorAll(candidates)){
    if(!eligible(el))continue;
    if(!observed.has(el)){observed.add(el);resize.observe(el)}
    measure(el);
  }
}
function schedule(){if(!frame)frame=requestAnimationFrame(refresh)}
function dismiss(event){
  for(const picker of document.querySelectorAll('.cri-type-picker[open]')){
    if(!picker.contains(event.target))picker.open=false;
  }
}
// Text inputs match :focus-visible even after a mouse click in Chromium.
 // Keep the keyboard ring distinct from the ordinary background-only edit state.
document.addEventListener('pointerdown',()=>{delete document.documentElement.dataset.keyboardNavigation},true);
document.addEventListener('keydown',event=>{if(event.key==='Tab')document.documentElement.dataset.keyboardNavigation='true'},true);
document.addEventListener('pointerdown',dismiss,true);
document.addEventListener('click',dismiss,true);
document.addEventListener('input',event=>{const el=event.target.closest?.(candidates);if(el)measure(el)});
new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-management-ui','hidden','contenteditable','rows','lang']});
document.fonts?.ready.then(schedule);
window.addEventListener('resize',schedule);
schedule();
})();

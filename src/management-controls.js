// Isolate this deferred classic script from all other page helpers.
(()=>{
'use strict';
// Shared management field geometry and light dismissal for the CRI catalogue.
// A single delegated handler survives SPA redraws without per-picker listeners.
const candidates='textarea,[contenteditable=true],[contenteditable=plaintext-only],.cri-type-picker>summary';
const scope="body[data-management-ui=true],#app [data-management-ui=true]"; // generated scope
const excluded=".reader-stage,.inline-quiz,.live-preview,.live-hold-preview,.live-mobile-preview,.studio-slide-preview-frame,[data-didactic-surface],.lesson-view:not(.wiki-index,.wiki-article,.wiki-editor) .lesson-document,.lesson-print-preview .lesson-document,.reader-visual:not(.studio-visual-editor),.gallery-specimen-preview,.live-slide,.live-slide-measure,.live-preview-body,.live-screen-body,.studio-step-title-input,.diagram-inline-text,.diagram-edge-input"; // generated exclusions
const eligible=el=>el.closest(scope)&&!el.closest(excluded);
// Placeholders are presentation only: never assign value or replace accessible labels.
// Preserve authored examples; derive missing hints from already localized labels.
const textFields='input:not([type]),input:is([type=text],[type=search],[type=email],[type=password],[type=url],[type=tel],[type=number]),textarea';
const generatedHints=new WeakMap();
function fieldLabel(el){
 const ids=(el.getAttribute('aria-labelledby')||'').trim().split(/\s+/).filter(Boolean);
 const linked=ids.map(id=>document.getElementById(id)?.textContent||'').join(' ').trim();
 if(linked)return linked;
 const aria=el.getAttribute('aria-label')?.trim();if(aria)return aria;
 const labels=[...(el.labels||[])];
 for(const label of labels){
  const copy=label.cloneNode(true);copy.querySelectorAll('input,textarea,select,button,svg,[aria-hidden=true]').forEach(node=>node.remove());
  const text=copy.textContent.trim().replace(/\s+/g,' ');if(text)return text;
 }
 return '';
}
function placeholder(el){
 if(!eligible(el)||el.readOnly||el.closest('[data-didactic-surface]'))return;
 const old=el.getAttribute('placeholder'),generated=generatedHints.get(el);
 if(old?.trim()&&old!==generated)return;
 const english=document.documentElement.lang.toLowerCase().startsWith('en');
 const fallback=el.type==='search'?(english?'Search…':'Cerca…'):el.type==='email'?(english?'Email address':'Indirizzo email'):el.type==='password'?(english?'Enter password':'Inserisci password'):el.type==='url'?'https://…':el.type==='number'?(english?'Enter a number':'Inserisci un numero'):(english?'Enter text…':'Inserisci testo…');
 const hint=fieldLabel(el)||fallback;
 if(old!==hint)el.setAttribute('placeholder',hint);
 generatedHints.set(el,hint);
}
function refreshPlaceholders(){for(const el of document.querySelectorAll(textFields))placeholder(el)}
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
  refreshPlaceholders();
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
new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-management-ui','hidden','contenteditable','rows','lang','aria-label','aria-labelledby','readonly']});
document.fonts?.ready.then(schedule);
window.addEventListener('resize',schedule);
schedule();
})();

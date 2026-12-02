import {createIcons} from "./icons.js";
// Inline practice is independent of graded assessments. Attempt state stays in the renderer.
export function practiceOrder(values,rng=Math.random){
 const items=[...values];for(let i=items.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[items[i],items[j]]=[items[j],items[i]]}
 if(items.length>1&&items.every((v,i)=>v===values[i]))items.push(items.shift());return items;
}
// Stable seeded permutation for the public projection, independent of render timing.
function projectionRandom(block){let state=2166136261;for(const c of JSON.stringify(block)){state=Math.imul(state^c.charCodeAt(0),16777619)>>>0}return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}}
// Shared presentation for ungraded lesson attempts; use the assessment's visual vocabulary
// without hiding the inputs or recording an assessment result.
export function practiceFeedback({h,icon,tr}){
 const el=h("div",{class:"visual-status practice-feedback feedback",role:"status","aria-live":"polite",hidden:true});
 let marked=[];
 function clear(){el.hidden=true;el.replaceChildren();el.removeAttribute("data-outcome");for(const row of marked){delete row.dataset.practiceResult;row.querySelector(".practice-item-result")?.remove();row.querySelector("select")?.removeAttribute("aria-invalid")}marked=[]}
 function show(correct,total,explanation,items=[]){
  clear();for(const [row,ok] of items){if(!row)continue;marked.push(row);row.dataset.practiceResult=ok?"correct":"retry";const field=row.querySelector("select");if(field)field.setAttribute("aria-invalid",String(!ok));row.append(h("span",{class:"practice-item-result"},ok?tr("Corretto","Correct"):tr("Da rivedere","Review this answer")))}
  const ok=correct===total,kind=ok?"success":"failure";el.hidden=false;el.dataset.outcome=ok?"success":"retry";
  el.replaceChildren(h("div",{class:"answer-outcome "+kind+" is-new"},h("div",{class:"outcome-display"},h("div",{class:"outcome-symbol"},icon(ok?"check":"x")),h("span",{class:"outcome-label"},ok?tr("Corretto","Correct"):tr("Non corretto","Incorrect")))),h("div",{class:"practice-feedback-copy"},h("strong",{},correct+" / "+total),h("p",{class:"feedback-explanation"},ok?explanation:tr("Rivedi le risposte indicate e riprova.","Review the marked answers and try again."))));createIcons(el);
 }
 return {el,clear,show};
}
export function renderPractice(b,{h,loc,icon,language,sourceDisclosure,printing=false,projection=false,revealed=false}){
 const tr=(it,en)=>language==="en"?en:it;
 const section=(...children)=>h("section",{class:"reader-visual practice-component"+(!printing&&!projection&&!["reference","checklist","flashcards"].includes(b.type)?" inline-quiz":""),"data-visual":b.type},h("h3",{class:"visual-title"},loc(b.title)),children);
 const button=(label,fn,ico=null,attrs={})=>h("button",{type:"button",class:"btn visual-button",onClick:fn,...attrs},ico?icon(ico):null,label);
 const feedback=()=>practiceFeedback({h,icon,tr});
 const staticMode=printing||projection,showSolutions=printing&&!projection||projection&&revealed;
 if(b.type==="reference")return section(h("blockquote",{class:"practice-reference"},h("p",{},loc(b.text))),sourceDisclosure?.(b.source));
 if(b.type==="checklist"){
  if(staticMode)return section(h("ul",{class:"content-list"},b.items.map(x=>h("li",{},loc(x.text)))));
  const count=h("span",{class:"small muted","aria-live":"polite"}),track=h("span",{class:"practice-progress-fill"}),fields=[];
  const update=()=>{const n=fields.filter(x=>x.checked).length;count.textContent=n+"/"+fields.length;track.style.inlineSize=(100*n/fields.length)+"%"};
  const rows=b.items.map(x=>{const input=h("input",{type:"checkbox",onChange:update});fields.push(input);return h("label",{class:"practice-check-row"},input,h("span",{},loc(x.text)))});
  update();return section(h("div",{class:"practice-progress"},count,h("span",{class:"practice-progress-track","aria-hidden":"true"},track)),h("div",{class:"practice-checklist"},rows));
 }
 if(b.type==="flashcards"){
  if(staticMode)return section(h("dl",{class:"visual-solutions"},b.items.flatMap(x=>[h("dt",{},loc(x.front)),showSolutions?h("dd",{},loc(x.back)):null])));
  let index=0,flipped=false,rotor,front,back;
  const counter=h("span",{class:"small muted","aria-live":"polite"}),face=h("button",{type:"button",class:"practice-flashcard","aria-pressed":"false",onClick:()=>{flipped=!flipped;updateFace()}});
  const prev=button(tr("Precedente","Previous"),()=>{index--;draw()},"chevron-left"),next=button(tr("Successiva","Next"),()=>{index++;draw()},"chevron-right");
  function side(reverse){return h("span",{class:"practice-flashcard-face "+(reverse?"is-back":"is-front")},h("span",{class:"small muted"},reverse?tr("Risposta","Answer"):tr("Domanda","Question")),h("strong",{},loc(reverse?b.items[index].back:b.items[index].front)),h("span",{class:"small muted"},reverse?tr("Mostra domanda","Show question"):tr("Mostra risposta","Show answer")))}
  function updateFace(){
   rotor.dataset.flipped=String(flipped);face.setAttribute("aria-pressed",String(flipped));
   front.setAttribute("aria-hidden",String(flipped));back.setAttribute("aria-hidden",String(!flipped));
   face.setAttribute("aria-label",loc(flipped?b.items[index].back:b.items[index].front)+" — "+(flipped?tr("Mostra domanda","Show question"):tr("Mostra risposta","Show answer")));
  }
  function draw(){
   flipped=false;front=side(false);back=side(true);
   rotor=h("span",{class:"practice-flashcard-rotor","data-flipped":"false"},front,back);
   face.replaceChildren(rotor);updateFace();
   counter.textContent=(index+1)+"/"+b.items.length;prev.disabled=index===0;next.disabled=index===b.items.length-1;
  }
  draw();return section(face,h("div",{class:"practice-card-nav"},prev,counter,next));
 }
 if(b.type==="classification"){
  const all=b.groups.flatMap(g=>g.items.map(x=>({...x,group:g.id}))),mixed=practiceOrder(all,projection?projectionRandom(b):Math.random);
  if(staticMode)return section(showSolutions?h("dl",{class:"visual-solutions"},b.groups.flatMap(g=>[h("dt",{},loc(g.title)),h("dd",{},g.items.map(x=>loc(x.text)).join(" · "))])):h("div",{},h("p",{},b.groups.map(g=>loc(g.title)).join(" / ")),h("ul",{class:"content-list"},mixed.map(x=>h("li",{},loc(x.text))))));
  const fields=[],message=feedback();
  const rows=mixed.map(x=>{const sel=h("select",{"aria-label":loc(x.text),onChange:()=>{message.clear();check.disabled=fields.some(f=>!f.el.value)}},h("option",{value:""},tr("Scegli categoria","Choose category")),b.groups.map(g=>h("option",{value:g.id},loc(g.title))));fields.push({el:sel,group:x.group});return h("label",{class:"choice visual-match-row practice-answer-row"},h("span",{},loc(x.text)),sel)});
  const check=button(tr("Conferma","Submit"),()=>{const results=fields.map(f=>[f.el.closest(".practice-answer-row"),f.el.value===f.group]);message.show(results.filter(([,ok])=>ok).length,fields.length,loc(b.feedback),results)},"check",{class:"btn primary visual-check",disabled:true});
  return section(h("div",{class:"visual-match-list answer-list"},rows),h("div",{class:"visual-actions quiz-action-row"},check,button(tr("Azzera","Reset"),()=>{fields.forEach(f=>f.el.value="");message.clear();check.disabled=true},null,{class:"btn visual-quiet-button"})),message.el);
 }
 if(b.type==="completion"){
  if(staticMode)return section(h("ol",{class:"content-list"},b.items.map(x=>h("li",{},loc(x.before)+" "+(showSolutions?loc(x.options[x.correct]):"________")+" "+loc(x.after)))));
  const fields=[],message=feedback();
  const rows=b.items.map((x,index)=>{
   const key=i=>loc(x.options[i]).trim().replace(/\s+/gu," ");
   const unique=[...new Map(x.options.map((_,i)=>[key(i),i])).values()];
   const order=practiceOrder(unique);
   const sel=h("select",{"aria-label":tr("Parola mancante","Missing word")+(b.items.length>1?" "+(index+1):""),onChange:()=>{message.clear();check.disabled=fields.some(f=>f.el.value==="")}},h("option",{value:""},"…"),order.map(i=>h("option",{value:String(i)},loc(x.options[i]))));
   fields.push({el:sel,correct:x.correct,key});
   return h("div",{class:"practice-gap practice-completion-row"},h("span",{},loc(x.before)),sel,h("span",{},loc(x.after)))
  });
  const check=button(tr("Conferma","Submit"),()=>{const results=fields.map(f=>[f.el.closest(".practice-completion-row"),f.el.value!==""&&f.key(Number(f.el.value))===f.key(f.correct)]);message.show(results.filter(([,ok])=>ok).length,fields.length,loc(b.feedback),results)},"check",{class:"btn primary visual-check",disabled:true});
  return section(h("div",{class:"answer-list practice-answer-list"},rows),h("div",{class:"visual-actions quiz-action-row"},check,button(tr("Azzera","Reset"),()=>{fields.forEach(f=>f.el.value="");message.clear();check.disabled=true},null,{class:"btn visual-quiet-button"})),message.el);
 }
 return null;
}

// Inline practice is independent of graded assessments. Attempt state stays in the renderer.
export function practiceOrder(values,rng=Math.random){
 const items=[...values];for(let i=items.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[items[i],items[j]]=[items[j],items[i]]}
 if(items.length>1&&items.every((v,i)=>v===values[i]))items.push(items.shift());return items;
}
export function renderPractice(b,{h,loc,icon,language,sourceDisclosure,printing=false,projection=false,revealed=false}){
 const tr=(it,en)=>language==="en"?en:it;
 const section=(...children)=>h("section",{class:"reader-visual practice-component","data-visual":b.type},h("h3",{class:"visual-title"},loc(b.title)),children);
 const button=(label,fn,ico=null,attrs={})=>h("button",{type:"button",class:"btn visual-button",onClick:fn,...attrs},ico?icon(ico):null,label);
 const feedback=()=>h("p",{class:"visual-status",role:"status","aria-live":"polite"});
 const outcome=(el,correct,total)=>{el.dataset.outcome=correct===total?"success":"retry";el.textContent=correct+"/"+total+" — "+(correct===total?loc(b.feedback):tr("Riprova.","Try again."))};
 const clear=el=>{el.textContent="";el.removeAttribute("data-outcome")};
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
  let index=0,flipped=false;const counter=h("span",{class:"small muted"}),face=h("button",{type:"button",class:"practice-flashcard",onClick:()=>{flipped=!flipped;draw()}});
  const prev=button(tr("Precedente","Previous"),()=>{index--;flipped=false;draw()},"chevron-left"),next=button(tr("Successiva","Next"),()=>{index++;flipped=false;draw()},"chevron-right");
  function draw(){face.replaceChildren(h("span",{class:"small muted"},flipped?tr("Risposta","Answer"):tr("Domanda","Question")),h("strong",{},loc(flipped?b.items[index].back:b.items[index].front)),h("span",{class:"small muted"},flipped?tr("Mostra domanda","Show question"):tr("Mostra risposta","Show answer")));counter.textContent=(index+1)+"/"+b.items.length;prev.disabled=index===0;next.disabled=index===b.items.length-1}
  draw();return section(face,h("div",{class:"practice-card-nav"},prev,counter,next));
 }
 if(b.type==="classification"){
  const all=b.groups.flatMap(g=>g.items.map(x=>({...x,group:g.id}))),mixed=practiceOrder(all);
  if(staticMode)return section(showSolutions?h("dl",{class:"visual-solutions"},b.groups.flatMap(g=>[h("dt",{},loc(g.title)),h("dd",{},g.items.map(x=>loc(x.text)).join(" · "))])):h("div",{},h("p",{},b.groups.map(g=>loc(g.title)).join(" / ")),h("ul",{class:"content-list"},mixed.map(x=>h("li",{},loc(x.text))))));
  const fields=[],message=feedback();
  const rows=mixed.map(x=>{const sel=h("select",{"aria-label":loc(x.text),onChange:()=>{clear(message);check.disabled=fields.some(f=>!f.el.value)}},h("option",{value:""},tr("Scegli categoria","Choose category")),b.groups.map(g=>h("option",{value:g.id},loc(g.title))));fields.push({el:sel,group:x.group});return h("label",{class:"visual-match-row"},h("span",{},loc(x.text)),sel)});
  const check=button(tr("Verifica","Check"),()=>outcome(message,fields.filter(f=>f.el.value===f.group).length,fields.length),"check",{class:"btn primary visual-check",disabled:true});
  return section(h("div",{class:"visual-match-list"},rows),h("div",{class:"visual-actions"},check,button(tr("Azzera","Reset"),()=>{fields.forEach(f=>f.el.value="");clear(message);check.disabled=true},null,{class:"btn visual-quiet-button"})),message);
 }
 if(b.type==="completion"){
  if(staticMode)return section(h("ol",{class:"content-list"},b.items.map(x=>h("li",{},loc(x.before)+" "+(showSolutions?loc(x.options[x.correct]):"________")+" "+loc(x.after)))));
  const fields=[],message=feedback();
  const rows=b.items.map(x=>{const order=practiceOrder(x.options.map((_,i)=>i));const sel=h("select",{"aria-label":tr("Parola mancante","Missing word"),onChange:()=>{clear(message);check.disabled=fields.some(f=>f.el.value==="")}},h("option",{value:""},"…"),order.map(i=>h("option",{value:String(i)},loc(x.options[i]))));fields.push({el:sel,correct:x.correct});return h("div",{class:"practice-gap"},h("span",{},loc(x.before)),sel,h("span",{},loc(x.after)))});
  const check=button(tr("Verifica","Check"),()=>outcome(message,fields.filter(f=>Number(f.el.value)===f.correct).length,fields.length),"check",{class:"btn primary visual-check",disabled:true});
  return section(rows,h("div",{class:"visual-actions"},check,button(tr("Azzera","Reset"),()=>{fields.forEach(f=>f.el.value="");clear(message);check.disabled=true},null,{class:"btn visual-quiet-button"})),message);
 }
 return null;
}

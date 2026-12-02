import {renderEquation,formulaSymbols} from "./formula-expression.js?v=0.5.87";
import {renderHotspotImage} from "./image-hotspots.js?v=0.7.8-2";
import {renderChartGraphic} from "./reader-chart.js?v=0.7.4";
import {practiceOrder,practiceFeedback} from "./reader-practice.js?v=0.7.4";
import {renderPractice} from "./reader-practice.js?v=0.7.4";
import {renderDiagram} from "./diagram-view.js?v=0.7.8";
import {createIcons} from "./icons.js?v=0.5.15";
import {calculateFormula} from "./reader-visual-schema.js?v=0.5.87";
export function hierarchyProfile(root){const walk=(n,depth)=>{const children=n.children||[];return children.length?children.map(c=>walk(c,depth+1)).reduce((a,b)=>({leaves:a.leaves+b.leaves,depth:Math.max(a.depth,b.depth)}),{leaves:0,depth}):{leaves:1,depth}};return walk(root,0)}
export function formatFormulaValue(n,language){const options=n!==0&&(Math.abs(n)<.0001||Math.abs(n)>=1e9)?{notation:"scientific",maximumSignificantDigits:6}:{maximumFractionDigits:4};return new Intl.NumberFormat(language==="en"?"en":"it",options).format(n)}
export function renderVisual(b,{h,loc,icon,language,sourceDisclosure,printing=false,projection=false,revealed=false}){
 if(b.type==="classification"&&!printing&&!projection)return renderVisual({...b,type:"matching",pairs:b.groups.flatMap(g=>g.items.map(x=>({id:x.id,prompt:x.text,answer:g.title})))},{h,loc,icon,language,sourceDisclosure,printing,projection,revealed});
 if(["reference","classification","flashcards","checklist","completion"].includes(b.type))return renderPractice(b,{h,loc,icon,language,sourceDisclosure,printing,projection,revealed});
 if(b.type==="diagram")return renderDiagram(b,{h,loc,icon,language,printing});
 const tr=(it,en)=>language==="en"?en:it, number=n=>new Intl.NumberFormat(language==="en"?"en":"it",{maximumFractionDigits:4}).format(n);
 const button=(label,fn,ico,attrs={})=>h("button",{type:"button",class:"btn visual-button",onClick:fn,...attrs},ico?icon(ico):null,label);
 const section=(content,cls="")=>h("section",{class:"reader-visual "+cls,"data-visual":b.type},b.type==="site-plan"&&!printing?h("div",{class:"visual-title-row"},h("h3",{class:"visual-title"},loc(b.title)),h("span",{class:"component-status-pill"},tr("Sperimentale","Experimental"))):h("h3",{class:"visual-title"},loc(b.title)),content);
 const details=x=>h("div",{class:"visual-detail"},h("strong",{},loc(x.title)),h("p",{},loc(x.text)));
 const status=()=>h("p",{class:"visual-status",role:"status","aria-live":"polite"});
 if(b.type==="timeline")return section(h("ol",{class:"visual-timeline"},b.items.map(x=>h("li",{},h("span",{class:"visual-timeline-marker","aria-hidden":"true"},icon(x.icon||"history")),h("span",{class:"visual-date"},loc(x.date)),h("strong",{class:"visual-timeline-heading"},loc(x.title)),h("p",{class:"visual-timeline-description"},loc(x.text))))));
 if(b.type==="hierarchy"){
  const profile=hierarchyProfile(b.root);
  function node(x,depth=0){
   const children=x.children||[];
   return h("li",{class:"visual-org-branch","data-org-depth":depth,"data-org-leaf":String(!children.length)},
    h("div",{class:"visual-node visual-org-node","data-org-id":x.id},h("strong",{},loc(x.title)),loc(x.text)?h("p",{},loc(x.text)):null),
    children.length?h("ul",{class:"visual-org-children",role:"list"},children.map(y=>node(y,depth+1))):null);
  }
  return section(h("div",{class:"visual-org-frame"},h("div",{class:"visual-org-scroll",tabindex:printing?null:"0",role:"region","aria-label":loc(b.title)},h("ul",{class:"visual-tree visual-org-tree","data-org-dense":String(profile.leaves>4||profile.depth>2),role:"list"},node(b.root)))),"visual-organisation");
 }
 if(b.type==="flowchart"){
  const all=h("ol",{class:"visual-flow-index"},b.nodes.map(n=>h("li",{},details(n),n.next.length?h("ul",{class:"visual-flow-links"},n.next.map(e=>h("li",{},icon("arrow-right"),h("span",{},loc(e.label)+" → "+loc(b.nodes.find(x=>x.id===e.to).title))))):h("p",{class:"small muted"},tr("Fine del percorso","End of path")))));
  if(printing)return section(all);
  const current=h("div",{class:"visual-flow-current","aria-live":"polite"}),history=[];let active=b.start;
  const draw=(focus=false)=>{
   const n=b.nodes.find(x=>x.id===active);
   const actions=n.next.map(e=>button(loc(e.label),()=>{history.push(active);active=e.to;draw(true)},"arrow-right",{class:"btn visual-branch-button"}));
   current.replaceChildren(...[h("div",{class:"visual-flow-question"},h("span",{class:"visual-flow-symbol","aria-hidden":"true"},icon(n.next.length>1?"circle-help":n.next.length?"workflow":"check")),h("div",{class:"visual-detail"},h("h4",{tabindex:"-1"},loc(n.title)),h("p",{},loc(n.text)))),
    actions.length?h("div",{class:"visual-flow-branches"},actions):h("p",{class:"visual-flow-complete"},icon("check"),tr("Percorso concluso","Path complete")),
    history.length?h("div",{class:"visual-flow-navigation"},button(tr("Indietro","Back"),()=>{active=history.pop();draw(true)},"arrow-left",{class:"btn visual-quiet-button"}),button(tr("Ricomincia","Restart"),()=>{active=b.start;history.length=0;draw(true)},null,{class:"btn visual-quiet-button"})):null].filter(child=>child!=null));
   createIcons(current);if(focus)current.querySelector("h4").focus({preventScroll:true});
  };draw();
  return section([current,h("details",{class:"visual-disclosure"},h("summary",{},tr("Mappa del percorso","Flow overview")),all)]);
 }
 if(b.type==="site-plan"){
  const info=h("div",{class:"visual-detail visual-plan-info","aria-live":"polite",hidden:true});
  const buttons=[],indexButtons=[];let selected=-1;
  function select(i){
   selected=selected===i?-1:i;
   buttons.forEach((el,j)=>el.setAttribute("aria-pressed",String(j===selected)));
   indexButtons.forEach((el,j)=>el.setAttribute("aria-pressed",String(j===selected)));
   info.hidden=selected<0;
   info.replaceChildren(...(selected<0?[]:[details(b.zones[selected])]));
  }
  const grid=h("div",{class:"visual-plan-grid",role:"group","aria-label":loc(b.title)},b.zones.map((z,i)=>{
   const label=(i+1)+". "+loc(z.title),contents=[h("span",{class:"visual-zone-number","aria-hidden":"true"},i+1),h("span",{class:"visual-zone-label"},loc(z.title))];
   const el=printing?h("div",{class:"visual-zone"},contents):h("button",{type:"button",class:"visual-zone","aria-pressed":"false","aria-label":label,onClick:()=>select(i)},contents);
   el.style.gridColumn=z.col+" / span "+z.w;el.style.gridRow=z.row+" / span "+z.h;buttons.push(el);return el
  }));
  grid.style.gridTemplateColumns="repeat("+b.cols+",minmax("+(printing?"0":"var(--visual-plan-min-column)")+",1fr))";
  grid.style.gridTemplateRows="repeat("+b.rows+",minmax(var(--visual-plan-cell),auto))";
  const legend=h("ol",{class:"visual-plan-legend"},b.zones.map((z,i)=>{
   const label=(i+1)+". "+loc(z.title);
   const name=printing?h("strong",{},label):h("button",{type:"button",class:"visual-plan-index-button","aria-label":tr("Seleziona area ","Select area ")+label,"aria-pressed":"false",onClick:()=>select(i)},h("strong",{},label));
   if(!printing)indexButtons.push(name);
   return h("li",{},name,h("p",{},loc(z.text)));
  }));
  return section([h("p",{class:"muted small"},loc(b.caption)),h("div",{class:"visual-plan-scroll",tabindex:printing?null:"0",role:"region","aria-label":loc(b.title)},grid),printing?null:info,printing?legend:h("details",{class:"quiz-answer-card visual-plan-accordion"},h("summary",{class:"quiz-answer-toggle"},h("span",{class:"quiz-answer-prompt"},tr("Elenco delle aree","Area index")),icon("chevron-down")),h("div",{class:"quiz-answer-body"},legend))]);
 }
 if(b.type==="formula"){
  const values=b.variables.map(x=>x.value),result=h("output",{class:"visual-formula-result","aria-live":"polite"}),fields=[];
  const message=h("p",{class:"visual-formula-message",hidden:true});
  const refresh=()=>{
   const n=calculateFormula(b.operation,values,b.expression,formulaSymbols(b)),invalid=values.some(v=>!Number.isFinite(v));
   result.textContent=n===null?"—":formatFormulaValue(n,language)+(loc(b.unit)?" "+loc(b.unit):"");
   message.hidden=n!==null;message.textContent=n===null?(invalid?tr("Controlla i valori indicati.","Check the marked values."):tr("La formula non è definita per questi valori.","The formula is undefined for these values.")):"";
   result.dataset.invalid=String(n===null);
  };
  const inputs=b.variables.map((v,i)=>{const label=(b.operation==="expression"&&v.symbol!==loc(v.label)?v.symbol+" — ":"")+loc(v.label);
   if(printing||projection)return h("div",{},label+": "+number(v.value)+" "+loc(v.unit));
   const hint=tr("Intervallo","Range")+": "+number(v.min)+" – "+number(v.max)+" · "+tr("Passo","Step")+" "+number(v.step);
   const input=h("input",{type:"number",min:v.min,max:v.max,step:v.step,value:v.value,"aria-label":label+(loc(v.unit)?" ("+loc(v.unit)+")":""),onInput:e=>{const valid=e.target.validity.valid&&Number.isFinite(e.target.valueAsNumber);values[i]=valid?e.target.valueAsNumber:NaN;input.setAttribute("aria-invalid",String(!valid));refresh()}});
   fields.push(input);return h("label",{class:"visual-variable"},h("span",{class:"visual-variable-name"},label),h("span",{class:"visual-variable-entry"},input,loc(v.unit)?h("span",{class:"small muted"},loc(v.unit)):null),h("span",{class:"visual-variable-hint small muted"},hint))});
  refresh();
  const reset=()=>{fields.forEach((input,i)=>{input.value=b.variables[i].value;input.removeAttribute("aria-invalid");values[i]=b.variables[i].value});refresh()};
  return section([loc(b.text)?h("p",{},loc(b.text)):null,renderEquation(b,{h,loc}),h("div",{class:"visual-variables"},inputs),h("div",{class:"visual-result"},h("span",{class:"visual-result-label"},loc(b.resultLabel)),result,message),printing||projection?null:h("div",{class:"visual-actions"},button(tr("Ripristina valori","Reset values"),reset,"rotate-ccw",{class:"btn visual-quiet-button"}))]);
 }
 if(b.type==="bar-chart")return section(renderChartGraphic(b,{h,loc,language}));
 if(b.type==="gallery"){
  if(printing)return section(h("div",{class:"visual-gallery"},b.items.map(x=>renderReaderImage(x,{h,loc,icon,language,sourceDisclosure,printing:true}))));
  let index=0,start=null;const slides=h("div",{class:"gallery-slide-content","aria-live":"polite"}),count=h("span",{class:"gallery-slide-count","aria-live":"polite"}),dots=h("div",{class:"gallery-slide-dots"});
  const control=(name,glyph,delta)=>h("button",{type:"button",class:"btn studio-icon-button gallery-slide-arrow","aria-label":name,title:name,onClick:()=>show(index+delta)},icon(glyph));
  const prev=control(tr("Immagine precedente","Previous image"),"chevron-left",-1),next=control(tr("Immagine successiva","Next image"),"chevron-right",1);
  function show(n){index=Math.max(0,Math.min(b.items.length-1,n));slides.replaceChildren(renderReaderImage(b.items[index],{h,loc,icon,language,sourceDisclosure,printing:false}));createIcons(slides);count.textContent=(index+1)+" / "+b.items.length;prev.disabled=index===0;next.disabled=index===b.items.length-1;[...dots.children].forEach((el,i)=>el.setAttribute("aria-current",i===index?"true":"false"))}
  b.items.forEach((_,i)=>dots.append(h("button",{type:"button",class:"gallery-slide-dot","aria-label":tr("Immagine ","Image ")+(i+1),onClick:()=>show(i)})));
  const carousel=h("div",{class:"reader-image-carousel",role:"region","aria-label":loc(b.title),onKeydown:e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();show(index+(e.key==="ArrowLeft"?-1:1))}},onTouchstart:e=>{start=e.touches[0]?.clientX},onTouchend:e=>{const x=e.changedTouches[0]?.clientX;if(start!==null&&Number.isFinite(x)&&Math.abs(x-start)>45)show(index+(x<start?1:-1));start=null}},slides,b.items.length>1?h("div",{class:"gallery-slide-navigation"},prev,h("div",{class:"gallery-slide-progress"},dots,count),next):null);
  show(0);return section(carousel);
 }
 if(b.type==="matching"){
  if(printing)return section([h("dl",{class:"visual-solutions"},b.pairs.map(x=>[h("dt",{},loc(x.prompt)),h("dd",{},loc(x.answer))])),h("p",{},loc(b.feedback))]);
  // Equal visible answers are indistinguishable to the learner even if another
  // translation differs. Deduplicate and score in the active content language.
  const key=p=>loc(p.answer).trim().replace(/\s+/gu," "),unique=[...new Map(b.pairs.map(p=>[key(p),p])).values()],answers=practiceOrder(unique),fields=[],message=practiceFeedback({h,icon,tr});
  const rows=b.pairs.map(p=>{const select=h("select",{"aria-label":loc(p.prompt),onChange:()=>{message.clear();updateMatchActions()}},h("option",{value:""},tr("Scegli una risposta","Choose an answer")),answers.map(a=>h("option",{value:a.id},loc(a.answer))));fields.push(select);return h("label",{class:"visual-match-row practice-association-row"},h("span",{},loc(p.prompt)),select)});
  const check=button(tr("Conferma","Submit"),()=>{const results=fields.map((f,i)=>[f.closest(".practice-association-row"),answers.some(a=>a.id===f.value&&key(a)===key(b.pairs[i]))]);message.show(results.filter(([,ok])=>ok).length,fields.length,loc(b.feedback),results)},"check",{class:"btn primary visual-check"});
  const reset=button(tr("Azzera","Reset"),()=>{fields.forEach(f=>f.value="");message.clear();updateMatchActions();fields[0].focus()} ,null,{class:"btn visual-quiet-button"});
  function updateMatchActions(){check.disabled=fields.some(f=>!f.value);reset.hidden=fields.every(f=>!f.value)}
  updateMatchActions();
  return section([h("p",{class:"muted"},tr("Associa ogni voce alla risposta corretta.","Match each item to its correct answer.")),h("div",{class:"visual-match-list answer-list"},rows),h("div",{class:"visual-actions quiz-action-row"},check,reset),message.el],"inline-quiz");
 }
 if(b.type==="ordering"){
  if(printing)return section([h("ol",{class:"content-list"},b.items.map(x=>h("li",{},loc(x.text)))),h("p",{},loc(b.feedback))]);
  const initial=practiceOrder(b.items),items=[...initial],list=h("ol",{class:"visual-order-list answer-list"}),message=practiceFeedback({h,icon,tr});const clear=()=>message.clear();
  let dragging=null,target=null;
  function moveItem(from,to,focusId){if(from===to||from<0||to<0||to>=items.length)return;items.splice(to,0,items.splice(from,1)[0]);clear();draw(focusId)}
  function resetDrag(){list.querySelectorAll("[data-dragging],[data-drop-target]").forEach(el=>{delete el.dataset.dragging;delete el.dataset.dropTarget});dragging=null;target=null}
  function draw(focusId=null){
   resetDrag();
   list.replaceChildren(...items.map((x,i)=>{
    const grip=button("",()=>{},"grip-vertical",{class:"btn studio-icon-button visual-order-tool visual-order-grip","aria-label":tr("Trascina: ","Drag: ")+loc(x.text),title:tr("Trascina per riordinare","Drag to reorder"),"data-grip":x.id});
    const row=h("li",{class:"choice practice-answer-row","data-order-id":x.id},grip,h("span",{class:"visual-order-position","aria-hidden":"true"},i+1),h("span",{class:"visual-order-text"},loc(x.text)),h("div",{class:"visual-order-tools"},...[-1,1].map(delta=>button("",()=>moveItem(i,i+delta,x.id+":"+delta),delta<0?"arrow-up":"arrow-down",{class:"btn studio-icon-button visual-order-tool",disabled:i+delta<0||i+delta>=items.length,"data-move":x.id+":"+delta,title:delta<0?tr("Sposta su","Move up"):tr("Sposta giù","Move down"),"aria-label":(delta<0?tr("Sposta su: ","Move up: "):tr("Sposta giù: ","Move down: "))+loc(x.text)}))));
    grip.addEventListener("pointerdown",e=>{if(e.button!==0)return;e.preventDefault();dragging=x.id;target=x.id;row.dataset.dragging="true";grip.setPointerCapture(e.pointerId)});
    grip.addEventListener("pointermove",e=>{if(dragging!==x.id)return;const hit=list.ownerDocument.elementFromPoint(e.clientX,e.clientY)?.closest("[data-order-id]");if(!hit||!list.contains(hit))return;target=hit.dataset.orderId;list.querySelectorAll("[data-drop-target]").forEach(el=>delete el.dataset.dropTarget);if(target!==dragging)hit.dataset.dropTarget=String(items.findIndex(v=>v.id===target)>i?"after":"before")});
    grip.addEventListener("pointerup",()=>{if(dragging!==x.id)return;const to=items.findIndex(v=>v.id===target);resetDrag();moveItem(i,to,x.id+":grip")});
    grip.addEventListener("pointercancel",resetDrag);grip.addEventListener("lostpointercapture",resetDrag);
    grip.addEventListener("keydown",e=>{if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();moveItem(i,i+(e.key==="ArrowUp"?-1:1),x.id+":grip")}});
    return row;
   }));createIcons(list);
   if(focusId){const el=[...list.querySelectorAll("button")].find(x=>x.dataset.move===focusId||x.dataset.grip+":grip"===focusId);if(el?.disabled)el.parentElement.querySelector("button:not(:disabled)")?.focus();else el?.focus()}
  }
  draw();
  return section([h("p",{class:"muted"},tr("Trascina i passaggi o usa le frecce.","Drag the steps or use the arrows.")),list,h("div",{class:"visual-actions quiz-action-row"},button(tr("Conferma","Submit"),()=>{const results=items.map((x,i)=>[list.children[i],x.id===b.items[i].id]);message.show(results.filter(([,ok])=>ok).length,items.length,loc(b.feedback),results)},"check",{class:"btn primary visual-check"}),button(tr("Azzera","Reset"),()=>{items.splice(0,items.length,...initial);clear();draw();list.querySelector("button:not(:disabled)")?.focus()},null,{class:"btn visual-quiet-button"})),message.el],"inline-quiz");
 }
 return null;
}
export function renderReaderImage(b,{h,loc,icon,language,sourceDisclosure,printing=false}){
 if(b.hotspots?.length)return renderHotspotImage(b,{h,loc,icon,language,sourceDisclosure,printing});
 const tr=(it,en)=>language==="en"?en:it,img=h("img",{src:b.src,alt:loc(b.alt),loading:printing?"eager":"lazy"});
 const figure=h("figure",{class:"reader-image visual-image stack compact"});
 if(printing)figure.append(img);
 else{
  let zoomed=false;
  const label=()=>zoomed?tr("Riduci","Zoom out"):tr("Ingrandisci","Enlarge");
  const glyph=h("span",{class:"visual-image-affordance","aria-hidden":"true"},icon("maximize"));
  const toggle=(e)=>{zoomed=!zoomed;const r=open.getBoundingClientRect();const x=e?.detail?Math.max(0,Math.min(100,(e.clientX-r.left)/r.width*100)):50,y=e?.detail?Math.max(0,Math.min(100,(e.clientY-r.top)/r.height*100)):50;
   open.style.setProperty("--zoom-x",x+"%");open.style.setProperty("--zoom-y",y+"%");open.dataset.zoomed=String(zoomed);open.setAttribute("aria-pressed",String(zoomed));open.setAttribute("aria-label",label()+": "+loc(b.caption));open.title=label();glyph.replaceChildren(icon(zoomed?"minus":"maximize"));createIcons(glyph)};
  const open=h("button",{type:"button",class:"visual-image-trigger visual-zoom screen-only","aria-label":label()+": "+loc(b.caption),title:label(),"aria-pressed":"false",onClick:toggle,onKeydown:e=>{if(e.key==="Escape"&&zoomed){e.preventDefault();toggle()}}},h("span",{class:"visual-image-viewport"},img),glyph);
  open.addEventListener("pointermove",e=>{if(!zoomed||e.pointerType==="touch")return;const r=open.getBoundingClientRect();open.style.setProperty("--zoom-x",Math.max(0,Math.min(100,(e.clientX-r.left)/r.width*100))+"%");open.style.setProperty("--zoom-y",Math.max(0,Math.min(100,(e.clientY-r.top)/r.height*100))+"%")});
  figure.append(open);
 }
 figure.append(h("figcaption",{class:"small"},loc(b.caption)));
 const source=sourceDisclosure?.(b.source);if(source)figure.append(source);return figure;
}

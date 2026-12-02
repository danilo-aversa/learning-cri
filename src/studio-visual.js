import {createApplicationUI} from './application-ui.js?v=10';
import {bindAnchoredPopover} from './application-overlays.js?v=1';
import {renderEquation,formulaSymbols,formulaExpression} from "./formula-expression.js?v=0.5.87";
import {renderChartGraphic} from "./reader-chart.js?v=0.7.4";
import {calculateFormula} from "./reader-visual-schema.js?v=0.5.87";
import {renderVisual} from "./reader-visual.js?v=0.7.12";
import {iconNames,createIcons} from "./icons.js";
import {guardDelete} from "./studio-delete.js";
import {bi,uid,validImage} from "./studio-core.js?v=wiki-intro1";

// The draft is the only source of truth. Structural changes use the Studio history;
// typing captures one history entry per focus session and never redraws the page.
export function visualEditor(b,{h,icon,tr,lang,mutate,capture,persist,sourceOpts,notify,sourceDisclosure=()=>null,sourcePicker=null,previewToggle=true,canEdit=()=>true}){
 const local=x=>x?.[lang]??"", txt=(it,en)=>tr(it,en);
 const title=txt("Titolo","Title"), description=txt("Descrizione","Description"), add=txt("Aggiungi","Add");
 const ui=createApplicationUI({h,icon});
 const btn=(name,ico,fn,disabled=false)=>ui.iconButton(name,ico,ico==="trash-2"?guardDelete(fn,tr):fn,{class:'btn studio-icon-button',disabled});
 const plus=(name,fn,disabled=false)=>btn(name,"plus",()=>mutate(fn),disabled);
 const remove=(name,fn,disabled=false)=>btn(name,"trash-2",()=>mutate(fn),disabled);
 const field=(obj,key,name,cls="",multi=false)=>{
  let captured=false;
  const input=h(multi?"textarea":"input",{class:"studio-visual-field "+cls,"aria-label":name,placeholder:name,...(multi?{rows:2}:{type:"text"}),maxlength:12000,onFocus:()=>{captured=false},onInput:e=>{if(!canEdit())return;if(!captured){capture();captured=true}obj[key][lang]=e.target.value;persist()}});
  input.value=local(obj[key]);return input;
 };
 const numeric=(obj,key,name,min,max,step=1,apply=null)=>{
  const input=h("input",{type:"number",class:"studio-visual-number","aria-label":name,title:name,min,max,step,value:obj[key],onChange:e=>{const n=e.target.valueAsNumber;if(!e.target.validity.valid||!Number.isFinite(n)){e.target.value=obj[key];return}mutate(()=>apply?apply(n):obj[key]=n)}});
  return h("label",{class:"studio-visual-option"},h("span",{},name),input)
 };
 const choice=(name,values,value,fn)=>{const el=h("select",{"aria-label":name,onChange:e=>mutate(()=>fn(e.target.value))},values.map(([v,label])=>h("option",{value:v},label)));el.value=value;return h("label",{class:"studio-visual-option"},h("span",{},name),el)};
 const chooseSource=(obj,key)=>sourcePicker?sourcePicker(txt('Fonte','Source'),()=>obj[key],v=>{if(!canEdit())return;capture();obj[key]=v;persist()}):choice(txt('Fonte','Source'),sourceOpts(),obj[key],v=>obj[key]=v);
 const controls=(items,i,min=1)=>h("div",{class:"studio-visual-tools"},
  btn(txt("Sposta su","Move up"),"arrow-up",()=>mutate(()=>{[items[i-1],items[i]]=[items[i],items[i-1]]}),i===0),
  btn(txt("Sposta giù","Move down"),"chevron-down",()=>mutate(()=>{[items[i+1],items[i]]=[items[i],items[i+1]]}),i===items.length-1),
  remove(txt("Elimina voce","Delete item"),()=>items.splice(i,1),items.length<=min));
 const footer=(...els)=>h("div",{class:"studio-visual-tools studio-visual-footer"},els);
 const entry=()=>({id:uid("node"),title:bi(),text:bi()});
 const item=()=>({id:uid("item"),text:bi()});
 const fields=n=>[field(n,"title",title,"studio-visual-heading"),field(n,"text",description,"",true)];
 const iconPicker=n=>{const wrap=h("div",{class:"studio-visual-icon-picker"});const trigger=btn(txt("Scegli icona","Choose icon"),n.icon||"history",()=>{});
  const search=h("input",{type:"search",placeholder:txt("Cerca icona","Search icon"),"aria-label":txt("Cerca icona","Search icon")});
  const grid=h("div",{class:"studio-visual-icon-grid"},[...iconNames].sort().map(name=>btn(name,name,()=>mutate(()=>n.icon=name))));
  search.addEventListener("input",()=>{for(const child of grid.children)child.hidden=!child.title.includes(search.value.toLowerCase())});
  const panel=h("div",{id:uid("visual-icons"),class:"studio-visual-icon-panel studio-dropdown",popover:"auto","aria-label":txt("Scegli icona","Choose icon")},search,grid);wrap.append(trigger,panel);bindAnchoredPopover(trigger,panel,{focusTarget:'input[type=search]',preferAbove:true});return wrap;
 };
 let body;
 if(b.type==="timeline"){
  body=h("div",{},h("ol",{class:"visual-timeline"},b.items.map((n,i)=>h("li",{},h("span",{class:"visual-timeline-marker"},iconPicker(n)),field(n,"date",txt("Data","Date"),"visual-date"),field(n,"title",title,"visual-timeline-heading"),field(n,"text",description,"visual-timeline-description",true),controls(b.items,i)))),footer(plus(txt("Aggiungi evento","Add event"),()=>b.items.push({date:bi(),title:bi(),text:bi(),icon:"history"}),b.items.length>=20)));
 }else if(b.type==="hierarchy"){
  let total=0;const walk=n=>{total++;n.children.forEach(walk)};walk(b.root);
  const node=(n,parent=null,depth=1)=>h("li",{class:"visual-org-branch"},h("div",{class:"visual-node visual-org-node"},fields(n),footer(plus(txt("Aggiungi subordinato","Add child"),()=>n.children.push({...entry(),children:[]}),depth>=5||n.children.length>=12||total>=60),parent?remove(txt("Elimina ramo","Delete branch"),()=>parent.children.splice(parent.children.indexOf(n),1)):null)),n.children.length?h("ul",{class:"visual-org-children"},n.children.map(x=>node(x,n,depth+1))):null);
  body=h("div",{class:"visual-org-frame"},h("div",{class:"visual-org-scroll",tabindex:"0"},h("ul",{class:"visual-tree visual-org-tree"},node(b.root))));
 }else if(b.type==="flowchart"){
  const addBranch=n=>{const next={...entry(),next:[]};b.nodes.push(next);n.next.push({label:bi(),to:next.id})};
  body=h("div",{class:"studio-visual-stack"},b.nodes.map(n=>h("div",{class:"visual-detail studio-visual-flow-node"},fields(n),n.next.map((e,i)=>h("div",{class:"studio-visual-branch"},field(e,"label",txt("Scelta","Choice")),choice(txt("Porta a","Leads to"),b.nodes.map((x,j)=>[x.id,local(x.title)||txt("Situazione","Situation")+" "+(j+1)]),e.to,v=>{const old=e.to;e.to=v;if(!reachable()){e.to=old;notify(txt("Tutte le situazioni devono restare raggiungibili.","Every situation must remain reachable."))}}),remove(txt("Elimina scelta","Delete choice"),()=>{n.next.splice(i,1);prune() }))),footer(plus(txt("Nuova scelta","New choice"),()=>addBranch(n),b.nodes.length>=20||n.next.length>=6),btn(txt("Collega scelta esistente","Connect existing choice"),"link",()=>mutate(()=>n.next.push({label:bi(),to:b.start})),n.next.length>=6),n.id!==b.start?remove(txt("Elimina situazione","Delete situation"),()=>{b.nodes.forEach(x=>x.next=x.next.filter(e=>e.to!==n.id));prune()}):null))));
  function reached(){const ids=new Set(),pending=[b.start];while(pending.length){const id=pending.pop();if(ids.has(id))continue;ids.add(id);const n=b.nodes.find(x=>x.id===id);if(n)pending.push(...n.next.map(x=>x.to))}return ids}
  function reachable(){return reached().size===b.nodes.length}
  function prune(){const ids=reached();b.nodes=b.nodes.filter(x=>ids.has(x.id))}
 }else if(b.type==="site-plan"){
  const fits=(z,col,row,w,h)=>col>=1&&row>=1&&col+w-1<=b.cols&&row+h-1<=b.rows&&!b.zones.some(o=>o!==z&&col<o.col+o.w&&col+w>o.col&&row<o.row+o.h&&row+h>o.row);
  const vacant=()=>{for(let row=1;row<=b.rows;row++)for(let col=1;col<=b.cols;col++)if(fits(null,col,row,1,1))return {col,row,w:1,h:1};return null};
  const moveZone=(z,key,value)=>{const next={...z,[key]:value};if(fits(z,next.col,next.row,next.w,next.h))z[key]=value;else notify(txt("L'area non può sovrapporsi o uscire dalla griglia.","The zone cannot overlap or leave the grid."))};
  const grid=h("div",{class:"visual-plan-grid studio-visual-plan"},b.zones.map(z=>{const el=h("div",{class:"visual-zone"},field(z,"title",title),field(z,"text",description,"",true));el.style.gridColumn=z.col+" / span "+z.w;el.style.gridRow=z.row+" / span "+z.h;return el}));
  grid.style.gridTemplateColumns="repeat("+b.cols+",minmax(4rem,1fr))";grid.style.gridTemplateRows="repeat("+b.rows+",minmax(3rem,auto))";
  body=h("div",{class:"studio-visual-stack"},field(b,"caption",txt("Didascalia","Caption")),h("div",{class:"visual-plan-scroll"},grid),footer(plus(txt("Aggiungi area","Add zone"),()=>{const v=vacant();if(v)b.zones.push({...entry(),...v})},!vacant()||b.zones.length>=30)),h("details",{},h("summary",{},txt("Dimensioni e posizione","Size and position")),h("div",{class:"studio-visual-options"},numeric(b,"cols",txt("Colonne","Columns"),Math.max(2,...b.zones.map(z=>z.col+z.w-1)),12),numeric(b,"rows",txt("Righe","Rows"),Math.max(2,...b.zones.map(z=>z.row+z.h-1)),12)),b.zones.map((z,i)=>h("div",{class:"studio-visual-option-row"},h("strong",{},local(z.title)||txt("Area","Zone")+" "+(i+1)),h("div",{class:"studio-visual-options"},...["col","row","w","h"].map((k,j)=>numeric(z,k,[txt("Colonna","Column"),txt("Riga","Row"),txt("Larghezza","Width"),txt("Altezza","Height")][j],1,12,1,n=>moveZone(z,k,n))),remove(txt("Elimina area","Delete zone"),()=>b.zones.splice(i,1),b.zones.length<=1))))));
 }else if(b.type==="bar-chart"){
  const max=Math.max(1,...b.items.map(x=>x.value));
  body=h("div",{},choice(txt("Tipo grafico","Chart type"),[["bar",txt("Barre","Bars")],["line",txt("Linee","Line")],["pie",txt("Torta","Pie")]],b.mode||"bar",v=>b.mode=v),field(b,"unit",txt("Unità","Unit")),b.mode&&b.mode!=="bar"?renderChartGraphic(b,{h,loc:local,language:lang}):null,h("ul",{class:"visual-bars"},b.items.map((n,i)=>{const fill=h("span",{class:"visual-bar-fill"});fill.style.inlineSize=(100*n.value/max)+"%";return h("li",{},h("div",{class:"visual-bar-label"},field(n,"label",txt("Etichetta","Label")),numeric(n,"value",txt("Valore","Value"),0,1000000,0.01)),!b.mode||b.mode==="bar"?h("div",{class:"visual-bar-track"},fill):null,controls(b.items,i))})),footer(plus(txt("Aggiungi valore","Add value"),()=>b.items.push({label:bi(),value:1}),b.items.length>=16)));
 }else if(b.type==="formula"){
  const custom=b.operation==="expression",ops=[["multiply","×"],["sum","+"],["divide","÷"],["subtract","−"],["percent","%"],["expression",txt("Formula personalizzata","Custom formula")]];
  const equation=h("div",{class:"studio-formula-preview"}),result=h("strong",{}),error=h("span",{class:"small muted","aria-live":"polite"});
  const refresh=()=>{equation.replaceChildren(renderEquation(b,{h,loc:local}));const n=calculateFormula(b.operation,b.variables.map(v=>v.value),b.expression,formulaSymbols(b));result.textContent=n===null?"—":String(Math.round(n*10000)/10000);error.textContent=n===null?txt("Controlla formula e valori.","Check formula and values."):""};
  const plain=(obj,key,name,max=240)=>{let captured=false;return h("input",{type:"text",class:"studio-visual-field",value:obj[key]||"",maxlength:max,"aria-label":name,placeholder:name,onFocus:()=>{captured=false},onInput:e=>{if(!canEdit())return;if(!captured){capture();captured=true}obj[key]=e.target.value;persist();refresh()}})};
  const expr=custom?plain(b,"expression",txt("Espressione matematica","Math expression")):null;
  const insert=t=>{if(!expr)return;const start=expr.selectionStart??expr.value.length,end=expr.selectionEnd??start;expr.setRangeText(t,start,end,"end");expr.dispatchEvent(new Event("input",{bubbles:true}));expr.focus()};
  const nextSymbol=()=>Array.from({length:26},(_,i)=>String.fromCharCode(65+i)).find(s=>!b.variables.some(v=>v.symbol===s));
  refresh();
  body=h("div",{class:"studio-visual-stack"},field(b,"text",description,"",true),choice(txt("Operazione","Operation"),ops,b.operation,v=>{
   if(["divide","subtract","percent"].includes(v)&&b.variables.length!==2){notify(txt("Questa operazione richiede due variabili.","This operation requires two variables."));return}
   if(v==="expression"&&!custom){const expression=formulaExpression(b);b.variables.forEach((x,i)=>x.symbol=formulaSymbols(b)[i]);b.expression=expression;b.resultSymbol="R"}
   if(v!=="expression"){delete b.expression;delete b.resultSymbol;b.variables.forEach(x=>delete x.symbol)}
   b.operation=v;if(v==="divide")b.variables.forEach(x=>{x.min=Math.max(.01,x.min);x.max=Math.max(x.min,x.max);x.value=Math.max(x.min,x.value)})
  }),custom?h("div",{class:"studio-formula-builder"},h("div",{class:"studio-formula-entry"},plain(b,"resultSymbol",txt("Simbolo risultato","Result symbol"),12),h("span",{},"="),expr),h("div",{class:"studio-formula-keys"},[...formulaSymbols(b),"+","−","×","÷","(",")","^"].map(t=>h("button",{type:"button",class:"btn",onClick:()=>insert(t)},t))),error):null,equation,
   h("div",{class:"visual-variables"},b.variables.map((v,i)=>h("div",{class:"studio-visual-option-row"},custom?plain(v,"symbol",txt("Simbolo","Symbol"),12):null,field(v,"label",txt("Variabile","Variable")+" "+(i+1)),numeric(v,"value",txt("Valore iniziale","Initial value"),v.min,v.max,v.step),field(v,"unit",txt("Unità","Unit")),h("details",{},h("summary",{},txt("Limiti","Limits")),h("div",{class:"studio-visual-options"},numeric(v,"min","Min",b.operation==="divide"?.01:0,v.value,.01),numeric(v,"max","Max",v.value,10000,.01),numeric(v,"step",txt("Incremento","Step"),.01,10000,.01))),remove(txt("Elimina variabile","Delete variable"),()=>b.variables.splice(i,1),b.variables.length<=2)))),
   footer(plus(txt("Aggiungi variabile","Add variable"),()=>b.variables.push({id:uid("variable"),label:bi(),unit:bi(),min:1,max:100,value:1,step:1,...(custom?{symbol:nextSymbol()}:{})}),["divide","subtract","percent"].includes(b.operation)||b.variables.length>=10)),
   h("div",{class:"visual-result"},field(b,"resultLabel",txt("Risultato","Result")),result,field(b,"unit",txt("Unità","Unit"))));
 }else if(b.type==="gallery"){
  body=h("div",{},h("div",{class:"visual-gallery"},b.items.map((n,i)=>{
   const file=h("input",{type:"file",accept:"image/png,image/jpeg,image/webp","aria-label":txt("Carica immagine","Upload image"),onChange:e=>{const f=e.target.files?.[0];if(!f)return;if(f.size>250000){notify(txt("Massimo 250 KB.","Maximum 250 KB."));return}const reader=new FileReader();reader.onload=()=>{if(!file.isConnected||!canEdit()||file.files?.[0]!==f)return;if(validImage(reader.result))mutate(()=>n.src=reader.result);else notify(txt("Immagine non valida.","Invalid image."))};reader.onerror=()=>{if(file.isConnected&&canEdit()&&file.files?.[0]===f)notify(txt('Impossibile leggere l’immagine.','Unable to read image.'))};reader.readAsDataURL(f)}});
   return h("figure",{class:"studio-visual-image"},n.src?h("img",{src:n.src,alt:local(n.alt)}):h("div",{class:"studio-visual-image-empty"},icon("image")),file,field(n,"caption",txt("Didascalia","Caption")),h("details",{},h("summary",{},txt("Accessibilità e fonte","Accessibility and source")),field(n,"alt",txt("Testo alternativo","Alternative text"),"",true),chooseSource(n,"source")),controls(b.items,i));
  })),footer(plus(txt("Aggiungi immagine","Add image"),()=>b.items.push({src:"",caption:bi(),alt:bi(),source:""}),b.items.length>=10)));
 }else if(b.type==="reference"){
  body=h("div",{class:"studio-visual-stack"},h("blockquote",{class:"practice-reference"},field(b,"text",txt("Testo del riferimento","Reference text"),"",true)),chooseSource(b,"source"));
 }else if(b.type==="classification"){
  const total=b.groups.reduce((n,g)=>n+g.items.length,0);
  body=h("div",{class:"studio-visual-stack"},h("div",{class:"practice-groups"},b.groups.map((g,i)=>h("div",{class:"practice-group"},field(g,"title",txt("Categoria","Category"),"studio-visual-heading"),g.items.map((x,j)=>h("div",{class:"practice-edit-row"},field(x,"text",txt("Elemento","Item")),remove(txt("Elimina elemento","Delete item"),()=>g.items.splice(j,1),g.items.length<=1))),footer(plus(txt("Aggiungi elemento","Add item"),()=>g.items.push(item()),g.items.length>=12||total>=24),remove(txt("Elimina categoria","Delete category"),()=>b.groups.splice(i,1),b.groups.length<=2))))),footer(plus(txt("Aggiungi categoria","Add category"),()=>b.groups.push({id:uid("group"),title:bi(),items:[item()]}),b.groups.length>=6||total>=24)),field(b,"feedback",txt("Feedback positivo","Success feedback")));
 }else if(b.type==="flashcards"){
  body=h("div",{class:"studio-visual-stack"},b.items.map((n,i)=>h("div",{class:"practice-flashcard-edit"},h("div",{class:"practice-flashcard-side"},h("span",{class:"small muted"},txt("Fronte","Front")),field(n,"front",txt("Domanda","Question"),"studio-visual-heading",true)),h("div",{class:"practice-flashcard-side"},h("span",{class:"small muted"},txt("Retro","Back")),field(n,"back",txt("Risposta","Answer"),"",true)),controls(b.items,i))),footer(plus(txt("Aggiungi flashcard","Add flashcard"),()=>b.items.push({id:uid("card"),front:bi(),back:bi()}),b.items.length>=20)));
 }else if(b.type==="checklist"){
  body=h("div",{class:"practice-checklist"},b.items.map((n,i)=>h("div",{class:"practice-edit-row"},h("span",{class:"practice-check-placeholder","aria-hidden":"true"},icon("square")),field(n,"text",txt("Voce","Item")),controls(b.items,i))),footer(plus(txt("Aggiungi voce","Add item"),()=>b.items.push(item()),b.items.length>=20)));
 }else if(b.type==="completion"){
  body=h("div",{class:"studio-visual-stack"},b.items.map((n,i)=>h("div",{class:"practice-group"},h("div",{class:"practice-gap-editor"},field(n,"before",txt("Testo prima","Text before")),field({answer:n.options[n.correct]},"answer",txt("Parola corretta","Correct word"),"practice-answer-field"),field(n,"after",txt("Testo dopo","Text after"))),h("details",{},h("summary",{},txt("Alternative","Alternatives")),n.options.map((x,j)=>j===n.correct?null:h("div",{class:"practice-edit-row"},field({answer:x},"answer",txt("Alternativa","Alternative")),remove(txt("Elimina alternativa","Delete alternative"),()=>{n.options.splice(j,1);if(j<n.correct)n.correct--},n.options.length<=2))),footer(plus(txt("Aggiungi alternativa","Add alternative"),()=>n.options.push(bi()),n.options.length>=6))),controls(b.items,i))),footer(plus(txt("Aggiungi frase","Add sentence"),()=>b.items.push({id:uid("gap"),before:bi(),after:bi(),options:[bi(),bi()],correct:0}),b.items.length>=12)),field(b,"feedback",txt("Feedback positivo","Success feedback")));
 }else if(b.type==="matching"){
  body=h("div",{class:"studio-visual-stack"},h("div",{class:"visual-match-list"},b.pairs.map((n,i)=>h("div",{class:"visual-match-row studio-visual-match"},field(n,"prompt",txt("Elemento","Item")),field(n,"answer",txt("Risposta o categoria","Answer or category")),controls(b.pairs,i,2)))),footer(plus(txt("Aggiungi coppia","Add pair"),()=>b.pairs.push({id:uid("pair"),prompt:bi(),answer:bi()}),b.pairs.length>=8)),field(b,"feedback",txt("Feedback positivo","Success feedback")));
 }else if(b.type==="ordering"){
  body=h("div",{class:"studio-visual-stack"},h("ol",{class:"visual-order-list"},b.items.map((n,i)=>h("li",{},h("span",{class:"visual-order-position"},i+1),field(n,"text",txt("Passaggio","Step")),controls(b.items,i,2)))),footer(plus(txt("Aggiungi passaggio","Add step"),()=>b.items.push(item()),b.items.length>=10)),field(b,"feedback",txt("Feedback positivo","Success feedback")));
 }
 const editor=h("div",{class:"reader-visual studio-visual-editor","data-visual":b.type},field(b,"title",title,"visual-title"),body);
 if(!previewToggle)return editor;
 const preview=h("div",{hidden:true}),toggle=btn(txt("Prova componente","Try component"),"eye",()=>{const showing=preview.hidden;preview.hidden=!showing;editor.hidden=showing;toggle.setAttribute("aria-pressed",String(showing));toggle.title=showing?txt("Modifica","Edit"):txt("Prova componente","Try component");toggle.setAttribute("aria-label",toggle.title);toggle.replaceChildren(icon(showing?"pencil":"eye"));if(showing){preview.replaceChildren(renderVisual(b,{h,icon,loc:local,language:lang,sourceDisclosure}));createIcons(preview)}else preview.replaceChildren();createIcons(toggle)});
 toggle.setAttribute("aria-pressed","false");
 return h("div",{class:"studio-visual-shell"},footer(toggle),editor,preview);
}

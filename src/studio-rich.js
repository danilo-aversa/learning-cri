import {createApplicationUI} from './application-ui.js?v=10';
import {guardDelete} from "./studio-delete.js?v=0.5.11";
// Authoring operates on typed text segments, not on HTML stored in the course.
import {createIcons} from './icons.js?v=wiki-format1';
export const segmentText=s=>typeof s.text==='string'?s.text:s.label||'';
export function compactSegments(segments){
 const out=[];for(const s of segments){if(typeof s.text==='string'){if(!s.text)continue;const prev=out.at(-1),same=prev&&typeof prev.text==='string'&&!!prev.bold===!!s.bold&&!!prev.italic===!!s.italic&&!!prev.underline===!!s.underline&&(prev.href||'')===(s.href||'');if(same&&prev.text.length+s.text.length<=12000)prev.text+=s.text;else out.push({text:s.text,...(s.bold?{bold:true}:{}),...(s.italic?{italic:true}:{}),...(s.underline?{underline:true}:{}),...(s.href?{href:s.href}:{})})}else if(s.ref&&s.label)out.push({ref:s.ref,label:s.label})}
 return out.length?out:[{text:''}];
}
export function editSelection(segments,start,end,patch){
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>segments.map(segmentText).join('').length)return null;
 let pos=0,selected='',out=[],inserted=false;
 for(const seg of segments){const value=segmentText(seg),next=pos+value.length,a=Math.max(0,start-pos),z=Math.min(value.length,end-pos);
  if(a>=z){out.push({...seg});pos=next;continue}
  if(seg.ref)return null; // a card is atomic; don't silently replace it or its label.
  selected+=value.slice(a,z);
  if(a)out.push({...seg,text:value.slice(0,a)});
  if(patch.ref){if(!inserted){out.push({ref:patch.ref,label:''});inserted=true}}else {const m={...seg,text:value.slice(a,z),...patch};if(!m.href)delete m.href;out.push(m)}
  if(z<value.length)out.push({...seg,text:value.slice(z)});
  pos=next;
 }
 if(patch.ref){if(!selected.trim()||selected.length>120||selected.includes('\n'))return null;out.find(x=>x.ref===patch.ref&&x.label==='').label=selected}
 const result=compactSegments(out);return result.length<=100?result:null;
}
// Only text, known marks and existing atomic references are read from the DOM.
function readSegments(root,basic=false){
 const out=[];const emit=(text,marks)=>{if(text)out.push({text,...marks})};
 function visit(n,marks={}){
  if(n.nodeType===3){emit(n.nodeValue,marks);return}if(n.nodeType!==1&&n.nodeType!==11)return;
  if(n.nodeType===1){
   if(n.dataset?.studioRef){out.push({ref:n.dataset.studioRef,label:n.dataset.studioLabel||n.textContent});return}
   if(n.tagName==='BR'){if(n.parentNode?.childNodes.length!==1||n.parentNode!==root)emit('\n',marks);return}
   if(['SCRIPT','STYLE','SVG'].includes(n.tagName))return;
   marks={...marks,...(n.dataset?.bold==='true'||['B','STRONG'].includes(n.tagName)?{bold:true}:{}),...(n.dataset?.italic==='true'||['I','EM'].includes(n.tagName)?{italic:true}:{}),...(basic&&(n.dataset?.underline==='true'||n.tagName==='U')?{underline:true}:{}),...(!basic&&n.dataset?.href?{href:n.dataset.href}:{})};
   if(['DIV','P'].includes(n.tagName)&&n!==root&&out.length&&!segmentText(out.at(-1)).endsWith('\n'))emit('\n',{});
  }
  for(const child of n.childNodes)visit(child,marks);
 }
 for(const child of root.childNodes)visit(child);return compactSegments(out);
}
export function richEditor({h,icon,tr,lang,segments,terms,resources,termTypes,onInput,onEdit,onCreate,onHistory,onFocus,notify,label,allowCreate=true,basic=false,singleLine=false,didactic=false}){
 let selection=null,mode='format',composing=false,showing=false,lastPointer=null;
 const area=h('div',{class:'studio-writing reader-paragraph',contenteditable:'true',role:'textbox','aria-multiline':String(!singleLine),'aria-label':label,spellcheck:'true','data-placeholder':tr('Scrivi qui…','Write here…')});
 const popup=h('div',{class:'studio-contextual',popover:'manual','aria-label':tr('Strumenti di testo','Text tools')});
 const wrap=h('div',{class:'studio-writing-wrap'},didactic?h('div',{'data-didactic-surface':'true'},area):area,popup);
 function renderSegments(){
  area.replaceChildren(...segments().map(s=>s.ref?h('span',{class:'term-pill term-'+(terms()[s.ref]?.category||'concept'),contenteditable:'false','data-studio-ref':s.ref,'data-studio-label':s.label},icon(termTypes[terms()[s.ref]?.category||'concept']),s.label):h('span',{class:'studio-writing-span'+(s.bold?' studio-bold':'')+(s.italic?' studio-italic':'')+(basic&&s.underline?' studio-underline':'')+(s.href?' studio-writing-link':''),'data-bold':String(!!s.bold),'data-italic':String(!!s.italic),...(basic?{'data-underline':String(!!s.underline)}:{}),...(s.href?{'data-href':s.href}:{})},s.text)));
  if(!area.textContent)area.replaceChildren();createIcons(area);
 }
 renderSegments();
 function hide(){if(popup.matches(':popover-open'))popup.hidePopover();showing=false;selection=null}
 function offset(node,off){const r=document.createRange();r.selectNodeContents(area);r.setEnd(node,off);return readSegments(r.cloneContents(),basic).map(segmentText).join('').length}
 function selectedRange(){const sel=window.getSelection();if(!sel||sel.isCollapsed||!sel.rangeCount)return null;const r=sel.getRangeAt(0);if(!area.contains(r.startContainer)||!area.contains(r.endContainer))return null;const start=offset(r.startContainer,r.startOffset),end=offset(r.endContainer,r.endOffset);if(end<=start)return null;const rect=r.getBoundingClientRect();return{start,end,text:segments().map(segmentText).join('').slice(start,end),x:lastPointer?.x??rect.right,y:lastPointer?.y??rect.bottom,snapshot:JSON.stringify(segments())}}
 const ui=createApplicationUI({h,icon});
 const tool=(name,ico,fn,attrs={})=>ui.iconButton(name,ico,ico==='trash-2'?guardDelete(fn,tr):fn,{class:'btn studio-icon-button',onPointerDown:e=>e.preventDefault(),...attrs});
 const button=(name,fn)=>ui.btn(name,fn,false,null,{class:'btn'});
 const show=()=>{if(!popup.matches(':popover-open'))popup.showPopover();showing=true;createIcons(popup);const rect=popup.getBoundingClientRect(),g=8;popup.style.left=Math.max(g,Math.min(selection.x,innerWidth-rect.width-g))+'px';popup.style.top=Math.max(g,Math.min(selection.y+g,innerHeight-rect.height-g))+'px'};
 const valid=()=>selection&&selection.snapshot===JSON.stringify(segments());
 const apply=(patch)=>{if(!valid()){hide();return}const result=editSelection(segments(),selection.start,selection.end,patch);if(!result){notify(tr('La selezione include una card o supera i limiti del testo.','The selection includes a card or exceeds text limits.'));return}hide();onEdit(result,patch.ref);};
 function toggleMark(mark){if(!valid())return;const start=selection.start,end=selection.end;let pos=0,all=true;for(const s of segments()){const next=pos+segmentText(s).length;if(next>start&&pos<end&&!s[mark])all=false;pos=next}apply({[mark]:!all})}
 function format(){mode='format';popup.replaceChildren(h('div',{class:'studio-context-tools'},tool(tr('Grassetto','Bold'),'bold',()=>toggleMark('bold')),tool(tr('Corsivo','Italic'),'italic',()=>toggleMark('italic')),basic?tool(tr('Sottolineato','Underline'),'underline',()=>toggleMark('underline')):null,basic?null:tool(tr('Collega link','Link URL'),'link',link),basic?null:tool(tr('Crea card','Create card'),'book-open',cards)));show()}
 function link(){mode='link';const input=h('input',{type:'url','aria-label':tr('Indirizzo HTTPS','HTTPS address'),placeholder:'https://…'});popup.replaceChildren(h('div',{class:'studio-context-head'},tool(tr('Indietro','Back'),'arrow-left',format),h('strong',{},tr('Collegamento','Link'))),input,h('div',{class:'studio-context-tools'},button(tr('Applica','Apply'),()=>{const v=input.value.trim();if(!/^https:\/\/[^\s]+$/i.test(v)||v.length>2048){input.setCustomValidity(tr('Usa un indirizzo HTTPS valido.','Use a valid HTTPS address.'));input.reportValidity();return}apply({href:v})}),button(tr('Rimuovi link','Remove link'),()=>apply({href:null}))));show();input.focus()}
 function cards(){mode='cards';if(!valid())return;const pool=resources().concepts,search=h('input',{type:'search','aria-label':tr('Cerca card','Search cards'),placeholder:tr('Cerca nel catalogo…','Search catalogue…')});search.value=selection.text.trim();const list=h('div',{class:'studio-context-card-list'});
  const draw=()=>{const q=search.value.toLocaleLowerCase().trim();const matches=pool.filter(c=>[c.title?.it,c.title?.en].some(x=>String(x||'').toLocaleLowerCase().includes(q)));list.replaceChildren(...(matches.length?matches.map(c=>h('button',{type:'button',class:'studio-context-card',onPointerDown:e=>e.preventDefault(),onClick:()=>apply({ref:c.id})},h('strong',{},c.title[lang]||c.title.it),h('span',{class:'small muted'},c.text[lang]||c.text.it))):[h('p',{class:'small muted'},tr('Nessuna corrispondenza.','No matches.'))]))};
  search.addEventListener('input',draw);draw();popup.replaceChildren(h('div',{class:'studio-context-head'},tool(tr('Indietro','Back'),'arrow-left',format),h('strong',{},tr('Crea card','Create card'))),search,list,allowCreate?button(tr('Nuova card personalizzata','New custom card'),custom):null);show();search.focus();
 }
 function custom(){mode='custom';if(!valid())return;const selected=selection.text.trim();
  const inputs={};const field=(key,label,value='',multi=false)=>{const el=h(multi?'textarea':'input',{'aria-label':label,maxlength:12000,...(multi?{rows:2}:{type:'text'})});el.value=value;inputs[key]=el;return h('label',{class:'field'},label,el)};
  const category=h('select',{'aria-label':tr('Categoria','Category')},Object.keys(termTypes).map(k=>h('option',{value:k},k)));
  const source=h('select',{'aria-label':tr('Fonte','Source')},h('option',{value:''},tr('Seleziona fonte','Select source')),Object.entries(resources().sources).map(([id,s])=>h('option',{value:id},s.title[lang]||s.title.it)));
  popup.replaceChildren(h('div',{class:'studio-context-head'},tool(tr('Indietro','Back'),'arrow-left',cards),h('strong',{},tr('Card personalizzata','Custom card'))),field('it',tr('Titolo italiano','Italian title'),lang==='it'?selected:''),field('en',tr('Titolo inglese','English title'),lang==='en'?selected:''),field('defit',tr('Definizione italiana','Italian definition'),'',true),field('defen',tr('Definizione inglese','English definition'),'',true),h('label',{class:'field'},tr('Categoria','Category'),category),h('label',{class:'field'},tr('Fonte','Source'),source),button(tr('Crea e collega','Create and link'),()=>{if(!valid()){hide();return}const ref=onCreate({title:{it:inputs.it.value,en:inputs.en.value},text:{it:inputs.defit.value,en:inputs.defen.value},source:source.value,category:category.value},selection);if(ref)hide()}));show();inputs[lang].focus()
 }
 function capture(){if(composing)return;const s=selectedRange();if(!s){hide();return}selection=s;format()}
 area.addEventListener('pointerup',e=>{lastPointer={x:e.clientX,y:e.clientY};const pill=e.target.closest?.('[data-studio-ref]');if(pill&&area.contains(pill)&&window.getSelection()?.isCollapsed){const nodes=[...area.querySelectorAll('[data-studio-ref]')],at=nodes.indexOf(pill),indices=segments().map((s,i)=>s.ref?i:-1).filter(i=>i>=0),idx=indices[at];if(idx!==undefined){const snapshot=JSON.stringify(segments());mode='card';selection={x:e.clientX,y:e.clientY,snapshot};const change=remove=>{if(!valid())return;const next=segments().map(s=>({...s}));if(remove)next.splice(idx,1);else next[idx]={text:next[idx].label};hide();onEdit(compactSegments(next))};popup.replaceChildren(h('div',{class:'studio-context-tools'},tool(tr('Scollega card','Unlink card'),'unlink',()=>change(false)),tool(tr('Elimina card dal testo','Remove card from text'),'trash-2',()=>change(true))));show();return}}capture()});area.addEventListener('keyup',e=>{lastPointer=null;if(e.key==='Escape')hide();else capture()});
 area.addEventListener('keydown',e=>{if(e.key==='Escape'){hide();return}if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();hide();onHistory(e.key.toLowerCase()==='y'||e.shiftKey?'redo':'undo')}if((e.ctrlKey||e.metaKey)&&(basic?['b','i','u']:['b','i']).includes(e.key.toLowerCase())){e.preventDefault();selection=selectedRange();if(selection)toggleMark(({b:'bold',i:'italic',u:'underline'})[e.key.toLowerCase()])}});
 area.addEventListener('focus',()=>onFocus?.());area.addEventListener('compositionstart',()=>{composing=true;hide()});area.addEventListener('compositionend',()=>{composing=false;commitInput()});
 function commitInput(){if(composing)return;hide();const next=readSegments(area,basic);if(basic&&(next.some(s=>s.ref)||next.map(segmentText).join('').length>12000||singleLine&&/[\r\n]/.test(next.map(segmentText).join('')))||next.length>100||next.some(x=>segmentText(x).length>(x.ref?120:12000))){renderSegments();notify(tr('Limite del blocco raggiunto.','Block limit reached.'));return}onInput(next)}
 area.addEventListener('input',commitInput);
 area.addEventListener('beforeinput',e=>{if(e.inputType?.startsWith('format')||e.inputType==='insertFromDrop')e.preventDefault();if(e.inputType==='insertParagraph'||e.inputType==='insertLineBreak'){e.preventDefault();if(!singleLine)document.execCommand('insertText',false,'\n')}});
 area.addEventListener('paste',e=>{e.preventDefault();const pasted=e.clipboardData?.getData('text/plain')||'';document.execCommand('insertText',false,singleLine?pasted.replace(/[\r\n]+/g,' '):pasted)});
 area.addEventListener('drop',e=>e.preventDefault());area.addEventListener('dragover',e=>e.preventDefault());
 wrap.addEventListener('focusout',e=>{if(e.relatedTarget&&wrap.contains(e.relatedTarget))return;queueMicrotask(()=>{if(!wrap.contains(document.activeElement)&&showing)hide()})});
 popup.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();hide();area.focus()}});
 return wrap;
}

// Shared searchable course catalogue. Selection is local until the caller saves.
export const normalizeCourseTypeSearch=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[-_]/g,' ').replace(/\s+/g,' ').trim();
export function matchingCourseTypes(types,query,label=t=>t.label){
 const words=normalizeCourseTypeSearch(query).split(' ').filter(Boolean);
 return types.filter(t=>{const haystack=normalizeCourseTypeSearch(t.code+' '+label(t));return words.every(word=>haystack.includes(word))});
}
export function createCourseTypePicker({h,icon,tr,types,value='',disabled=false,compact=false,shortLabel=false,onChange=()=>{}}){
 const name=t=>t.code==='other'?tr('Corso non ufficiale','Unofficial course'):String(t.label||t.code);
 const unique=new Map();
 for(const t of Array.isArray(types)?types:[])if(t&&typeof t.code==='string'&&t.code&&!unique.has(t.code))unique.set(t.code,t);
 const all=[...unique.values()].sort((a,b)=>a.code===b.code?0:a.code==='other'?-1:b.code==='other'?1:name(a).localeCompare(name(b),'it'));
 let selected=all.some(t=>t.code===value)?value:'';
 const current=()=>all.find(t=>t.code===selected);
 const code=t=>t.code==='other'?name(t):t.code.toUpperCase();
 const display=()=>{const t=current();return t?(compact||shortLabel?code(t):name(t)):(shortLabel?tr('Seleziona','Select'):tr('Seleziona un corso CRI','Select a CRI course'))};
 const label=tr('Corso di riferimento CRI','CRI reference course');
 if(disabled)return {node:h('div',{class:'cri-type-readonly'},compact?null:h('span',{class:'small muted'},label),h('span',{class:'personal-course-tag',title:current()?name(current()):label},display())),get value(){return selected},focus(){}};
 const chosen=h('span',{class:'cri-type-current'},display());
 const summary=h('summary',{'aria-label':label+': '+display()},chosen,icon('chevron-down'));
 const search=h('input',{type:'search',placeholder:tr('Cerca sigla o nome…','Search code or name…'),'aria-label':tr('Cerca nel catalogo CRI','Search CRI catalogue'),autocomplete:'off'});
 const results=h('div',{class:'cri-type-options',role:'group','aria-label':tr('Corsi di riferimento','Reference courses')});
 const empty=h('p',{class:'small muted cri-type-empty',role:'status',hidden:true},tr('Nessun corso corrispondente.','No matching courses.'));
 const panel=h('div',{class:'cri-type-panel'},h('div',{class:'cri-type-search'},icon('search'),search),results,empty);
 const details=h('details',{class:'cri-type-picker'+(compact?' cri-type-compact':shortLabel?' cri-type-short':'' )},summary,panel);
 const node=h('div',{class:'cri-type-field'+(compact?' cri-type-field-compact':shortLabel?' cri-type-field-short':'')},compact?null:h('span',{class:'cri-type-label'},label),details);
 let matches=[],buttons=[],active=-1;
 function activate(i,focus=false){
  if(!buttons.length)return;
  active=Math.max(0,Math.min(buttons.length-1,i));
  buttons.forEach((b,j)=>b.tabIndex=j===active?0:-1);
  if(focus)buttons[active].focus();
 }
 function choose(t){
  if(!t||!all.includes(t))return;
  const changed=selected!==t.code;selected=t.code;chosen.textContent=display();summary.title=name(t);summary.setAttribute('aria-label',label+': '+display());
  details.open=false;summary.focus();if(changed)onChange(selected);
 }
 function draw(){
  if(!details.open)return;
  matches=matchingCourseTypes(all,search.value,name);
  buttons=matches.map((t,i)=>h('button',{type:'button',class:'cri-type-option',tabindex:'-1','aria-pressed':String(t.code===selected),onClick:()=>choose(t),onFocus:()=>activate(i)},h('span',{class:'cri-type-code'},code(t)),t.code==='other'?null:h('span',{class:'cri-type-option-name'},name(t).split(' — ').length>1?name(t).split(' — ').slice(1).join(' — '):name(t)),h('span',{class:'cri-type-selected','aria-hidden':'true'},t.code===selected?'✓':'')));
  results.replaceChildren(...buttons);active=-1;
  if(buttons.length)activate(Math.max(0,matches.findIndex(t=>t.code===selected)));
  empty.hidden=matches.length!==0;
 }
 search.addEventListener('input',draw);
 search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(matches.length===1)choose(matches[0])}else if(e.key==='ArrowDown'&&buttons.length){e.preventDefault();activate(active<0?0:active,true)}else if(e.key==='ArrowUp'&&buttons.length){e.preventDefault();activate(buttons.length-1,true)}});
 results.addEventListener('keydown',e=>{
  if(!buttons.includes(e.target))return;
  const i=buttons.indexOf(e.target);
  if(e.key==='ArrowDown'){e.preventDefault();activate(i+1,true)}
  else if(e.key==='ArrowUp'){e.preventDefault();if(i===0)search.focus();else activate(i-1,true)}
  else if(e.key==='Home'){e.preventDefault();activate(0,true)}
  else if(e.key==='End'){e.preventDefault();activate(buttons.length-1,true)}
 });
 details.addEventListener('keydown',e=>{if(e.key==='Escape'&&details.open){e.preventDefault();e.stopPropagation();details.open=false;summary.focus()}});
 details.addEventListener('focusout',e=>{if(details.open&&e.relatedTarget&&!details.contains(e.relatedTarget))details.open=false});
 details.addEventListener('toggle',()=>{if(details.open){search.value='';draw();search.focus()}else{results.replaceChildren();matches=[];buttons=[];active=-1;empty.hidden=true}});
 summary.title=current()?name(current()):label;
 // Closed pickers carry no option DOM, even when hundreds of courses are available.
 return {node,get value(){return selected},focus(){if(!details.open)details.open=true;else draw();search.focus()}};
}

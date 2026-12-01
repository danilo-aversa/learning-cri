// Shared searchable course catalogue. Selection is local until the caller saves.
export const normalizeCourseTypeSearch=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[-_]/g,' ').replace(/\s+/g,' ').trim();
export function matchingCourseTypes(types,query,label=t=>t.label){
 const words=normalizeCourseTypeSearch(query).split(' ').filter(Boolean);
 return types.filter(t=>{const haystack=normalizeCourseTypeSearch(t.code+' '+label(t));return words.every(word=>haystack.includes(word))});
}
export function createCourseTypePicker({h,icon,tr,types,value='',disabled=false,compact=false,shortLabel=false,onChange=()=>{}}){
 const name=t=>t.code==='other'?tr('Corso non ufficiale','Unofficial course'):String(t.label||t.code);
 const all=(Array.isArray(types)?types:[]).filter(t=>t&&typeof t.code==='string').slice().sort((a,b)=>a.code===b.code?0:a.code==='other'?-1:b.code==='other'?1:name(a).localeCompare(name(b),'it'));
 let selected=all.some(t=>t.code===value)?value:'';
 const current=()=>all.find(t=>t.code===selected);
 const code=t=>t.code==='other'?name(t):t.code.toUpperCase();
 const display=()=>{const t=current();return t?(compact||shortLabel?code(t):name(t)):(shortLabel?tr('Seleziona','Select'):tr('Seleziona un corso CRI','Select a CRI course'))};
 const label=tr('Corso di riferimento CRI','CRI reference course');
 if(disabled)return {node:h('div',{class:'cri-type-readonly'},compact?null:h('span',{class:'small muted'},label),h('span',{class:'personal-course-tag',title:current()?name(current()):label},display())),get value(){return selected},focus(){}};
 const chosen=h('span',{class:'cri-type-current'},display());
 const summary=h('summary',{'aria-label':label},chosen,icon('chevron-down'));
 const search=h('input',{type:'search',placeholder:tr('Cerca sigla o nome…','Search code or name…'),'aria-label':tr('Cerca nel catalogo CRI','Search CRI catalogue'),autocomplete:'off'});
 const results=h('div',{class:'cri-type-options',role:'group','aria-label':tr('Corsi di riferimento','Reference courses')});
 const empty=h('p',{class:'small muted cri-type-empty',role:'status'},tr('Nessun corso corrispondente.','No matching courses.'));
 const panel=h('div',{class:'cri-type-panel'},h('div',{class:'cri-type-search'},icon('search'),search),results,empty);
 const details=h('details',{class:'cri-type-picker'+(compact?' cri-type-compact':shortLabel?' cri-type-short':'' )},summary,panel);
 const node=h('div',{class:'cri-type-field'+(compact?' cri-type-field-compact':shortLabel?' cri-type-field-short':'')},compact?null:h('span',{class:'cri-type-label'},label),details);
 let matches=[];
 function choose(t){
  if(!t||!all.includes(t))return;
  const changed=selected!==t.code;selected=t.code;chosen.textContent=display();summary.title=name(t);
  details.open=false;summary.focus();if(changed)onChange(selected);
 }
 function draw(){
  matches=matchingCourseTypes(all,search.value,name);
  results.replaceChildren(...matches.map(t=>h('button',{type:'button',class:'cri-type-option','aria-pressed':String(t.code===selected),onClick:()=>choose(t)},h('span',{class:'cri-type-code'},code(t)),t.code==='other'?null:h('span',{class:'cri-type-option-name'},name(t).split(' — ').length>1?name(t).split(' — ').slice(1).join(' — '):name(t)),h('span',{class:'cri-type-selected','aria-hidden':'true'},t.code===selected?'✓':''))));
  empty.hidden=matches.length!==0;
 }
 search.addEventListener('input',draw);
 search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(matches.length===1)choose(matches[0])}else if(e.key==='ArrowDown'&&matches.length){e.preventDefault();results.querySelector('button')?.focus()}});
 details.addEventListener('keydown',e=>{if(e.key==='Escape'&&details.open){e.preventDefault();e.stopPropagation();details.open=false;summary.focus()}});
 details.addEventListener('toggle',()=>{if(details.open){search.value='';draw();search.focus()}});
 summary.title=current()?name(current()):label;
 draw();
 return {node,get value(){return selected},focus(){details.open=true;search.focus()}};
}

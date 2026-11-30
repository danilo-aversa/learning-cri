// Shared searchable selection for Wiki editor fields. All options stay local.
let serial=0;
const fold=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase().trim();
export function rankPickerItems(items,query='',limit=8){
 const q=fold(query),words=q.split(/\s+/).filter(Boolean);
 return items.map((item,index)=>{const label=fold(item.label),hay=fold([item.label,item.detail,item.search,item.id].filter(Boolean).join(' '));if(!words.every(w=>hay.includes(w)))return null;return {item,index,rank:!q?0:label===q?0:label.startsWith(q)?1:label.includes(q)?2:3}})
 .filter(Boolean).sort((a,b)=>a.rank-b.rank||a.item.label.localeCompare(b.item.label)||a.index-b.index).slice(0,limit).map(x=>x.item);
}
export function createSearchPicker({h,icon,tr,createIcons,label,items,selected=()=>[],onSelect,onRemove,multiple=false,placeholder,emptyQuery=false}){
 const base='wiki-picker-'+(++serial),id=base+'-input',listId=base+'-list';
 const chips=h('div',{class:'wiki-picker-selected'}),list=h('div',{id:listId,class:'wiki-picker-list',role:'listbox','aria-label':label});
 const input=h('input',{id,type:'search',class:'search-input',role:'combobox','aria-label':label,'aria-controls':listId,'aria-autocomplete':'list','aria-expanded':'false',autocomplete:'off',spellcheck:'false',placeholder});
 const search=h('div',{class:'search-box wiki-picker-search'},icon('search'),input);
 const status=h('span',{class:'visually-hidden',role:'status','aria-live':'polite'}),wrap=h('div',{class:'wiki-picker field'},h('label',{for:id},label),chips,search,list,status);
 let results=[],active=-1;list.hidden=true;
 const available=()=>items().filter(x=>!selected().includes(x.id));
 function drawSelected(){const ids=selected(),all=new Map(items().map(x=>[x.id,x]));
  chips.replaceChildren(...ids.map(key=>{const x=all.get(key);if(!x)return null;
   const remove=h('button',{type:'button',class:'wiki-picker-remove','aria-label':tr('Rimuovi ','Remove ')+x.label,title:tr('Rimuovi','Remove'),onClick:()=>{onRemove(key);drawSelected();input.focus();draw()}},icon('x'));
   return multiple?h('span',{class:'course-chip wiki-tag-chip'},h('span',{},x.label),remove):h('div',{class:'wiki-picker-current'},h('span',{class:'symbol'},icon(x.icon||'file-text')),h('div',{class:'wiki-picker-copy'},h('span',{class:'resource-name'},x.label),x.detail?h('span',{class:'small muted'},x.detail):null),remove)
  }).filter(Boolean));chips.hidden=!chips.children.length;createIcons(chips);
 }
 function close(){list.hidden=true;list.replaceChildren();results=[];status.textContent='';input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1}
 function highlight(index){active=index;[...list.querySelectorAll('[role=option]')].forEach((el,i)=>el.setAttribute('aria-selected',String(i===index)));if(index>=0){input.setAttribute('aria-activedescendant',base+'-option-'+index);const el=list.querySelectorAll('[role=option]')[index];if(el&&index>0){const top=el.offsetTop,bottom=top+el.offsetHeight;if(top<list.scrollTop)list.scrollTop=top;else if(bottom>list.scrollTop+list.clientHeight)list.scrollTop=bottom-list.clientHeight}}else input.removeAttribute('aria-activedescendant')}
 function choose(item){if(!item)return;onSelect(item.id);input.value='';drawSelected();close();input.focus();close()}
 function draw(){const q=input.value.trim();if(!q&&!emptyQuery){close();return}
  results=rankPickerItems(available(),q);list.replaceChildren(...results.map((item,i)=>h('div',{id:base+'-option-'+i,role:'option','aria-selected':'false',class:'wiki-picker-option',onMousedown:e=>e.preventDefault(),onClick:()=>choose(item)},h('span',{class:'wiki-picker-copy'},h('span',{class:'resource-name'},item.label),item.detail?h('span',{class:'small muted'},item.detail):null),icon(multiple?'plus':'chevron-right'))));
  if(!results.length)list.append(h('p',{class:'small muted wiki-picker-empty'},tr('Nessun risultato','No results')));
  list.hidden=false;list.scrollTop=0;input.setAttribute('aria-expanded','true');status.textContent=results.length+' '+tr('risultati','results');highlight(results.length?0:-1);createIcons(list)
 }
 input.addEventListener('focus',draw);input.addEventListener('input',draw);
 input.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Escape'){e.preventDefault();close();return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(list.hidden){draw();return}if(results.length)highlight((active+(e.key==='ArrowDown'?1:-1)+results.length)%results.length)}
  if(e.key==='Enter'&&!list.hidden){e.preventDefault();if(active>=0)choose(results[active])}
 });
 wrap.addEventListener('focusout',e=>{if(!wrap.contains(e.relatedTarget))close()});
 drawSelected();return wrap;
}

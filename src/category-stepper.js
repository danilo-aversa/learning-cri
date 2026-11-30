// Shared categorical navigation: gallery and teacher tools use the Reader's Stepper.
export function createCategoryStepper({h,icon,label,items,selected,onSelect,className='',dataAttribute='data-category',disabled=false}){
 return h('nav',{class:['step-strip','gallery-category-nav','screen-only',className].filter(Boolean).join(' '),'aria-label':label},h('div',{class:'step-track'},items.map(item=>h('div',{class:'step-slot'},h('button',{type:'button',class:'step-tile completed'+(item.id===selected?' current':''),[dataAttribute]:item.id,'aria-current':item.id===selected?'page':null,'aria-label':item.label,title:item.label,disabled:disabled||item.disabled,onClick:()=>{if(!disabled&&!item.disabled)onSelect(item.id)}},icon(item.icon))))));
}

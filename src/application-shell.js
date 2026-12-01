// Shared shell structure and accessible native command hints.
// Standalone pages retain their own content and touch-specific composition.
export function commandLabel(label,hint=label){
 if(typeof label!=='string'||!label.trim())throw Error('command requires an accessible label');
 return {'aria-label':label,title:hint};
}
export function updateCommandLabel(node,label,hint=label){
 for(const [key,value] of Object.entries(commandLabel(label,hint))){
  if(value==null){if(node.hasAttribute(key))node.removeAttribute(key)}
  else if(node.getAttribute(key)!==String(value))node.setAttribute(key,String(value));
 }
 return node;
}
export function createPortalHeader(h,{brandLabel,nav,brandHref='#home',brandId=null,brandLabelAttrs={id:'header-brand-label'}}){
 return h('header',{class:'topbar screen-only'},h('div',{class:'top-inner flex items-center justify-between'},h('a',{href:brandHref,id:brandId,class:'brand'},h('img',{class:'brand-mark',src:'./src/brand-emblem.svg?v=0.5.86',alt:'','aria-hidden':'true',width:48,height:48}),h('span',brandLabelAttrs,brandLabel)),nav));
}

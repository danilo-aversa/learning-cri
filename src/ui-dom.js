// Shared DOM primitives. No application state, persistence or page styling.
import {hasIcon} from './icons.js?v=teacherpolish1';
import {decorateCommand} from './command-buttons.js?v=commandpill2';
export function h(tag,attrs={},...children){
   const el=document.createElement(tag);
   for(const [k,v] of Object.entries(attrs)){
     if(v===null||v===undefined||v===false)continue;
     if(k.startsWith("on")&&typeof v==="function")el.addEventListener(k.slice(2).toLowerCase(),v);
     else if(k==="class")el.className=v;
     else if(k==="checked"||k==="disabled"||k==="selected")el[k]=Boolean(v);
     else if(k==="value")el.value=v;
     else el.setAttribute(k,String(v));
   }
   for(const c of children.flat(Infinity)){if(c!==null&&c!==undefined&&c!==false)el.append(c instanceof Node?c:document.createTextNode(String(c)))}
   return decorateCommand(el,{hasIcon,makeIcon:name=>{const i=document.createElement('i');i.setAttribute('data-lucide',name);i.setAttribute('aria-hidden','true');i.className='icon';return i}});
 }

export const icon=n=>h("i",{"data-lucide":n,"aria-hidden":"true",class:"icon"});

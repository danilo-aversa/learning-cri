// Native application overlays. Domain-specific content, destructive guards and
// diagram submenu layout remain with their consumers. No state/network on import.
export function popupPosition(x,y,width,height,viewportWidth,viewportHeight,gap=8){
 return {left:Math.max(gap,Math.min(x,viewportWidth-width-gap)),top:Math.max(gap,Math.min(y,viewportHeight-height-gap))};
}
export function placePopup(panel,x,y,gap=8){
 const rect=panel.getBoundingClientRect(),win=panel.ownerDocument.defaultView;
 const p=popupPosition(x,y,rect.width,rect.height,win.innerWidth,win.innerHeight,gap);
 panel.style.left=p.left+'px';panel.style.top=p.top+'px';return p;
}
export function menuGroup(h,...children){return h('div',{class:'studio-menu-group'},children)}
export function menuItem(h,icon,label,glyph,onClick,attrs={},extra=null){
 return h('button',{type:'button',class:'studio-menu-item',onClick,...attrs},glyph?icon(glyph):null,h('span',{},label),extra);
}
export function bindAnchoredPopover(trigger,popup,{focusTarget='button:not(:disabled)',keyboard=false,preferAbove=false,initialGap=8}={}){
 trigger.setAttribute('popovertarget',popup.id);trigger.setAttribute('aria-controls',popup.id);
 trigger.setAttribute('aria-expanded','false');
 const open=()=>popup.matches(':popover-open');
 const close=()=>{if(open())popup.hidePopover();if(trigger.isConnected)trigger.focus({preventScroll:true})};
 const position=()=>{const r=trigger.getBoundingClientRect(),m=popup.getBoundingClientRect(),win=popup.ownerDocument.defaultView;
  const below=r.bottom+8,above=r.top-m.height-8;
  placePopup(popup,r.left,preferAbove&&below+m.height>win.innerHeight-8?above:below);
 };
 popup.addEventListener('beforetoggle',e=>{trigger.setAttribute('aria-expanded',String(e.newState==='open'));if(e.newState==='open'){const r=trigger.getBoundingClientRect();popup.style.left=r.left+'px';popup.style.top=r.bottom+initialGap+'px'}});
 popup.addEventListener('toggle',()=>{trigger.setAttribute('aria-expanded',String(open()));if(open()){position();popup.querySelector(focusTarget)?.focus({preventScroll:true})}});
 popup.addEventListener('keydown',e=>{
  if(e.defaultPrevented)return;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
  if(!keyboard||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  const items=[...popup.querySelectorAll('button:not(:disabled):not([hidden])')];if(!items.length)return;
  e.preventDefault();const i=items.indexOf(popup.ownerDocument.activeElement);
  items[e.key==='Home'?0:e.key==='End'?items.length-1:i<0?(e.key==='ArrowDown'?0:items.length-1):(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();
 });
 return Object.freeze({close,position});
}
export function createCommandPopover({h,icon,trigger,id,label,groups,guard=(fn)=>fn}){
 let controller;
 const popup=h('div',{id,class:'studio-dropdown',popover:'auto','aria-label':label},groups.filter(g=>g.length).map(g=>menuGroup(h,g.map(([text,glyph,action,disabled])=>{
  const invoke=()=>{controller.close();action()};
  return menuItem(h,icon,text,glyph,guard(invoke,glyph),{disabled:!!disabled});
 }))));
 controller=bindAnchoredPopover(trigger,popup,{keyboard:true});return popup;
}
// Modal controller leaves the native cancel event and focus restoration intact.
// Backdrop dismissal is opt-in; callers that revoke sessions own that policy.
export function bindModalDialog(dialog,{closeOnBackdrop=false}={}){
 const open=()=>{if(!dialog.open&&dialog.isConnected)dialog.showModal()};
 const close=()=>{if(dialog.open)dialog.close()};
 if(closeOnBackdrop)dialog.addEventListener('click',e=>{if(e.target===dialog)close()});
 return Object.freeze({open,close});
}

// A single gradient surface for the top bar and eligible page headings.
// Keep headings in their original DOM position; only the background is shared.
(()=>{
 'use strict';
 const root=document.getElementById('app');
 if(!root||typeof ResizeObserver!=='function'||!CSS.supports('clip-path','path("M0 0H1V1H0Z")'))return;
 const forced=matchMedia('(forced-colors: active)'),desktop=matchMedia('(min-width: 64rem)');
 let bar=null,heading=null;
 const number=n=>Math.round(n*100)/100;
 function clear(){delete root.dataset.headingBand;delete root.dataset.headingBandCompact;root.style.removeProperty('--heading-band-height');root.style.removeProperty('--heading-band-path');root.style.removeProperty('--heading-band-center-width')}
 function paint(){
  if(forced.matches||!bar?.isConnected||!heading?.isConnected||!heading.getClientRects().length){clear();return}
  root.dataset.headingBand='true';
  // Center the heading only if the actual brand and toolbar leave enough room.
  // A long account label, wrapped toolbar, RTL or enlarged text must not overlap it.
  const brand=bar.querySelector('.brand'),actions=bar.querySelector('.header-actions');
  let room=0;
  if(desktop.matches&&brand&&actions&&document.documentElement.dataset.largeText!=='true'){
   const parts=[brand.getBoundingClientRect(),actions.getBoundingClientRect()].sort((a,b)=>a.left-b.left);
   const p=heading.parentElement.getBoundingClientRect(),center=(p.left+p.right)/2;
   const rem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;
   if(Math.min(parts[0].bottom,parts[1].bottom)>Math.max(parts[0].top,parts[1].top))
    room=Math.floor(2*Math.min(center-parts[0].right-rem,parts[1].left-center-rem,p.width/2));
   if(room<24*rem)room=0;
  }
  if(room>0){root.style.setProperty('--heading-band-center-width',room+'px');root.dataset.headingBandCompact='true'}
  else{delete root.dataset.headingBandCompact;root.style.removeProperty('--heading-band-center-width')}
  const bounds=root.getBoundingClientRect(),b=bar.getBoundingClientRect(),h=heading.getBoundingClientRect();
  const w=number(bounds.width),y=number(b.bottom-bounds.top),bottom=number(h.bottom-bounds.top),l=number(h.left-bounds.left),r=number(h.right-bounds.left);
  if(w<=0||y<=0||bottom<=y||l<0||r>w+.1||r<=l){clear();return}
  const radius=parseFloat(getComputedStyle(heading).borderBottomLeftRadius)||0;
  // Separate horizontal and vertical radii: a shallow extension can still have
  // broad, smoothly curved shoulders and a rounded belly.
  const outer=Math.max(0,number(Math.min(radius,l,w-r,(r-l)/4)));
  const inner=Math.max(0,number(Math.min(radius,(r-l)/4)));
  const depth=number((bottom-y)/2);
  const d=`M0 0H${w}V${y}H${r+outer}C${r+outer*.35} ${y} ${r+outer*.15} ${y+depth*.45} ${r} ${y+depth}C${r-inner*.15} ${bottom-depth*.45} ${r-inner*.35} ${bottom} ${r-inner} ${bottom}H${l+inner}C${l+inner*.35} ${bottom} ${l+inner*.15} ${bottom-depth*.45} ${l} ${y+depth}C${l-outer*.15} ${y+depth*.45} ${l-outer*.35} ${y} ${l-outer} ${y}H0Z`;
  root.style.setProperty('--heading-band-height',bottom+'px');root.style.setProperty('--heading-band-path',`path("${d}")`);
 }
 const sizes=new ResizeObserver(paint);
 function refresh(){
  const nextBar=root.querySelector(':scope > .topbar');
  const nextHeading=root.querySelector(':scope > .shell [data-page-band-heading]');
  if(nextBar!==bar||nextHeading!==heading){sizes.disconnect();bar=nextBar;heading=nextHeading;if(bar&&heading){sizes.observe(root);sizes.observe(bar);sizes.observe(heading);for(const el of bar.querySelectorAll('.brand,.header-actions'))sizes.observe(el)}}
  paint();
 }
 new MutationObserver(refresh).observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','data-page-band-heading']});
 window.addEventListener('resize',paint,{passive:true});forced.addEventListener('change',paint);desktop.addEventListener('change',paint);document.fonts?.ready.then(paint);refresh();
})();

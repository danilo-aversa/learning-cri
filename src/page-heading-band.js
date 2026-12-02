// A single gradient surface for the top bar and eligible page headings.
// Keep headings in their original DOM position; only the background is shared.
(()=>{
 'use strict';
 const root=document.getElementById('app');
 if(!root||typeof ResizeObserver!=='function'||!CSS.supports('clip-path','path("M0 0H1V1H0Z")'))return;
 const forced=matchMedia('(forced-colors: active)'),desktop=matchMedia('(min-width: 64rem)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const DURATION=440;
 const titleSelector=':scope > h1, :scope > .account-title > h1, :scope > .teacher-builder-heading-copy > h2';
 const titleFits=new WeakMap();
 let fontRevision=0;
 // Measure actual inline content, including styled spans, at its available width.
 // Keep the title row independent of the selected font size.
 function fitTitle(host,selector=titleSelector,alwaysSingleLine=false){
  const title=host.querySelector(selector);if(!title||title.clientWidth<1)return;
  if(!alwaysSingleLine&&document.documentElement.dataset.largeText==='true'){
   title.style.removeProperty('--page-title-fit');
   if(title.dataset.pageTitleTruncated){delete title.dataset.pageTitleTruncated;title.removeAttribute('title')}
   titleFits.delete(title);return;
  }
  const full=title.textContent.trim(),style=getComputedStyle(title);
  const rem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;
  const signature=JSON.stringify([full,title.clientWidth,window.innerWidth,rem,style.fontFamily,style.fontWeight,style.letterSpacing,alwaysSingleLine,fontRevision]);
  if(titleFits.get(title)===signature)return;
  title.style.removeProperty('--page-title-fit');
  const max=parseFloat(getComputedStyle(title).fontSize);
  const min=Math.min(max,1.25*rem);
  if(!Number.isFinite(max)||max<=0)return;
  const range=document.createRange();range.selectNodeContents(title);
  const fits=()=>Math.max(title.scrollWidth,range.getBoundingClientRect().width)<=title.clientWidth+0.5;
  const size=n=>title.style.setProperty('--page-title-fit',n+'px');
  if(!fits()){
   size(min);
   if(fits()){
    let low=min,high=max;
    for(let i=0;i<8;i++){const mid=(low+high)/2;size(mid);if(fits())low=mid;else high=mid}
    size(Math.floor(low*100)/100);
   }
  }
  const clipped=!fits();
  if(clipped){title.dataset.pageTitleTruncated='true';title.title=full}
  else if(title.dataset.pageTitleTruncated){delete title.dataset.pageTitleTruncated;title.removeAttribute('title')}
  titleFits.set(title,signature);
 }
 // Management headers share the exact same measurement/ellipsis algorithm.
 const sectionSelector='.teacher-reader-section>.reader-step-header>.reader-step-header-content:not(:has(.reader-step-subtitle))';
 const sectionTitle=':scope > .reader-step-heading > :is(h1,h2)';
 const observedSections=new Set();
 const sectionSizes=new ResizeObserver(entries=>{for(const entry of entries)fitTitle(entry.target,sectionTitle,true)});
 function fitSections(){
  for(const old of observedSections)if(!old.isConnected||!old.matches(sectionSelector)){sectionSizes.unobserve(old);observedSections.delete(old)}
  for(const host of root.querySelectorAll(sectionSelector)){
   if(!observedSections.has(host)){observedSections.add(host);sectionSizes.observe(host)}
   fitTitle(host,sectionTitle,true);
  }
 }
 let bar=null,heading=null,homeTitle=null,shown=null,target=null,targetKind=null,frame=0;
 const number=n=>Math.round(n*100)/100;
 const clamp=n=>Math.max(0,Math.min(1,n));
 const rect=(w,bottom)=>[w,bottom,bottom,0,w,0,0];
 // All three silhouettes use identical cubic path topology, including the flat
 // rectangle (degenerate curves). Interpolate numbers, not colors or transforms.
 function shapePath([w,y,bottom,l,r,outer,inner]){
  const depth=(bottom-y)/2;
  return `M0 0H${w}V${y}H${r+outer}C${r+outer*.35} ${y} ${r+outer*.15} ${y+depth*.45} ${r} ${y+depth}C${r-inner*.15} ${bottom-depth*.45} ${r-inner*.35} ${bottom} ${r-inner} ${bottom}H${l+inner}C${l+inner*.35} ${bottom} ${l+inner*.15} ${bottom-depth*.45} ${l} ${y+depth}C${l-outer*.15} ${y+depth*.45} ${l-outer*.35} ${y} ${l-outer} ${y}H0Z`;
 }
 const equal=(a,b)=>a&&b&&a.every((n,i)=>Math.abs(n-b[i])<.1);
 function draw(shape){
  shown=shape;
  root.style.setProperty('--heading-band-height',shape[2]+'px');
  root.style.setProperty('--heading-band-path',`path("${shapePath(shape)}")`);
  if(root.dataset.headerMorph==='home'&&homeTitle?.isConnected){
   const h=homeTitle.getBoundingClientRect(),base=root.getBoundingClientRect();
   // Reveal the returning white title only after its red background covers it.
   root.style.setProperty('--home-title-morph-opacity',String(clamp((shape[1]-(h.bottom-base.top))/24)));
  }
 }
 function stop(){
  if(frame)cancelAnimationFrame(frame);frame=0;
  delete root.dataset.headerMorph;root.style.removeProperty('--home-title-morph-opacity');
 }
 function clearHeading(){delete root.dataset.headingBand;delete root.dataset.headingBandCompact;root.style.removeProperty('--heading-band-center-width')}
 function clear(){stop();clearHeading();shown=null;target=null;targetKind=null;delete root.dataset.headerShape;root.style.removeProperty('--heading-band-height');root.style.removeProperty('--heading-band-path')}
 function setShape(next,kind){
  const previousKind=targetKind;
  const changed=kind!==previousKind;
  const inFlight=!!frame;
  const widthChanged=shown&&Math.abs(shown[0]-next[0])>.1;
  const disabled=forced.matches||reduced.matches||document.documentElement.dataset.motion==='reduce'||document.hidden;
  if(equal(next,target)&&!changed&&!(disabled&&inFlight))return;
  target=next;targetKind=kind;
  const canMorph=shown&&!disabled&&(changed||inFlight);
  if(!canMorph){stop();draw(next);root.dataset.headerShape='true';return}
  // Keep the full-width edge aligned even if a classic scrollbar appears.
  const from=shown.slice();
  if(widthChanged){const scale=next[0]/from[0];for(const i of [0,3,4,5,6])from[i]*=scale}
  if(equal(from,next)){stop();draw(next);return}
  stop();root.dataset.headerMorph=kind;
  draw(from);const begin=performance.now();
  function tick(now){
   const p=clamp((now-begin)/DURATION),e=p*p*(3-2*p);
   draw(from.map((v,i)=>number(v+(next[i]-v)*e)));
   if(p<1)frame=requestAnimationFrame(tick);
   else{draw(next);stop()}
  }
  frame=requestAnimationFrame(tick);
 }
 function paint(){
  fitSections();
  if(forced.matches||!bar?.isConnected){clear();return}
  const bounds=root.getBoundingClientRect(),b=bar.getBoundingClientRect();
  const w=number(bounds.width),barBottom=number(b.bottom-bounds.top);
  if(w<=0||barBottom<=0){clear();return}
  if(root.dataset.page==='home'){
   clearHeading();
   const length=getComputedStyle(root).getPropertyValue('--header-gradient-height').trim();
   const rem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;
   const pixels=parseFloat(length)*(length.endsWith('rem')?rem:1);
   const titleBottom=homeTitle?.isConnected?homeTitle.getBoundingClientRect().bottom-bounds.top:0;
   setShape(rect(w,number(Math.max(barBottom,pixels||0,titleBottom))), 'home');return;
  }
  if(!heading?.isConnected||!heading.getClientRects().length){clearHeading();setShape(rect(w,barBottom),'plain');return}
  root.dataset.headingBand='true';
  // Center the heading only if the actual brand and toolbar leave enough room.
  // A long account label, wrapped toolbar, RTL or enlarged text must not overlap it.
  const brand=bar.querySelector('.brand'),actions=bar.querySelector('.header-actions');
  // Same symmetric viewport frame as the global portal, even on wider editor routes.
  const rem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;
  const rootStyle=getComputedStyle(document.documentElement);
  const length=rootStyle.getPropertyValue('--max-width').trim();
  const maxWidth=parseFloat(length)*(length.endsWith('rem')?rem:1)||window.innerWidth;
  const reserve=parseFloat(rootStyle.getPropertyValue('--page-scrollbar-size'))||0;
  const frameWidth=Math.min(maxWidth,Math.max(0,window.innerWidth-2*reserve)),frameCenter=window.innerWidth/2;
  let room=0;
  if(desktop.matches&&brand&&actions&&document.documentElement.dataset.largeText!=='true'){
   const parts=[brand.getBoundingClientRect(),actions.getBoundingClientRect()].sort((a,b)=>a.left-b.left);
   const center=frameCenter;
   if(Math.min(parts[0].bottom,parts[1].bottom)>Math.max(parts[0].top,parts[1].top))
    room=Math.floor(2*Math.min(center-parts[0].right-rem,parts[1].left-center-rem,frameWidth/2-rem));
   if(room<24*rem)room=0;
  }
  if(room>0){root.style.setProperty('--heading-band-center-width',room+'px');root.dataset.headingBandCompact='true'}
  else{delete root.dataset.headingBandCompact;root.style.removeProperty('--heading-band-center-width')}
  // Anchor the title row to the same viewport-relative line, regardless of nested
  // content wrappers, padding or asynchronous status insertion.
  const shell=root.querySelector(':scope > .shell');
  const compact=room>0,anchor=b.bottom-(compact?1.5*rem:0);
  const width=compact?room:Math.max(0,frameWidth-parseFloat(getComputedStyle(shell).paddingLeft)-parseFloat(getComputedStyle(shell).paddingRight));
  const set=(key,value)=>{if(heading.style.getPropertyValue(key)!==value)heading.style.setProperty(key,value)};
  set('--page-band-width',number(width)+'px');
  fitTitle(heading);
  // Use the effective offsets already applied by CSS, so repeated observations
  // do not temporarily remove the alignment and trigger scroll anchoring.
  const actualStyle=getComputedStyle(heading),currentY=parseFloat(actualStyle.marginBlockStart)||0,currentX=parseFloat(actualStyle.left)||0;
  const natural=heading.getBoundingClientRect();
  set('--page-band-shift-y',number(currentY+anchor-natural.top)+'px');
  set('--page-band-shift-x',desktop.matches?number(currentX+frameCenter-(natural.left+natural.right)/2)+'px':'0px');
  const h=heading.getBoundingClientRect();
  const y=barBottom,bottom=number(h.bottom-bounds.top),l=number(h.left-bounds.left),r=number(h.right-bounds.left);
  if(l<0||r>w+.1||r<=l){clearHeading();setShape(rect(w,barBottom),'plain');return}
  // Short compact titles still retain a connected shallow extension.
  const lower=Math.max(bottom,y+4);
  const radius=parseFloat(getComputedStyle(heading).borderBottomLeftRadius)||0;
  // Separate horizontal and vertical radii: a shallow extension can still have
  // broad, smoothly curved shoulders and a rounded belly.
  const outer=Math.max(0,number(Math.min(radius,l,w-r,(r-l)/4)));
  const inner=Math.max(0,number(Math.min(radius,(r-l)/4)));
  setShape([w,y,lower,l,r,outer,inner],'heading');
 }
 // Page title discovery is based on the visible page heading, not a route whitelist.
 // Didactic step headings and slide headings are not page headings.
 function visibleHeading(){
  const shell=root.querySelector(':scope > .shell');if(!shell)return null;
  const candidates=[...shell.querySelectorAll('.page-heading,.personal-course-detail-heading,.teacher-builder-heading')];
  return candidates.find(el=>!el.closest('[hidden],.print-only,.live-preview,.live-slide,[data-didactic-surface]')&&el.querySelector(el.matches('.teacher-builder-heading')?'.teacher-builder-heading-copy > h2':':scope > h1, :scope > .account-title > h1')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden')||null;
 }
 const sizes=new ResizeObserver(paint);
 function refresh(){
  const nextBar=root.querySelector(':scope > .topbar');
  const nextHeading=root.dataset.page==='home'?null:visibleHeading();
  for(const old of root.querySelectorAll('[data-page-band-heading]'))if(old!==nextHeading){old.removeAttribute('data-page-band-heading');for(const key of ['--page-band-width','--page-band-shift-y','--page-band-shift-x'])old.style.removeProperty(key)}
  if(nextHeading&&!nextHeading.hasAttribute('data-page-band-heading'))nextHeading.dataset.pageBandHeading='true';
  const nextHomeTitle=root.querySelector(':scope > .shell .home-title');
  if(nextBar!==bar||nextHeading!==heading||nextHomeTitle!==homeTitle){sizes.disconnect();bar=nextBar;heading=nextHeading;homeTitle=nextHomeTitle;if(bar){sizes.observe(root);sizes.observe(bar);if(heading)sizes.observe(heading);if(homeTitle)sizes.observe(homeTitle);for(const el of bar.querySelectorAll('.brand,.header-actions'))sizes.observe(el)}}
  paint();
 }
 new MutationObserver(refresh).observe(root,{subtree:true,childList:true,attributes:true,characterData:true,attributeFilter:['hidden','class','data-page']});
 window.addEventListener('resize',paint,{passive:true});forced.addEventListener('change',paint);desktop.addEventListener('change',paint);reduced.addEventListener('change',paint);
 new MutationObserver(paint).observe(document.documentElement,{attributes:true,attributeFilter:['data-motion','data-large-text']});
 document.addEventListener('visibilitychange',paint);document.fonts?.ready.then(()=>{fontRevision++;paint()});document.fonts?.addEventListener('loadingdone',()=>{fontRevision++;paint()});refresh();
})();

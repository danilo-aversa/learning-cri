// Measure the native classic scrollbar without changing the document's overflow.
(() => {
 const root=document.documentElement;
 function measure(){
  if(!document.body)return;
  const probe=document.createElement('div');
  probe.className='page-scrollbar-probe';probe.setAttribute('aria-hidden','true');
  document.body.append(probe);
  const width=Math.max(0,probe.offsetWidth-probe.clientWidth);
  probe.remove();
  const value=width+'px';
  if(root.style.getPropertyValue('--page-scrollbar-size')!==value)root.style.setProperty('--page-scrollbar-size',value);
  root.dataset.scrollbarFrame='true';
 }
 measure();
 window.addEventListener('resize',measure,{passive:true});
})();

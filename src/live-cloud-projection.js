// Browser-managed popup dimensions and user-activated fullscreen.
export function projectionWindowFeatures(display){
 const w=Number(display?.availWidth)||1024,h=Number(display?.availHeight)||768;
 const width=Math.max(320,Math.floor(Math.min(800,Math.max(320,w-32),Math.max(180,h-100)*16/9)/16)*16);
 return 'popup,width='+width+',height='+width*9/16+',resizable=yes';
}
const maximize='<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3"/>';
const minimize='<path d="M8 3v3a2 2 0 0 1-2 2H3M16 3v3a2 2 0 0 0 2 2h3M21 16h-3a2 2 0 0 0-2 2v3M3 16h3a2 2 0 0 1 2 2v3"/>';
export function attachProjectionFullscreen(win,button,tr){
 const d=win.document;let timer=null,disposed=false;
 button.type='button';
 const update=()=>{
  const active=!!d.fullscreenElement,label=active?tr('Esci da schermo intero','Exit fullscreen'):tr('Schermo intero','Fullscreen');
  button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(active?minimize:maximize)+'</svg>';
  button.title=label;button.setAttribute('aria-label',label);button.setAttribute('aria-pressed',String(active));
 };
 const reveal=()=>{
  if(disposed)return;button.dataset.visible='true';
  if(timer!==null)win.clearTimeout(timer);
  timer=typeof win.setTimeout==='function'?win.setTimeout(()=>{timer=null;button.dataset.visible='false'},2000):null;
 };
 const change=()=>{update();reveal()};
 button.onclick=async()=>{
  reveal();
  try{if(d.fullscreenElement)await d.exitFullscreen?.();else await d.documentElement.requestFullscreen?.()}catch{}
  update();
 };
 const cleanup=()=>{
  disposed=true;if(timer!==null)win.clearTimeout(timer);timer=null;
  d.removeEventListener?.('pointermove',reveal);d.removeEventListener?.('pointerdown',reveal);d.removeEventListener?.('fullscreenchange',change);
  win.removeEventListener?.('pagehide',cleanup);
 };
 d.addEventListener?.('pointermove',reveal,{passive:true});d.addEventListener?.('pointerdown',reveal,{passive:true});
 d.addEventListener?.('fullscreenchange',change);win.addEventListener?.('pagehide',cleanup,{once:true});
 update();reveal();return cleanup;
}

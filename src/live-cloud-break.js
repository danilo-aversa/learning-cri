import {createIcons} from './icons.js?v=0.5.105';
// Shared break controls. The server owns the deadline; zero stays visible until manual resume.
export const BREAK_PRESETS=[2,5,10];
export function withBreakClock(s,now=Date.now()){
 if(!s)return s;const server=Date.parse(s.serverNow);return {...s,breakClockOffset:Number.isFinite(server)?server-now:0};
}
export function breakText(s,now=Date.now()){
 const deadline=Date.parse(s?.pauseUntil);if(!Number.isFinite(deadline))return '00:00';
 const seconds=Math.max(0,Math.ceil((deadline-now-(s.breakClockOffset||0))/1000));
 return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
}
export function attachBreakControl(button,{tr,state,toggle,select,win=globalThis}){
 let hold=null,suppress=false,dialog=null;
 const cancel=()=>{if(hold!==null)win.clearTimeout(hold);hold=null};
 function menu(){
  if(button.disabled||state()?.pauseUntil)return;
  const d=button.ownerDocument;if(!d?.body)return;
  dialog?.remove();dialog=d.createElement('dialog');dialog.className='live-pair-dialog live-break-dialog';
  const title=d.createElement('h2');title.textContent=tr('Durata pausa','Break duration');dialog.setAttribute('aria-label',title.textContent);dialog.append(title);
  const choices=d.createElement('div');choices.className='live-break-presets';
  for(const minutes of BREAK_PRESETS){const b=d.createElement('button');b.type='button';b.className='btn';b.textContent=minutes+' min';b.setAttribute('aria-pressed',String((state()?.pauseMinutes||5)===minutes));b.onclick=()=>{dialog.close();select(minutes)};choices.append(b)}
  const addIcon=(el,name)=>{const i=d.createElement('i');i.setAttribute('data-lucide',name);i.setAttribute('aria-hidden','true');i.className='icon';el.prepend(i)};
  for(const b of choices.children)addIcon(b,'clock');
  dialog.append(choices);const close=d.createElement('button');close.type='button';close.className='btn';close.textContent=tr('Annulla','Cancel');addIcon(close,'x');close.onclick=()=>dialog.close();dialog.append(close);
  dialog.addEventListener('close',()=>{dialog?.remove();dialog=null;button.focus?.()},{once:true});d.body.append(dialog);createIcons(dialog);dialog.showModal();
 }
 button.addEventListener('pointerdown',e=>{if(button.disabled||!e.isPrimary||e.button!==0)return;cancel();suppress=false;try{button.setPointerCapture(e.pointerId)}catch{}hold=win.setTimeout(()=>{hold=null;if(state()?.pauseUntil)return;suppress=true;menu()},450)});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,()=>{if(type!=='pointerup'&&hold!==null)suppress=true;cancel()});
 button.addEventListener('click',e=>{if(suppress){suppress=false;e.preventDefault();return}if(!button.disabled)toggle()});
 button.addEventListener('contextmenu',e=>{e.preventDefault();cancel();suppress=true;menu()});
 button.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.shiftKey){e.preventDefault();menu()}else if(e.key==='Escape')cancel()});
 return {cancel,close(){cancel();if(dialog?.open)dialog.close();else dialog?.remove()}};
}

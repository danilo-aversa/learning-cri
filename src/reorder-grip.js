import {h as defaultH,icon as defaultIcon} from './ui-dom.js?v=1';
// Own the pointer lifecycle; domain code owns targets, permissions and mutations.
export function createReorderGrip({h=defaultH,icon=defaultIcon,label,className='',enabled=()=>true,findTarget,onMove=()=>{},onDrop,onClear=()=>{}}){
 if(typeof findTarget!=='function'||typeof onDrop!=='function')throw Error('reorder target and drop callbacks are required');
 let drag=null;
 const matching=e=>drag?.pointer===e.pointerId;
 const clear=()=>{if(!drag)return;drag=null;onClear(grip)};
 const release=e=>{try{clear()}finally{if(grip.hasPointerCapture(e.pointerId))grip.releasePointerCapture(e.pointerId)}};
 const grip=h('span',{class:'studio-grip'+(className?' '+className:''),title:label,'aria-hidden':'true',
  onPointerDown:e=>{if(drag||!enabled()||!e.isPrimary||e.button!==0)return;e.preventDefault();e.stopPropagation();drag={pointer:e.pointerId,x:e.clientX,y:e.clientY,moved:false};grip.setPointerCapture(e.pointerId)},
  onPointerMove:e=>{if(!matching(e))return;if(!enabled()){release(e);return}if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;drag.moved=true;onMove(e,grip)},
  onPointerUp:e=>{if(!matching(e))return;let target=null;try{target=drag.moved&&enabled()?findTarget(e,grip):null}finally{release(e)}if(target!==null&&target!==undefined&&enabled())onDrop(target,grip)},
  onPointerCancel:e=>{if(matching(e))release(e)},onLostPointerCapture:e=>{if(matching(e))clear()}
 },icon('grip-vertical'));
 return grip;
}

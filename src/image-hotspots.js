import {createIcons} from './icons.js';
let detailSerial=0;
export function parseHotspots(raw,{bi,id,fail}){
 if(raw===undefined)return undefined;
 if(!Array.isArray(raw)||raw.length>20)fail();
 const seen=new Set();return raw.map(x=>{
  if(!x||!id(x.id)||seen.has(x.id)||![x.x,x.y].every(v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1))fail();
  seen.add(x.id);let fields;
  if(x.fields!==undefined){if(!Array.isArray(x.fields)||x.fields.length>8)fail();fields=x.fields.map(f=>{if(!f||!f.label||!f.value)fail();return {label:bi(f.label),value:bi(f.value)}})}
  return {id:x.id,x:x.x,y:x.y,title:bi(x.title),text:bi(x.text),...(fields!==undefined?{fields}:{})};
 });
}
export function normalizedPoint(x,y,rect){
 if(!rect||rect.width<=0||rect.height<=0)return {x:.5,y:.5};
 const clamp=v=>Math.max(0,Math.min(1,Math.round(v*10000)/10000));
 return {x:clamp((x-rect.left)/rect.width),y:clamp((y-rect.top)/rect.height)};
}
export function positionMarker(el,p){el.style.left=(p.x*100)+"%";el.style.top=(p.y*100)+"%";return el}
export function renderHotspotImage(b,{h,loc,icon,language,sourceDisclosure,printing=false}){
 const tr=(it,en)=>language==="en"?en:it,buttons=[],indexButtons=[];
 const data=p=>h("dl",{class:"hotspot-fields"},(p.fields||[]).map(f=>[h("dt",{},loc(f.label)),h("dd",{},loc(f.value))]));
 let active=-1,origin=null;
 const detailId="hotspot-detail-"+(++detailSerial),detail=h("section",{id:detailId,class:"hotspot-detail",hidden:true,"aria-live":"polite"});
 const markers=b.hotspots.map((p,i)=>{
  const attrs={class:"image-hotspot-marker","aria-label":(i+1)+". "+loc(p.title)};
  const mark=printing?h("span",attrs,i+1):h("button",{...attrs,type:"button","aria-pressed":"false","aria-expanded":"false","aria-controls":detailId,onClick:e=>select(i,e.currentTarget)},i+1);
  buttons.push(mark);return positionMarker(mark,p);
 });
 function sync(){for(const list of [buttons,indexButtons])list.forEach((v,i)=>{v.setAttribute("aria-expanded",String(i===active));v.setAttribute("aria-pressed",String(i===active))})}
 function dismiss(restore=false){const prev=origin;active=-1;origin=null;detail.hidden=true;detail.replaceChildren();sync();if(restore&&prev?.isConnected)prev.focus({preventScroll:true})}
 function select(i,trigger){
  if(active===i){dismiss(true);return}
  active=i;origin=trigger;sync();const p=b.hotspots[i];
  const close=h("button",{type:"button",class:"btn studio-icon-button hotspot-close","aria-label":tr("Chiudi","Close"),onClick:()=>dismiss(true)},icon("x"));
  detail.replaceChildren(h("div",{class:"hotspot-detail-head"},h("span",{class:"hotspot-detail-number","aria-hidden":"true"},i+1),h("strong",{},loc(p.title)),close),
   loc(p.text)?h("p",{},loc(p.text)):null,p.fields?.length?data(p):null);
  detail.hidden=false;createIcons(detail);
  // Do not move focus or scroll the map during exploration. Escape returns to the activating control.
 }
 const img=h("img",{src:b.src,alt:loc(b.alt),loading:printing?"eager":"lazy"});
 const map=h("div",{class:"image-hotspot-map"},img,markers);
 const list=printing?h("ol",{class:"content-list hotspot-index"},b.hotspots.map((p,i)=>h("li",{},h("strong",{},(i+1)+". "+loc(p.title)),h("p",{},loc(p.text)),p.fields?.length?data(p):null))):h("div",{class:"hotspot-choices",role:"group","aria-label":tr("Punti dell’immagine","Image points")},b.hotspots.map((p,i)=>{
  const btn=h("button",{type:"button",class:"btn hotspot-choice","aria-pressed":"false","aria-expanded":"false","aria-controls":detailId,"aria-label":(i+1)+". "+loc(p.title),onClick:e=>select(i,e.currentTarget)},h("span",{class:"hotspot-choice-number","aria-hidden":"true"},i+1),h("span",{},loc(p.title)));indexButtons.push(btn);return btn;
 }));
 return h("figure",{class:"reader-image visual-image stack compact",onKeydown:printing?null:e=>{if(e.key==="Escape"&&active>=0){e.stopPropagation();dismiss(true)}}},map,h("figcaption",{class:"small"},loc(b.caption)),list,printing?null:detail,sourceDisclosure?.(b.source));
}

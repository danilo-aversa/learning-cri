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
 const tr=(it,en)=>language==="en"?en:it,buttons=[];
 const data=p=>h("dl",{class:"hotspot-fields"},(p.fields||[]).map(f=>[h("dt",{},loc(f.label)),h("dd",{},loc(f.value))]));
 let active=-1,card=null;
 const markers=b.hotspots.map((p,i)=>{
  const attrs={class:"image-hotspot-marker","aria-label":(i+1)+". "+loc(p.title)};
  const mark=printing?h("span",attrs,i+1):h("button",{...attrs,type:"button","aria-expanded":"false","aria-pressed":"false","aria-haspopup":"dialog",onClick:()=>select(i)},i+1);
  buttons.push(mark);return positionMarker(mark,p);
 });
 function dismiss(restore=false){const prev=active;active=-1;card?.remove();card=null;buttons.forEach(v=>{v.setAttribute("aria-expanded","false");v.setAttribute("aria-pressed","false")});if(restore&&prev>=0)buttons[prev].focus({preventScroll:true})}
 function select(i){
  if(active===i){dismiss(true);return}dismiss();active=i;const p=b.hotspots[i],mark=buttons[i];mark.setAttribute("aria-expanded","true");mark.setAttribute("aria-pressed","true");
  const close=h("button",{type:"button",class:"btn studio-icon-button hotspot-close","aria-label":tr("Chiudi","Close"),onClick:()=>dismiss(true)},"×");
  card=h("div",{class:"hotspot-popover",role:"dialog","aria-label":loc(p.title)},h("div",{class:"hotspot-popover-head"},h("strong",{},loc(p.title)),close),h("div",{class:"hotspot-popover-body"},loc(p.text)?h("p",{},loc(p.text)):null,p.fields?.length?data(p):null));
  map.append(card);
  // Align to marker, clamp within the image on narrow screens. The card scrolls if necessary.
  const w=map.clientWidth,ht=map.clientHeight,cw=card.offsetWidth,ch=card.offsetHeight,margin=8;
  card.style.left=Math.max(margin,Math.min(w-cw-margin,p.x*w-cw/2))+"px";
  card.style.top=Math.max(margin,Math.min(ht-ch-margin,p.y*ht+18<=ht-ch-margin?p.y*ht+18:p.y*ht-ch-18))+"px";
  close.focus({preventScroll:true});
 }
 const img=h("img",{src:b.src,alt:loc(b.alt),loading:printing?"eager":"lazy"});
 const map=h("div",{class:"image-hotspot-map",onKeydown:e=>{if(e.key==="Escape"&&active>=0){e.stopPropagation();dismiss(true)}},onClick:e=>{if(active>=0&&!e.target.closest(".hotspot-popover,.image-hotspot-marker"))dismiss()}},img,markers);
 if(!printing){map.addEventListener("focusout",e=>{if(e.relatedTarget&&!map.contains(e.relatedTarget))dismiss()});img.addEventListener("load",()=>{if(active>=0)dismiss()});}
 const list=printing?h("ol",{class:"content-list hotspot-index"},b.hotspots.map((p,i)=>h("li",{},h("strong",{},(i+1)+". "+loc(p.title)),h("p",{},loc(p.text)),p.fields?.length?data(p):null))):null;
 return h("figure",{class:"reader-image visual-image stack compact"},map,h("figcaption",{class:"small"},loc(b.caption)),list,sourceDisclosure?.(b.source));
}

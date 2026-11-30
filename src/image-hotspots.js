export function parseHotspots(raw,{bi,id,fail}){
 if(raw===undefined)return undefined;
 if(!Array.isArray(raw)||raw.length>20)fail();
 const seen=new Set();return raw.map(x=>{
  if(!x||!id(x.id)||seen.has(x.id)||![x.x,x.y].every(v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1))fail();
  seen.add(x.id);return {id:x.id,x:x.x,y:x.y,title:bi(x.title),text:bi(x.text)};
 });
}
export function normalizedPoint(x,y,rect){
 if(!rect||rect.width<=0||rect.height<=0)return {x:.5,y:.5};
 const clamp=v=>Math.max(0,Math.min(1,Math.round(v*10000)/10000));
 return {x:clamp((x-rect.left)/rect.width),y:clamp((y-rect.top)/rect.height)};
}
export function positionMarker(el,p){el.style.left=(p.x*100)+"%";el.style.top=(p.y*100)+"%";return el}
export function renderHotspotImage(b,{h,loc,icon,language,sourceDisclosure,printing=false}){
 const tr=(it,en)=>language==="en"?en:it,details=h("div",{class:"visual-detail hotspot-detail","aria-live":"polite",hidden:true}),buttons=[];
 const markers=b.hotspots.map((p,i)=>{
  const attrs={class:"image-hotspot-marker","aria-label":(i+1)+". "+loc(p.title)};
  const mark=printing?h("span",attrs,i+1):h("button",{...attrs,type:"button","aria-pressed":"false",onClick:()=>select(i)},i+1);
  buttons.push(mark);return positionMarker(mark,p);
 });
 function select(i){const on=buttons[i].getAttribute("aria-pressed")!=="true";buttons.forEach((v,j)=>v.setAttribute("aria-pressed",String(on&&i===j)));details.hidden=!on;details.replaceChildren(on?h("strong",{},loc(b.hotspots[i].title)):null,on?h("p",{},loc(b.hotspots[i].text)):null)}
 const img=h("img",{src:b.src,alt:loc(b.alt),loading:printing?"eager":"lazy"});
 const map=h("div",{class:"image-hotspot-map"},img,markers);
 const list=h("ol",{class:"content-list hotspot-index"},b.hotspots.map(p=>h("li",{},h("strong",{},loc(p.title)),h("p",{},loc(p.text)))));
 const figure=h("figure",{class:"reader-image visual-image stack compact"},map,h("figcaption",{class:"small"},loc(b.caption)),printing?list:details,printing?null:h("details",{},h("summary",{},tr("Elenco dei punti","Point index")),list),sourceDisclosure?.(b.source));
 return figure;
}

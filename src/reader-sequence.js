// Ordered source data; only the visual grid positions change.
export function sequenceLayout(count,columns,rtl=false){
 const cols=Math.max(1,Math.min(count||1,Math.floor(columns)||1));
 const points=Array.from({length:count},(_,i)=>{const row=Math.floor(i/cols),offset=i%cols;return {row,col:row%2?cols-1-offset:offset}});
 const side=(a,b)=>{if(!b)return "none";if(b.row!==a.row)return b.row>a.row?"bottom":"top";return (b.col>a.col)!==rtl?"right":"left"};
 return points.map((p,i)=>({...p,inlet:side(p,points[i-1]),outlet:side(p,points[i+1])}));
}
// The continuous line follows measured marker centres, not estimated text heights.
// A cubic U-turn leaves and enters a row horizontally; single-column routes are straight.
export function sequenceRoute(points,columns,width,bend=28){
 if(!points.length)return {path:"",turns:[]};
 const fmt=n=>String(Math.round(n*1000)/1000);
 const point=p=>fmt(p.x)+" "+fmt(p.y);
 let path="M "+point(points[0]);const turns=[];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i];
  if(a.row===b.row||columns===1){path+=" L "+point(b);continue}
  const prev=points[i-2],direction=prev&&prev.row===a.row&&a.x!==prev.x?Math.sign(a.x-prev.x):(a.x>=width/2?1:-1);
  const reach=Math.max(0,Math.min(bend,direction>0?width-Math.max(a.x,b.x):Math.min(a.x,b.x)));
  const c1={x:a.x+direction*reach,y:a.y},c2={x:b.x+direction*reach,y:b.y};
  path+=" C "+point(c1)+" "+point(c2)+" "+point(b);
  turns.push({x:(a.x+b.x)/2+direction*reach*.75,y:(a.y+b.y)/2});
 }
 return {path,turns};
}
function apply(list,columns,rtl=false){
 const pieces=[...list.children],layout=sequenceLayout(pieces.length,columns,rtl);
 list.style.setProperty("--sequence-columns",String(Math.max(1,Math.min(pieces.length||1,columns))));
 list.dataset.columns=String(Math.max(1,Math.min(pieces.length||1,columns)));
 for(const [i,p] of layout.entries()){
  const el=pieces[i];el.style.gridRow=String(p.row+1);el.style.gridColumn=String(p.col+1);
  el.dataset.inlet=p.inlet;el.dataset.outlet=p.outlet;el.dataset.rowParity=p.row%2?"odd":"even";
 }
}
const NS="http://www.w3.org/2000/svg";
function svg(tag,attrs={}){const el=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el}
export function renderSequence(items,{h,label}){
 const list=h("ol",{class:"reader-sequence",role:"list","aria-label":label},items.map((text,i)=>h("li",{class:"sequence-piece"},h("span",{class:"sequence-number","aria-hidden":"true"},String(i+1)),h("span",{class:"sequence-label"},text))));
 const track=svg("svg",{class:"sequence-track","aria-hidden":"true",focusable:"false"});
 apply(list,1);
 return h("div",{class:"sequence-route"},track,list);
}
function drawTrack(list){
 const track=list.parentElement?.querySelector(".sequence-track"),rect=list.getBoundingClientRect(),width=list.clientWidth,height=list.clientHeight;
 if(!track||!width||!height||!rect.width||!rect.height)return;
 const sx=width/rect.width,sy=height/rect.height;
 const points=[...list.children].map((el,i)=>{
  const marker=el.querySelector(".sequence-number").getBoundingClientRect();
  return {x:(marker.left+marker.width/2-rect.left)*sx,y:(marker.top+marker.height/2-rect.top)*sy,row:Math.floor(i/Number(list.dataset.columns))};
 });
 const css=getComputedStyle(list),rem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16,bend=(parseFloat(css.getPropertyValue("--sequence-turn-reach"))||1.75)*rem;
 const route=sequenceRoute(points,Number(list.dataset.columns),width,bend);
 track.setAttribute("viewBox","0 0 "+width+" "+height);
 track.replaceChildren(svg("path",{class:"sequence-track-line",d:route.path}),...route.turns.map(t=>svg("path",{class:"sequence-turn-arrow",d:"M "+(t.x-4)+" "+(t.y-3)+" L "+t.x+" "+(t.y+2)+" L "+(t.x+4)+" "+(t.y-3)})));
}
// One observer per rendered page. Hidden print copies are measured on beforeprint.
export function mountSequences(root){
 const lists=[...root.querySelectorAll(".reader-sequence")];
 const update=list=>{
  const width=list.clientWidth;if(!width)return;
  const css=getComputedStyle(list),rem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;
  const minimum=(parseFloat(css.getPropertyValue("--sequence-min-cell"))||7.5)*rem;
  const available=Math.max(0,width-parseFloat(css.paddingLeft||0)-parseFloat(css.paddingRight||0));
  const columns=Math.max(1,Math.min(list.children.length||1,Math.floor(available/minimum))),rtl=css.direction==="rtl";
  if(list.dataset.columns!==String(columns)||list.dataset.rtl!==String(rtl)){apply(list,columns,rtl);list.dataset.rtl=String(rtl)}
  drawTrack(list);
 };
 const refresh=()=>lists.forEach(update);
 const observer=typeof ResizeObserver==="function"?new ResizeObserver(entries=>{
  const changed=new Set(entries.map(e=>e.target.closest(".reader-sequence")).filter(Boolean));changed.forEach(update)
 }):null;
 lists.forEach(list=>{observer?.observe(list);for(const piece of list.children)observer?.observe(piece)});
 window.addEventListener("resize",refresh);window.addEventListener("beforeprint",refresh);window.addEventListener("afterprint",refresh);
 refresh();
 return ()=>{observer?.disconnect();window.removeEventListener("resize",refresh);window.removeEventListener("beforeprint",refresh);window.removeEventListener("afterprint",refresh)};
}

// Ordered source data; only the visual grid positions change.
export function sequenceLayout(count,columns,rtl=false){
 const cols=Math.max(1,Math.min(count||1,Math.floor(columns)||1));
 const points=Array.from({length:count},(_,i)=>{const row=Math.floor(i/cols),offset=i%cols;return {row,col:row%2?cols-1-offset:offset}});
 const side=(a,b)=>{if(!b)return "none";if(b.row!==a.row)return b.row>a.row?"bottom":"top";return (b.col>a.col)!==rtl?"right":"left"};
 return points.map((p,i)=>({...p,inlet:side(p,points[i-1]),outlet:side(p,points[i+1])}));
}
// Balance incomplete rows without exceeding the number of columns that fit.
export function sequenceColumns(count,available,minimum){
 const capacity=Math.max(1,Math.min(count||1,Math.floor(available/minimum)));
 return Math.max(1,Math.ceil(count/Math.ceil((count||1)/capacity)));
}
// U-turns extend beyond the entire label cell before descending.
// The reserved side gutter contains both rounded corners and the direction arrow.
export function sequenceRoute(points,columns,width,bend=12){
 if(!points.length)return {path:"",turns:[],arrows:[]};
 const fmt=n=>String(Math.round(n*1000)/1000);
 const point=(x,y)=>fmt(x)+" "+fmt(y);
 let path="M "+point(points[0].x,points[0].y);const turns=[],arrows=[];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i];
  if(a.row===b.row||columns===1){path+=" L "+point(b.x,b.y);arrows.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2,angle:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI});continue}
  const prev=points[i-2],dir=prev&&prev.row===a.row&&a.x!==prev.x?Math.sign(a.x-prev.x):(a.x>=width/2?1:-1);
  const boundary=dir>0?Math.max(a.right??a.x,b.right??b.x):Math.min(a.left??a.x,b.left??b.x);
  const outer=dir>0?Math.min(width-6,boundary+bend):Math.max(6,boundary-bend);
  const radius=Math.max(0,Math.min(Math.abs(outer-boundary),bend,(b.y-a.y)/2));
  const shoulder=outer-dir*radius,k=.55228475;
  path+=" L "+point(shoulder,a.y)+" C "+point(shoulder+dir*radius*k,a.y)+" "+point(outer,a.y+radius*(1-k))+" "+point(outer,a.y+radius);
  path+=" L "+point(outer,b.y-radius)+" C "+point(outer,b.y-radius*(1-k))+" "+point(shoulder+dir*radius*k,b.y)+" "+point(shoulder,b.y)+" L "+point(b.x,b.y);
  turns.push({x:outer,y:(a.y+b.y)/2});arrows.push({x:outer,y:(a.y+b.y)/2,angle:90});
 }
 return {path,turns,arrows};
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
export function renderSequence(items,{h,label,editCell=null}){
 const list=h("ol",{class:"reader-sequence",role:"list","aria-label":label},items.map((text,i)=>h("li",{class:"sequence-piece"},h("span",{class:"sequence-number","aria-hidden":"true"},String(i+1)),h("span",{class:"sequence-label"},editCell?editCell(text,i):text))));
 const track=svg("svg",{class:"sequence-track","aria-hidden":"true",focusable:"false"});
 apply(list,1);
 return h("div",{class:"sequence-route"},track,list);
}
function drawTrack(list){
 const track=list.parentElement?.querySelector(".sequence-track"),rect=list.getBoundingClientRect(),width=list.clientWidth,height=list.clientHeight;
 if(!track||!width||!height||!rect.width||!rect.height)return;
 const sx=width/rect.width,sy=height/rect.height;
 const points=[...list.children].map((el,i)=>{
  const marker=el.querySelector(".sequence-number").getBoundingClientRect(),cell=el.getBoundingClientRect();
  return {x:(marker.left+marker.width/2-rect.left)*sx,y:(marker.top+marker.height/2-rect.top)*sy,left:(cell.left-rect.left)*sx,right:(cell.right-rect.left)*sx,row:Math.floor(i/Number(list.dataset.columns))};
 });
 const css=getComputedStyle(list),rem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16,bend=(parseFloat(css.getPropertyValue("--sequence-turn-reach"))||.75)*rem;
 const route=sequenceRoute(points,Number(list.dataset.columns),width,bend);
 track.setAttribute("viewBox","0 0 "+width+" "+height);
 track.replaceChildren(svg("path",{class:"sequence-track-line",d:route.path}),...route.arrows.map(t=>svg("path",{class:"sequence-turn-arrow sequence-direction-arrow",d:"M -3 -4 L 2 0 L -3 4",transform:"translate("+t.x+" "+t.y+") rotate("+t.angle+")"})));
}
// One observer per rendered page. Hidden print copies are measured on beforeprint.
export function mountSequences(root){
 const lists=[...root.querySelectorAll(".reader-sequence")];
 const update=list=>{
  const width=list.clientWidth;if(!width)return;
  const css=getComputedStyle(list),rem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;
  const minimum=(parseFloat(css.getPropertyValue("--sequence-min-cell"))||7.5)*rem;
  // Use the same reserved gutter at every breakpoint so switching to one column cannot oscillate.
  const gutter=(parseFloat(css.getPropertyValue("--sequence-turn-gutter"))||1.5)*rem;
  const available=Math.max(0,width-2*gutter);
  const labels=[...list.querySelectorAll(".sequence-label")].map(el=>el.querySelector("textarea")?.value??el.textContent);
  const longest=Math.max(0,...labels.map(text=>text.trim().length));
  const cellMinimum=longest>72?Math.max(minimum,18*rem):longest>35?Math.max(minimum,12*rem):minimum;
  const columns=sequenceColumns(list.children.length,available,cellMinimum),rtl=css.direction==="rtl";
  if(list.dataset.columns!==String(columns)||list.dataset.rtl!==String(rtl)){apply(list,columns,rtl);list.dataset.rtl=String(rtl)}
  drawTrack(list);
 };
 const refresh=()=>lists.forEach(update);
 const observer=typeof ResizeObserver==="function"?new ResizeObserver(entries=>{
  const changed=new Set(entries.map(e=>e.target.closest(".reader-sequence")).filter(Boolean));changed.forEach(update)
 }):null;
 lists.forEach(list=>{observer?.observe(list);for(const piece of list.children)observer?.observe(piece)});
 const edit=e=>{const list=e.target.closest?.(".reader-sequence");if(list&&lists.includes(list))update(list)};
 root.addEventListener("input",edit);
 window.addEventListener("resize",refresh);window.addEventListener("beforeprint",refresh);window.addEventListener("afterprint",refresh);
 refresh();
 return ()=>{observer?.disconnect();root.removeEventListener("input",edit);window.removeEventListener("resize",refresh);window.removeEventListener("beforeprint",refresh);window.removeEventListener("afterprint",refresh)};
}

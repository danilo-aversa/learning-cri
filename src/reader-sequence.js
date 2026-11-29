// Ordered source data; only the visual grid positions change.
export function sequenceLayout(count,columns,rtl=false){
 const cols=Math.max(1,Math.min(count||1,Math.floor(columns)||1));
 const points=Array.from({length:count},(_,i)=>{const row=Math.floor(i/cols),offset=i%cols;return {row,col:row%2?cols-1-offset:offset}});
 const side=(a,b)=>{if(!b)return "none";if(b.row!==a.row)return b.row>a.row?"bottom":"top";return (b.col>a.col)!==rtl?"right":"left"};
 return points.map((p,i)=>({...p,inlet:side(p,points[i-1]),outlet:side(p,points[i+1])}));
}
// The inlet is a parallel offset of the outlet, not merely a translated copy.
// A wider/deeper notch keeps perpendicular spacing equal to the flat-edge gap.
export function sequencePolygon(inlet,outlet){
 const L="var(--seq-left)",R="var(--seq-right)",T="var(--seq-top)",B="var(--seq-bottom)",M="50%";
 const depth=side=>side===inlet?"var(--sequence-notch-depth)":"var(--sequence-tip-depth)";
 const half=side=>side===inlet?"var(--sequence-notch-half)":"var(--sequence-tip-half)";
 const add=(a,b)=>"calc("+a+" + "+b+")",sub=(a,b)=>"calc("+a+" - "+b+")";
 const points=[[L,T]];
 const edge=(side,make)=>{if(inlet===side||outlet===side)points.push(...make(half(side),depth(side),inlet===side))};
 edge("top",(h,d,inside)=>[[sub(M,h),T],[M,inside?add(T,d):sub(T,d)],[add(M,h),T]]);points.push([R,T]);
 edge("right",(h,d,inside)=>[[R,sub(M,h)],[inside?sub(R,d):add(R,d),M],[R,add(M,h)]]);points.push([R,B]);
 edge("bottom",(h,d,inside)=>[[add(M,h),B],[M,inside?sub(B,d):add(B,d)],[sub(M,h),B]]);points.push([L,B]);
 edge("left",(h,d,inside)=>[[L,add(M,h)],[inside?add(L,d):sub(L,d),M],[L,sub(M,h)]]);
 return "polygon("+points.map(p=>p.join(" ")).join(",")+")";
}
function apply(list,columns,rtl=false){
 const pieces=[...list.children],layout=sequenceLayout(pieces.length,columns,rtl);
 list.style.setProperty("--sequence-columns",String(Math.max(1,Math.min(pieces.length||1,columns))));
 list.dataset.columns=String(Math.max(1,Math.min(pieces.length||1,columns)));
 for(const [i,p] of layout.entries()){
  const el=pieces[i];el.style.gridRow=String(p.row+1);el.style.gridColumn=String(p.col+1);
  el.dataset.inlet=p.inlet;el.dataset.outlet=p.outlet;
  el.style.setProperty("--sequence-shape",sequencePolygon(p.inlet,p.outlet));
 }
}
export function renderSequence(items,{h,label}){
 const list=h("ol",{class:"reader-sequence",role:"list","aria-label":label},items.map((text,i)=>h("li",{class:"sequence-piece"},h("span",{class:"sequence-number","aria-hidden":"true"},String(i+1)),h("span",{class:"sequence-label"},text))));
 apply(list,1);
 return list;
}
// One observer per rendered page. Hidden print copies are measured on beforeprint.
export function mountSequences(root){
 const lists=[...root.querySelectorAll(".reader-sequence")];
 const update=list=>{
  const width=list.clientWidth;if(!width)return;
  const css=getComputedStyle(list),rem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;
  const minimum=(parseFloat(css.getPropertyValue("--sequence-min-cell"))||9.5)*rem;
  const columns=Math.max(1,Math.min(list.children.length||1,Math.floor(width/minimum))),rtl=css.direction==="rtl";
  if(list.dataset.columns!==String(columns)||list.dataset.rtl!==String(rtl)){apply(list,columns,rtl);list.dataset.rtl=String(rtl)}
 };
 const refresh=()=>lists.forEach(update);
 const observer=typeof ResizeObserver==="function"?new ResizeObserver(entries=>entries.forEach(e=>update(e.target))):null;
 lists.forEach(list=>observer?.observe(list));
 window.addEventListener("resize",refresh);window.addEventListener("beforeprint",refresh);window.addEventListener("afterprint",refresh);
 refresh();
 return ()=>{observer?.disconnect();window.removeEventListener("resize",refresh);window.removeEventListener("beforeprint",refresh);window.removeEventListener("afterprint",refresh)};
}

// One dataset, multiple representations. SVG geometry is derived, never authored.
const NS="http://www.w3.org/2000/svg";
// Use readable tick increments rather than arbitrary quarters of the data maximum.
export function lineChartScale(values){
 const max=Math.max(0,...values);
 if(!max)return {max:1,ticks:[0,1]};
 if(max<1e-12)return {max,ticks:[0,max]};
 const raw=max/4,power=10**Math.floor(Math.log10(raw));
 const integer=values.every(Number.isInteger);
 const step=Math.max(integer?1:0,[1,2,2.5,5,10].map(n=>n*power).find(n=>n>=raw)||power*10);
 const count=Math.ceil(max/step-1e-10);
 return {max:step*count,ticks:Array.from({length:count+1},(_,i)=>Number((i*step).toPrecision(12)))};
}
export function chartGeometry(values,mode){
 const max=mode==="line"?lineChartScale(values).max:(Math.max(0,...values)||1),sum=values.reduce((n,x)=>n+x,0);
 if(mode==="line")return values.map((v,i)=>({x:values.length===1?150:30+i*240/(values.length-1),y:145-115*v/max}));
 if(mode==="pie"){let start=-Math.PI/2;return values.map(v=>{const angle=sum?2*Math.PI*v/sum:0;const out={start,end:start+angle,ratio:sum?v/sum:0};start+=angle;return out})}
 return values.map(v=>100*v/max);
}
// Short categorical labels are associated directly with the plotted points.
// Use numbered keys only when the horizontal space cannot fit the authored labels.
export function chartAxisLabels(labels){
 const gap=labels.length<=1?240:240/(labels.length-1);
 return labels.every(x=>x.trim()&&[...x].length*5.5+8<=gap&&[...x].length<=12)?labels:null;
}
export function renderChartGraphic(b,{h,loc,language}){
 const tr=(it,en)=>language==="en"?en:it,number=n=>new Intl.NumberFormat(language==="en"?"en":"it",{maximumFractionDigits:4}).format(n);
 const percent=n=>new Intl.NumberFormat(language==="en"?"en":"it",{style:"percent",maximumFractionDigits:1}).format(n);
 const mode=b.mode||"bar",values=b.items.map(x=>x.value),geometry=chartGeometry(values,mode),axisLabels=mode==="line"?chartAxisLabels(b.items.map(x=>loc(x.label))):null,numbered=mode==="pie"&&b.items.length>6;
 if(mode==="bar")return h("ul",{class:"visual-bars"},b.items.map((x,i)=>{const fill=h("span",{class:"visual-bar-fill","aria-hidden":"true"});fill.style.inlineSize=geometry[i]+"%";return h("li",{},h("div",{class:"visual-bar-label"},h("span",{},loc(x.label)),h("strong",{},number(x.value)+" "+loc(b.unit))),h("div",{class:"visual-bar-track","aria-hidden":"true"},fill))}));
 const svg=(tag,attrs={},text=null)=>{const el=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));if(text!==null)el.textContent=text;return el};
 const root=svg("svg",{viewBox:"0 0 300 180",class:"reader-chart-svg",role:"img","aria-label":loc(b.title)});
 const palette=["var(--accent)","var(--chart-blue)","var(--chart-amber)","var(--chart-green)","var(--chart-purple)","var(--chart-neutral)"];
 if(mode==="line"){
  const {max,ticks}=lineChartScale(values);
  const tickFormat=new Intl.NumberFormat(language==="en"?"en":"it",{notation:"compact",maximumFractionDigits:2});
  for(const tick of ticks){const y=145-115*tick/max;root.append(svg("line",{x1:30,y1:y,x2:270,y2:y,stroke:"var(--border)","stroke-width":.6}),svg("text",{x:25,y:y+3,"text-anchor":"end","font-size":8,fill:"currentColor"},Math.abs(tick)>=1000?tickFormat.format(tick):number(tick)))}
  root.append(svg("polyline",{points:geometry.map(p=>p.x+","+p.y).join(" "),fill:"none",stroke:"var(--accent)","stroke-width":2.5,"stroke-linejoin":"round"}));
  geometry.forEach((p,i)=>{const label=axisLabels?.[i]??String(i+1);const point=svg("circle",{cx:p.x,cy:p.y,r:3.5,fill:"var(--accent)"});point.append(svg("title",{},loc(b.items[i].label)+": "+number(values[i])+" "+loc(b.unit)));root.append(point,svg("text",{class:"chart-axis-label",x:p.x,y:160,"text-anchor":i===0&&geometry.length>1?"start":i===geometry.length-1&&geometry.length>1?"end":"middle",fill:"currentColor"},label))});
 }else{
  if(!values.some(v=>v>0))return h("p",{class:"muted"},tr("Inserisci almeno un valore positivo.","Enter at least one positive value."));
  geometry.forEach((p,i)=>{if(!p.ratio)return;const color=palette[i%palette.length];const pt=a=>[150+65*Math.cos(a),90+65*Math.sin(a)].join(" ");
   const wedge=p.ratio>=.999999?svg("circle",{cx:150,cy:90,r:65,fill:color}):svg("path",{d:"M 150 90 L "+pt(p.start)+" A 65 65 0 "+(p.ratio>.5?1:0)+" 1 "+pt(p.end)+" Z",fill:color,stroke:"var(--surface)","stroke-width":1});
   wedge.append(svg("title",{},loc(b.items[i].label)+": "+percent(p.ratio)));root.append(wedge);
   if(numbered&&p.ratio>=.035){const mid=(p.start+p.end)/2;root.append(svg("text",{class:"chart-slice-number",x:150+45*Math.cos(mid),y:90+45*Math.sin(mid)+3,"text-anchor":"middle"},String(i+1)))}
  });
 }
 return h("div",{class:"reader-chart"},root,h("ul",{class:"reader-chart-legend","data-numbered":String(numbered)},b.items.map((x,i)=>h("li",{},h("span",{class:"reader-chart-marker","data-series":String(mode==="line"?0:i%palette.length)},numbered||mode==="line"&&!axisLabels?String(i+1):null),h("span",{},loc(x.label)),h("strong",{},number(x.value)+" "+loc(b.unit)+(mode==="pie"?" ("+percent(geometry[i].ratio)+")":""))))));
}

// Projection-specific visual primitives. Reader geometry/math helpers are shared,
// but no Reader widget, interactive control or generated instructional text is used.
import {renderEquation,formulaSymbols} from './formula-expression.js?v=0.5.87';
import {calculateFormula} from './reader-visual-schema.js?v=0.5.87';
import {renderProjectionDiagram} from './diagram-view.js?v=editorial1';
export const GRAPHIC_TYPES=Object.freeze(['timeline','hierarchy','flowchart','diagram','site-plan','formula','bar-chart']);
const palette=['#B51D35','#245E87','#BD771A','#287A62','#7655A3','#454F62','#DF6679','#408DAD','#A94E15','#57A98A','#A48BC6','#6C788D','#8C122A','#173D5D','#85500B','#19533E'];
let serial=0;
function svgFactory(ctx){
 if(ctx.svg)return ctx.svg;
 return (tag,attrs={},...children)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))if(v!==null&&v!==undefined)e.setAttribute(k,String(v));for(const c of children.flat(Infinity))if(c!=null&&c!==false)e.append(c instanceof Node?c:document.createTextNode(String(c)));return e};
}
export function renderProjectionGraphic(b,ctx,frame={}){
 const {h,loc,language,icon}=ctx,L=x=>typeof x==='string'?x:loc(x)||'',tr=(it,en)=>language==='en'?en:it;
 const S=svgFactory(ctx),number=n=>new Intl.NumberFormat(language==='en'?'en':'it',{maximumFractionDigits:4}).format(n);
 const title=x=>h('h3',{class:'live-v2-component-title'},L(x));
 const wrap=(type,children)=>h('section',{class:'live-e-graphic live-e-'+type,'data-graphic':type},title(b.title),frame.variant==='overview'?h('p',{class:'live-e-overview-label'},tr('Vista d’insieme · dettagli nelle slide successive','Overview · details on the following slides')):null,children);
 const entry=(n,cls='')=>h('div',{class:'live-e-node '+cls},h('strong',{},L(n.title)),L(n.text)?h('p',{},L(n.text)):null);
 const totalText=x=>L(x.title).length+L(x.text).length+L(x.date).length;
 const edgeKind=k=>({hierarchy:tr('Gerarchia','Hierarchy'),directed:tr('Diretto','Directed'),indirect:tr('Indiretto','Indirect'),relation:tr('Relazione','Relation'),bidirectional:tr('Bidirezionale','Bidirectional')})[k]||k||'';
 if(frame.variant==='graph-detail')return wrap('graph-detail',h('ol',{class:'live-e-graph-detail'},frame.records.map(r=>r.node?h('li',{},h('span',{class:'live-e-index'},r.number),entry(r.node)):h('li',{},h('span',{class:'live-e-index'},r.from+' → '+r.to),h('div',{},h('strong',{},L(r.fromTitle)+' → '+L(r.toTitle)),h('p',{},[edgeKind(r.edge.kind),L(r.edge.label)].filter(Boolean).join(' · ')))))));
 if(b.type==='timeline'){
  const horizontal=b.items.length<=4&&b.items.every(x=>totalText(x)<=180&&L(x.date).split(/\s+/u).every(w=>w.length<=18))&&frame.variant!=='vertical';
  return wrap('timeline',h('ol',{class:'live-e-timeline-track','data-axis':horizontal?'horizontal':'vertical','data-count':b.items.length},b.items.map((x,i)=>h('li',{},h('div',{class:'live-e-date'},L(x.date)),h('span',{class:'live-e-timeline-dot','aria-hidden':'true'},x.icon&&icon?icon(x.icon):null),h('div',{class:'live-e-timeline-entry'},h('strong',{},L(x.title)),h('p',{},L(x.text)))))));
 }
 if(b.type==='hierarchy'){
  let serialNode=0;const node=(n,depth=0)=>h('li',{class:'live-e-tree-branch','data-depth':depth},frame.variant==='overview'?h('div',{class:'live-e-tree-node live-e-overview-node'},h('strong',{},++serialNode)):entry(n,'live-e-tree-node'),n.children?.length?h('ul',{class:'live-e-tree-children'},n.children.map(x=>node(x,depth+1))):null);
  return wrap('hierarchy',h('ul',{class:'live-e-tree'},node(b.root)));
 }
 if(b.type==='diagram')return wrap('diagram',renderProjectionDiagram(b,ctx));
 if(b.type==='flowchart'){
  // Historical graph: rank by shortest distance from the authored start. Keep every
  // edge/label, including cycles. Dense cases use an explicit connection index.
  const byId=new Map(b.nodes.map(n=>[n.id,n])),rank=new Map([[b.start,0]]),queue=[b.start];
  for(let i=0;i<queue.length;i++){const n=byId.get(queue[i]);for(const e of n.next||[]){if(!rank.has(e.to)){rank.set(e.to,rank.get(n.id)+1);queue.push(e.to)}}}
  const groups=[];for(const n of b.nodes){const r=rank.get(n.id)??0;(groups[r]??=[]).push(n)}
  const edges=b.nodes.flatMap(n=>(n.next||[]).map(e=>({...e,from:n.id})));
  const edgeList=h('ol',{class:'live-e-flow-edges'},edges.map(e=>h('li',{},h('strong',{},L(byId.get(e.from)?.title)),h('span',{},' → '),h('strong',{},L(byId.get(e.to)?.title)),L(e.label)?h('p',{},L(e.label)):null)));
  // A full SVG is used for compact flows. Large/cyclic or long-label paths retain
  // all original nodes and links as a two-column connection map rather than overlap.
  if(groups.length>4||Math.max(...groups.map(g=>g.length))>3||edges.some(e=>rank.get(e.to)!==rank.get(e.from)+1)||b.nodes.some(n=>totalText(n)>65)||edges.some(e=>L(e.label).length>18)){
   return wrap('flowchart',h('div',{class:'live-e-flow-index'},h('ol',{class:'live-e-flow-nodes'},b.nodes.map(n=>h('li',{},entry(n)))),edgeList));
  }
  const pos=new Map,cols=groups.length,rows=Math.max(...groups.map(g=>g.length)),w=1080,hh=Math.max(210,rows*124),nw=Math.min(240,(w-32)/cols-35),nh=100;
  groups.forEach((g,c)=>g.forEach((n,r)=>pos.set(n.id,{x:(c+.5)*w/cols-nw/2,y:(r+.5)*hh/g.length-nh/2})));
  const marker='live-flow-'+(++serial);
  const lines=edges.map(e=>{const a=pos.get(e.from),z=pos.get(e.to),x=a.x+nw,y=a.y+nh/2,xx=z.x,yy=z.y+nh/2,mid=(x+xx)/2;return S('g',{},S('path',{d:'M '+x+' '+y+' H '+mid+' V '+yy+' H '+xx,fill:'none',stroke:'var(--e-red)','stroke-width':2,'marker-end':'url(#'+marker+')'}),L(e.label)?S('text',{x:mid,y:(y+yy)/2-8,'text-anchor':'middle','font-size':16,fill:'var(--e-ink)',class:'live-e-edge-label'},L(e.label)):null)});
  const lineWrap=(s,max)=>{const result=[];for(const word of s.split(/\s+/)){const last=result.at(-1);if(last&&last.length+word.length+1<=max)result[result.length-1]+=' '+word;else result.push(word)}return result};
  const nodes=b.nodes.map(n=>{const p=pos.get(n.id),titles=lineWrap(L(n.title),Math.floor(nw/10)),body=lineWrap(L(n.text),Math.floor(nw/8));const lines=[...titles.map(t=>[t,18,700]),...body.map(t=>[t,15,400])];return S('g',{},S('rect',{x:p.x,y:p.y,width:nw,height:nh,rx:10,fill:n.id===b.start?'var(--e-solid,#B51D35)':'var(--e-pink)',stroke:'var(--e-red)','stroke-width':1.5}),...lines.map(([s,size,weight],i)=>S('text',{x:p.x+nw/2,y:p.y+nh/2+(i-(lines.length-1)/2)*19+5,'text-anchor':'middle','font-size':size,'font-weight':weight,fill:n.id===b.start?'var(--e-on-solid,#FFFFFF)':'var(--e-red-deep)'},s)))});
  return wrap('flowchart',S('svg',{viewBox:'0 0 '+w+' '+hh,class:'live-e-flow-svg',role:'img','aria-label':L(b.title)},S('defs',{},S('marker',{id:marker,markerWidth:6,markerHeight:6,refX:5,refY:3,orient:'auto',markerUnits:'strokeWidth'},S('path',{d:'M0 0 L6 3 L0 6Z',fill:'var(--e-red)'}))),lines,nodes));
 }
 if(b.type==='site-plan'){
  const original=frame.original?.zones||b.zones,shown=new Set(b.zones.map(z=>z.id));
  const zones=original.map((z,i)=>{const e=h('div',{class:'live-e-zone','data-zone':String(i%palette.length+1),'data-zone-active':String(shown.has(z.id))},h('span',{},i+1));e.style.gridColumn=z.col+' / span '+z.w;e.style.gridRow=z.row+' / span '+z.h;return e});
  const grid=h('div',{class:'live-e-plan-map','aria-label':L(b.title)},zones);grid.style.gridTemplateColumns='repeat('+b.cols+',minmax(0,1fr))';grid.style.gridTemplateRows='repeat('+b.rows+',minmax(0,1fr))';
  return wrap('site-plan',h('div',{class:'live-e-plan'},h('div',{},grid,h('p',{class:'live-e-caption'},L(b.caption))),h('ol',{class:'live-e-plan-legend'},b.zones.map((z,i)=>h('li',{},h('span',{class:'live-e-index'},(frame.offset||0)+i+1),entry(z))))));
 }
 if(b.type==='formula'){
  const value=calculateFormula(b.operation,b.variables.map(x=>x.value),b.expression,formulaSymbols(b));
  return wrap('formula',h('div',{class:'live-e-formula-body'},L(b.text)?h('p',{},L(b.text)):null,renderEquation(b,{h,loc:L}),h('div',{class:'live-e-formula-vars','data-count':b.variables.length},b.variables.map((x,i)=>h('div',{},h('span',{},x.symbol&&x.symbol!==L(x.label)?x.symbol+' · '+L(x.label):L(x.label)),h('strong',{},number(x.value)+' '+L(x.unit))))),h('div',{class:'live-e-formula-result'},h('span',{},L(b.resultLabel)),h('strong',{},value===null?tr('Non definito','Undefined'):number(value)+' '+L(b.unit)))));
 }
 if(b.type==='bar-chart'){
  const mode=b.mode||'bar',items=b.items,all=frame.original?.items||items,offset=frame.offset||0,max=Math.max(1,...all.map(x=>x.value)),sum=all.reduce((n,x)=>n+x.value,0),unit=L(b.unit);
  const value=x=>number(x.value)+(unit?' '+unit:'');
  if(mode==='bar')return wrap('chart',h('ol',{class:'live-e-bars','data-chart-mode':'bar'},items.map(x=>{const fill=h('span',{class:'live-e-bar-fill','aria-hidden':'true'});fill.style.width=100*x.value/max+'%';return h('li',{},h('span',{class:'live-e-bar-label'},L(x.label)),h('div',{class:'live-e-bar-track'},fill),h('strong',{},value(x)))})));
  const legend=h('ol',{class:'live-e-chart-legend'},items.map((x,i)=>h('li',{},h('span',{class:'live-e-legend-index','data-series':offset+i},offset+i+1),h('span',{},L(x.label)),h('strong',{},value(x)+(mode==='pie'?' · '+number(sum?100*x.value/sum:0)+'%':'')))));
  let picture;
  if(mode==='line'){
   const points=all.map((x,i)=>({x:all.length===1?285:110+i*385/(all.length-1),y:280-x.value/max*230}));
   picture=S('svg',{viewBox:'0 0 540 330',role:'img','aria-label':L(b.title),class:'live-e-chart-svg'},Array.from({length:5},(_,i)=>{const y=280-i*230/4;return S('g',{},S('line',{x1:110,y1:y,x2:495,y2:y,stroke:'var(--e-line)','stroke-width':1}),S('text',{x:102,y:y+5,'text-anchor':'end','font-size':15,fill:'var(--e-ink)'},number(max*i/4)))}),S('polyline',{points:points.map(p=>p.x+','+p.y).join(' '),fill:'none',stroke:'var(--e-red)','stroke-width':4,'stroke-linejoin':'round'}),points.map((p,i)=>S('g',{},S('circle',{cx:p.x,cy:p.y,r:5,fill:'var(--e-red)'}),S('text',{x:p.x,y:307,'text-anchor':'middle','font-size':15,fill:'var(--e-ink)'},i+1))));
  }else{
   let angle=-Math.PI/2;const pt=a=>[270+132*Math.cos(a),164+132*Math.sin(a)].join(' ');
   picture=S('svg',{viewBox:'0 0 540 330',role:'img','aria-label':L(b.title),class:'live-e-chart-svg'},all.map((x,i)=>{const frac=sum?x.value/sum:0,start=angle;angle+=2*Math.PI*frac;if(!frac)return null;if(frac>=.999999)return S('circle',{cx:270,cy:164,r:132,fill:palette[i]});return S('path',{d:'M270 164 L '+pt(start)+' A132 132 0 '+(frac>.5?1:0)+' 1 '+pt(angle)+' Z',fill:palette[i],stroke:'var(--e-paper,#FFFFFF)','stroke-width':2})}));
  }
  return wrap('chart',h('div',{class:'live-e-chart-split','data-chart-mode':mode},picture,legend));
 }
 throw Error('Unsupported projection graphic: '+b.type);
}

import {nodeShape} from "./diagram-model.js?v=0.5.32";
// Logical grid: one cell = 1rem in the view. Pure deterministic geometry.
export const GRID=16;
export const NODE_FONT=14, BODY_FONT=12;
const even=n=>Math.ceil(n/2)*2;
const vector={top:[0,-1],right:[1,0],bottom:[0,1],left:[-1,0]};
const defaultMeasure=(s,size)=>Array.from(s).reduce((n,c)=>n+(c===" "?0.35:/[MW@#%]/.test(c)?0.9:/[ilI.,!]/.test(c)?0.32:0.65)*size,0);
export function wrapText(text,width,size,measure=defaultMeasure,bold=false){
 const result=[];
 for(const paragraph of String(text??"").split(/\r?\n/)){
  let line="";
  for(const word of paragraph.split(/\s+/).filter(Boolean)){
   if(measure(word,size,bold)>width){
    if(line){result.push(line);line=""}
    for(const c of Array.from(word)){if(line&&measure(line+c,size,bold)>width){result.push(line);line=""}line+=c}
   }else if(line&&measure(line+" "+word,size,bold)>width){result.push(line);line=word}
   else line+=(line?" ":"")+word;
  }
  if(line||!paragraph.trim())result.push(line);
 }
 return result;
}
export function measureNode(node,language="it",measure=defaultMeasure){
 const title=node.title[language]||node.title.it||node.title.en||"…",text=node.text?.[language]||"";
 const shape=nodeShape(node),decision=shape==="diamond",ellipse=shape==="ellipse",factor=decision?0.48:ellipse?0.68:0.86;
 const longest=Math.max(measure(title,NODE_FONT,true),measure(text,BODY_FONT,false));
 const w=Math.min(decision?24:20,Math.max(decision?14:10,even((Math.min(longest,200)+24)/factor/GRID)));
 const width=w*GRID*factor;
 const titleLines=wrapText(title,width,NODE_FONT,measure,true),textLines=text?wrapText(text,width,BODY_FONT,measure):[];
 const content=titleLines.length*20+textLines.length*17+(textLines.length?5:0)+(node.icon?28:0)+16;
 const h=Math.max(decision?8:ellipse?6:4,even(content/(decision?0.46:ellipse?0.68:1)/GRID));
 return {w,h,titleLines,textLines};
}
const overlaps=(a,b,gap=2)=>a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y;
export function layoutDiagram(diagram,language="it",measure=defaultMeasure){
 const boxes=[];
 for(const n of diagram.nodes){
  const localSize=measureNode(n,language,measure),otherSize=measureNode(n,language==="it"?"en":"it",measure);
  const size={...localSize,w:Math.max(localSize.w,otherSize.w),h:Math.max(localSize.h,otherSize.h)};
  const base={...n,...size},valid=(x,y)=>x>=0&&y>=0&&x<=96&&y<=96&&!boxes.some(b=>overlaps({...base,x,y},b));
  let pos=null;
  for(let r=0;r<=192&&!pos;r++){
   for(let dx=-r;dx<=r&&!pos;dx++){const dy=r-Math.abs(dx);for(const sy of dy?[dy,-dy]:[0]){const x=n.x+dx,y=n.y+sy;if(valid(x,y)){pos={x,y};break}}}
  }
  if(!pos)throw Error("Diagram too dense");
  boxes.push({...base,...pos});
 }
 return boxes;
}
export function port(box,side){return {x:box.x+(side==="left"?0:side==="right"?box.w:box.w/2),y:box.y+(side==="top"?0:side==="bottom"?box.h:box.h/2)}}
function outside(p,side){const [dx,dy]=vector[side];return {x:p.x+dx,y:p.y+dy}}
const key=(x,y,d)=>x+","+y+","+d;
class Heap{
 a=[];
 push(v){const a=this.a;a.push(v);let i=a.length-1;while(i){const p=(i-1)>>1;if(a[p].f<=v.f)break;a[i]=a[p];i=p}a[i]=v}
 pop(){const a=this.a,top=a[0],v=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&a[j+1].f<a[j].f)j++;if(a[j].f>=v.f)break;a[i]=a[j];i=j}a[i]=v}return top}
}
function compress(points){const out=[];for(const p of points){const b=out.at(-1),a=out.at(-2);if(b&&p.x===b.x&&p.y===b.y)continue;if(a&&b&&((a.x===b.x&&b.x===p.x)||(a.y===b.y&&b.y===p.y)))out.pop();out.push(p)}return out}
const segmentKey=(a,b)=>a.x<b.x||a.x===b.x&&a.y<b.y?a.x+","+a.y+":"+b.x+","+b.y:b.x+","+b.y+":"+a.x+","+a.y;
export function routeDiagram(boxes,edges){
 const byId=new Map(boxes.map(b=>[b.id,b])),used=new Map();
 const minX=Math.min(...boxes.map(b=>b.x))-3,minY=Math.min(...boxes.map(b=>b.y))-3,maxX=Math.max(...boxes.map(b=>b.x+b.w))+3,maxY=Math.max(...boxes.map(b=>b.y+b.h))+3;
 const blocked=new Set();for(const b of boxes)for(let y=b.y;y<=b.y+b.h;y++)for(let x=b.x;x<=b.x+b.w;x++)blocked.add(x+","+y);
 const directions=Object.values(vector);
 return edges.map(edge=>{
  const a=byId.get(edge.from),b=byId.get(edge.to);if(!a||!b)return {...edge,points:null};
  const p=port(a,edge.fromPort),q=port(b,edge.toPort),s=outside(p,edge.fromPort),t=outside(q,edge.toPort);
  const initialDir=Object.keys(vector).indexOf(edge.fromPort),endDir=(Object.keys(vector).indexOf(edge.toPort)+2)%4;
  const heap=new Heap(),cost=new Map(),prev=new Map(),start=key(s.x,s.y,initialDir);
  const distance=(x,y)=>Math.abs(x-t.x)+Math.abs(y-t.y);
  if(blocked.has(s.x+","+s.y)||blocked.has(t.x+","+t.y))return {...edge,points:null};
  heap.push({x:s.x,y:s.y,d:initialDir,g:0,f:distance(s.x,s.y),k:start});cost.set(start,0);
  let goal=null,best=Infinity,visits=0;
  while(heap.a.length&&visits++<90000){
   const cur=heap.pop();if(cur.g!==cost.get(cur.k))continue;if(cur.f>=best)break;
   if(cur.x===t.x&&cur.y===t.y){const score=cur.g+(cur.d===endDir?0:3);if(score<best){best=score;goal=cur.k}continue}
   for(let d=0;d<4;d++){
    if((d+2)%4===cur.d)continue;
    const [dx,dy]=directions[d],x=cur.x+dx,y=cur.y+dy;if(x<minX||x>maxX||y<minY||y>maxY||blocked.has(x+","+y))continue;
    const k=key(x,y,d),g=cur.g+1+(cur.d===d?0:3)+(used.get(segmentKey(cur,{x,y}))||0)*2;
    if(g>=(cost.get(k)??Infinity))continue;cost.set(k,g);prev.set(k,cur.k);heap.push({x,y,d,g,f:g+distance(x,y),k});
   }
  }
  if(!goal)return {...edge,points:null};
  const path=[];for(let k=goal;k;k=prev.get(k)){const [x,y]=k.split(",").map(Number);path.push({x,y})}path.reverse();
  for(let i=1;i<path.length;i++){const k=segmentKey(path[i-1],path[i]);used.set(k,(used.get(k)||0)+1)}
  return {...edge,points:compress([p,...path,q])};
 });
}
export function roundedPath(points,r=.3){
 if(!points?.length)return "";
 let d="M "+points[0].x+" "+points[0].y;
 for(let i=1;i<points.length-1;i++){
  const a=points[i-1],b=points[i],c=points[i+1],ab=Math.hypot(b.x-a.x,b.y-a.y),bc=Math.hypot(c.x-b.x,c.y-b.y),z=Math.min(r,ab/2,bc/2);
  if(!ab||!bc)continue;
  d+=" L "+(b.x+(a.x-b.x)*z/ab)+" "+(b.y+(a.y-b.y)*z/ab)+" Q "+b.x+" "+b.y+" "+(b.x+(c.x-b.x)*z/bc)+" "+(b.y+(c.y-b.y)*z/bc);
 }
 return d+" L "+points.at(-1).x+" "+points.at(-1).y;
}
export function labelPoint(points){let best=null;for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],length=Math.hypot(b.x-a.x,b.y-a.y),horizontal=a.y===b.y,score=length+(horizontal?2:0);if(!best||score>best.score)best={x:(a.x+b.x)/2,y:(a.y+b.y)/2,length,horizontal,score}}return best}
export function diagramGeometry(diagram,language,measure){
 const boxes=layoutDiagram(diagram,language,measure),edges=routeDiagram(boxes,diagram.edges);
 const points=[...boxes.flatMap(b=>[{x:b.x,y:b.y},{x:b.x+b.w,y:b.y+b.h}]),...edges.flatMap(e=>e.points||[])];
 const x=Math.min(...points.map(p=>p.x))-2,y=Math.min(...points.map(p=>p.y))-2;
 return {boxes,edges,x,y,w:Math.max(...points.map(p=>p.x))-x+2,h:Math.max(...points.map(p=>p.y))-y+2};
}

/** Optional arrangement: breadth-first layers of directed edges; cycles are finite. */
export function autoArrange(diagram,language="it",measure=defaultMeasure){
 const nodes=diagram.nodes.map(n=>({...n})),ids=new Set(nodes.map(n=>n.id)),next=new Map(nodes.map(n=>[n.id,[]])),incoming=new Map(nodes.map(n=>[n.id,0]));
 for(const e of diagram.edges)if(ids.has(e.from)&&ids.has(e.to)&&["directed","indirect"].includes(e.kind)){next.get(e.from).push(e.to);incoming.set(e.to,incoming.get(e.to)+1)}
 const rank=new Map(),layers=[];
 const visit=start=>{const queue=start.filter(id=>!rank.has(id)).map(id=>[id,0]);for(let i=0;i<queue.length;i++){const [id,r]=queue[i];if(rank.has(id))continue;rank.set(id,r);(layers[r]??=[]).push(id);for(const target of next.get(id))if(!rank.has(target))queue.push([target,r+1])}};
 visit(nodes.filter(n=>incoming.get(n.id)===0).map(n=>n.id));
 for(const n of nodes)if(!rank.has(n.id))visit([n.id]);
 let y=2;
 for(const layer of layers){
  let x=2,rowHeight=0;
  for(const id of layer){const n=nodes.find(n=>n.id===id),s=measureNode(n,language,measure),other=measureNode(n,language==="it"?"en":"it",measure),w=Math.max(s.w,other.w),h=Math.max(s.h,other.h);
   if(x+w>76&&x>2){x=2;y+=rowHeight+4;rowHeight=0}
   n.x=Math.min(96,x);n.y=Math.min(96,y);x+=w+4;rowHeight=Math.max(rowHeight,h)
  }
  y+=rowHeight+4;
 }
 const result={...diagram,nodes},boxes=layoutDiagram(result,language,measure);
 for(const n of nodes){const b=boxes.find(b=>b.id===n.id);n.x=b.x;n.y=b.y}
 return result;
}

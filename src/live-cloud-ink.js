// Bounded, revision-scoped annotations and phone-only viewport geometry.
export const INK_POINTS=1600,INK_STROKES=64,INK_UNIT=1000;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function inkKey(s){return s&&s.phone==='approved'&&!s.closed&&!s.blank&&!s.pauseUntil?s.index+'/'+!!s.revealed:null}
export function normalizeInk(strokes){
 if(!Array.isArray(strokes)||strokes.length>INK_STROKES)return null;
 let count=0;const copy=[];
 for(const line of strokes){
  if(!Array.isArray(line)||line.length<2||line.length%2|| (count+=line.length/2)>INK_POINTS)return null;
  if(line.some(n=>!Number.isInteger(n)||n<0||n>INK_UNIT))return null;
  copy.push(line.slice());
 }return copy;
}
export function decodeInk(raw){
 if(typeof raw!=='string'||raw.length>18000)return null;
 try{const p=JSON.parse(raw);if(!p||p.t!=='ink'||!Number.isSafeInteger(p.n)||p.n<1||!Number.isSafeInteger(p.r)||p.r<1||typeof p.k!=='string'||!/^\d{1,4}\/(true|false)$/.test(p.k))return null;const lines=normalizeInk(p.lines);return lines?{t:'ink',n:p.n,r:p.r,k:p.k,lines}:null}catch{return null}
}
export function createInkModel(){
 let lines=[],current=null,count=0,version=0;
 function clear(){lines=[];current=null;count=0;version++}
 function trim(){while(lines.length>INK_STROKES||count>INK_POINTS){const first=lines.shift();count-=first.length/2;if(first===current)current=null}}
 function point(p){return [Math.round(clamp(p.x,0,1)*INK_UNIT),Math.round(clamp(p.y,0,1)*INK_UNIT)]}
 function begin(p){current=point(p);lines.push(current);count++;trim();version++}
 function add(p){if(!current)return;const q=point(p),n=current.length;if(Math.hypot(q[0]-current[n-2],q[1]-current[n-1])<2)return;if(count>=INK_POINTS&&lines.length===1)return;current.push(...q);count++;trim();version++}
 function end(){current=null}
 function cancel(){if(current){const i=lines.indexOf(current);if(i>=0){count-=current.length/2;lines.splice(i,1);version++}}current=null}
 function undo(){end();const last=lines.pop();if(last){count-=last.length/2;version++}}
 return {begin,add,end,cancel,clear,undo,get lines(){return lines},get version(){return version}};
}
export function paintInk(canvas,lines){
 const ctx=canvas?.getContext?.('2d');if(!ctx)return;
 const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.strokeStyle=ctx.fillStyle='#ff3344';ctx.lineWidth=5;ctx.lineCap=ctx.lineJoin='round';
 for(const line of lines||[]){const x=line[0]*w/INK_UNIT,y=line[1]*h/INK_UNIT;ctx.beginPath();
  if(line.length===2){ctx.arc(x,y,ctx.lineWidth/2,0,Math.PI*2);ctx.fill();continue}
  ctx.moveTo(x,y);for(let i=2;i<line.length;i+=2)ctx.lineTo(line[i]*w/INK_UNIT,line[i+1]*h/INK_UNIT);ctx.stroke();
 }
}
export function clampViewport(v,w,h){
 const z=clamp(v.z,1,5);return {z,x:clamp(v.x,w*(1-z),0),y:clamp(v.y,h*(1-z),0)};
}
export function pinchViewport(initial,oldCenter,newCenter,ratio,w,h){
 const z=clamp(initial.z*ratio,1,5),factor=z/initial.z;
 return clampViewport({z,x:newCenter.x-(oldCenter.x-initial.x)*factor,y:newCenter.y-(oldCenter.y-initial.y)*factor},w,h);
}
export function slidePoint(p,v,w,h){return {x:clamp((p.x-v.x)/(w*v.z),0,1),y:clamp((p.y-v.y)/(h*v.z),0,1)}}
export function connectionHealth({approved,stopped,age}){return stopped||!approved||age>=8000?'red':age>=2500?'yellow':'green'}

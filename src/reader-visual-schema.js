import {parseExpression,evaluateExpression} from "./formula-expression.js?v=0.5.87";
import {parseDiagram} from "./diagram-model.js?v=teacherflow3";
import {hasIcon} from "./icons.js?v=0.5.15";
// Reader visual components: data-only, bounded, bilingual; no HTML, SVG or executable expressions.
export const visualTypes=new Set(["timeline","hierarchy","flowchart","site-plan","formula","bar-chart","gallery","matching","ordering","diagram","reference","classification","flashcards","checklist","completion"]);
export function parseVisual(b,{bi,list,id,fail,draft=false,languages=['it','en']}){
 if(b.type==="diagram")return parseDiagram(b,{draft,languages});
 const title=bi(b.title),type=b.type,base={type,title};
 const ident=x=>{if(!id(x))fail();return x};
 const unique=(items,key="id")=>{if(new Set(items.map(x=>x[key])).size!==items.length)fail();return items};
 const finite=(x,min=0,max=1000000)=>{if(typeof x!=="number"||!Number.isFinite(x)||x<min||x>max)fail();return x};
 const entry=x=>({id:ident(x.id),title:bi(x.title),text:bi(x.text)});
 const image=x=>{if(!(draft&&x.src==="")&&(typeof x.src!=="string"||x.src.length>350000||!new RegExp("^data:image/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$").test(x.src)))fail();return{src:x.src,alt:bi(x.alt),caption:bi(x.caption),source:draft&&x.source===""?"":ident(x.source)}};
 if(type==="timeline")return{...base,items:list(b.items,20).map(x=>{if(x.icon!==undefined&&!hasIcon(x.icon))fail();return{date:bi(x.date),title:bi(x.title),text:bi(x.text),...(x.icon!==undefined?{icon:x.icon}:{})}})};
 if(type==="hierarchy"){let count=0;function node(x,depth){if(depth>5||++count>60)fail();return{...entry(x),children:x.children===undefined||Array.isArray(x.children)&&!x.children.length?[]:list(x.children,12).map(y=>node(y,depth+1))}}const root=node(b.root,1),all=[];function walk(n){all.push(n);n.children.forEach(walk)}walk(root);unique(all);return{...base,root}}
 if(type==="flowchart"){const nodes=unique(list(b.nodes,20).map(x=>({...entry(x),next:x.next===undefined||Array.isArray(x.next)&&!x.next.length?[]:list(x.next,6).map(y=>({label:bi(y.label),to:ident(y.to)}))})));const ids=new Set(nodes.map(x=>x.id));if(!ids.has(b.start)||nodes.some(x=>x.next.some(y=>!ids.has(y.to))))fail();const seen=new Set(),pending=[b.start];while(pending.length){const k=pending.pop();if(seen.has(k))continue;seen.add(k);pending.push(...nodes.find(x=>x.id===k).next.map(x=>x.to))}if(seen.size!==nodes.length)fail();return{...base,start:b.start,nodes}}
 if(type==="site-plan"){const cols=finite(b.cols,2,12),rows=finite(b.rows,2,12);if(!Number.isInteger(cols)||!Number.isInteger(rows))fail();const cells=new Set();const zones=unique(list(b.zones,30).map(x=>{const col=finite(x.col,1,cols),row=finite(x.row,1,rows),w=finite(x.w,1,cols),h=finite(x.h,1,rows);if(![col,row,w,h].every(Number.isInteger)||col+w-1>cols||row+h-1>rows)fail();for(let i=col;i<col+w;i++)for(let j=row;j<row+h;j++){const k=i+":"+j;if(cells.has(k))fail();cells.add(k)}return{...entry(x),col,row,w,h}}));return{...base,cols,rows,zones,caption:bi(b.caption)}}
 if(type==="formula"){
  if(!["multiply","sum","divide","subtract","percent","expression"].includes(b.operation))fail();
  const custom=b.operation==="expression",variables=unique(list(b.variables,10).map(x=>{
   const min=finite(x.min,0,10000),max=finite(x.max,min,10000),value=finite(x.value,min,max),step=finite(x.step,.01,10000);
   if(b.operation==="divide"&&min===0)fail();
   if(custom&&(typeof x.symbol!=="string"||x.symbol.length>12||(!draft&&!/^[A-Za-z][A-Za-z0-9_]{0,11}$/.test(x.symbol))))fail();
   return{id:ident(x.id),label:bi(x.label),unit:bi(x.unit),min,max,value,step,...(custom?{symbol:x.symbol}:{})}
  }));
  if(variables.length<2||["divide","subtract","percent"].includes(b.operation)&&variables.length!==2)fail();
  let extra={};if(custom){if(!draft)unique(variables,"symbol");if(typeof b.expression!=="string"||b.expression.length>240||typeof b.resultSymbol!=="string"||b.resultSymbol.length>12||(!draft&&!/^[A-Za-z][A-Za-z0-9_]{0,11}$/.test(b.resultSymbol)))fail();
   if(!draft){try{const symbols=variables.map(v=>v.symbol),parsed=parseExpression(b.expression,symbols);if(parsed.used.length!==symbols.length)fail()}catch{fail()}}
   extra={expression:b.expression,resultSymbol:b.resultSymbol};
  }
  return{...base,operation:b.operation,variables,resultLabel:bi(b.resultLabel),unit:bi(b.unit),text:bi(b.text),...extra}
 }
 if(type==="bar-chart"){if(b.mode!==undefined&&!["bar","line","pie"].includes(b.mode))fail();const items=list(b.items,16).map(x=>({label:bi(x.label),value:finite(x.value)}));if(!draft&&b.mode==="pie"&&!items.some(x=>x.value>0))fail();return {...base,unit:bi(b.unit),items,...(b.mode!==undefined?{mode:b.mode}:{})}}
 if(type==="gallery")return{...base,items:list(b.items,10).map(image)};
 if(type==="matching"){const pairs=unique(list(b.pairs,8).map(x=>({id:ident(x.id),prompt:bi(x.prompt),answer:bi(x.answer)})));if(pairs.length<2)fail();return{...base,pairs,feedback:bi(b.feedback)}}
 if(type==="reference")return {...base,text:bi(b.text),source:draft&&b.source===""?"":ident(b.source)};
 if(type==="classification"){
  const groups=unique(list(b.groups,6).map(g=>({id:ident(g.id),title:bi(g.title),items:unique(list(g.items,12).map(x=>({id:ident(x.id),text:bi(x.text)})))})));
  if(groups.length<2||groups.reduce((n,g)=>n+g.items.length,0)>24)fail();
  unique(groups.flatMap(g=>g.items));
  return {...base,groups,feedback:bi(b.feedback)};
 }
 if(type==="flashcards")return {...base,items:unique(list(b.items,20).map(x=>({id:ident(x.id),front:bi(x.front),back:bi(x.back)})))};
 if(type==="checklist")return {...base,items:unique(list(b.items,20).map(x=>({id:ident(x.id),text:bi(x.text)})))};
 if(type==="completion"){
  const fragment=x=>{if(!x||typeof x.it!=="string"||typeof x.en!=="string"||x.it.length>12000||x.en.length>12000)fail();return {it:x.it,en:x.en}};
  const items=unique(list(b.items,12).map(x=>{const before=fragment(x.before),after=fragment(x.after),options=list(x.options,6).map(bi);if(options.length<2||!Number.isInteger(x.correct)||x.correct<0||x.correct>=options.length)fail();if(!draft){for(const lang of ["it","en"]){if(!before[lang].trim()&&!after[lang].trim())fail();if(new Set(options.map(o=>o[lang].trim().toLocaleLowerCase())).size!==options.length)fail()}}return {id:ident(x.id),before,after,options,correct:x.correct}}));
  return {...base,items,feedback:bi(b.feedback)};
 }
 if(type==="ordering"){const items=unique(list(b.items,10).map(x=>({id:ident(x.id),text:bi(x.text)})));if(items.length<2)fail();return{...base,items,feedback:bi(b.feedback)}}
 fail();
}
export function calculateFormula(operation,values,expression,symbols){if(operation==='expression')return evaluateExpression(expression,symbols,values);if(!Array.isArray(values)||values.length<2||values.some(v=>!Number.isFinite(v)))return null;const n=operation==="multiply"?values.reduce((a,b)=>a*b,1):operation==="sum"?values.reduce((a,b)=>a+b,0):operation==="divide"&&values.length===2&&values[1]!==0?values[0]/values[1]:operation==="subtract"&&values.length===2?values[0]-values[1]:operation==="percent"&&values.length===2?values[0]*values[1]/100:NaN;return Number.isFinite(n)?n:null}

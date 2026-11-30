// Bounded arithmetic grammar. No eval, calls, property access or executable code.
export function parseExpression(source,symbols){
 if(typeof source!=="string"||source.length>240)throw Error("Invalid expression");
 const input=source.replaceAll("×","*").replaceAll("÷","/").replaceAll("−","-").trim();
 const tokens=input.match(/(?:\d+(?:\.\d+)?|[A-Za-z][A-Za-z0-9_]*|[()+*/^-])/g)||[];
 if(tokens.join("")!==input.replace(/\s/g,"")||tokens.length>100)throw Error("Invalid expression");
 let i=0,depth=0;const allowed=new Set(symbols),used=new Set();
 const take=()=>tokens[i++],peek=()=>tokens[i],bin=(op,left,right)=>({op,left,right});
 function atom(){if(++depth>24)throw Error("Expression too deep");let t=take(),node;
  if(t==="("){node=add();if(take()!==")")throw Error("Missing parenthesis")}
  else if(t&&/^\d/.test(t)){const value=Number(t);if(!Number.isFinite(value)||value>1e9)throw Error("Invalid number");node={value}}
  else if(allowed.has(t)){used.add(t);node={symbol:t}}else throw Error("Unknown variable");
  depth--;return node;
 }
 function power(){let n=atom();if(peek()==="^"){take();n=bin("^",n,unary())}return n}
 function unary(){if(peek()==="-"||peek()==="+"){const op=take();return {unary:op,child:unary()}}return power()}
 function mul(){let n=unary();while(peek()==="*"||peek()==="/")n=bin(take(),n,unary());return n}
 function add(){let n=mul();while(peek()==="+"||peek()==="-")n=bin(take(),n,mul());return n}
 const ast=add();if(i!==tokens.length)throw Error("Unexpected token");return {ast,used:[...used]};
}
export function evaluateExpression(source,symbols,values){
 try{const {ast}=parseExpression(source,symbols),lookup=new Map(symbols.map((s,i)=>[s,values[i]]));
  function run(n){if("value" in n)return n.value;if("symbol" in n)return lookup.get(n.symbol);if(n.unary)return n.unary==="-"?-run(n.child):run(n.child);const a=run(n.left),b=run(n.right);if(!Number.isFinite(a)||!Number.isFinite(b))return NaN;return n.op==="+"?a+b:n.op==="-"?a-b:n.op==="*"?a*b:n.op==="/"?b===0?NaN:a/b:n.op==="^"&&Math.abs(b)<=100?a**b:NaN}
  const n=run(ast);return Number.isFinite(n)?n:null;
 }catch{return null}
}
export function formulaSymbols(b){return b.variables.map((v,i)=>v.symbol||String.fromCharCode(65+i))}
export function formulaExpression(b){if(b.operation==="expression")return b.expression;const s=formulaSymbols(b),op={multiply:"*",sum:"+",divide:"/",subtract:"-",percent:"*"}[b.operation];return s.join(op)+(b.operation==="percent"?"/100":"")}
export function renderEquation(b,{h,loc}){
 const symbols=formulaSymbols(b),expr=formulaExpression(b),labels=new Map(symbols.map((s,i)=>[s,b.operation==="expression"?s:loc(b.variables[i].label)]));
 const priority=n=>n.op?({"+":1,"-":1,"*":2,"/":2,"^":4}[n.op]):n.unary?3:5;
 const wrap=(child,parent,side)=>{const rendered=draw(child);const need=priority(child)<priority(parent)||(side==="right"&&["-","/"].includes(parent.op)&&priority(child)===priority(parent))||(parent.op==="^"&&side==="left"&&priority(child)===priority(parent));return need?h("span",{class:"formula-group"},"(",rendered,")"):rendered};
 function draw(n){
  if("value" in n)return h("span",{},String(n.value));
  if("symbol" in n)return h("span",{class:"formula-symbol"},labels.get(n.symbol));
  if(n.unary)return h("span",{class:"formula-term"},n.unary==="-"?"−":"+",wrap(n.child,n,"right"));
  if(n.op==="/")return h("span",{class:"formula-fraction"},h("span",{class:"formula-numerator"},draw(n.left)),h("span",{class:"formula-denominator"},draw(n.right)));
  if(n.op==="^")return h("span",{class:"formula-term"},wrap(n.left,n,"left"),h("sup",{},draw(n.right)));
  return h("span",{class:"formula-term"},wrap(n.left,n,"left"),h("span",{class:"formula-operator"},n.op==="*"?"×":n.op==="-"?"−":n.op),wrap(n.right,n,"right"));
 }
 try{return h("div",{class:"visual-equation formula-equation",role:"math","aria-label":(b.resultSymbol||loc(b.resultLabel))+" = "+expr},h("span",{},b.resultSymbol||loc(b.resultLabel)),h("span",{},"="),draw(parseExpression(expr,symbols).ast))}catch{return h("div",{class:"visual-equation"}, "—")}
}

import {hasIcon} from "./icons.js";
export const NODE_TYPES=Object.freeze(["rectangle","diamond","ellipse"]);
export const NODE_COLORS=Object.freeze(["neutral","red","green","blue","amber","purple"]);
const legacy=Object.freeze({terminal:["ellipse","red"],process:["rectangle","green"],decision:["diamond","amber"],role:["rectangle","blue"],document:["rectangle","neutral"],information:["rectangle","purple"]});
export const nodeShape=n=>NODE_TYPES.includes(n.kind)?n.kind:legacy[n.kind]?.[0]||"rectangle";
export const nodeColor=n=>NODE_COLORS.includes(n.color)?n.color:legacy[n.kind]?.[1]||"neutral";
export const EDGE_TYPES=Object.freeze(["directed","bidirectional","relation","indirect"]);
export const PORTS=Object.freeze(["top","right","bottom","left"]);
export const LIMITS=Object.freeze({nodes:24,edges:48,position:96,title:120,text:360,label:80});
const idOk=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/.test(x)&&!Object.hasOwn(Object.prototype,x)&&x!=="prototype";
const fail=()=>{throw Error("Invalid diagram")};
function local(x,max,required=false,languages=['it','en']){
 if(!x||typeof x.it!=="string"||typeof x.en!=="string"||x.it.length>max||x.en.length>max||required&&languages.some(l=>!x[l].trim()))fail();
 return {it:x.it,en:x.en};
}
export function parseDiagram(b,{draft=false,languages=['it','en']}={}){
 if(!b||b.type!=="diagram"||!Array.isArray(b.nodes)||!Array.isArray(b.edges)||!b.nodes.length||b.nodes.length>LIMITS.nodes||b.edges.length>LIMITS.edges)fail();
 const nodes=b.nodes.map(n=>{
  if(!n||!idOk(n.id)||(!NODE_TYPES.includes(n.kind)&&!Object.hasOwn(legacy,n.kind))||n.color!==undefined&&!NODE_COLORS.includes(n.color)||![n.x,n.y].every(v=>Number.isInteger(v)&&v>=0&&v<=LIMITS.position)||n.icon!==undefined&&!hasIcon(n.icon))fail();
  return {id:n.id,kind:n.kind,...(n.color!==undefined?{color:n.color}:{}),x:n.x,y:n.y,title:local(n.title,LIMITS.title,!draft,languages),text:local(n.text??{it:"",en:""},LIMITS.text),...(n.icon?{icon:n.icon}:{})};
 });
 const ids=new Set(nodes.map(n=>n.id));if(ids.size!==nodes.length)fail();
 const edges=b.edges.map(e=>{
  if(!e||!idOk(e.id)||!ids.has(e.from)||!ids.has(e.to)||e.from===e.to||!PORTS.includes(e.fromPort)||!PORTS.includes(e.toPort)||!EDGE_TYPES.includes(e.kind))fail();
  return {id:e.id,from:e.from,to:e.to,fromPort:e.fromPort,toPort:e.toPort,kind:e.kind,label:local(e.label??{it:"",en:""},LIMITS.label)};
 });
 if(new Set(edges.map(e=>e.id)).size!==edges.length||new Set(edges.map(e=>[e.from,e.fromPort,e.to,e.toPort].join(":"))).size!==edges.length)fail();
 return {type:"diagram",title:local(b.title,LIMITS.title,!draft,languages),nodes,edges};
}
const bi=(it,en)=>({it,en});
export function newNode(id,kind="rectangle",x=2,y=2){return {id,kind:nodeShape({kind}),color:nodeColor({kind}),x,y,title:bi("Testo","Text"),text:bi("","")}}
export function newDiagram(){return {type:"diagram",title:bi("Schema","Diagram"),nodes:[newNode("n1")],edges:[]}}
export function diagramSample(){
 const n=(id,kind,color,x,y,it,en,ti="",te="",icon)=>({...newNode(id,kind,x,y),color,title:bi(it,en),text:bi(ti,te),...(icon?{icon}:{})});
 const e=(id,from,to,fromPort,toPort,kind="directed",it="",en="")=>({id,from,to,fromPort,toPort,kind,label:bi(it,en)});
 return {type:"diagram",title:bi("Verifica dei materiali","Materials review"),nodes:[
 n("start","ellipse","red",14,1,"Inizio","Start"),
 n("check","rectangle","green",14,8,"Controllo","Check","Verificare il materiale","Review the materials","clipboard-check"),
 n("decision","diamond","amber",14,18,"Materiale completo?","Materials complete?"),
 n("prepare","rectangle","green",14,32,"Preparazione","Preparation","","","notebook-pen"),
 n("revise","rectangle","purple",32,19,"Revisione","Revision","Integrare i dati mancanti","Complete missing data","lightbulb"),
 n("document","rectangle","neutral",1,9,"Inventario","Inventory","","","file-text"),
 n("role","rectangle","blue",32,8,"Responsabile","Coordinator","","","user-round"),
 n("end","ellipse","red",14,42,"Fine","End")],
 edges:[e("e1","start","check","bottom","top"),e("e2","check","decision","bottom","top"),e("e3","decision","prepare","bottom","top","directed","Sì","Yes"),e("e4","decision","revise","right","left","directed","No","No"),e("e5","revise","check","top","right","indirect"),e("e6","prepare","end","bottom","top"),e("e7","document","check","right","left","relation"),e("e8","role","revise","bottom","top","bidirectional")]};
}

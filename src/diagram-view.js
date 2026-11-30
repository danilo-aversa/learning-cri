import {diagramGeometry,port,roundedPath,labelPoint,GRID} from "./diagram-engine.js?v=0.5.59";
import {PORTS,nodeShape,nodeColor} from "./diagram-model.js?v=0.5.59";
import {createIcons} from "./icons.js";
let serial=0;
const NS="http://www.w3.org/2000/svg";
export const translateKind=(kind,tr)=>({rectangle:tr("Rettangolo","Rectangle"),diamond:tr("Rombo","Diamond"),ellipse:tr("Ellisse","Ellipse"),neutral:tr("Neutro","Neutral"),red:tr("Rosso","Red"),green:tr("Verde","Green"),blue:tr("Blu","Blue"),amber:tr("Ambra","Amber"),purple:tr("Viola","Purple"),terminal:tr("Terminale","Terminal"),process:tr("Processo","Process"),decision:tr("Condizione","Decision"),role:tr("Ruolo / Ente","Role / Organisation"),document:tr("Documento","Document"),information:tr("Informazione","Information"),directed:tr("Direzionale","Directed"),bidirectional:tr("Bidirezionale","Bidirectional"),relation:tr("Relazione","Relation"),indirect:tr("Relazione indiretta","Indirect relation"),top:tr("Alto","Top"),right:tr("Destra","Right"),bottom:tr("Basso","Bottom"),left:tr("Sinistra","Left")})[kind]||kind;
function svgEl(tag,attrs={},...children){const el=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))if(v!==null&&v!==undefined)el.setAttribute(k,String(v));for(const child of children.flat(Infinity))if(child!==null&&child!==undefined)el.append(child instanceof Node?child:document.createTextNode(String(child)));return el}
const rem=x=>x+"rem";
const px=(n)=>n/GRID;
function shape(b){
 const {x,y,w,h}=b,kind=nodeShape(b);
 if(kind==="diamond")return svgEl("path",{d:"M "+(x+w/2)+" "+y+" L "+(x+w)+" "+(y+h/2)+" L "+(x+w/2)+" "+(y+h)+" L "+x+" "+(y+h/2)+" Z",class:"diagram-node-shape"});
 if(kind==="ellipse")return svgEl("ellipse",{cx:x+w/2,cy:y+h/2,rx:w/2,ry:h/2,class:"diagram-node-shape"});
 return svgEl("rect",{x,y,width:w,height:h,class:"diagram-node-shape"});
}
function makeSvg(g,{loc,selected,selectedEdge,printing=false,edgeClick=null}){
 const marker="diagram-arrow-"+(++serial);
 const svg=svgEl("svg",{class:printing?"diagram-print-svg":"diagram-lines",viewBox:[g.x,g.y,g.w,g.h].join(" "),role:edgeClick?"group":"presentation","aria-hidden":edgeClick?null:"true",focusable:"false"});
 const defs=svgEl("defs",{},svgEl("marker",{id:marker,markerWidth:5,markerHeight:5,refX:4.7,refY:2.5,orient:"auto-start-reverse",markerUnits:"strokeWidth"},svgEl("path",{d:"M0 0 L5 2.5 L0 5 Z",class:"diagram-arrowhead"})));
 // SVG gradients are local to each scene, including independently mounted Reader/Studio instances.
 const gradients=new Map();
 if(!printing)for(const color of new Set(g.boxes.map(nodeColor))){
  if(color==="red")continue; // preserve the exact institutional CRI red
  const id=marker+"-fill-"+color;gradients.set(color,id);
  defs.append(svgEl("linearGradient",{id,"data-node-color":color,x1:"0%",y1:"0%",x2:"100%",y2:"100%"},svgEl("stop",{offset:"0%",class:"diagram-gradient-start"}),svgEl("stop",{offset:"100%",class:"diagram-gradient-end"})));
 }
 svg.append(defs);
 for(const e of g.edges){if(!e.points)continue;
  const d=roundedPath(e.points),ar="url(#"+marker+")",group=svgEl("g",{"data-edge-kind":e.kind,"data-selected":String(selectedEdge===e.id)});
  const line=svgEl("path",{d,class:"diagram-edge","marker-end":e.kind==="relation"?null:ar,"marker-start":e.kind==="bidirectional"?ar:null});
  group.append(line);
  if(edgeClick){const hit=svgEl("path",{d,class:"diagram-edge-hit","data-diagram-edge":e.id,tabindex:"0",role:"button","aria-label":loc(e.label)||e.id});hit.addEventListener("click",()=>edgeClick(e.id));hit.addEventListener("keydown",ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();edgeClick(e.id)}});group.append(hit)}
  svg.append(group);
 }
 for(const b of g.boxes){const color=nodeColor(b),id=gradients.get(color),group=svgEl("g",{"data-node-kind":nodeShape(b),"data-node-color":color,"data-selected":String(selected===b.id),"data-shape-id":b.id,...(id?{style:"--diagram-paint:url(#"+id+")"}:{})},shape(b));svg.append(group)}
 // Labels above the connector layer; the textual alternative also contains them.
 for(const e of g.edges){
  const label=loc(e.label);if(!e.points||!label)continue;const p=labelPoint(e.points);if(!p)continue;
  const text=svgEl("text",{x:p.x+(p.horizontal?0:.45),y:p.y-(p.horizontal?.45:0),class:"diagram-edge-label","text-anchor":p.horizontal?"middle":"start","data-diagram-edge-label":e.id,...(edgeClick?{"data-diagram-edge":e.id}:{})},label);
  if(edgeClick)text.addEventListener("click",()=>edgeClick(e.id));svg.append(text);
 }
 if(printing){
  for(const b of g.boxes){
   const lines=[...b.titleLines.map(t=>[t,"diagram-print-title",b.titleLine/GRID,b.titleFont/GRID]),...b.textLines.map(t=>[t,"diagram-print-body",b.bodyLine/GRID,b.bodyFont/GRID])];
   let y=b.y+b.h/2-lines.reduce((n,x)=>n+x[2],0)/2;
   for(const [text,cls,height,font] of lines){svg.append(svgEl("text",{x:b.x+b.w/2,y:y+height*.78,"data-node-kind":nodeShape(b),"data-node-color":nodeColor(b),class:cls,style:"font-size:"+font+"px","text-anchor":"middle"},text));y+=height}
  }
 }
 return svg;
}
function makeMeasure(){
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");if(!ctx)return undefined;
 const root=getComputedStyle(document.documentElement),family=root.getPropertyValue("--font-family").trim()||"system-ui",scale=(parseFloat(root.fontSize)||16)/GRID;
 const probe=document.createElement("textarea");
 probe.tabIndex=-1;probe.setAttribute("aria-hidden","true");probe.rows=1;
 Object.assign(probe.style,{position:"fixed",left:"-10000px",top:"0",visibility:"hidden",pointerEvents:"none",boxSizing:"border-box",margin:"0",padding:"0",border:"0",height:"0",minHeight:"0",maxHeight:"none",minWidth:"0",maxWidth:"none",resize:"none",overflow:"hidden",whiteSpace:"pre-wrap",overflowWrap:"anywhere",wordBreak:"normal",letterSpacing:"normal",fontFamily:family});
 document.body.append(probe);
 const measure=(s,size,bold)=>{ctx.font=(bold?"700 ":"400 ")+(size*scale)+"px "+family;return ctx.measureText(s).width/scale};
 measure.fieldHeight=(text,width,font,line,bold)=>{
  probe.style.width=width*scale+"px";probe.style.fontSize=font*scale+"px";probe.style.lineHeight=line*scale+"px";probe.style.fontWeight=bold?"700":"400";probe.value=text;
  return Math.ceil(probe.scrollHeight/scale);
 };
 measure.dispose=()=>probe.remove();
 return measure;
}
export function geometryFor(b,language){const measure=makeMeasure();try{return diagramGeometry(b,language,measure)}catch{return diagramGeometry(b,language)}finally{measure?.dispose()}}
// Pan uses the existing scroll container, so scrollbars, keyboard navigation and zoom stay in sync.
export function installDiagramPan(viewport,stage){
 let pan=null;
 const stop=e=>{
  if(!pan||e.pointerId!==pan.id)return;
  const id=pan.id;pan=null;delete viewport.dataset.panning;
  if(viewport.hasPointerCapture(id))viewport.releasePointerCapture(id);
 };
 viewport.addEventListener("pointerdown",e=>{
  if(pan||!e.isPrimary||e.button!==0||e.defaultPrevented)return;
  const editor=stage.dataset.editor==="true";
  // Preserve native touch scrolling in the Reader; the editor stage owns touch gestures.
  if(e.pointerType==="touch"&&!editor)return;
  if(e.target.closest("button,input,textarea,select,a,summary,[popover],[contenteditable=true],[data-diagram-edge],[data-diagram-port],[data-diagram-ui]"))return;
  if(editor&&e.target.closest("[data-diagram-node]"))return;
  const rect=viewport.getBoundingClientRect();
  const x=e.clientX-rect.left-viewport.clientLeft,y=e.clientY-rect.top-viewport.clientTop;
  if(x<0||y<0||x>=viewport.clientWidth||y>=viewport.clientHeight)return; // native scrollbars
  if(viewport.scrollWidth<=viewport.clientWidth&&viewport.scrollHeight<=viewport.clientHeight)return;
  e.preventDefault();
  viewport.focus({preventScroll:true});
  pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};
  viewport.setPointerCapture(e.pointerId);viewport.dataset.panning="true";
 });
 viewport.addEventListener("pointermove",e=>{
  if(!pan||e.pointerId!==pan.id)return;
  viewport.scrollLeft=pan.left+pan.x-e.clientX;
  viewport.scrollTop=pan.top+pan.y-e.clientY;
 });
 for(const event of ["pointerup","pointercancel","lostpointercapture"])viewport.addEventListener(event,stop);
 viewport.addEventListener("keydown",e=>{if(e.key==="Escape"&&pan){e.preventDefault();stop({pointerId:pan.id})}});
}
export function createScene({h,icon,tr,editorControls=false}){
 const viewport=h("div",{class:"diagram-viewport",tabindex:"0","aria-label":tr("Area dello schema, scorribile. Trascina lo sfondo o usa le barre di scorrimento.","Scrollable diagram area. Drag the background or use the scrollbars.")});
 const sizer=h("div",{class:"diagram-sizer"}),stage=h("div",{class:"diagram-stage"});sizer.append(stage);viewport.append(sizer);installDiagramPan(viewport,stage);
 let zoom=1,g=null,initialFit=true,initialObserver=null;
 const applyZoom=(n,anchor=null)=>{
  const previous=zoom;zoom=Math.min(1.5,Math.max(.25,n));if(!g)return;
  const x=anchor?.x??viewport.clientWidth/2,y=anchor?.y??viewport.clientHeight/2,left=(viewport.scrollLeft+x)*zoom/previous-x,top=(viewport.scrollTop+y)*zoom/previous-y;
  stage.style.transform="scale("+zoom+")";sizer.style.width=rem(g.w*zoom);sizer.style.height=rem(g.h*zoom);zoomLabel.textContent=Math.round(zoom*100)+"%";viewport.dataset.zoom=String(Math.round(zoom*100));
  if(previous!==zoom){viewport.scrollLeft=left;viewport.scrollTop=top}
 };
 function stopInitialFit(){initialFit=false;initialObserver?.disconnect();initialObserver=null}
 const setZoom=(n,anchor=null)=>{stopInitialFit();viewport.dataset.zoomMode="manual";applyZoom(n,anchor)};
 viewport.addEventListener("wheel",ev=>{
  if(!ev.altKey&&!ev.ctrlKey)return;ev.preventDefault();ev.stopPropagation();
  const unit=ev.deltaMode===1?parseFloat(getComputedStyle(document.documentElement).fontSize)||16:ev.deltaMode===2?viewport.clientHeight:1,delta=(ev.deltaY||ev.deltaX)*unit;if(!delta)return;
  if(ev.altKey){const r=viewport.getBoundingClientRect();setZoom(zoom*Math.exp(-delta*.0015),{x:ev.clientX-r.left-viewport.clientLeft,y:ev.clientY-r.top-viewport.clientTop})}
  else viewport.scrollLeft+=delta
 },{passive:false});
 const button=(label,fn,ico=null,glyph=null)=>h("button",{type:"button",class:editorControls?"btn studio-icon-button":"btn diagram-tool",onClick:fn,"aria-label":label,title:label},editorControls?(ico?icon(ico):h("span",{class:"diagram-tool-glyph","aria-hidden":"true"},glyph||label)):label);
 const zoomLabel=h("span",{class:"diagram-zoom-value",role:"status"},"100%");
 const fit=()=>{
  // The scene is built before being attached; a zero-width viewport cannot be fitted.
  if(!g||!viewport.isConnected||viewport.clientWidth<=4)return false;
  const unit=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;
  stopInitialFit();viewport.dataset.zoomMode="fit";
  applyZoom(Math.min(1,(viewport.clientWidth-4)/(g.w*unit)));
  return true;
 };
 // ResizeObserver waits for real layout, including initially hidden editor sections.
 // Once fitted, ordinary edits and reflows retain the chosen scale.
 initialObserver=new ResizeObserver(()=>{if(initialFit)fit()});
 initialObserver.observe(viewport);

 const tools=h("div",{class:editorControls?"studio-property-group diagram-navigation screen-only":"diagram-tools screen-only",role:"group","aria-label":tr("Navigazione schema","Diagram navigation")},button(tr("Riduci","Zoom out"),()=>setZoom(zoom-.15),null,"−"),zoomLabel,button(tr("Ingrandisci","Zoom in"),()=>setZoom(zoom+.15),"plus"),button(tr("Adatta","Fit"),fit,"maximize"),button("100%",()=>setZoom(1),null,"100%"));
 let options={};
 function sizeStage(geometry){
  g=geometry;stage.style.width=rem(g.w);stage.style.height=rem(g.h);stage.dataset.editor=String(!!options.editor);applyZoom(zoom);if(initialFit)fit();
 }
 function placeNode(box,b){
  box.style.setProperty("--diagram-shape-inset",rem((b.w-b.contentWidth/GRID)/2));
  for(const [key,value] of [["title-font",b.titleFont],["body-font",b.bodyFont],["title-line",b.titleLine],["body-line",b.bodyLine],["content-width",b.contentWidth]])box.style.setProperty("--diagram-"+key,rem(value/GRID));
  box.style.left=rem(b.x-g.x);box.style.top=rem(b.y-g.y);box.style.width=rem(b.w);box.style.height=rem(b.h);
  for(const field of box.querySelectorAll("textarea[data-node-field]")){
   const isTitle=field.dataset.nodeField==="title";
   field.style.blockSize=rem(Math.max(isTitle?b.titleLine:b.bodyLine,isTitle?b.titleHeight:b.textHeight)/GRID);
  }
 }
 function placePort(handle,b){const p=port(b,handle.dataset.diagramPort);handle.style.left=rem(p.x-g.x);handle.style.top=rem(p.y-g.y)}
 function edgeLayer(){return makeSvg(g,{loc:options.loc,selected:options.selected,selectedEdge:options.selectedEdge,edgeClick:options.edgeClick})}
 const draw=(geometry,settings={})=>{
  options=settings;const {loc,editor=false,selected=null,nodeClick=null,nodeKey=null,nodeContent=null}=options;
  sizeStage(geometry);
  const layers=[edgeLayer()];
  for(const b of g.boxes){
   const content=editor&&nodeContent?nodeContent(b):[b.icon?icon(b.icon):null,h("strong",{class:"diagram-node-title"},loc(b.title)||b.titleLines.join("\n")),b.textLines.length?h("span",{class:"diagram-node-description"},loc(b.text)):null];
   const box=h("div",{class:"diagram-node-label","data-node-kind":nodeShape(b),"data-node-color":nodeColor(b),"data-diagram-node":b.id,"data-selected":String(selected===b.id),role:editor?"group":null,tabindex:editor?"0":null,"aria-label":editor?loc(b.title)+" · "+translateKind(nodeShape(b),tr):null,onClick:editor?ev=>{if(ev.target===ev.currentTarget)nodeClick?.(b.id)}:null,onKeyDown:editor?ev=>{if(ev.target===ev.currentTarget)nodeKey?.(ev,b.id)}:null},content);
   placeNode(box,b);layers.push(box);
   if(editor)for(const side of PORTS){
    const handle=h("button",{type:"button",class:"diagram-port","data-diagram-port":side,"data-port-node":b.id,"aria-label":tr("Collega","Connect")+" "+loc(b.title)+" · "+translateKind(side,tr)});
    placePort(handle,b);layers.push(handle);
   }
  }
  stage.replaceChildren(...layers);createIcons(stage);
 };
 // Keep the focused textarea, its caret, composition state and open popovers intact
 // while recomputing the layout and replacing only the connector/shape SVG.
 function reflow(geometry,selection={}){
  Object.assign(options,selection);sizeStage(geometry);
  const svg=stage.querySelector(".diagram-lines");if(svg)svg.replaceWith(edgeLayer());
  const byId=new Map(g.boxes.map(b=>[b.id,b]));
  for(const box of stage.querySelectorAll("[data-diagram-node]")){const b=byId.get(box.dataset.diagramNode);if(!b)continue;placeNode(box,b);box.dataset.selected=String(options.selected===b.id);box.setAttribute("aria-label",options.loc(b.title)+" · "+translateKind(nodeShape(b),tr))}
  for(const handle of stage.querySelectorAll("[data-diagram-port]")){const b=byId.get(handle.dataset.portNode);if(b)placePort(handle,b)}
 }
 function setSelection(selected,selectedEdge){
  Object.assign(options,{selected,selectedEdge});
  for(const box of stage.querySelectorAll("[data-diagram-node]"))box.dataset.selected=String(box.dataset.diagramNode===selected);
  for(const shape of stage.querySelectorAll("[data-shape-id]"))shape.dataset.selected=String(shape.dataset.shapeId===selected);
  for(const group of stage.querySelectorAll("[data-edge-kind]"))group.dataset.selected=String(group.querySelector("[data-diagram-edge]")?.dataset.diagramEdge===selectedEdge);
 }
 const logical=e=>{const r=stage.getBoundingClientRect();return {x:g.x+(e.clientX-r.left)*g.w/r.width,y:g.y+(e.clientY-r.top)*g.h/r.height}};
 const ghost=(x,y,w,h)=>{const box=document.createElement("div");box.className="diagram-ghost";box.style.left=rem(x-g.x);box.style.top=rem(y-g.y);box.style.width=rem(w);box.style.height=rem(h);stage.append(box);return box};
 const linkPreview=(a,b)=>{const svg=stage.querySelector(".diagram-lines");let path=svg.querySelector(".diagram-link-preview");if(!path){path=svgEl("path",{class:"diagram-link-preview"});svg.append(path)}path.setAttribute("d","M "+a.x+" "+a.y+" H "+b.x+" V "+b.y);return path};
 return {viewport,stage,tools,draw,reflow,setSelection,fit,setZoom,getZoom:()=>zoom,logical,ghost,linkPreview};
}
export function renderDiagram(b,{h,loc,icon,language,printing=false}){
 const tr=(it,en)=>language==="en"?en:it;
 const byId=new Map(b.nodes.map(n=>[n.id,n]));
 const alternative=h("div",{class:"diagram-alternative"},h("h4",{},tr("Elementi e collegamenti","Nodes and connections")),
  h("ol",{class:"diagram-text-list"},b.nodes.map(n=>h("li",{},h("strong",{},loc(n.title)),h("span",{class:"small muted"}," — "+translateKind(nodeShape(n),tr)),loc(n.text)?h("p",{},loc(n.text)):null,
   b.edges.filter(e=>e.from===n.id).length?h("ul",{class:"diagram-connection-list"},b.edges.filter(e=>e.from===n.id).map(e=>h("li",{},translateKind(e.kind,tr)+" · "+loc(byId.get(e.to).title)+(loc(e.label)?" ("+loc(e.label)+")":"")))):null))));
 let g;try{g=geometryFor(b,language)}catch{return h("section",{class:"reader-visual diagram-reader","data-visual":"diagram"},h("h3",{class:"visual-title"},loc(b.title)),h("p",{class:"diagram-notice"},tr("Schema troppo denso per la visualizzazione grafica. Consulta gli elementi e i collegamenti.","Diagram too dense for graphical display. See the nodes and connections.")),alternative)}
 const unrouted=g.edges.filter(e=>!e.points).length,scene=printing?null:createScene({h,icon,tr,editorControls:true});
 if(scene){
  scene.draw(g,{loc});
  const label=tr("Schema come testo","Diagram as text");
  const open=h("button",{type:"button",class:"btn studio-icon-button diagram-transcript-tool","aria-label":label,title:label,"aria-haspopup":"dialog",onClick:()=>{
   const close=h("button",{type:"button",class:"btn studio-icon-button","aria-label":tr("Chiudi","Close"),title:tr("Chiudi","Close"),onClick:()=>dialog.close()},icon("x"));
   const dialog=h("dialog",{class:"visual-image-dialog diagram-transcript-dialog","aria-label":label},
    h("div",{class:"visual-dialog-head"},h("strong",{},label),close),alternative);
   dialog.addEventListener("close",()=>{dialog.remove();open.focus({preventScroll:true})},{once:true});
   document.body.append(dialog);createIcons(dialog);dialog.showModal();close.focus();
  }},icon("file-text"));
  scene.tools.append(open);
 }
 const print=printing?makeSvg(g,{loc,printing:true}):null;
 return h("section",{class:"reader-visual diagram-reader","data-visual":"diagram"},h("h3",{class:"visual-title"},loc(b.title)),
  unrouted?h("p",{role:"status",class:"diagram-notice"},tr("Alcuni collegamenti non hanno un percorso disponibile; consulta l’elenco.","Some connections could not be routed; see the list.")):null,
  printing?h("div",{class:"diagram-print-content"},print,alternative):h("div",{class:"diagram-reader-screen"},h("div",{class:"diagram-reader-canvas"},scene.viewport,scene.tools)));
}

// Projection is an independent surface: keep the authored graph, not the Reader controls
// or a second duplicate textual representation. Unrouted edges are explicitly listed.
export function renderProjectionDiagram(b,{h,loc,language}){
 const tr=(it,en)=>language==='en'?en:it,byId=new Map(b.nodes.map(n=>[n.id,n]));
 const links=edges=>h('ul',{class:'live-e-edge-list'},edges.map(e=>h('li',{},loc(byId.get(e.from)?.title)+' · '+translateKind(e.kind,tr)+' · '+loc(byId.get(e.to)?.title),loc(e.label)?h('span',{},' — '+loc(e.label)):null)));
 try{
  const g=geometryFor(b,language),unrouted=g.edges.filter(e=>!e.points),svg=makeSvg(g,{loc,printing:true});
  svg.setAttribute('role','img');svg.removeAttribute('aria-hidden');svg.setAttribute('aria-label',loc(b.title));
  return h('div',{class:'live-e-authored-diagram'},svg,unrouted.length?h('section',{class:'live-e-unrouted'},h('strong',{},tr('Collegamenti non tracciabili','Unrouted connections')),links(unrouted)):null);
 }catch{
  return h('div',{class:'live-e-diagram-transcript','data-diagram-fallback':'true'},h('p',{},tr('Schema: elementi e collegamenti','Diagram: nodes and connections')),h('ul',{},b.nodes.map(n=>h('li',{},h('strong',{},loc(n.title)),h('p',{},loc(n.text))))),links(b.edges));
 }
}

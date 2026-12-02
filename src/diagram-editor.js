import {createApplicationUI} from './application-ui.js?v=10';
import {placePopup,menuGroup,menuItem} from './application-overlays.js?v=1';
import {NODE_TYPES,NODE_COLORS,nodeShape,nodeColor,EDGE_TYPES,PORTS,LIMITS,newNode,parseDiagram} from "./diagram-model.js?v=0.5.59";
import {geometryFor,createScene,translateKind} from "./diagram-view.js?v=0.7.8";
import {port,autoArrange,labelPoint} from "./diagram-engine.js?v=0.7.8";
import {iconNames,createIcons} from "./icons.js";
import {guardDelete} from "./studio-delete.js";
const copy=x=>JSON.parse(JSON.stringify(x));
const clamp=x=>Math.max(0,Math.min(LIMITS.position,Math.round(x)));
let serial=0;
function uid(prefix,items){let id;do{id=prefix+"-"+(++serial)}while(items.some(x=>x.id===id));return id}
export function diagramEditor(block,{h,icon,tr,language,onChange}){
 let data=parseDiagram(block,{draft:true}),selected=data.nodes[0]?.id,selectedEdge=null,geometry,gesture=null,emptyDescription=null,connectionSource=null,layoutTimer=null;
 const scene=createScene({h,icon,tr,editorControls:true}),props=h("div",{class:"diagram-editor-recovery"}),status=h("p",{class:"diagram-editor-status small muted",role:"status","aria-live":"polite"},tr("Clic destro: comandi · Alt + rotellina: zoom · Ctrl + rotellina: scorrimento orizzontale","Right-click: commands · Alt + wheel: zoom · Ctrl + wheel: horizontal scroll"));
 const local=v=>v?.[language]||"",nodeBy=id=>data.nodes.find(n=>n.id===id);
 const say=(it,en)=>{status.textContent=tr(it,en);status.dataset.notice="true"};
 const ui=createApplicationUI({h,icon});
 const button=(label,fn,attrs={},ico=null,only=false)=>only&&ico?ui.iconButton(label,ico,fn,{class:'btn studio-icon-button',...attrs}):ui.btn(only?'':label,fn,false,ico,{class:only?'btn studio-icon-button':'btn studio-tool','aria-label':label,title:label,...attrs});
 function field(label,value,max,multi=false){const input=h(multi?"textarea":"input",{"aria-label":label,maxlength:max,...(multi?{rows:3}:{type:"text"}),value});return {input,el:h("label",{class:"field"},label,input)}}
 function select(label,values,value){const input=h("select",{"aria-label":label},values.map(([id,text])=>h("option",{value:id},text)));input.value=value;return {input,el:h("label",{class:"field"},label,input)}}
 const kindOptions=types=>types.map(k=>[k,translateKind(k,tr)]);
 function focusNode(id){[...scene.stage.querySelectorAll("[data-diagram-node]")].find(el=>el.dataset.diagramNode===id)?.focus({preventScroll:true})}
 function selectNode(id,focus=false){selected=id;selectedEdge=null;scene.setSelection(selected,null);closeEdgeTools();if(focus)focusNode(id)}
 function selectEdge(id){closeEdgeTools();selected=null;selectedEdge=id;scene.setSelection(null,id)}
 function commit(next,message=null,focus=false){
  try{
   clearTimeout(layoutTimer);layoutTimer=null;
   next=parseDiagram(next,{draft:true});
   let g=null;
   try{g=editorGeometry(next)}catch{if(geometry||next.nodes.length>data.nodes.length)throw Error("Diagram too dense")}
   if(g)for(const node of next.nodes){const box=g.boxes.find(b=>b.id===node.id);node.x=box.x;node.y=box.y}
   next=parseDiagram(next,{draft:true});
   onChange(copy(next));data=next;
   if(selected&&!nodeBy(selected))selected=data.nodes[0]?.id??null;
   if(selectedEdge&&!data.edges.some(e=>e.id===selectedEdge))selectedEdge=null;
   draw();
   if(message)say(...message);if(focus&&selected)focusNode(selected);
   return true;
  }catch{say("Operazione non valida o schema troppo denso.","Invalid operation or diagram too dense.");return false}
 }
 function edit(fn,message=null,focus=false){const next=copy(data);fn(next);return commit(next,message,focus)}
 function add(kind,position=null){
  if(!geometry){say("Riduci la densità dello schema prima di aggiungere nodi.","Reduce diagram density before adding nodes.");return}
  if(data.nodes.length>=LIMITS.nodes){say("Limite di nodi raggiunto.","Node limit reached.");return}
  const id=uid("node",data.nodes),anchor=geometry.boxes.find(n=>n.id===selected)||geometry.boxes.at(-1),x=clamp(position?.x??anchor?.x??2),y=clamp(position?.y??((anchor?.y??0)+(anchor?.h??0)+3));
  const old=selected;selected=id;selectedEdge=null;if(!edit(b=>b.nodes.push(newNode(id,kind,x,y)),["Nodo aggiunto.","Node added."]))selected=old;else focusField(id,"title",true);
 }
 function connect(from,to,fromPort,toPort,kind="directed",label={it:"",en:""}){
  if(from===to||!nodeBy(from)||!nodeBy(to)||data.edges.length>=LIMITS.edges){draw();say("Collegamento non valido o limite raggiunto.","Invalid connection or limit reached.");return}
  if(data.edges.some(e=>e.from===from&&e.to===to&&e.fromPort===fromPort&&e.toPort===toPort)){draw();say("Il collegamento esiste già.","Connection already exists.");return}
  const id=uid("edge",data.edges);selected=null;selectedEdge=id;
  if(!edit(b=>b.edges.push({id,from,to,fromPort,toPort,kind,label}),["Collegamento creato.","Connection created."])){selected=from;selectedEdge=null;draw();say("Collegamento non valido.","Invalid connection.")}else selectEdge(id);
 }
 function moveNode(id,x,y,focus=false){
  // The moved node gets priority during collision resolution. Keep source reading order afterwards.
  const next=copy(data),i=next.nodes.findIndex(n=>n.id===id);if(i<0)return;
  const [n]=next.nodes.splice(i,1);n.x=clamp(x);n.y=clamp(y);next.nodes.unshift(n);
  try{const boxes=editorGeometry(next).boxes;next.nodes.splice(0,1);next.nodes.splice(i,0,n);for(const node of next.nodes){const b=boxes.find(x=>x.id===node.id);node.x=b.x;node.y=b.y}
   selected=id;selectedEdge=null;commit(next,["Posizione aggiornata sulla griglia.","Position updated on the grid."],focus)
  }catch{draw();say("Posizione non disponibile.","Position unavailable.")}
 }
 function nodeKey(e,id){
  const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},delta=directions[e.key];
  if(!delta)return;e.preventDefault();const n=geometry.boxes.find(b=>b.id===id);moveNode(id,n.x+delta[0],n.y+delta[1],true)
 }
 function focusField(id,key,selectAll=false){const box=[...scene.stage.querySelectorAll("[data-diagram-node]")].find(el=>el.dataset.diagramNode===id);const field=box?.querySelector('[data-node-field="'+key+'"]');if(field){field.focus({preventScroll:true});if(selectAll)field.select()}}
 function editorGeometry(d){const sizing=copy(d);const n=sizing.nodes.find(n=>n.id===emptyDescription);if(n&&!local(n.text))n.text[language]=tr("Descrizione","Description");return geometryFor(sizing,language)}
 function withMargins(g){
  const minX=Math.min(-3,g.x),minY=Math.min(-3,g.y);
  return {...g,x:minX,y:minY,w:Math.max(48,g.x+g.w-minX+8),h:Math.max(32,g.y+g.h-minY+8)};
 }
 function closeEdgeTools(){scene.stage.querySelector(".diagram-edge-tools")?.remove();props.querySelector(".diagram-edge-tools")?.remove()}
 function refreshLayout(){
  clearTimeout(layoutTimer);layoutTimer=null;
  try{
   const next=copy(data),g=editorGeometry(next);
   // Persist collision-resolved positions as part of the same text editing history entry.
   let moved=false;for(const n of next.nodes){const b=g.boxes.find(b=>b.id===n.id);if(n.x!==b.x||n.y!==b.y){n.x=b.x;n.y=b.y;moved=true}}
   if(moved){data=next;onChange(copy(data),{continuation:true})}
   geometry=withMargins(g);scene.reflow(geometry,{selected,selectedEdge});
   if(selectedEdge)positionEdgeTools();
   if(g.edges.some(e=>!e.points))say("Un collegamento non ha un percorso disponibile.","A connection could not be routed.");
  }catch{say("Schema troppo denso: riduci il testo o sposta i nodi.","Diagram too dense: reduce text or move nodes.")}
 }
 function scheduleLayout(){if(layoutTimer)return;layoutTimer=setTimeout(()=>{layoutTimer=null;if(!scene.stage.isConnected)return;if(gesture||scene.viewport.dataset.panning){scheduleLayout();return}refreshLayout()},45)}
 function inlineSave(field,read,write,{layout=true}={}){
  let captured=false;
  field.addEventListener("focus",()=>{captured=false});
  field.addEventListener("input",()=>{
   const value=field.value;if(value===read(data))return;
   const next=copy(data);write(next,value);
   try{data=parseDiagram(next,{draft:true});onChange(copy(data),{continuation:captured});captured=true;if(layout)scheduleLayout()}
   catch{field.value=read(data);say("Testo non valido.","Invalid text.")}
  });
  field.addEventListener("blur",()=>{if(layout&&layoutTimer)refreshLayout()});
 }
 function nodeContent(b){
  const n=nodeBy(b.id),id=n.id;
  const patch=fn=>{selected=id;selectedEdge=null;edit(d=>fn(d.nodes.find(x=>x.id===id)));focusNode(id)};
  const title=h("textarea",{rows:1,maxlength:LIMITS.title,class:"diagram-node-title diagram-inline-text","data-node-field":"title","aria-label":tr("Titolo del nodo","Node title")+" · "+id,placeholder:tr("Testo","Text"),value:local(n.title)});
  inlineSave(title,d=>local(d.nodes.find(x=>x.id===id).title),(d,value)=>{d.nodes.find(x=>x.id===id).title[language]=value});
  title.addEventListener("focus",()=>selectNode(id));
  title.addEventListener("keydown",ev=>{if(ev.key==="Escape"||ev.key==="Enter"&&!ev.shiftKey&&!ev.isComposing){ev.preventDefault();title.blur();focusNode(id)}});
  let desc=null;
  if(local(n.text)||emptyDescription===id){
   desc=h("textarea",{rows:1,maxlength:LIMITS.text,class:"diagram-node-description diagram-inline-text","data-node-field":"text","aria-label":tr("Descrizione del nodo","Node description")+" · "+id,placeholder:tr("Descrizione","Description"),value:local(n.text)});
   inlineSave(desc,d=>local(d.nodes.find(x=>x.id===id).text),(d,value)=>{d.nodes.find(x=>x.id===id).text[language]=value});desc.addEventListener("focus",()=>selectNode(id));
   desc.addEventListener("keydown",ev=>{if(ev.key==="Escape"){ev.preventDefault();desc.blur();focusNode(id)}});
  }
  return [n.icon?icon(n.icon):null,title,desc];
 }
 // A single native top-layer popover contains both menu panels.
 const nodeMenu=h("div",{id:"diagram-menu-"+(++serial),class:"diagram-menu-root",popover:"manual",role:"dialog","aria-label":tr("Comandi schema","Diagram commands")});
 const mainMenu=h("div",{class:"studio-dropdown diagram-menu-panel diagram-menu-main"}),subMenu=h("div",{class:"studio-dropdown diagram-menu-panel diagram-menu-sub",hidden:""});
 nodeMenu.append(mainMenu,subMenu);
 let menuNode=null,subTrigger=null,dismiss=null,insertPosition=null,hoverTimer=null,menuMode="workspace";
 function cancelHover(){clearTimeout(hoverTimer);hoverTimer=null}
 function closeSub(){cancelHover();subMenu.hidden=true;subMenu.replaceChildren();subTrigger?.setAttribute("aria-expanded","false");subTrigger=null}
 // Do not tear down the current submenu while the pointer traverses neighbouring parent rows.
 // The adjacent panels overlap by a pixel, and entering the child cancels a pending switch.
 function queueHover(fn){cancelHover();if(subMenu.hidden)fn();else hoverTimer=setTimeout(()=>{hoverTimer=null;if(nodeMenu.matches(":popover-open"))fn()},350)}
 subMenu.addEventListener("pointerenter",cancelHover);
 subMenu.addEventListener("pointermove",cancelHover);
 mainMenu.addEventListener("pointerleave",cancelHover);
 function resetMenu(){dismiss?.abort();dismiss=null;closeSub();menuNode=null}
 function closeNodeMenu(){if(nodeMenu.matches(":popover-open"))nodeMenu.hidePopover();resetMenu()}
 const place=placePopup;
 function placeSub(trigger){
  subMenu.style.removeProperty("max-height");
  const p=mainMenu.getBoundingClientRect(),r=trigger.getBoundingClientRect(),s=subMenu.getBoundingClientRect(),right=innerWidth-p.right-8,left=p.left-8;
  if(right>=s.width||left>=s.width){
   const side=right>=s.width?"right":"left";subMenu.dataset.side=side;
   place(subMenu,side==="right"?p.right-1:p.left-s.width+1,r.top);
  }else{
   const below=innerHeight-p.bottom-8,above=p.top-8,side=below>=s.height||below>=above?"bottom":"top";
   subMenu.dataset.side=side;
   // On smaller screens the child is attached vertically and scrolls inside its available space.
   let available=side==="bottom"?below:above;
   if(available<64){place(mainMenu,p.left,side==="bottom"?8:innerHeight-p.height-8);const moved=mainMenu.getBoundingClientRect();available=side==="bottom"?innerHeight-moved.bottom-8:moved.top-8}
   subMenu.style.maxHeight=Math.max(32,available+1)+"px";
   const parent=mainMenu.getBoundingClientRect(),child=subMenu.getBoundingClientRect();
   place(subMenu,parent.left,side==="bottom"?parent.bottom-1:parent.top-child.height+1);
  }
 }
 function finish(fn){closeNodeMenu();fn()}
 const group=(...children)=>menuGroup(h,...children);
 function action(it,en,ico,fn,extra=null,attrs={}){
  const el=menuItem(h,icon,tr(it,en),ico,fn,attrs,extra);
  el.addEventListener("pointerenter",ev=>{if(ev.pointerType!=="touch"&&mainMenu.contains(el)&&!el.hasAttribute("aria-haspopup"))queueHover(closeSub)});return el
 }
 function submenu(it,en,ico,preview,build){
  const trigger=action(it,en,ico,()=>open(true),h("span",{class:"diagram-menu-value"},preview,icon("chevron-right")),{"aria-haspopup":"dialog","aria-expanded":"false"});
  function open(focus=false){
   cancelHover();if(subTrigger!==trigger||subMenu.hidden){closeSub();subTrigger=trigger;trigger.setAttribute("aria-expanded","true");subMenu.replaceChildren(build());subMenu.hidden=false;createIcons(subMenu);placeSub(trigger)}
   if(focus)subMenu.querySelector("input[type=search],button:not(:disabled)")?.focus({preventScroll:true})
  }
  trigger.addEventListener("pointerenter",ev=>{if(ev.pointerType!=="touch"){if(subTrigger===trigger)cancelHover();else queueHover(()=>open())}});
  trigger.addEventListener("keydown",ev=>{if(ev.key==="ArrowRight"){ev.preventDefault();open(true)}});
  return trigger
 }
 function renderNodeMenu(id){
  const n=nodeBy(id);if(!n)return;
  const patch=fn=>finish(()=>{selected=id;selectedEdge=null;edit(d=>fn(d.nodes.find(x=>x.id===id)));focusNode(id)});
  const remove=guardDelete(()=>finish(()=>edit(d=>{d.nodes=d.nodes.filter(x=>x.id!==id);d.edges=d.edges.filter(x=>x.from!==id&&x.to!==id)})),tr);
  mainMenu.replaceChildren(group(
   submenu("Colore","Color","sliders-horizontal",h("span",{class:"diagram-color-swatch","data-node-color":nodeColor(n),"aria-hidden":"true"}),()=>h("div",{class:"diagram-color-palette studio-property-group"},NODE_COLORS.map(color=>{const label=translateKind(color,tr);return h("button",{type:"button",class:"btn studio-icon-button diagram-color-option","data-node-color":color,"aria-label":label,title:label,"aria-pressed":String(color===nodeColor(n)),onClick:()=>patch(x=>x.color=color)},h("span",{class:"diagram-color-swatch","aria-hidden":"true"}))}))),
   submenu("Icona","Icon","lightbulb",n.icon?icon(n.icon):null,()=>{
    const search=h("input",{type:"search","aria-label":tr("Cerca icone","Search icons"),placeholder:tr("Cerca icone","Search icons")});
    const grid=h("div",{class:"studio-comparison-icon-grid diagram-icon-grid"},["",...[...iconNames].sort()].map(name=>h("button",{type:"button",class:"btn studio-icon-button","data-icon-name":name,"aria-label":name||tr("Nessuna icona","No icon"),title:name||tr("Nessuna icona","No icon"),"aria-pressed":String(name===(n.icon||"")),onClick:()=>patch(x=>{if(name)x.icon=name;else delete x.icon})},icon(name||"x"))));
    search.addEventListener("input",()=>{const q=search.value.toLowerCase();for(const btn of grid.children)btn.hidden=!!q&&!btn.dataset.iconName.includes(q)});
    return h("div",{class:"diagram-icon-content"},search,grid)
   }),
   submenu("Forma","Shape","columns-2",h("span",{class:"diagram-shape-tool","data-shape":nodeShape(n),"aria-hidden":"true"}),()=>group(NODE_TYPES.map(kind=>{const label=translateKind(kind,tr);return h("button",{type:"button",class:"studio-menu-item","aria-pressed":String(kind===nodeShape(n)),onClick:()=>patch(x=>{x.color=nodeColor(x);x.kind=kind})},h("span",{class:"diagram-shape-tool","data-shape":kind,"aria-hidden":"true"}),h("span",{},label),kind===nodeShape(n)?icon("check"):null)})))),
   group(action("Modifica testo","Edit text","pencil",()=>finish(()=>focusField(id,"title"))),
    action("Modifica descrizione","Edit description","pencil",()=>finish(()=>{emptyDescription=id;selected=id;selectedEdge=null;draw();focusField(id,"text")})),
    action("Elimina nodo","Delete node","trash-2",remove,null,{disabled:data.nodes.length<=1})));
 }
 function renderEdgeMenu(id){
  const edge=data.edges.find(e=>e.id===id);if(!edge)return;
  const patch=fn=>finish(()=>{selected=null;selectedEdge=id;edit(d=>fn(d.edges.find(e=>e.id===id)))});
  const options=(values,current,fn)=>group(values.map(value=>{const label=translateKind(value,tr);return h("button",{type:"button",class:"studio-menu-item","aria-pressed":String(value===current),onClick:()=>patch(e=>fn(e,value))},h("span",{},label),value===current?icon("check"):null)}));
  const remove=guardDelete(()=>finish(()=>edit(d=>d.edges=d.edges.filter(e=>e.id!==id))),tr);
  mainMenu.replaceChildren(group(
   action("Modifica testo","Edit text","pencil",()=>finish(()=>showEdgeTools(id,true))),
   submenu("Tipo di collegamento","Connection type","workflow",h("span",{},translateKind(edge.kind,tr)),()=>options(EDGE_TYPES,edge.kind,(e,v)=>e.kind=v)),
   submenu("Maniglia di partenza","Source port","sliders-horizontal",h("span",{},translateKind(edge.fromPort,tr)),()=>options(PORTS,edge.fromPort,(e,v)=>e.fromPort=v)),
   submenu("Maniglia di arrivo","Target port","sliders-horizontal",h("span",{},translateKind(edge.toPort,tr)),()=>options(PORTS,edge.toPort,(e,v)=>e.toPort=v))),
   group(action("Elimina collegamento","Delete connection","trash-2",remove)));
 }
 function arrange(){finish(()=>{try{commit(autoArrange(data,language),["Disposizione automatica applicata.","Automatic arrangement applied."])}catch{say("Disposizione automatica non disponibile.","Automatic arrangement unavailable.")}})}
 function renderWorkspaceMenu(){
  mainMenu.replaceChildren(group(submenu("Aggiungi forma","Add shape","plus",null,()=>group(NODE_TYPES.map(kind=>h("button",{type:"button",class:"studio-menu-item","data-add-diagram-node":kind,disabled:data.nodes.length>=LIMITS.nodes||!geometry,onClick:()=>{const position=insertPosition;finish(()=>add(kind,position))}},h("span",{class:"diagram-shape-tool","data-shape":kind,"aria-hidden":"true"}),h("span",{},translateKind(kind,tr))))))),
   group(submenu("Zoom","Zoom","maximize",h("span",{},Math.round(scene.getZoom()*100)+"%"),()=>group(
    action("Ingrandisci","Zoom in","plus",()=>finish(()=>scene.setZoom(scene.getZoom()+.15))),
    action("Riduci","Zoom out",null,()=>finish(()=>scene.setZoom(scene.getZoom()-.15))),
    action("Adatta allo spazio","Fit","maximize",()=>finish(()=>scene.fit())),
    action("100%","100%",null,()=>finish(()=>scene.setZoom(1))))),
    action("Disposizione automatica","Auto arrange","workflow",arrange),
    action("Comandi e navigazione","Controls and navigation","circle-help",()=>finish(()=>say("Clic destro: comandi · Alt + rotellina: zoom · Ctrl + rotellina: scorrimento orizzontale","Right-click: commands · Alt + wheel: zoom · Ctrl + wheel: horizontal scroll")))));
 }
 function openMenu(mode,id,x,y,position=null){
  closeNodeMenu();menuMode=mode;menuNode=id;insertPosition=position;
  nodeMenu.classList.toggle("diagram-node-menu",mode==="node");nodeMenu.classList.toggle("diagram-workspace-menu",mode==="workspace");nodeMenu.classList.toggle("diagram-connection-menu",mode==="edge");
  nodeMenu.setAttribute("aria-label",mode==="node"?tr("Comandi nodo","Node commands"):mode==="edge"?tr("Comandi collegamento","Connection commands"):tr("Comandi schema","Diagram commands"));
  if(mode==="node"){selectNode(id);renderNodeMenu(id)}else if(mode==="edge"){selectEdge(id);renderEdgeMenu(id)}else{selected=null;selectedEdge=null;scene.setSelection(null,null);closeEdgeTools();renderWorkspaceMenu()}
  createIcons(nodeMenu);nodeMenu.showPopover();place(mainMenu,x,y);
  dismiss=new AbortController();const signal=dismiss.signal;
  // Only a completed outside click, Escape, or a command dismisses the menu.
  // Scrolling (inside or outside), pointer movement and focus changes are not dismissal signals.
  const outside=ev=>{if(!nodeMenu.isConnected||!nodeMenu.contains(ev.target))closeNodeMenu()};
  document.addEventListener("click",outside,{capture:true,signal});
  document.addEventListener("contextmenu",outside,{capture:true,signal});
  document.addEventListener("keydown",ev=>{
   if(ev.key!=="Escape")return;
   ev.preventDefault();ev.stopPropagation();
   const id=menuNode,mode=menuMode;closeNodeMenu();
   if(id&&mode==="node")focusNode(id);else if(id&&mode==="edge")focusEdge(id);else scene.viewport.focus({preventScroll:true});
  },{capture:true,signal});
  window.addEventListener("resize",()=>{const r=mainMenu.getBoundingClientRect();place(mainMenu,r.left,r.top);if(subTrigger&&!subMenu.hidden)placeSub(subTrigger)},{signal});
  mainMenu.querySelector("button:not(:disabled)")?.focus({preventScroll:true});
 }
 nodeMenu.addEventListener("toggle",()=>{if(!nodeMenu.matches(":popover-open"))resetMenu()});
 nodeMenu.addEventListener("keydown",ev=>{
  if(ev.key==="ArrowLeft"&&subMenu.contains(ev.target)&&!ev.target.matches("input")){ev.preventDefault();const trigger=subTrigger;closeSub();trigger?.focus();return}
  if(!["ArrowUp","ArrowDown","Home","End"].includes(ev.key)||ev.target.matches("input"))return;
  const panel=subMenu.contains(ev.target)?subMenu:mainMenu,buttons=[...panel.querySelectorAll("button:not(:disabled):not([hidden])")];if(!buttons.length)return;
  ev.preventDefault();const i=buttons.indexOf(document.activeElement);
  buttons[ev.key==="Home"?0:ev.key==="End"?buttons.length-1:(i+(ev.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length].focus();
 });
 scene.viewport.addEventListener("dblclick",ev=>{const edge=ev.target.closest("[data-diagram-edge]");if(edge){ev.preventDefault();showEdgeTools(edge.dataset.diagramEdge,true)}});
 scene.viewport.addEventListener("contextmenu",ev=>{
  if(ev.target.closest("[data-diagram-ui]"))return;
  const box=ev.target.closest("[data-diagram-node]"),handle=ev.target.closest("[data-diagram-port]"),id=box?.dataset.diagramNode||handle?.dataset.portNode;
  ev.preventDefault();ev.stopPropagation();
  if(id)openMenu("node",id,ev.clientX,ev.clientY);
  else if(ev.target.closest("[data-diagram-edge]"))openMenu("edge",ev.target.closest("[data-diagram-edge]").dataset.diagramEdge,ev.clientX,ev.clientY);
  else openMenu("workspace",null,ev.clientX,ev.clientY,geometry?scene.logical(ev):null);
 });
 scene.viewport.addEventListener("keydown",ev=>{
  if(ev.key!=="ContextMenu"&&!(ev.shiftKey&&ev.key==="F10"))return;
  const box=ev.target.closest("[data-diagram-node]"),handle=ev.target.closest("[data-diagram-port]"),id=box?.dataset.diagramNode||handle?.dataset.portNode;
  const edge=ev.target.closest("[data-diagram-edge]");ev.preventDefault();const r=(box||handle||edge||scene.viewport).getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  openMenu(id?"node":edge?"edge":"workspace",id||edge?.dataset.diagramEdge||null,x,y,geometry?scene.logical({clientX:x,clientY:y}):null);
 });
 function focusEdge(id){[...scene.stage.querySelectorAll(".diagram-edge-hit")].find(el=>el.dataset.diagramEdge===id)?.focus({preventScroll:true})}
 function positionEdgeTools(){
  const tools=scene.stage.querySelector(".diagram-edge-tools"),edge=geometry?.edges.find(x=>x.id===selectedEdge);if(!tools||!edge?.points)return;
  const point=edge.labelLayout?.anchor||labelPoint(edge.points);if(!point)return;
  tools.style.left=(point.x-geometry.x)+"rem";tools.style.top=(point.y-geometry.y)+"rem";
  tools.dataset.horizontal=String(point.horizontal);
 }
 function showEdgeTools(id,focus=false){
  selectEdge(id);const edge=data.edges.find(x=>x.id===id);if(!edge)return;
  const label=h("input",{type:"text",maxlength:LIMITS.label,class:"diagram-edge-input","data-diagram-label-input":"true","aria-label":tr("Testo sulla freccia","Text on arrow"),placeholder:tr("Testo sulla freccia","Text on arrow"),value:local(edge.label)});
  inlineSave(label,d=>local(d.edges.find(x=>x.id===id).label),(d,value)=>{d.edges.find(x=>x.id===id).label[language]=value});
  label.addEventListener("keydown",ev=>{if(ev.key==="Escape"||ev.key==="Enter"&&!ev.isComposing){ev.preventDefault();label.blur();closeEdgeTools();selectedEdge=null;scene.setSelection(null,null);scene.viewport.focus({preventScroll:true})}});
  const tools=h("div",{class:"diagram-edge-tools","data-diagram-ui":"true"},label);
  label.addEventListener("blur",()=>{if(tools.isConnected)tools.remove()});
  if(!geometry?.edges.find(x=>x.id===id)?.points){props.replaceChildren(tools);tools.classList.add("diagram-unrouted-tools")}else{scene.stage.append(tools);positionEdgeTools()}
  createIcons(tools);if(focus)label.focus({preventScroll:true});
 }
 function renderRecovery(){
  const selectNodeField=select(tr("Nodo da correggere","Node to repair"),data.nodes.map(n=>[n.id,local(n.title)||n.id]),selected||data.nodes[0].id);
  const remove=button(tr("Elimina nodo","Delete node"),guardDelete(()=>edit(d=>{const id=selectNodeField.input.value;d.nodes=d.nodes.filter(n=>n.id!==id);d.edges=d.edges.filter(x=>x.from!==id&&x.to!==id)}),tr),{disabled:data.nodes.length<=1},"trash-2");
  props.replaceChildren(selectNodeField.el,remove);createIcons(props);
 }
 function draw(){
  closeNodeMenu();clearTimeout(layoutTimer);layoutTimer=null;
  try{geometry=withMargins(editorGeometry(data))}catch{
   geometry=null;scene.stage.replaceChildren();renderRecovery();say("Schema troppo denso: elimina un nodo per recuperare lo schema.","Diagram too dense: remove a node to recover the diagram.");return
  }
  props.replaceChildren();
  scene.draw(geometry,{loc:local,editor:true,selected,selectedEdge,edgeClick:selectEdge,nodeClick:id=>selectNode(id,true),nodeKey,nodeContent});
  if(geometry.edges.some(e=>!e.points))say("Un collegamento non ha un percorso disponibile. Sposta le caselle o cambia maniglie.","A connection could not be routed. Move nodes or change ports.");
 }
 scene.stage.addEventListener("pointerdown",e=>{
  if(!geometry||e.button!==0||!e.isPrimary||e.target.closest("textarea,input,select,[data-diagram-ui],[popover]"))return;
  const handle=e.target.closest("[data-diagram-port]"),node=e.target.closest("[data-diagram-node]");
  if(!handle&&!node){if(!e.target.closest("[data-diagram-edge]")){selected=null;selectedEdge=null;scene.setSelection(null,null);closeEdgeTools()}return;}
  e.preventDefault();const point=scene.logical(e);
  if(handle){
   const id=handle.dataset.portNode,side=handle.dataset.diagramPort,box=geometry.boxes.find(b=>b.id===id),start=port(box,side);
   gesture={kind:"link",pointer:e.pointerId,id,side,start};scene.linkPreview(start,point);
   say("Trascina sulla maniglia di un altro nodo.","Drag onto another node’s handle.");
  }else{
   const id=node.dataset.diagramNode,box=geometry.boxes.find(b=>b.id===id);
   gesture={kind:"move",pointer:e.pointerId,id,box,dx:point.x-box.x,dy:point.y-box.y,start:point,last:point,ghost:scene.ghost(box.x,box.y,box.w,box.h)};
  }
  scene.stage.setPointerCapture(e.pointerId);
 });
 scene.stage.addEventListener("pointermove",e=>{
  if(!gesture||gesture.pointer!==e.pointerId)return;const p=scene.logical(e);
  if(gesture.kind==="link")scene.linkPreview(gesture.start,p);
  else{gesture.last=p;gesture.ghost.style.left=(clamp(p.x-gesture.dx)-geometry.x)+"rem";gesture.ghost.style.top=(clamp(p.y-gesture.dy)-geometry.y)+"rem"}
 });
 scene.stage.addEventListener("pointerup",e=>{
  if(!gesture||gesture.pointer!==e.pointerId)return;
  const g=gesture,p=scene.logical(e);gesture=null;
  if(g.kind==="move"){
   if(Math.hypot(p.x-g.start.x,p.y-g.start.y)<.2){g.ghost.remove();selectNode(g.id,true)}
   else{g.ghost.remove();moveNode(g.id,p.x-g.dx,p.y-g.dy)}
  }else{
   let best=null,dist=1.15;for(const b of geometry.boxes.filter(b=>b.id!==g.id))for(const side of PORTS){const q=port(b,side),d=Math.hypot(q.x-p.x,q.y-p.y);if(d<dist){best={id:b.id,side};dist=d}}
   if(best)connect(g.id,best.id,g.side,best.side);else{draw();say("Collegamento annullato.","Connection cancelled.")}
  }
 });
 const cancel=()=>{if(!gesture)return;gesture=null;draw();say("Operazione annullata.","Operation cancelled.")};
 scene.stage.addEventListener("pointercancel",cancel);scene.stage.addEventListener("lostpointercapture",cancel);
 scene.stage.addEventListener("keydown",e=>{if(e.key==="Escape")cancel()});
 // Keyboard-only linking: Enter on source port, then Enter on destination port.
 scene.stage.addEventListener("click",ev=>{const p=ev.target.closest("[data-diagram-port]");if(!p||ev.detail!==0)return;const id=p.dataset.portNode,side=p.dataset.diagramPort;
  if(connectionSource&&connectionSource.id!==id){const source=connectionSource;connectionSource=null;connect(source.id,id,source.side,side)}
  else{connectionSource={id,side};selectNode(id);say("Seleziona la maniglia di destinazione con Invio.","Select a destination handle with Enter.")}
 });
 scene.stage.addEventListener("keydown",ev=>{if(ev.key==="Escape")connectionSource=null});
 const menuAccess=button(tr("Apri comandi schema","Open diagram commands"),()=>{
  const r=menuAccess.getBoundingClientRect(),id=selected&&nodeBy(selected)?selected:null;openMenu(id?"node":selectedEdge?"edge":"workspace",id||selectedEdge,r.left,r.bottom)
 },{class:"btn studio-icon-button diagram-menu-access","aria-haspopup":"dialog","aria-controls":nodeMenu.id},"ellipsis",true);
 const title=h("input",{type:"text",class:"diagram-inline-diagram-title",maxlength:LIMITS.title,"aria-label":tr("Titolo dello schema","Diagram title"),placeholder:tr("Titolo dello schema","Diagram title"),value:local(data.title)});
 inlineSave(title,d=>local(d.title),(d,value)=>{d.title[language]=value},{layout:false});
 draw();
 return h("div",{class:"diagram-editor"},h("div",{class:"diagram-title-line"},title,menuAccess),scene.viewport,status,props,nodeMenu);
}

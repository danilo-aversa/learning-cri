import {NODE_TYPES,NODE_COLORS,nodeShape,nodeColor,EDGE_TYPES,PORTS,LIMITS,newNode,parseDiagram} from "./diagram-model.js?v=0.5.32";
import {geometryFor,createScene,translateKind} from "./diagram-view.js?v=0.5.32";
import {port,autoArrange} from "./diagram-engine.js?v=0.5.32";
import {iconNames,createIcons} from "./icons.js";
import {guardDelete} from "./studio-delete.js";
const copy=x=>JSON.parse(JSON.stringify(x));
const clamp=x=>Math.max(0,Math.min(LIMITS.position,Math.round(x)));
let serial=0;
function uid(prefix,items){let id;do{id=prefix+"-"+(++serial)}while(items.some(x=>x.id===id));return id}
export function diagramEditor(block,{h,icon,tr,language,onChange}){
 let data=parseDiagram(block,{draft:true}),selected=data.nodes[0]?.id,selectedEdge=null,geometry,gesture=null;
 const scene=createScene({h,icon,tr,editorControls:true}),props=h("div",{class:"diagram-editor-properties stack"}),status=h("p",{class:"diagram-editor-status small muted",role:"status","aria-live":"polite"},tr("Trascina i nodi per spostarli, le maniglie per collegarli.","Drag nodes to move them, handles to connect them."));
 const local=v=>v?.[language]||"",nodeBy=id=>data.nodes.find(n=>n.id===id);
 const say=(it,en)=>{status.textContent=tr(it,en)};
 const button=(label,fn,attrs={},ico=null,only=false)=>h("button",{type:"button",class:only?"btn studio-icon-button":"btn studio-tool",onClick:fn,"aria-label":label,title:label,...attrs},ico?icon(ico):null,only?null:label);
 function field(label,value,max,multi=false){const input=h(multi?"textarea":"input",{"aria-label":label,maxlength:max,...(multi?{rows:3}:{type:"text"}),value});return {input,el:h("label",{class:"field"},label,input)}}
 function select(label,values,value){const input=h("select",{"aria-label":label},values.map(([id,text])=>h("option",{value:id},text)));input.value=value;return {input,el:h("label",{class:"field"},label,input)}}
 const kindOptions=types=>types.map(k=>[k,translateKind(k,tr)]);
 function focusNode(id){[...scene.stage.querySelectorAll("[data-diagram-node]")].find(el=>el.dataset.diagramNode===id)?.focus({preventScroll:true})}
 function selectNode(id,focus=false){selected=id;selectedEdge=null;draw();if(focus)focusNode(id)}
 function selectEdge(id){selected=null;selectedEdge=id;draw();props.querySelector("[data-diagram-label-input]")?.focus({preventScroll:true})}
 function commit(next,message=null,focus=false){
  try{
   next=parseDiagram(next,{draft:true});
   let g=null;
   try{g=geometryFor(next,language)}catch{if(geometry||next.nodes.length>data.nodes.length)throw Error("Diagram too dense")}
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
 function add(kind){
  if(!geometry){say("Riduci la densità dello schema prima di aggiungere nodi.","Reduce diagram density before adding nodes.");return}
  if(data.nodes.length>=LIMITS.nodes){say("Limite di nodi raggiunto.","Node limit reached.");return}
  const id=uid("node",data.nodes),anchor=geometry.boxes.find(n=>n.id===selected)||geometry.boxes.at(-1),x=clamp(anchor?.x??2),y=clamp((anchor?.y??0)+(anchor?.h??0)+3);
  const old=selected;selected=id;selectedEdge=null;if(!edit(b=>b.nodes.push(newNode(id,kind,x,y)),["Nodo aggiunto.","Node added."]))selected=old;
 }
 function connect(from,to,fromPort,toPort,kind="directed",label={it:"",en:""}){
  if(from===to||!nodeBy(from)||!nodeBy(to)||data.edges.length>=LIMITS.edges){draw();say("Collegamento non valido o limite raggiunto.","Invalid connection or limit reached.");return}
  if(data.edges.some(e=>e.from===from&&e.to===to&&e.fromPort===fromPort&&e.toPort===toPort)){draw();say("Il collegamento esiste già.","Connection already exists.");return}
  const id=uid("edge",data.edges);selected=null;selectedEdge=id;
  if(!edit(b=>b.edges.push({id,from,to,fromPort,toPort,kind,label}),["Collegamento creato.","Connection created."])){selected=from;selectedEdge=null;draw();say("Collegamento non valido.","Invalid connection.")}else props.querySelector("[data-diagram-label-input]")?.focus({preventScroll:true});
 }
 function moveNode(id,x,y,focus=false){
  // The moved node gets priority during collision resolution. Keep source reading order afterwards.
  const next=copy(data),i=next.nodes.findIndex(n=>n.id===id);if(i<0)return;
  const [n]=next.nodes.splice(i,1);n.x=clamp(x);n.y=clamp(y);next.nodes.unshift(n);
  try{const boxes=geometryFor(next,language).boxes;next.nodes.splice(0,1);next.nodes.splice(i,0,n);for(const node of next.nodes){const b=boxes.find(x=>x.id===node.id);node.x=b.x;node.y=b.y}
   selected=id;selectedEdge=null;commit(next,["Posizione aggiornata sulla griglia.","Position updated on the grid."],focus)
  }catch{draw();say("Posizione non disponibile.","Position unavailable.")}
 }
 function nodeKey(e,id){
  const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},delta=directions[e.key];
  if(!delta)return;e.preventDefault();const n=geometry.boxes.find(b=>b.id===id);moveNode(id,n.x+delta[0],n.y+delta[1],true)
 }
 function renderProperties(){
  const title=field(tr("Titolo dello schema","Diagram title"),local(data.title),LIMITS.title),titleApply=button(tr("Applica titolo","Apply title"),()=>edit(b=>b.title[language]=title.input.value),{},"check",true);
  const nodeChoice=select(tr("Nodo selezionato","Selected node"),[["",tr("Nessuno","None")],...data.nodes.map(n=>[n.id,local(n.title)||n.id])],selected??"");
  nodeChoice.input.addEventListener("change",()=>selectNode(nodeChoice.input.value||null));
  const edgeChoice=select(tr("Collegamento selezionato","Selected connection"),[["",tr("Nessuno","None")],...data.edges.map(e=>[e.id,(local(nodeBy(e.from)?.title)||e.from)+" → "+(local(nodeBy(e.to)?.title)||e.to)])],selectedEdge??"");
  edgeChoice.input.addEventListener("change",()=>selectEdge(edgeChoice.input.value||null));
  const children=[h("div",{class:"diagram-title-row"},title.el,h("div",{class:"diagram-field-action studio-property-group"},titleApply)),h("div",{class:"diagram-editor-fields"},nodeChoice.el,edgeChoice.el)];
  const n=nodeBy(selected),edge=data.edges.find(e=>e.id===selectedEdge);
  if(n){
   const kind=select(tr("Forma","Shape"),kindOptions(NODE_TYPES),nodeShape(n)),
   name=field(tr("Titolo del nodo","Node title"),local(n.title),LIMITS.title),desc=field(tr("Descrizione","Description"),local(n.text),LIMITS.text,true);
   let chosenColor=nodeColor(n),chosenIcon=n.icon||"";
   const colors=h("div",{class:"diagram-color-palette studio-property-group",role:"group","aria-label":tr("Colore","Color")});
   for(const color of NODE_COLORS){const label=translateKind(color,tr);colors.append(h("button",{type:"button",class:"btn studio-icon-button diagram-color-option","data-node-color":color,"aria-label":label,title:label,"aria-pressed":String(color===chosenColor),onClick:()=>{chosenColor=color;for(const btn of colors.children)btn.setAttribute("aria-pressed",String(btn.dataset.nodeColor===color))}},h("span",{class:"diagram-color-swatch","aria-hidden":"true"})))}
   const picker=h("details",{class:"diagram-icon-picker"}),preview=h("span",{class:"diagram-icon-preview"},chosenIcon?icon(chosenIcon):icon("plus"),chosenIcon||tr("Nessuna","None"));
   const search=h("input",{type:"search","aria-label":tr("Cerca icone","Search icons"),placeholder:tr("Cerca icone","Search icons")});
   const grid=h("div",{class:"studio-comparison-icon-grid diagram-icon-grid"});
   function chooseIcon(id){chosenIcon=id;preview.replaceChildren(id?icon(id):icon("plus"),document.createTextNode(id||tr("Nessuna","None")));createIcons(preview);for(const btn of grid.children)btn.setAttribute("aria-pressed",String(btn.dataset.iconName===id));picker.open=false;picker.querySelector("summary")?.focus()}
   for(const id of ["",...[...iconNames].sort()])grid.append(h("button",{type:"button",class:"btn studio-icon-button","data-icon-name":id,"aria-label":id||tr("Nessuna icona","No icon"),title:id||tr("Nessuna icona","No icon"),"aria-pressed":String(id===chosenIcon),onClick:()=>chooseIcon(id)},icon(id||"x")));
   search.addEventListener("input",()=>{const q=search.value.toLowerCase();for(const btn of grid.children)btn.hidden=!!q&&!btn.dataset.iconName.includes(q)});
   picker.append(h("summary",{},preview),search,grid);
   const appearance=h("div",{class:"diagram-editor-fields"},h("div",{class:"field"},tr("Colore","Color"),colors),h("div",{class:"field"},tr("Icona","Icon"),picker));
   const apply=button(tr("Applica modifiche al nodo","Apply node changes"),()=>edit(b=>{const target=b.nodes.find(x=>x.id===n.id);target.kind=kind.input.value;target.color=chosenColor;target.title[language]=name.input.value;target.text[language]=desc.input.value;if(chosenIcon)target.icon=chosenIcon;else delete target.icon}),{},"check");
   const remove=button(tr("Elimina nodo","Delete node"),guardDelete(()=>edit(b=>{b.nodes=b.nodes.filter(x=>x.id!==n.id);b.edges=b.edges.filter(e=>e.from!==n.id&&e.to!==n.id)}),tr),{disabled:data.nodes.length<=1,class:"btn studio-icon-button studio-property-delete"},"trash-2",true);
   const target=select(tr("Destinazione","Destination"),data.nodes.filter(x=>x.id!==n.id).map(x=>[x.id,local(x.title)||x.id]),data.nodes.find(x=>x.id!==n.id)?.id??"");
   const fromPort=select(tr("Maniglia di partenza","Source port"),kindOptions(PORTS),"right"),toPort=select(tr("Maniglia di arrivo","Target port"),kindOptions(PORTS),"left"),connectionKind=select(tr("Tipo di collegamento","Connection type"),kindOptions(EDGE_TYPES),"directed");
   children.push(h("h4",{class:"diagram-property-title"},tr("Proprietà del nodo","Node properties")),h("div",{class:"diagram-editor-fields"},kind.el,name.el,desc.el),appearance,h("div",{class:"studio-property-group"},apply,remove),
    h("details",{class:"diagram-connection-form"},h("summary",{},tr("Crea collegamento senza trascinare","Create connection without dragging")),h("div",{class:"diagram-editor-fields"},target.el,fromPort.el,toPort.el,connectionKind.el),
    button(tr("Collega","Connect"),()=>connect(n.id,target.input.value,fromPort.input.value,toPort.input.value,connectionKind.input.value),{disabled:data.nodes.length<2||data.edges.length>=LIMITS.edges},"link")));
  }else if(edge){
   const kind=select(tr("Tipo di collegamento","Connection type"),kindOptions(EDGE_TYPES),edge.kind),label=field(tr("Testo sulla freccia","Text on arrow"),local(edge.label),LIMITS.label),from=select(tr("Maniglia di partenza","Source port"),kindOptions(PORTS),edge.fromPort),to=select(tr("Maniglia di arrivo","Target port"),kindOptions(PORTS),edge.toPort);
   label.input.dataset.diagramLabelInput="true";
   children.push(h("h4",{class:"diagram-property-title"},tr("Proprietà del collegamento","Connection properties")),h("div",{class:"diagram-editor-fields"},label.el,kind.el,from.el,to.el),
    h("div",{class:"studio-property-group"},button(tr("Applica collegamento","Apply connection"),()=>edit(b=>{const e=b.edges.find(x=>x.id===edge.id);e.kind=kind.input.value;e.label[language]=label.input.value;e.fromPort=from.input.value;e.toPort=to.input.value}),{},"check"),
     button(tr("Elimina collegamento","Delete connection"),guardDelete(()=>edit(b=>b.edges=b.edges.filter(e=>e.id!==edge.id)),tr),{class:"btn studio-icon-button studio-property-delete"},"trash-2",true)));
  }
  props.replaceChildren(...children);createIcons(props);
 }
 function draw(){
  try{geometry=geometryFor(data,language)}catch{
   geometry=null;scene.stage.replaceChildren();renderProperties();say("Schema troppo denso: riduci i nodi o il testo nelle proprietà.","Diagram too dense: reduce nodes or text in the properties.");return
  }
  const minX=Math.min(-3,geometry.x),minY=Math.min(-3,geometry.y);
  geometry={...geometry,x:minX,y:minY,w:Math.max(48,geometry.x+geometry.w-minX+8),h:Math.max(32,geometry.y+geometry.h-minY+8)};
  scene.draw(geometry,{loc:local,editor:true,selected,selectedEdge,edgeClick:selectEdge,nodeClick:id=>selectNode(id,true),nodeKey});
  renderProperties();
  if(geometry.edges.some(e=>!e.points))say("Un collegamento non ha un percorso disponibile. Sposta le caselle o cambia maniglie.","A connection could not be routed. Move nodes or change ports.");
 }
 scene.stage.addEventListener("pointerdown",e=>{
  if(!geometry||e.button!==0||!e.isPrimary)return;
  const handle=e.target.closest("[data-diagram-port]"),node=e.target.closest("[data-diagram-node]");
  if(!handle&&!node)return;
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
   if(Math.hypot(p.x-g.start.x,p.y-g.start.y)<.2)selectNode(g.id,true);
   else{g.ghost.remove();moveNode(g.id,p.x-g.dx,p.y-g.dy)}
  }else{
   let best=null,dist=1.15;for(const b of geometry.boxes.filter(b=>b.id!==g.id))for(const side of PORTS){const q=port(b,side),d=Math.hypot(q.x-p.x,q.y-p.y);if(d<dist){best={id:b.id,side};dist=d}}
   if(best)connect(g.id,best.id,g.side,best.side);else{draw();say("Collegamento annullato.","Connection cancelled.")}
  }
 });
 const cancel=()=>{if(!gesture)return;gesture=null;draw();say("Operazione annullata.","Operation cancelled.")};
 scene.stage.addEventListener("pointercancel",cancel);scene.stage.addEventListener("lostpointercapture",cancel);
 scene.stage.addEventListener("keydown",e=>{if(e.key==="Escape")cancel()});
 // Keyboard activation of a port selects the source node; the accessible connection
 // form then supplies destination and ports without requiring a pointer.
 scene.stage.addEventListener("click",e=>{const p=e.target.closest("[data-diagram-port]");if(p&&e.detail===0){const id=p.dataset.portNode,side=p.dataset.diagramPort;selectNode(id);const form=props.querySelector(".diagram-connection-form");if(form)form.open=true;const source=props.querySelector("select[aria-label='"+tr("Maniglia di partenza","Source port")+"']");if(source){source.value=side;source.focus()}}});
 const arrange=button(tr("Disposizione automatica","Auto arrange"),()=>{try{commit(autoArrange(data,language),["Disposizione automatica applicata.","Automatic arrangement applied."])}catch{say("Disposizione automatica non disponibile.","Automatic arrangement unavailable.")}},{},"workflow",true);
 const shapeTools=NODE_TYPES.map(kind=>{const label=tr("Aggiungi","Add")+" "+translateKind(kind,tr);return h("button",{type:"button",class:"btn studio-icon-button","aria-label":label,title:label,"data-add-diagram-node":kind,onClick:()=>add(kind)},h("span",{class:"diagram-shape-tool","data-shape":kind,"aria-hidden":"true"}))});
 const addTools=h("div",{class:"studio-property-group diagram-node-tools",role:"group","aria-label":tr("Aggiungi forma","Add shape")},shapeTools,arrange);
 const toolbar=h("div",{class:"diagram-editor-toolbar"},addTools,scene.tools);
 draw();
 return h("div",{class:"diagram-editor"},toolbar,scene.viewport,status,props);
}

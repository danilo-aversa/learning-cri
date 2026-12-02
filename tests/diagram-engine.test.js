import test from "node:test";import assert from "node:assert/strict";
import {parseDiagram,diagramSample,newDiagram,newNode,nodeShape,nodeColor,NODE_TYPES,NODE_COLORS} from "../src/diagram-model.js";
import {layoutDiagram,routeDiagram,measureNode,port,roundedPath,diagramGeometry,autoArrange,placeEdgeLabels} from "../src/diagram-engine.js";
test("strict graph validation, sample and backward-compatible draft",()=>{const b=diagramSample();assert.equal(parseDiagram(b).nodes.length,8);assert.equal(parseDiagram(newDiagram()).edges.length,0);for(const edit of [b=>b.nodes[0].x=-1,b=>b.nodes[0].icon="bogus",b=>b.edges[0].to="missing",b=>b.edges[0].kind="script",b=>b.nodes[0].title.en=""]){const copy=structuredClone(b);edit(copy);assert.throws(()=>parseDiagram(copy))}});
test("size is snapped, long words wrap and collision resolution is deterministic",()=>{const b=diagramSample();b.nodes[1].x=b.nodes[0].x;b.nodes[1].y=b.nodes[0].y;b.nodes[1].text.it="test ".repeat(65);const boxes=layoutDiagram(b);assert.deepEqual(boxes,layoutDiagram(b));for(const a of boxes){assert.equal(a.w%2,0);assert.equal(a.h%2,0);for(const c of boxes.filter(c=>c!==a))assert.ok(a.x+a.w<=c.x||c.x+c.w<=a.x||a.y+a.h<=c.y||c.y+c.h<=a.y)}assert.ok(measureNode(b.nodes[1]).h>4)});
test("router avoids an intervening node and preserves orthogonal ports",()=>{const boxes=[{id:"a",x:0,y:8,w:4,h:4},{id:"b",x:20,y:8,w:4,h:4},{id:"c",x:9,y:5,w:6,h:10}];const e={id:"e",from:"a",to:"b",fromPort:"right",toPort:"left"};const r=routeDiagram(boxes,[e])[0];assert.ok(r.points);assert.deepEqual(r.points[0],port(boxes[0],"right"));assert.deepEqual(r.points.at(-1),port(boxes[1],"left"));for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i];assert.ok(a.x===b.x||a.y===b.y);for(let t=0;t<=1;t+=.05){const x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;assert.ok(!(x>=9&&x<=15&&y>=5&&y<=15))}}assert.match(roundedPath(r.points),/^M /)});
test("all sample routes in both languages",()=>{for(const lang of ["it","en"]){const g=diagramGeometry(diagramSample(),lang);assert.equal(g.edges.filter(e=>e.points).length,8);assert.ok(g.w>0&&g.h>0)}});

test("language switches preserve node coordinates and size envelope",()=>{
 const b=diagramSample();b.nodes[0].title.en="A considerably longer title than the Italian label";
 const a=layoutDiagram(b,"it"),c=layoutDiagram(b,"en");
 const positions=boxes=>boxes.map(({x,y,w,h})=>({x,y,w,h}));
 assert.deepEqual(positions(a),positions(c));
});
test("automatic arrangement preserves graph identity, handles cycles and produces valid grid positions",()=>{
 const b=diagramSample(),a=autoArrange(b);
 assert.deepEqual(a.edges,b.edges);assert.deepEqual(a.nodes.map(n=>n.id),b.nodes.map(n=>n.id));
 assert.equal(parseDiagram(a).nodes.length,b.nodes.length);
 assert.equal(diagramGeometry(a,"it").edges.filter(e=>e.points).length,b.edges.length);
});

test("shape and color are independent and legacy diagrams remain valid",()=>{
 for(const kind of NODE_TYPES)for(const color of NODE_COLORS){const b=newDiagram();b.nodes=[{...newNode("n",kind),color,icon:"scale"}];const n=parseDiagram(b).nodes[0];assert.equal(nodeShape(n),kind);assert.equal(nodeColor(n),color);assert.equal(n.icon,"scale")}
 const legacy=newDiagram();legacy.nodes[0].kind="decision";delete legacy.nodes[0].color;const n=parseDiagram(legacy).nodes[0];assert.equal(nodeShape(n),"diamond");assert.equal(nodeColor(n),"amber");
 legacy.nodes[0].color="not-a-color";assert.throws(()=>parseDiagram(legacy));
});

test("long bilingual titles and descriptions fit the same content envelope in all shapes",()=>{
 for(const kind of NODE_TYPES){
  const n=newNode("long",kind);n.title.it="W".repeat(120);n.title.en="A long title with multiple words ".repeat(3);n.text.it="Un testo lungo da visualizzare senza tagli. ".repeat(8);n.text.en="Line one\nLine two\n"+"W".repeat(300);n.icon="scale";
  const it=measureNode(n,"it"),en=measureNode(n,"en"),factor=kind==="diamond"?.46:kind==="ellipse"?.68:1;
  assert.equal(it.w,en.w);assert.equal(it.h,en.h);assert.equal(it.contentWidth,en.contentWidth);
  for(const b of [it,en]){assert.ok(b.contentHeight+16<=b.h*16*factor+1e-8);assert.ok(b.titleFont>=14&&b.bodyFont>=13);assert.ok(b.titleHeight>=b.titleLines.length*b.titleLine);assert.ok(b.textHeight>=b.textLines.length*b.bodyLine)}
 }
});
test("browser field metrics can increase the layout beyond estimated line count",()=>{
 const n=newNode("m","rectangle");const m=(s,size)=>s.length*size*.6;m.fieldHeight=()=>240;
 const b=measureNode(n,"it",m);assert.ok(b.titleHeight>=240);assert.ok(b.h*16>=b.titleHeight+16);
});

test("edge label placement avoids a nearby node, wraps long text and expands the bounds",()=>{const boxes=[{x:3,y:0,w:8,h:4}],e={id:"e",label:{it:"Una descrizione molto lunga del collegamento",en:"Long connection description"},points:[{x:0,y:5},{x:18,y:5}]};const [placed]=placeEdgeLabels(boxes,[e],"it");assert.ok(placed.labelLayout.lines.length>1);assert.equal(placed.labelLayout.collision,0);assert.ok(placed.labelLayout.y>=5);assert.deepEqual(placeEdgeLabels(boxes,[e],"it"),[placed]);});

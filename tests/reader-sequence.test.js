import test from "node:test";import assert from "node:assert/strict";import {sequenceLayout,sequenceRoute,sequenceColumns} from "../src/reader-sequence.js";
test("serpentine turns and incomplete final row",()=>{const l=sequenceLayout(7,3);assert.deepEqual(l.map(({row,col})=>[row,col]),[[0,0],[0,1],[0,2],[1,2],[1,1],[1,0],[2,0]]);assert.deepEqual(l.map(x=>x.outlet),["right","right","bottom","left","left","bottom","none"]);assert.deepEqual(l.map(x=>x.inlet),["none","left","left","top","right","right","top"])});
test("all sizes connect adjacent grid cells, close ends and mirror RTL",()=>{const inverse={right:"left",left:"right",top:"bottom",bottom:"top"};for(let n=1;n<=12;n++)for(let c=1;c<=12;c++)for(const rtl of [false,true]){const l=sequenceLayout(n,c,rtl);assert.equal(l[0].inlet,"none");assert.equal(l.at(-1).outlet,"none");assert.equal(new Set(l.map(x=>x.row+":"+x.col)).size,n);for(let i=1;i<n;i++){assert.equal(Math.abs(l[i].row-l[i-1].row)+Math.abs(l[i].col-l[i-1].col),1);assert.equal(l[i].inlet,inverse[l[i-1].outlet])}}assert.equal(sequenceLayout(2,2,true)[0].outlet,"left");assert.equal(sequenceLayout(2,1)[0].outlet,"bottom")});
test("balanced rows avoid a sparse final row",()=>{
 assert.equal(sequenceColumns(7,500,100),4);assert.equal(sequenceColumns(11,500,100),4);assert.equal(sequenceColumns(3,500,100),3);assert.equal(sequenceColumns(7,80,100),1);
 for(let n=1;n<=40;n++)for(let cap=1;cap<=12;cap++){const cols=sequenceColumns(n,cap*100,100);assert.ok(cols>=1&&cols<=cap&&cols<=n)}
});
test("turns lie outside the complete label cell on both sides",()=>{
 const points=sequenceLayout(7,3).map(p=>({x:70+p.col*100,y:30+p.row*100,row:p.row,left:25+p.col*100,right:115+p.col*100}));
 const r=sequenceRoute(points,3,340,12);
 assert.deepEqual(r.turns,[{x:327,y:80},{x:13,y:180}]);
 assert.ok(r.path.includes("L 315 30 C"));assert.ok(r.path.includes("L 327 118 C"));assert.ok(r.path.includes("L 25 130 C"));assert.ok(r.path.endsWith("L 70 230"));
});
test("mirrored route turns to the correct physical side",()=>{
 const points=sequenceLayout(5,3,true).map(p=>({x:270-p.col*100,y:30+p.row*100,row:p.row,left:225-p.col*100,right:315-p.col*100}));
 const r=sequenceRoute(points,3,340,12);
 assert.equal(r.turns[0].x,13);assert.ok(r.path.includes("L 25 30 C"));
});
test("vertical, single, and empty sequences have no artificial turns",()=>{
 assert.deepEqual(sequenceRoute([],1,100),{path:"",turns:[],arrows:[]});
 assert.deepEqual(sequenceRoute([{x:20,y:10,row:0}],1,100),{path:"M 20 10",turns:[],arrows:[]});
 const r=sequenceRoute([{x:20,y:10,row:0},{x:20,y:60,row:1},{x:20,y:130,row:2}],1,100);
 assert.equal(r.path,"M 20 10 L 20 60 L 20 130");assert.deepEqual(r.turns,[]);
});

test("each adjacent pair gets exactly one correctly directed midpoint arrow",()=>{
 const pts=sequenceLayout(7,3).map(p=>({x:70+p.col*100,y:30+p.row*100,row:p.row,left:25+p.col*100,right:115+p.col*100}));
 const r=sequenceRoute(pts,3,340,12);assert.equal(r.arrows.length,6);
 assert.deepEqual(r.arrows.map(a=>a.angle),[0,0,90,180,180,90]);
 assert.deepEqual(r.arrows[0],{x:120,y:30,angle:0});
 const vertical=sequenceRoute([{x:20,y:10,row:0},{x:20,y:60,row:1}],1,100);
 assert.deepEqual(vertical.arrows,[{x:20,y:35,angle:90}]);
 const rtl=sequenceRoute([{x:200,y:30,row:0},{x:100,y:30,row:0}],2,240);
 assert.equal(rtl.arrows[0].angle,180);
});

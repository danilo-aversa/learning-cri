import test from "node:test";import assert from "node:assert/strict";import {sequenceLayout,sequenceRoute} from "../src/reader-sequence.js";
test("serpentine turns and incomplete final row",()=>{const l=sequenceLayout(7,3);assert.deepEqual(l.map(({row,col})=>[row,col]),[[0,0],[0,1],[0,2],[1,2],[1,1],[1,0],[2,0]]);assert.deepEqual(l.map(x=>x.outlet),["right","right","bottom","left","left","bottom","none"]);assert.deepEqual(l.map(x=>x.inlet),["none","left","left","top","right","right","top"])});
test("all sizes connect adjacent grid cells, close ends and mirror RTL",()=>{const inverse={right:"left",left:"right",top:"bottom",bottom:"top"};for(let n=1;n<=12;n++)for(let c=1;c<=12;c++)for(const rtl of [false,true]){const l=sequenceLayout(n,c,rtl);assert.equal(l[0].inlet,"none");assert.equal(l.at(-1).outlet,"none");assert.equal(new Set(l.map(x=>x.row+":"+x.col)).size,n);for(let i=1;i<n;i++){assert.equal(Math.abs(l[i].row-l[i-1].row)+Math.abs(l[i].col-l[i-1].col),1);assert.equal(l[i].inlet,inverse[l[i-1].outlet])}}assert.equal(sequenceLayout(2,2,true)[0].outlet,"left");assert.equal(sequenceLayout(2,1)[0].outlet,"bottom")});
test("continuous route follows marker centers and uses two curved turns",()=>{
 const points=sequenceLayout(7,3).map(p=>({x:40+p.col*100,y:30+p.row*100,row:p.row}));
 const r=sequenceRoute(points,3,280,28);
 assert.equal(r.path,"M 40 30 L 140 30 L 240 30 C 268 30 268 130 240 130 L 140 130 L 40 130 C 12 130 12 230 40 230");
 assert.deepEqual(r.turns,[{x:261,y:80},{x:19,y:180}]);
});
test("mirrored route turns to the correct physical side",()=>{
 const points=sequenceLayout(5,3,true).map(p=>({x:240-p.col*100,y:30+p.row*100,row:p.row}));
 const r=sequenceRoute(points,3,280,28);
 assert.ok(r.path.includes("C 12 30 12 130 40 130"));assert.equal(r.turns[0].x,19);
});
test("vertical, single, and empty sequences have no artificial turns",()=>{
 assert.deepEqual(sequenceRoute([],1,100),{path:"",turns:[]});
 assert.deepEqual(sequenceRoute([{x:20,y:10,row:0}],1,100),{path:"M 20 10",turns:[]});
 const r=sequenceRoute([{x:20,y:10,row:0},{x:20,y:60,row:1},{x:20,y:130,row:2}],1,100);
 assert.equal(r.path,"M 20 10 L 20 60 L 20 130");assert.deepEqual(r.turns,[]);
});
test("turns stay inside the route width even near the edge",()=>{
 const r=sequenceRoute([{x:20,y:20,row:0},{x:97,y:20,row:0},{x:97,y:70,row:1}],2,100,28);
 assert.ok(r.path.includes("C 100 20 100 70 97 70"));assert.ok(r.turns[0].x<=100);
});

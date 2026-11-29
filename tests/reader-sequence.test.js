import test from "node:test";import assert from "node:assert/strict";import {sequenceLayout,sequencePolygon} from "../src/reader-sequence.js";
test("serpentine turns and incomplete final row",()=>{const l=sequenceLayout(7,3);assert.deepEqual(l.map(({row,col})=>[row,col]),[[0,0],[0,1],[0,2],[1,2],[1,1],[1,0],[2,0]]);assert.deepEqual(l.map(x=>x.outlet),["right","right","bottom","left","left","bottom","none"]);assert.deepEqual(l.map(x=>x.inlet),["none","left","left","top","right","right","top"])});
test("all sizes connect adjacent grid cells, close ends and mirror RTL",()=>{const inverse={right:"left",left:"right",top:"bottom",bottom:"top"};for(let n=1;n<=12;n++)for(let c=1;c<=12;c++)for(const rtl of [false,true]){const l=sequenceLayout(n,c,rtl);assert.equal(l[0].inlet,"none");assert.equal(l.at(-1).outlet,"none");assert.equal(new Set(l.map(x=>x.row+":"+x.col)).size,n);for(let i=1;i<n;i++){assert.equal(Math.abs(l[i].row-l[i-1].row)+Math.abs(l[i].col-l[i-1].col),1);assert.equal(l[i].inlet,inverse[l[i-1].outlet])}}assert.equal(sequenceLayout(2,2,true)[0].outlet,"left");assert.equal(sequenceLayout(2,1)[0].outlet,"bottom")});
test("closed, straight and corner polygons",()=>{assert.equal(sequencePolygon("none","none").split(",").length,4);assert.equal(sequencePolygon("left","right").split(",").length,10);assert.equal(sequencePolygon("left","bottom").split(",").length,10)});

test("notches and tips use distinct geometry tokens in every direction",()=>{
 for(const [inlet,outlet] of [["left","right"],["right","left"],["top","bottom"],["left","bottom"],["top","right"]]){
  const polygon=sequencePolygon(inlet,outlet);
  for(const token of ["--sequence-notch-depth","--sequence-notch-half","--sequence-tip-depth","--sequence-tip-half"])assert.ok(polygon.includes(token));
 }
});
test("5:12 profile has a constant perpendicular gap on the diagonal",()=>{
 const rise=5,run=12,hypotenuse=13;
 for(const half of [10,14.4,26.4,28.8])for(const gap of [2,5.6,11.2]){
  const slope=rise/run,depth=half*slope,extra=gap*(hypotenuse-run)/run;
  const notchDepth=depth+extra,notchHalf=half+extra*run/rise;
  assert.ok(Math.abs(notchDepth/notchHalf-slope)<1e-10);
  assert.ok(Math.abs((gap+notchDepth-depth)/Math.hypot(1,slope)-gap)<1e-10);
 }
});

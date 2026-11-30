import test from "node:test";import assert from "node:assert/strict";
import {chartGeometry} from "../src/reader-chart.js";
import {normalizedPoint,parseHotspots} from "../src/image-hotspots.js";
import {practiceOrder} from "../src/reader-practice.js";
import {planLiveFrames} from "../src/live-cloud-slides.js";
test("chart geometry retains data order and pie shares",()=>{assert.deepEqual(chartGeometry([1,2],"bar"),[50,100]);assert.equal(chartGeometry([1,3],"pie")[1].ratio,.75);assert.equal(chartGeometry([5,2],"line").length,2)});
test("hotspot coordinates are relative to the actual image and bounded",()=>{assert.deepEqual(normalizedPoint(150,100,{left:50,top:50,width:200,height:100}),{x:.5,y:.5});assert.deepEqual(normalizedPoint(0,1000,{left:50,top:50,width:200,height:100}),{x:0,y:1});});
test("practice shuffle is a permutation and never leaves a solved order",()=>{const items=["a","b","c"];const mixed=practiceOrder(items,()=>.999);assert.deepEqual([...mixed].sort(),items);assert.notDeepEqual(mixed,items);});
test("pie and line charts are not broken apart by projection",()=>{const lesson={title:{it:"A",en:"A"},blocks:[]};for(const mode of ["line","pie"]){const b={type:"bar-chart",mode,items:Array.from({length:12},(_,i)=>({label:{it:"A",en:"A"},value:i+1}))};const frames=planLiveFrames(lesson,{steps:[{title:lesson.title,blocks:[b]}]},()=>null);assert.equal(frames.length,1);assert.equal(frames[0].block.items.length,12)}});

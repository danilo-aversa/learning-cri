import test from 'node:test';
import assert from 'node:assert/strict';
import {createInkModel,decodeInk,normalizeInk,inkKey,pinchViewport,slidePoint,clampViewport,connectionHealth,INK_POINTS,INK_STROKES} from '../src/live-cloud-ink.js';
import {createLaserLink} from '../src/live-cloud-laser.js';
test('ink is bounded, can cancel a pinch-start stroke, undo and clear',()=>{
 const m=createInkModel();m.begin({x:.1,y:.2});m.add({x:.4,y:.5});m.end();assert.deepEqual(m.lines,[[100,200,400,500]]);
 m.begin({x:.2,y:.2});m.cancel();assert.equal(m.lines.length,1);m.undo();assert.equal(m.lines.length,0);
 for(let i=0;i<80;i++){m.begin({x:.5,y:.5});for(let j=0;j<40;j++)m.add({x:j%2,y:.5});m.end()}
 assert.ok(m.lines.length<=INK_STROKES);assert.ok(m.lines.reduce((a,s)=>a+s.length/2,0)<=INK_POINTS);assert.ok(normalizeInk(m.lines));m.clear();assert.deepEqual(m.lines,[]);
});
test('ink validates frame, sequence, revision and coordinates',()=>{
 const p={t:'ink',n:1,r:2,k:'4/false',lines:[[0,1000,123,456]]};assert.deepEqual(decodeInk(JSON.stringify(p)),p);
 for(const bad of [{...p,k:'4/other'},{...p,n:0},{...p,r:0},{...p,lines:[[0,1001]]},{...p,lines:[[1,2,3]]},{...p,lines:[[1.1,2]]}])assert.equal(decodeInk(JSON.stringify(bad)),null);
 assert.equal(inkKey({phone:'approved',index:4,revealed:false,blank:true}),null);
});
test('pinch anchors the slide point and pan remains inside bounds',()=>{
 const base={z:1,x:0,y:0};const center={x:150,y:90},w=300,h=180;
 const zoom=pinchViewport(base,center,center,2,w,h);assert.deepEqual(zoom,{z:2,x:-150,y:-90});
 assert.deepEqual(slidePoint(center,zoom,w,h),{x:.5,y:.5});
 const pan=pinchViewport(zoom,center,{x:180,y:110},1,w,h);assert.deepEqual(pan,{z:2,x:-120,y:-70});
 assert.deepEqual(slidePoint({x:180,y:110},pan,w,h),{x:.5,y:.5});
 assert.deepEqual(clampViewport({z:2,x:40,y:-400},w,h),{z:2,x:0,y:-180});
 assert.equal(pinchViewport(base,center,center,50,w,h).z,5);
});
test('connection health distinguishes freshness and disconnect',()=>{
 for(const [age,expected] of [[0,'green'],[2499,'green'],[2500,'yellow'],[7999,'yellow'],[8000,'red']])assert.equal(connectionHealth({approved:true,stopped:false,age}),expected);
 assert.equal(connectionHealth({approved:false,age:0}), 'red');assert.equal(connectionHealth({approved:true,stopped:true,age:0}),'red');
});
test('reliable ink channel stays distinct from the laser and rejects stale data',async()=>{
 let time=0,offer,answer;const peers=[];
 class Channel{
  constructor(label,opts){this.label=label;this.ordered=opts.ordered;this.maxRetransmits=opts.maxRetransmits??null;this.readyState='open';this.bufferedAmount=0;this.packets=[]}
  send(raw){this.packets.push(raw);this.other?.onmessage?.({data:raw})}
  close(){this.readyState='closed'}
 }
 class Peer{
  constructor(){this.channels=[];this.iceGatheringState='complete';peers.push(this)}
  createDataChannel(label,opts){const c=new Channel(label,opts);this.channels.push(c);return c}
  async createOffer(){return {sdp:'v=0\r\na=candidate:offer'}}
  async createAnswer(){return {sdp:'v=0\r\na=candidate:answer'}}
  async setLocalDescription(d){this.localDescription=d}
  async setRemoteDescription(d){if(d.type==='offer')for(const c of peers[0].channels){const x=new Channel(c.label,c);x.other=c;c.other=x;this.channels.push(x);this.ondatachannel({channel:x})}}
  close(){this.signalingState='closed'}
 }
 const state={phone:'approved',revision:1,index:3,revealed:false,blank:false},cfg={Peer,annotations:true,now:()=>time,uuid:()=> 'generation',iceServers:[]};
 const phone=createLaserLink({...cfg,role:'phone',signal:async(a,g,s)=>{if(a==='offer')offer={generation:g,offer:s};return {generation:g,answer}}});
 const teacher=createLaserLink({...cfg,role:'teacher',signal:async(a,g,s)=>{if(a==='read')return offer;answer=s;return {accepted:true}}});
 const tick=()=>{phone.update(state);teacher.update(state)};
 tick();await phone.sync();await teacher.sync();time=800;tick();await phone.sync();assert.ok(phone.send({on:true,x:.2,y:.3}));
 assert.ok(phone.inkReady());assert.ok(teacher.inkReady());assert.equal(peers[0].channels[0].maxRetransmits,0);assert.equal(peers[0].channels[1].ordered,true);
 const lines=[[1,2,3,4]];assert.ok(phone.sendInk(lines,1));assert.deepEqual(teacher.getInk(),lines);assert.deepEqual(teacher.view().point,{x:.2,y:.3});
 const old=peers[0].channels[1].packets[0];time+=80;assert.ok(phone.sendInk([],2));assert.deepEqual(teacher.getInk(),[]);peers[1].channels[1].onmessage({data:old});assert.deepEqual(teacher.getInk(),[]);
 teacher.update({...state,index:4,revision:2});assert.equal(teacher.getInk(),null);
 time+=80;assert.ok(phone.sendInk(lines,3));assert.equal(teacher.getInk(),null);teacher.update({...state,phone:'none'});assert.equal(teacher.getInk(),null);phone.close();teacher.close();
});

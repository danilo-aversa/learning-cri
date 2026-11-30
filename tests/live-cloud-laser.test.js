import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeLaser,createLaserLink,createLaserPainter} from '../src/live-cloud-laser.js';
test('validates coordinates, revision and packet sequence',()=>{
 const packet={t:'p',n:1,r:2,on:true,x:.2,y:.8};
 assert.deepEqual(decodeLaser(JSON.stringify(packet)),packet);
 for(const p of [{...packet,x:1.1},{...packet,n:0},{...packet,r:0},{...packet,on:1},{...packet,y:null},{...packet,t:'bad'}])assert.equal(decodeLaser(JSON.stringify(p)),null);
 assert.equal(decodeLaser('x'.repeat(241)),null);
});
test('painter interpolates, converges and cancels animation on hide',()=>{
 const el={style:{},hidden:true};let id=0,time=0;const jobs=new Map();
 const p=createLaserPainter(el,fn=>{jobs.set(++id,fn);return id},n=>jobs.delete(n));
 const frame=()=>{time+=16;const callbacks=[...jobs.values()];jobs.clear();for(const fn of callbacks)fn(time)};
 p.set({x:0,y:0},true);assert.equal(el.style.left,'0%');
 p.set({x:1,y:.5},true);frame();assert.ok(parseFloat(el.style.left)>0&&parseFloat(el.style.left)<100);
 for(let i=0;i<30;i++)frame();assert.equal(el.style.left,'100%');assert.equal(jobs.size,0);
 p.set({x:0,y:0});p.set(null);assert.equal(el.hidden,true);assert.equal(jobs.size,0);
});
test('no WebRTC leaves fallback active without signaling',async()=>{
 let calls=0;const link=createLaserLink({role:'phone',Peer:null,now:()=>0,signal:async()=>{calls++}});
 link.update({phone:'approved',revision:1});await link.sync();assert.equal(link.ready(),false);assert.equal(link.send({on:true,x:.5,y:.5}),false);assert.equal(calls,0);link.close();
});
test('handshake, freshness, ordering, buffering and revoke',async()=>{
 let clock=0,offer=null,answer=null;const peers=[];
 class Channel{
  constructor(label,options){Object.assign(this,options);this.label=label;this.readyState='open';this.bufferedAmount=0;this.packets=[]}
  send(raw){this.packets.push(raw);this.other?.onmessage?.({data:raw})}
  close(){this.readyState='closed'}
 }
 class Peer{
  constructor(){this.iceGatheringState='complete';peers.push(this)}
  createDataChannel(label,opts){this.dc=new Channel(label,opts);return this.dc}
  async createOffer(){return {sdp:'v=0\r\na=candidate:offer'}}
  async createAnswer(){return {sdp:'v=0\r\na=candidate:answer'}}
  async setLocalDescription(d){this.localDescription=d}
  async setRemoteDescription(d){if(d.type==='offer'){this.dc=new Channel('cri-laser-v1',{ordered:false,maxRetransmits:0});this.dc.other=peers[0].dc;peers[0].dc.other=this.dc;this.ondatachannel({channel:this.dc})}}
  close(){this.signalingState='closed'}
 }
 const state={phone:'approved',revision:1,blank:false},cfg={Peer,now:()=>clock,uuid:()=> 'generation',iceServers:[]};
 const phone=createLaserLink({...cfg,role:'phone',signal:async(a,g,s)=>{if(a==='offer')offer={generation:g,offer:s};return {generation:g,answer}}});
 const teacher=createLaserLink({...cfg,role:'teacher',signal:async(a,g,s)=>{if(a==='read')return offer;answer=s;return {accepted:true}}});
 const tick=()=>{phone.update(state);teacher.update(state)};
 tick();await phone.sync();await teacher.sync();clock=800;tick();await phone.sync();
 assert.ok(phone.send({on:true,x:.1,y:.2}));assert.equal(phone.ready(),true);assert.deepEqual(teacher.view().point,{x:.1,y:.2});
 clock+=10;assert.equal(phone.send({on:true,x:.2,y:.2}),false);clock+=23;assert.ok(phone.send({on:true,x:.3,y:.2}));
 peers[1].dc.onmessage({data:peers[0].dc.packets[0]});assert.deepEqual(teacher.view().point,{x:.3,y:.2});
 peers[0].dc.bufferedAmount=2048;clock+=33;assert.equal(phone.send({on:true,x:.4,y:.2}),false);peers[0].dc.bufferedAmount=0;
 assert.ok(phone.send({on:false}));assert.equal(teacher.view().point,null);
 clock+=33;assert.ok(phone.send({on:true,x:.6,y:.2}));teacher.update({...state,revision:2});assert.equal(teacher.view().point,null);
 clock+=2600;assert.equal(phone.ready(),false);assert.equal(teacher.ready(),false);
 teacher.update({...state,phone:'none'});assert.equal(teacher.view().point,null);phone.close();teacher.close();
});

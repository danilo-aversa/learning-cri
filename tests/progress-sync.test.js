import test from 'node:test';
import assert from 'node:assert/strict';
import {createProgressSync} from '../src/progress-sync.js';
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
test('serializes writes and coalesces changes while saving',async()=>{
 const gate=deferred(),calls=[];
 const sync=createProgressSync({read:async()=>null,write:async(k,r,p)=>{calls.push([k,r,p]);if(calls.length===1)await gate.promise;return r+1}});
 sync.enqueue('reader',{n:1});await Promise.resolve();sync.enqueue('reader',{n:2});sync.enqueue('reader',{n:3});sync.enqueue('assessment',{x:1});
 assert.equal(sync.status().pending,true);gate.resolve();await sync.settled();
 assert.deepEqual(calls,[['reader',0,{n:1}],['reader',1,{n:3}],['assessment',0,{x:1}]]);assert.equal(sync.status().dirty,false);
});
test('failed write retains later edits, retries from unchanged server revision',async()=>{
 let failed=true;const calls=[];const sync=createProgressSync({read:async()=>null,write:async(k,r,p)=>{calls.push([r,p.n]);if(failed)throw Error('network');return r+1}});
 sync.enqueue('reader',{n:1});await sync.settled();assert.equal(sync.status().failed,'progress-save');
 sync.enqueue('reader',{n:2});assert.equal(sync.status().dirty,true);failed=false;await sync.retry();
 assert.deepEqual(calls,[[0,1],[0,1],[1,2]]);assert.equal(sync.status().dirty,false);
});
test('lost acknowledgement reconciles exact server JSON before flushing latest',async()=>{
 let remote=null,first=true;const calls=[];const sync=createProgressSync({read:async()=>remote,write:async(k,r,p)=>{calls.push([r,p]);remote={revision:r+1,payload:{z:p.z,a:p.a}};if(first){first=false;throw Error('timeout')}return r+1}});
 sync.enqueue('reader',{a:1,z:2});await sync.settled();sync.enqueue('reader',{a:3,z:4});await sync.retry();
 assert.deepEqual(calls,[[0,{a:1,z:2}],[1,{a:3,z:4}]]);assert.equal(sync.status().dirty,false);
});
test('foreign revision is never overwritten',async()=>{
 let writes=0;const sync=createProgressSync({saved:[{kind:'reader',revision:4,payload:{n:1}}],read:async()=>({revision:5,payload:{n:99}}),write:async()=>{writes++;throw Error('network')}});
 sync.enqueue('reader',{n:2});await sync.settled();await sync.retry();assert.equal(sync.status().conflict,true);
 sync.enqueue('reader',{n:3});await sync.retry();assert.equal(writes,1);assert.equal(sync.status().dirty,true);
});
test('byte cap and recovery, seeded unchanged snapshots are not written',async()=>{
 const calls=[];const sync=createProgressSync({saved:[{kind:'reader',revision:2,payload:{a:1,b:2}}],maxBytes:25,read:async()=>null,write:async(k,r,p)=>{calls.push(p);return r+1}});
 sync.enqueue('reader',{b:2,a:1});await sync.settled();assert.equal(calls.length,0);
 assert.equal(sync.enqueue('reader',{x:'é'.repeat(20)}),false);assert.equal(sync.status().dirty,true);
 assert.equal(sync.enqueue('reader',{a:2,b:2}),true);await sync.settled();assert.equal(sync.status().dirty,false);
});
test('disposal prevents subsequent queued writes and notifications',async()=>{
 const gate=deferred();const calls=[];let notices=0;
 const sync=createProgressSync({read:async()=>null,onChange:()=>notices++,write:async(k,r,p)=>{calls.push(k);await gate.promise;return r+1}});
 sync.enqueue('reader',{n:1});await Promise.resolve();sync.enqueue('assessment',{n:2});sync.dispose();const before=notices;gate.resolve();await sync.settled();assert.deepEqual(calls,['reader']);assert.equal(notices,before);assert.equal(sync.enqueue('reader',{n:3}),false);
});
test('retry read failure never attempts another write',async()=>{
 let writes=0;const sync=createProgressSync({read:async()=>{throw Error('offline')},write:async()=>{writes++;throw Error('offline')}});
 sync.enqueue('reader',{n:1});await sync.settled();await sync.retry();assert.equal(writes,1);assert.equal(sync.status().dirty,true);assert.equal(sync.status().failed,'progress-save');
});
test('a change back to the acknowledged value still supersedes an uncertain write',async()=>{
 let remote={revision:1,payload:{n:1}},first=true;const calls=[];
 const sync=createProgressSync({saved:[{kind:'reader',...remote}],read:async()=>remote,write:async(k,r,p)=>{calls.push([r,p.n]);remote={revision:r+1,payload:p};if(first){first=false;throw Error('timeout')}return r+1}});
 sync.enqueue('reader',{n:2});await sync.settled();sync.enqueue('reader',{n:1});await sync.retry();assert.deepEqual(calls,[[1,2],[2,1]]);assert.equal(sync.status().dirty,false);
});

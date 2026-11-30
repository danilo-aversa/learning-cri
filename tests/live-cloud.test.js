import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {liveToken,liveTokenPattern,timerText,phoneRequest,teacherRequest} from '../src/live-cloud-api.js';
import {qrMatrix} from '../src/live-cloud-qr.js';
const token='ABCDEFGHIJKLMNOPQRSTUVWXYZ012345';
test('24 random bytes are a 32-character base64url capability',()=>{
 const mock={getRandomValues(a){for(let i=0;i<a.length;i++)a[i]=i+232;return a}};
 const value=liveToken(mock);assert.equal(value.length,32);assert.match(value,liveTokenPattern);assert.equal(Buffer.from(value,'base64url').length,24);
});
test('Version 5-L QR matches independent Python qrcode byte-mode mask-zero reference',()=>{
 const m=qrMatrix('https://danilo-aversa.github.io/learning-cri/live-phone.html#'+token);
 assert.equal(m.length,37);assert.ok(m.every(row=>row.length===37&&row.every(v=>typeof v==='boolean')));
 const digest=createHash('sha256').update(m.map(row=>row.map(Number).join('')).join('\n')).digest('hex');
 assert.equal(digest,'d180553e63f0213b4f0063eb971cc81ca36eca3b25bda8beda913a02d2e4dc08');
 assert.throws(()=>qrMatrix('x'.repeat(107)));assert.throws(()=>qrMatrix('é'));
});
test('timer derived from timestamp without per-second server writes',()=>{
 assert.equal(timerText({timerSeconds:65,timerStarted:null},0),'01:05');
 assert.equal(timerText({timerSeconds:5,timerStarted:'2026-01-01T00:00:00Z'},Date.parse('2026-01-01T00:00:12Z')),'00:17');
});
test('phone RPC uses only publishable key, capability in POST body, no cookies or redirects',async()=>{
 let called=0;
 const r=await phoneRequest('next',token,{revision:4},async(url,options)=>{
  called++;assert.match(url,/\/rest\/v1\/rpc\/cri_live_phone$/);assert.equal(options.method,'POST');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');assert.equal(options.headers.Authorization,undefined);assert.deepEqual(JSON.parse(options.body),{p_action:'next',p_token:token,p_data:{revision:4}});return{ok:true,json:async()=>({index:1})};
 });
 assert.equal(called,1);assert.deepEqual(r,{index:1});
 await assert.rejects(phoneRequest('state','short',{},()=>{throw Error('must not fetch')}),/invalid-token/);
 await assert.rejects(phoneRequest('state',token,{},async()=>({ok:false,status:403})),{status:403});
});
test('teacher RPC preserves authoritative error code and uses AbortSignal',async()=>{
 const client={rpc(name,args){assert.equal(name,'cri_live_teacher');assert.deepEqual(args,{p_action:'next',p_session:'id',p_data:{revision:3}});return{abortSignal(signal){assert.ok(signal instanceof AbortSignal);return Promise.resolve({error:{code:'40001'}})}}}};
 await assert.rejects(teacherRequest(client,'next','id',{revision:3}),{code:'40001'});
});

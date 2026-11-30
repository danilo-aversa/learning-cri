import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSharedAttempt,createSharedPracticeService} from '../src/shared-practice.js';
const ids={user:'fb000000-0000-4000-8000-000000000001',edition:'fb000000-0000-4000-8000-000000000002',attempt:'fb000000-0000-4000-8000-000000000003',request:'fb000000-0000-4000-8000-000000000004',question:'fb000000-0000-4000-8000-000000000005',revision:'fb000000-0000-4000-8000-000000000006',other:'fb000000-0000-4000-8000-000000000007'};
const b=s=>({it:s,en:s});
const active=()=>({id:ids.attempt,status:'active',mode:'training',requestedCount:10,itemCount:1,shortfall:9,items:[{position:1,questionId:ids.question,revisionId:ids.revision,prompt:b('Synthetic'),options:[b('A'),b('B')],selectedIndex:null}]});
const finished=()=>{const a=active();a.status='finished';a.correctCount=1;Object.assign(a.items[0],{selectedIndex:1,correctIndex:1,isCorrect:true,explanation:b('Synthetic explanation')});return a};
function mock(responses,users=[ids.user]){
 const calls=[];let reads=0,stops=0;
 const svc=createSharedPracticeService({clientFactory:async()=>({auth:{getUser:async()=>({data:{user:{id:users[Math.min(reads++,users.length-1)],is_anonymous:false,email_confirmed_at:'confirmed'}}}),stopAutoRefresh:async()=>{stops++}},rpc:async(name,args)=>{calls.push({name,args});const r=responses.shift();return r&&r.error?r:{data:r}}})});
 return {svc,calls,get stops(){return stops}};
}
test('active response accepts no correct key and preserves shortfall',()=>assert.equal(validateSharedAttempt(active()).shortfall,9));
test('reject early answer key and early score',()=>{let a=active();a.items[0].correctIndex=0;assert.throws(()=>validateSharedAttempt(a),{code:'answer-key-exposed'});a=active();a.correctCount=1;assert.throws(()=>validateSharedAttempt(a),{code:'invalid-attempt'})});
test('finished result must reconcile each answer and aggregate count',()=>{assert.equal(validateSharedAttempt(finished()).correctCount,1);const a=finished();a.items[0].isCorrect=false;assert.throws(()=>validateSharedAttempt(a),{code:'invalid-attempt'})});
test('reject invalid option index, missing position or duplicate ID',()=>{let a=active();a.items[0].selectedIndex=2;assert.throws(()=>validateSharedAttempt(a));a=active();a.items[0].position=2;assert.throws(()=>validateSharedAttempt(a));a=active();a.items.push({...a.items[0],position:2});a.itemCount=2;a.shortfall=8;assert.throws(()=>validateSharedAttempt(a))});
test('start uses exact edition and idempotency request and returns validated attempt',async()=>{const m=mock([active()]);const a=await m.svc.start(ids.user,ids.edition,ids.request,'training',10);assert.equal(a.id,ids.attempt);assert.deepEqual(m.calls,[{name:'cri_qb_start_practice',args:{p_edition:ids.edition,p_request:ids.request,p_mode:'training',p_count:10}}]);assert.equal(m.stops,1)});
test('answer sends selection only and refreshes authoritative server receipt',async()=>{const a=active();a.items[0].selectedIndex=1;const m=mock([true,a]);assert.equal((await m.svc.answer(ids.user,ids.attempt,1,1)).items[0].selectedIndex,1);assert.deepEqual(m.calls[0],{name:'cri_qb_answer_practice',args:{p_attempt:ids.attempt,p_position:1,p_selected:1}});assert.equal(m.calls[1].name,'cri_qb_attempt')});
test('latest can return empty and finish returns server score',async()=>{const m=mock([null,finished()]);assert.equal(await m.svc.latest(ids.user,ids.edition),null);assert.equal((await m.svc.finish(ids.user,ids.attempt)).correctCount,1)});
test('account change rejects stale response and does not present it',async()=>{const m=mock([active()],[ids.user,ids.other]);await assert.rejects(m.svc.latest(ids.user,ids.edition),{code:'account-changed'});assert.equal(m.stops,1)});
test('pool empty is explicit and never falls back to private local bank',async()=>{const m=mock([{error:{code:'22023',message:'question_pool_empty'}}]);await assert.rejects(m.svc.start(ids.user,ids.edition,ids.request,'exam',30),{code:'question_pool_empty'});assert.equal(m.calls.length,1)});

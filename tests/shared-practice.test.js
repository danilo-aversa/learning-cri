import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSharedAttempt,createSharedPracticeService,canonicalPracticeFilters,validatePracticeFacets,validatePracticeHistory,practiceResumeIndex} from '../src/shared-practice.js';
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

test('canonical filters sort, normalize and deduplicate UUIDs without mutating input',()=>{
 const input={objectives:[ids.other.toUpperCase(),ids.question,ids.other],minDifficulty:2,maxDifficulty:4,includeUnclassified:false};
 const result=canonicalPracticeFilters(input);
 assert.deepEqual(result,{minDifficulty:2,maxDifficulty:4,includeUnclassified:false,objectives:[ids.question,ids.other],topics:[],recoveryFrom:null});
 assert.equal(input.objectives.length,3);
});
test('invalid range, unknown filters, invalid identifiers and boolean types rejected',()=>{
 for(const bad of [{minDifficulty:4,maxDifficulty:2},{maxDifficulty:6},{objectives:['private']},{includeUnclassified:'false'},{reserved:true},{topics:Array(51).fill(ids.question)},{recoveryFrom:'bad'}])assert.throws(()=>canonicalPracticeFilters(bad),{code:'question_filter_invalid'});
});
const facets=()=>({total:2,objectives:[{id:ids.question,title:b('Objective'),count:2}],topics:[{id:ids.other,title:b('Topic'),count:1}],difficulty:[{level:3,count:1},{level:null,count:1}]});
test('facets contain only approved labels/counts and valid levels',()=>{
 assert.deepEqual(validatePracticeFacets(facets()),facets());
 const a=facets();a.objectives[0].correct=1;assert.throws(()=>validatePracticeFacets(a));
 const c=facets();c.difficulty[0].count=2;assert.throws(()=>validatePracticeFacets(c));
 assert.deepEqual(validatePracticeFacets({total:0,objectives:[],topics:[],difficulty:[]}),{total:0,objectives:[],topics:[],difficulty:[]});
});
test('filtered request binds exact edition, filters, count and recovery attempt',async()=>{
 const filters=canonicalPracticeFilters({objectives:[ids.question],recoveryFrom:ids.other}),a={...active(),filters};
 const m=mock([facets(),a]);assert.deepEqual(await m.svc.facets(ids.user,ids.edition),facets());
 const r=await m.svc.startFiltered(ids.user,ids.edition,ids.request,'training',10,filters);
 assert.deepEqual(r.filters,filters);
 assert.deepEqual(m.calls,[{name:'cri_qb_practice_facets',args:{p_edition:ids.edition}},{name:'cri_qb_start_filtered_practice',args:{p_edition:ids.edition,p_request:ids.request,p_mode:'training',p_count:10,p_filters:filters}}]);
});
test('filtered receipt mismatch and exam recovery fail closed',async()=>{
 const m=mock([{...active(),filters:canonicalPracticeFilters()}]);
 await assert.rejects(m.svc.startFiltered(ids.user,ids.edition,ids.request,'training',10,{minDifficulty:3}),{code:'invalid-attempt'});
 await assert.rejects(m.svc.startFiltered(ids.user,ids.edition,ids.request,'exam',10,{recoveryFrom:ids.other}),{code:'question_recovery_invalid'});
 assert.equal(m.calls.length,1);
});
test('empty filter and recovery failures never fall back',async()=>{
 const m=mock([{error:{code:'22023',message:'question_filter_empty'}},{error:{code:'22023',message:'question_recovery_empty'}}]);
 await assert.rejects(m.svc.startFiltered(ids.user,ids.edition,ids.request,'training',10,{minDifficulty:5}),{code:'question_filter_empty'});
 await assert.rejects(m.svc.startFiltered(ids.user,ids.edition,ids.request,'training',10,{recoveryFrom:ids.other}),{code:'question_recovery_empty'});
 assert.equal(m.calls.length,2);
});

test('typed filters allow only registered types and canonical order',()=>{
 assert.deepEqual(canonicalPracticeFilters({types:['ordering','multiple','ordering']}).types,['multiple','ordering']);
 for(const types of [[],['scenario'],['single',null],Array(7).fill('single')])assert.throws(()=>canonicalPracticeFilters({types}),{code:'question_filter_invalid'});
});
const typed=(type,more={})=>({...active(),items:[{position:1,questionId:ids.question,revisionId:ids.revision,prompt:b('Typed QA'),type,response:null,...more}]});
test('all typed active items validate without solutions',()=>{
 for(const a of [typed('boolean',{options:[b('T'),b('F')]}),typed('multiple',{options:[b('A'),b('B'),b('C')]}),typed('matching',{options:[b('A'),b('B')],left:[b('X'),b('Y')]}),typed('ordering',{options:[b('A'),b('B')]}),typed('completion')])assert.equal(validateSharedAttempt(a),a);
});
test('typed response receipts reject secret and nested keys, duplicate indices and unknown types',()=>{
 const a=typed('completion',{correctResponse:{it:['a'],en:['a']}});assert.throws(()=>validateSharedAttempt(a),{code:'answer-key-exposed'});
 const m=typed('matching',{options:[b('A'),b('B')],left:[{...b('X'),answer:0},b('Y')]});assert.throws(()=>validateSharedAttempt(m));
 assert.throws(()=>validateSharedAttempt(typed('multiple',{options:[b('A'),b('B'),b('C')],response:[1,1]})));
 assert.throws(()=>validateSharedAttempt(typed('unknown')));
});
test('finished typed results require valid display solution and authoritative score',()=>{
 const a=typed('completion',{response:{language:'it',text:' Croce Rossa '},correctResponse:{it:['Croce Rossa'],en:['Red Cross']},isCorrect:true,explanation:b('QA')});a.status='finished';a.correctCount=1;
 assert.equal(validateSharedAttempt(a).correctCount,1);
 a.items[0].response=null;assert.throws(()=>validateSharedAttempt(a));
});
test('typed answers send only the response and pinned item position',async()=>{
 const a=typed('ordering',{options:[b('A'),b('B')],response:[1,0]});const m=mock([true,a]);const q={...a.items[0],response:null};
 assert.deepEqual((await m.svc.answerTyped(ids.user,ids.attempt,q,[1,0])).items[0].response,[1,0]);
 assert.deepEqual(m.calls[0],{name:'cri_qb_answer_typed_practice',args:{p_attempt:ids.attempt,p_position:1,p_response:[1,0]}});
 await assert.rejects(m.svc.answerTyped(ids.user,ids.attempt,q,[0,0]),{code:'invalid-answer'});
 assert.equal(m.calls.length,2);
});

test('history returns strictly scoped summary pages and completed detail only',async()=>{
 const row={id:ids.attempt,mode:'training',finishedAt:'2026-12-01T10:00:00Z',itemCount:1,correctCount:1};
 const m=mock([[row],[],finished(),active()]);
 assert.deepEqual(await m.svc.history(ids.user,ids.edition),[row]);
 assert.deepEqual(await m.svc.history(ids.user,ids.edition,row),[]);
 assert.deepEqual(m.calls[1],{name:'cri_qb_practice_history',args:{p_edition:ids.edition,p_before:row.finishedAt,p_before_id:row.id,p_limit:20}});
 assert.equal((await m.svc.historyDetail(ids.user,ids.attempt)).correctCount,1);
 await assert.rejects(m.svc.historyDetail(ids.user,ids.attempt),{code:'invalid-history'});
 assert.throws(()=>validatePracticeHistory([{...row,correctCount:2}]),{code:'invalid-history'});
 assert.throws(()=>validatePracticeHistory([{...row,items:[]}]),{code:'invalid-history'});
 assert.throws(()=>validatePracticeHistory([row,row]),{code:'invalid-history'});
});

test('cloud resumes the first unrecorded item, or the last item when all are recorded',()=>{const a=active(),q=a.items[0];a.items=[{...q,selectedIndex:1},{...q,position:2,questionId:ids.other,selectedIndex:null}];assert.equal(practiceResumeIndex(a),1);a.items[1].selectedIndex=0;assert.equal(practiceResumeIndex(a),1);a.status='finished';assert.equal(practiceResumeIndex(a),0)});
test('legacy active projections reject unrecognized nested and top-level fields',()=>{const a=active();a.items[0].options[0].answer=1;assert.throws(()=>validateSharedAttempt(a));const b=active();b.solution='secret';assert.throws(()=>validateSharedAttempt(b));const c=active();c.items[0].metadata={answer:1};assert.throws(()=>validateSharedAttempt(c))});
test('cloud mutations reject wrong attempt, stale selection and unfinished finish receipts',async()=>{const a=active();a.items[0].selectedIndex=1;await assert.rejects(mock([true,{...a,id:ids.other}]).svc.answer(ids.user,ids.attempt,1,1),{code:'invalid-attempt'});await assert.rejects(mock([true,active()]).svc.answer(ids.user,ids.attempt,1,1),{code:'invalid-attempt'});await assert.rejects(mock([active()]).svc.finish(ids.user,ids.attempt),{code:'invalid-attempt'});await assert.rejects(mock([active()]).svc.start(ids.user,ids.edition,ids.request,'exam',30),{code:'invalid-attempt'})});
test('lost mutation acknowledgement is reconciled only against the exact saved response',async()=>{const a=active();a.items[0].selectedIndex=1;const failure={error:{code:'503',message:'network'}};assert.equal((await mock([failure,a]).svc.answer(ids.user,ids.attempt,1,1)).items[0].selectedIndex,1);await assert.rejects(mock([failure,active()]).svc.answer(ids.user,ids.attempt,1,1),{code:'request-failed'});assert.equal((await mock([failure,finished()]).svc.finish(ids.user,ids.attempt)).status,'finished');await assert.rejects(mock([failure,active()]).svc.finish(ids.user,ids.attempt),{code:'request-failed'})});
test('typed finished receipts reconcile deterministic answers with server correctness',()=>{const a=typed('multiple',{options:[b('A'),b('B'),b('C')],response:[2,0],correctResponse:[0,2],isCorrect:true,explanation:b('QA')});a.status='finished';a.correctCount=1;assert.equal(validateSharedAttempt(a).correctCount,1);a.items[0].response=[1];assert.throws(()=>validateSharedAttempt(a),{code:'invalid-attempt'})});

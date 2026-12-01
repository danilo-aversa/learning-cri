import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomeworkCloud,createCloudWorkspace} from '../src/homework-cloud.js';
const setup=()=>{let calls=[],user={id:'u',email_confirmed_at:'now'},stop=0;const api=createHomeworkCloud({clientFactory:async()=>({auth:{getUser:async()=>({data:{user}}),stopAutoRefresh:async()=>stop++},rpc:async(name,params)=>{calls.push({name,params});return {data:{ok:true}}}})});return {api,calls,setUser:v=>user=v,stops:()=>stop}};
test('RPC adapter checks identity and never calls RPC on account change or anonymous auth',async()=>{const s=setup();await s.api.learnerList({id:'c',version:1},'u');assert.deepEqual(s.calls[0],{name:'cri_homework_learner_list',params:{p_course:'c',p_course_version:1,p_organization:null,p_edition:null}});s.setUser({id:'v',email_confirmed_at:'now'});await assert.rejects(s.api.learnerList({id:'c',version:1},'u'),/account-changed/);s.setUser({id:'u',email_confirmed_at:'now',is_anonymous:true});await assert.rejects(s.api.history('r','u'),/login/);assert.equal(s.calls.length,1);assert.equal(s.stops(),3)});
const detail={id:'r',versionId:'v',state:'ASSIGNED',cycle:1,revision:0,responses:{}};
test('workspace retries identical save after network failure and locks edits while pending',async()=>{let calls=[];const api={save:async(...a)=>{calls.push(a);if(calls.length===1)throw Error('network');return {userId:'u',data:{id:'r',revision:1,state:'IN_PROGRESS'}}}};const w=createCloudWorkspace(api,detail,'u',()=> 'op');w.edit('b','answer');await assert.rejects(w.save(),/network/);assert.equal(w.state().pending,'save');assert.throws(()=>w.edit('b','changed'));await w.save();assert.deepEqual(calls[0],calls[1]);assert.equal(w.state().dirty,false)});
test('submission requires saved response and authoritative receipt, replay is identical',async()=>{let calls=[];const api={save:async()=>({userId:'u',data:{id:'r',revision:1,state:'IN_PROGRESS'}}),submit:async(...a)=>{calls.push(a);return {userId:'u',data:calls.length===1?{id:'fake'}:{id:'s',versionId:'v',state:'SUBMITTED',cycle:1,submittedAt:'now'}}}};const w=createCloudWorkspace(api,detail,'u',()=> 'op');w.edit('b','answer');await assert.rejects(w.submit('it'),/save-required/);await w.save();await assert.rejects(w.submit('it'),/invalid-receipt/);assert.equal(w.state().detail.state,'IN_PROGRESS');await w.submit('en');assert.deepEqual(calls[0],calls[1]);assert.equal(w.state().detail.receipt.id,'s');assert.throws(()=>w.edit('b','new'))});
test('disposing workspace during request suppresses stale account result',async()=>{let resolve;const api={save:()=>new Promise(r=>resolve=r)};const w=createCloudWorkspace(api,detail,'u',()=> 'op');w.edit('b','a');const p=w.save();w.dispose();resolve({userId:'u',data:{id:'r',revision:1,state:'IN_PROGRESS'}});await assert.rejects(p,/workspace-disposed/);assert.deepEqual(w.state().responses,{})});

test('course and edition scope are explicit, global list is permitted only with server RLS',async()=>{const s=setup();await s.api.learnerList({id:'c',version:2,cloudOrganization:'o',cloudEdition:'e'},'u');assert.deepEqual(s.calls[0].params,{p_course:'c',p_course_version:2,p_organization:'o',p_edition:'e'});await s.api.learnerList({},'u');assert.deepEqual(s.calls[1].params,{p_course:null,p_course_version:null,p_organization:null,p_edition:null})});

const qbId=n=>'aa000000-0000-4000-8000-'+String(n).padStart(12,'0');
function bankSetup(responses){
 let user={id:'u',email_confirmed_at:'confirmed'},calls=[];
 const api=createHomeworkCloud({clientFactory:async()=>({auth:{getUser:async()=>({data:{user}}),stopAutoRefresh:async()=>{}},rpc:async(name,params)=>{calls.push({name,params});return {data:responses.shift()}}})});
 return {api,calls,change:v=>user=v};
}
test('Homework bank uses authoritative edition or document scope and exact revision',async()=>{
 const question=qbId(1),revision=qbId(2),edition=qbId(3),adoption=qbId(4),blockId='qb-hw-'+adoption;
 const rows=[{id:question,revisionId:revision,revision:1,own:false,prompt:{it:'QA',en:'QA'}}];
 const receipt={adoptionId:adoption,questionId:question,revisionId:revision,revision:1,language:'it',block:{id:blockId,type:'single',prompt:'QA',required:true,points:1,options:[{id:blockId+'-o1',text:'A'},{id:blockId+'-o2',text:'B'}],correct:[blockId+'-o1']}};
 const x=bankSetup([rows,receipt]);
 assert.deepEqual((await x.api.bankCatalog(edition,null,'qa-doc','QA',null,'u')).data,rows);
 assert.deepEqual((await x.api.adoptBankQuestion(null,qbId(5),'qa-doc',question,revision,'it','u')).data,receipt);
 assert.deepEqual(x.calls,[{name:'cri_qb_homework_catalog',params:{p_edition:edition,p_document:null,p_key:'qa-doc',p_query:'QA',p_after:null}},{name:'cri_qb_adopt_homework',params:{p_edition:null,p_document:qbId(5),p_key:'qa-doc',p_question:question,p_revision:revision,p_language:'it'}}]);
});
test('Homework bank rejects ambiguous scope, incorrect receipts and switched accounts',async()=>{
 const x=bankSetup([[]]);
 assert.throws(()=>x.api.bankCatalog(qbId(3),qbId(5),'qa-doc','',null,'u'),/invalid-bank-scope/);
 await assert.rejects(x.api.adoptBankQuestion(qbId(3),null,'qa-doc',qbId(1),qbId(2),'en','u'),/invalid-bank-receipt/);
 x.change({id:'other',email_confirmed_at:'confirmed'});
 await assert.rejects(x.api.bankCatalog(qbId(3),null,'qa-doc','',null,'u'),/account-changed/);
 assert.equal(x.calls.length,1);
});

test('Homework bank validates typed immutable receipts and rejects keys in discovery',async()=>{
 const question=qbId(1),revision=qbId(2),edition=qbId(3),adoption=qbId(4),id='qb-hw-'+adoption,opts=[1,2,3].map(i=>({id:id+'-o'+i,text:'Option '+i})),ids=opts.map(o=>o.id);
 const base={adoptionId:adoption,questionId:question,revisionId:revision,revision:1,language:'it'};
 const block={id,prompt:'QA',required:true,points:1};
 const blocks=[
  {...block,type:'multiple',options:opts,correct:[ids[0],ids[2]]},
  {...block,type:'boolean',options:opts.slice(0,2),correct:[ids[1]]},
  {...block,type:'matching',options:opts,correct:[],pairs:ids.map((answer,i)=>({id:id+'-p'+(i+1),prompt:'Pair '+i,answer}))},
  {...block,type:'ordering',options:opts,correct:[...ids].reverse()},
  {...block,type:'completion',accepted:{it:['CRI'],en:['Red Cross']}}
 ];
 const receipts=blocks.map(b=>({...base,block:b}));
 const x=bankSetup([...receipts,{...base,block:{...blocks[2],pairs:blocks[2].pairs.map(p=>({...p,answer:ids[0]}))}},{...base,block:{...blocks[4],accepted:{it:['CRI'],en:[]}}},[{id:question,revisionId:revision,revision:1,own:false,prompt:{it:'QA',en:'QA'},type:'completion',accepted:{it:['secret'],en:['secret']}}]]);
 for(const receipt of receipts)assert.deepEqual((await x.api.adoptBankQuestion(edition,null,'qa-doc',question,revision,'it','u')).data,receipt);
 await assert.rejects(x.api.adoptBankQuestion(edition,null,'qa-doc',question,revision,'it','u'),/invalid-bank-receipt/);
 await assert.rejects(x.api.adoptBankQuestion(edition,null,'qa-doc',question,revision,'it','u'),/invalid-bank-receipt/);
 await assert.rejects(x.api.bankCatalog(edition,null,'qa-doc','',null,'u'),/invalid-bank-receipt/);
});

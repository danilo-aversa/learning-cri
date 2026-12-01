import test from 'node:test';
import assert from 'node:assert/strict';
import {validateClassroomManifest,verifyClassroomQuestions} from '../src/classroom-question-bank.js';
const id=n=>'aa000000-0000-4000-8000-'+String(n).padStart(12,'0');
const version=id(1),question=id(2),revision=id(3);
const pinned=()=>({versionId:version,lessonId:'l1',status:'pinned',items:[{path:'reader/2/final/1',legacyId:'q1',questionId:question,revisionId:revision,revision:1},{path:'legacy/1',legacyId:'q1',questionId:question,revisionId:revision,revision:1}]});
test('manifest accepts repeated references to the same exact revision and hidden references',()=>{assert.deepEqual(validateClassroomManifest(pinned(),version,'l1',['q1']),{status:'pinned',count:1});assert.deepEqual(validateClassroomManifest(pinned(),version,'l1',[]),{status:'pinned',count:0})});
test('manifest fails closed for missing projected IDs, conflicting revisions or leaked keys',()=>{
 assert.throws(()=>validateClassroomManifest(pinned(),version,'l1',['foreign']));
 let m=pinned();m.items[1].revisionId=id(4);assert.throws(()=>validateClassroomManifest(m,version,'l1',['q1']));
 m=pinned();m.items[0].correct=0;assert.throws(()=>validateClassroomManifest(m,version,'l1',['q1']));
 assert.throws(()=>validateClassroomManifest(pinned(),id(5),'l1',['q1']));
});
test('legacy is explicitly distinguished and no network fallback occurs',async()=>{
 const m={versionId:version,lessonId:'l1',status:'legacy',items:[]};assert.deepEqual(validateClassroomManifest(m,version,'l1',['old']),{status:'legacy',count:0});
 const calls=[];const c={rpc:async(name,args)=>{calls.push({name,args});return {data:pinned()}}};
 assert.deepEqual(await verifyClassroomQuestions(c,version,'l1',['q1']),{status:'pinned',count:1});
 assert.deepEqual(calls,[{name:'cri_qb_classroom_manifest',args:{p_version:version,p_lesson:'l1'}}]);
 await assert.rejects(verifyClassroomQuestions({rpc:async()=>({error:{code:'42501'}})},version,'l1',['q1']),/manifest-unavailable/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeacherWorkspace} from '../src/teacher-workspace-service.js';
import {parseCoursePackage} from '../src/course-package.js';
const ids={org:'d1000000-0000-4000-8000-000000000001',other:'d1000000-0000-4000-8000-000000000002',user:'d2000000-0000-4000-8000-000000000001',review:'d3000000-0000-4000-8000-000000000001',draft:'d4000000-0000-4000-8000-000000000001',version:'d5000000-0000-4000-8000-000000000001'};
const bi=x=>({it:x,en:x});
const payload=()=>parseCoursePackage(JSON.stringify({schemaVersion:1,id:'qa',version:1,title:bi('QA'),description:bi('QA'),modules:[{id:'m1',title:bi('Module')}],sources:{s1:{title:bi('Source'),file:'fixture',pages:'1'}},concepts:[{id:'c1',title:bi('Concept'),text:bi('Concept'),source:'s1'}],questions:[{id:'q1',prompt:bi('Question'),options:[bi('A'),bi('B')],correct:0,concept:'c1',moduleId:'m1'}],lessons:[{id:'l1',version:1,moduleId:'m1',title:bi('Lesson'),blocks:[{id:'b1',type:'concept',ref:'c1'}]}],readerLessons:{l1:{schemaVersion:2,lessonId:'l1',terms:{},steps:[{id:'s1',type:'theory',title:bi('Theory'),blocks:[{type:'rich',content:{it:[{text:'Theory'}],en:[{text:'Theory'}]}}]},{id:'s2',type:'final',title:bi('Final'),questions:['q1']}]}}}));
function setup(role='teacher'){
 const p=payload(),draft={id:ids.draft,organization_id:ids.org,course_id:'qa',revision:2,payload:p},review={id:ids.review,organization_id:ids.org,draft_id:ids.draft,course_id:'qa',status:'published',publication_scope:'practice-only',payload:p};
 const version={id:ids.version,organization_id:ids.org,course_id:'qa',course_version:1,title:p.title,description:p.description,modules:p.modules,status:'draft',unit_count:1};
 const unit={version_id:ids.version,position:1,lesson_id:'l1',lesson:p.lessons[0],reader:p.readerLessons.l1,concepts:p.concepts,questions:p.questions,sources:p.sources};
 const data={cri_memberships:[{organization_id:ids.org,user_id:ids.user,role,active:true}],cri_organizations:[{id:ids.org,name:'QA'}],cri_course_drafts:[draft],cri_course_reviews:[review],cri_course_versions:[version],cri_course_units:[unit]};
 const calls=[];
 const ok=data=>({data,error:null});
 function from(table){
  let filters=[],a=0,b=Infinity;
  const read=()=>{calls.push(['query',table]);return data[table].filter(r=>filters.every(fn=>fn(r))).slice(a,b)};
  const q={select(){return q},eq(k,v){filters.push(r=>r[k]===v);return q},in(k,vs){filters.push(r=>vs.includes(r[k]));return q},order(){return q},limit(n){b=n;return q},range(x,y){a=x;b=y+1;return q},async maybeSingle(){return ok(read()[0]||null)},then(res,rej){return Promise.resolve(ok(read())).then(res,rej)}};
  return q;
 }
 const client={functions:{invoke:async(name,options)=>{calls.push(['edge',name,options]);return ok({releaseId:ids.version})}},auth:{getUser:async()=>ok({user:{id:ids.user,is_anonymous:false,email:'qa@example.invalid',email_confirmed_at:'confirmed'}}),stopAutoRefresh:async()=>{}},from,rpc:async(name,args)=>{
  calls.push(['rpc',name,args]);if(name==='cri_account_access')return ok(true);
  if(name==='cri_teacher_submit_review')return ok([{...review,status:'submitted'}]);
  if(name==='cri_teacher_decide_review')return ok([{...review,status:args.p_status}]);
  if(name==='cri_teacher_create_draft')return ok([{...draft,revision:1,payload:args.p_payload,base_version_id:args.p_base_version}]);
  if(name==='cri_teacher_save_draft')return ok([{...draft,revision:args.p_expected_revision+1,payload:args.p_payload}]);
  if(name==='cri_qb_authoring_metadata')return ok({objectives:[{id:ids.version,title:bi('Objective')}],groups:[]});
  if(name==='cri_qb_save_question')return ok({id:args.p_question||ids.draft,revisionId:ids.review,revision:args.p_expected?2:1});
  if(name==='cri_qb_set_group')return ok(args.p_group||ids.version);
  if(name==='cri_qb_equivalence_candidates')return ok([{id:ids.draft,revisionId:ids.review,prompt:bi('Paraphrase'),own:false,linked:false,exact:false}]);
  if(name==='cri_qb_set_equivalence')return ok(true);
  if(name==='cri_qb_share_direct')return ok(ids.review);
  if(name==='cri_qb_search_course_bank'||name==='cri_qb_course_bank')return ok([]);
  if(name==='cri_qb_duplicate_candidates')return ok([{id:ids.draft,revisionId:ids.review,prompt:bi('Question'),own:true}]);
  if(name==='cri_qb_adoption_catalog')return ok([{id:ids.draft,revisionId:ids.review,revision:2,prompt:bi('Question'),own:false}]);
  if(name==='cri_qb_adopt_revision')return ok({adoptionId:ids.version,questionId:args.p_question,revisionId:args.p_revision,revision:2,payload:{id:'qb-adopt-'+ids.version,prompt:bi('Question'),options:[bi('A'),bi('B')],correct:1,explanation:bi('Explanation'),concept:args.p_concept,moduleId:args.p_module}});
  throw Error('unexpected RPC '+name);
 }};
 return {service:createTeacherWorkspace({clientFactory:async()=>client}),calls,data,draft,review,version};
}
test('reviewer can access review queue but cannot read or create editable drafts',async()=>{
 const x=setup('reviewer');assert.equal((await x.service.access()).organizations[0].role,'reviewer');
 assert.equal((await x.service.listReviews(ids.org)).length,1);
 await assert.rejects(()=>x.service.listDrafts(ids.org),{code:'forbidden'});
 await assert.rejects(()=>x.service.createDraft(ids.org,'qa',payload()),{code:'forbidden'});
});
test('submit verifies exact draft and explicit practice classification',async()=>{
 const x=setup();await x.service.access();const r=await x.service.submitReview(ids.org,ids.draft,2,true);assert.equal(r.status,'submitted');
 const call=x.calls.find(c=>c[1]==='cri_teacher_submit_review');assert.equal(call[2].p_scope,'practice-only');assert.equal(call[2].p_expected_user,ids.user);
});
test('stale or invalid drafts never reach submit RPC',async()=>{
 const x=setup();await x.service.access();await assert.rejects(()=>x.service.submitReview(ids.org,ids.draft,1,true),{code:'revision-conflict'});
 x.draft.payload={schemaVersion:1,id:'qa'};await assert.rejects(()=>x.service.submitReview(ids.org,ids.draft,2,true),{code:'invalid-course'});
 assert.equal(x.calls.filter(c=>c[1]==='cri_teacher_submit_review').length,0);
});
test('teacher cannot approve via service; reviewer can decide',async()=>{
 const teacher=setup();await teacher.service.access();await assert.rejects(()=>teacher.service.decideReview(ids.org,ids.review,'approved'),{code:'forbidden'});
 const reviewer=setup('reviewer');await reviewer.service.access();assert.equal((await reviewer.service.decideReview(ids.org,ids.review,'approved','QA')).status,'approved');
});
test('admin adopts actual assembled cloud version without modifying it',async()=>{
 const x=setup('admin');await x.service.access();const d=await x.service.adoptVersion(ids.org,ids.version);
 assert.equal(d.base_version_id,ids.version);assert.equal(d.payload.readerLessons.l1.lessonId,'l1');assert.equal(x.version.status,'draft');
 assert.equal(x.calls.find(c=>c[1]==='cri_teacher_create_draft')[2].p_base_version,ids.version);
});
test('teacher can adopt an authorized version but cannot read another organization reviews',async()=>{
 const x=setup();await x.service.access();assert.equal((await x.service.adoptVersion(ids.org,ids.version)).base_version_id,ids.version);
 await assert.rejects(()=>x.service.listReviews(ids.other),{code:'forbidden'});
});
test('historical recovery makes a new revision and never rewrites review',async()=>{
 const x=setup('admin');await x.service.access();const restored=await x.service.restoreReview(ids.org,ids.draft,2,ids.review);
 assert.equal(restored.revision,3);assert.equal(x.review.status,'published');
 assert.equal(x.calls.find(c=>c[1]==='cri_teacher_save_draft')[2].p_expected_revision,2);
});
test('reject restore of nonpublished snapshot',async()=>{
 const x=setup('admin');x.review.status='approved';await x.service.access();
 await assert.rejects(()=>x.service.restoreReview(ids.org,ids.draft,2,ids.review),{code:'invalid-review'});
});

test('approved publication sends only review identity and rights confirmation',async()=>{const x=setup('admin');x.review.status='approved';await x.service.access();assert.equal(await x.service.publishReview(ids.org,ids.review,true),ids.version);const call=x.calls.find(c=>c[0]==='edge');assert.deepEqual(call,['edge','course-publish',{body:{reviewId:ids.review,confirmPracticeRights:true}}])});
test('unapproved and unauthorized course publication never calls the Edge Function',async()=>{const x=setup('teacher');x.review.status='approved';await x.service.access();await assert.rejects(()=>x.service.publishReview(ids.org,ids.review,true),{code:'forbidden'});assert.equal(x.calls.filter(c=>c[0]==='edge').length,0);const a=setup('admin');a.review.status='submitted';await a.service.access();await assert.rejects(()=>a.service.publishReview(ids.org,ids.review,true),{code:'review-unavailable'});assert.equal(a.calls.filter(c=>c[0]==='edge').length,0)});

test('question authoring sends expected revision and exact editable fields, not publication authority',async()=>{
 const x=setup();await x.service.access();
 const payload={prompt:bi('Question'),options:[bi('A'),bi('B')],correct:1,explanation:bi('Explanation')};
 assert.equal((await x.service.bankMetadata(ids.org,ids.version)).objectives.length,1);
 const result=await x.service.saveQuestion(ids.org,ids.version,{question:ids.draft,expected:ids.review,payload,objective:ids.version,difficulty:3});
 assert.equal(result.revision,2);
 assert.deepEqual(x.calls.find(c=>c[1]==='cri_qb_save_question')[2],{p_course:ids.version,p_question:ids.draft,p_expected:ids.review,p_payload:payload,p_objective:ids.version,p_objective_title:null,p_source:null,p_difficulty:3});
});
test('reviewer cannot author or search private catalog',async()=>{
 const x=setup('reviewer');await x.service.access();
 await assert.rejects(()=>x.service.bankMetadata(ids.org,ids.version),{code:'forbidden'});
 await assert.rejects(()=>x.service.saveQuestion(ids.org,ids.version,{payload:{}}),{code:'forbidden'});
 await assert.rejects(()=>x.service.bankAdoptionCatalog(ids.org,ids.version),{code:'forbidden'});
 assert.equal(x.calls.filter(c=>String(c[1]).startsWith('cri_qb_')).length,0);
});
test('duplicate lookup and equivalence mutation preserve course and expected group scope',async()=>{
 const x=setup();await x.service.access();
 assert.equal((await x.service.duplicateCandidates(ids.org,ids.version,bi('Question'),ids.draft)).length,1);
 assert.equal(await x.service.setQuestionGroup(ids.org,ids.version,ids.draft,null,ids.review),ids.review);
 assert.deepEqual(x.calls.find(c=>c[1]==='cri_qb_set_group')[2],{p_course:ids.version,p_question:ids.draft,p_expected:null,p_group:ids.review,p_label:null});
});
test('adoption catalog and receipt bind exact course, source revision and local concept/module',async()=>{
 const x=setup();await x.service.access();
 const rows=await x.service.bankAdoptionCatalog(ids.org,ids.version,'Question');
 assert.equal(rows[0].own,false);
 const receipt=await x.service.adoptQuestionRevision(ids.org,ids.version,rows[0].id,rows[0].revisionId,'c1','m1');
 assert.equal(receipt.payload.id,'qb-adopt-'+ids.version);
 assert.equal(receipt.payload.correct,1);
 assert.deepEqual(x.calls.find(c=>c[1]==='cri_qb_adopt_revision')[2],{p_course:ids.version,p_question:ids.draft,p_revision:ids.review,p_concept:'c1',p_module:'m1'});
 await assert.rejects(async()=>x.service.adoptQuestionRevision(ids.org,ids.version,ids.draft,ids.review,'constructor','m1'),{code:'invalid-question'});
});

test('direct sharing requires rights and sends no independent reviewer',async()=>{
 const x=setup();await x.service.access();assert.equal(await x.service.shareQuestionDirect(ids.org,ids.draft,ids.review,true),ids.review);
 assert.deepEqual(x.calls.find(c=>c[1]==='cri_qb_share_direct')[2],{p_question:ids.draft,p_revision:ids.review,p_confirm_rights:true});
 await assert.rejects(async()=>x.service.shareQuestionDirect(ids.org,ids.draft,ids.review,false),{code:'invalid-review'});
});
test('cross-course equivalence uses exact revision IDs and explicit confirmation',async()=>{
 const x=setup();await x.service.access();
 const rows=await x.service.equivalenceCandidates(ids.org,ids.version,ids.draft,'Question');assert.equal(rows[0].own,false);
 assert.equal(await x.service.setQuestionEquivalence(ids.org,ids.version,ids.draft,rows[0].revisionId,true),true);
 assert.deepEqual(x.calls.find(c=>c[1]==='cri_qb_set_equivalence')[2],{p_course:ids.version,p_revision:ids.draft,p_peer:ids.review,p_link:true});
 await assert.rejects(async()=>x.service.setQuestionEquivalence(ids.org,ids.version,ids.draft,ids.draft,true),{code:'invalid-question'});
 const reviewer=setup('reviewer');await reviewer.service.access();await assert.rejects(()=>reviewer.service.equivalenceCandidates(ids.org,ids.version,ids.draft),{code:'forbidden'});
});

test('bank search is scoped and paginated server-side, with a compatible empty query',async()=>{
 const x=setup();await x.service.access();
 assert.deepEqual(await x.service.questionBank(ids.org,ids.version,ids.draft,'  Query  '),[]);
 assert.deepEqual(x.calls.find(c=>c[1]==='cri_qb_search_course_bank')[2],{p_course:ids.version,p_after:ids.draft,p_limit:50,p_query:'Query'});
 await x.service.questionBank(ids.org,ids.version);assert.ok(x.calls.some(c=>c[1]==='cri_qb_course_bank'));
 await assert.rejects(async()=>x.service.questionBank(ids.org,ids.version,null,'x'.repeat(201)),{code:'invalid-page'});
});

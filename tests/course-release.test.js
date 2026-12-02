import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCoursePackage} from '../src/course-package.js';
import {prepareCourseRelease} from '../src/course-release.js';
import {createCoursePublisher,createDirectCoursePublisher} from '../src/course-publisher.js';
import {assembleCourse} from '../src/course-cloud.js';
const bi=s=>({it:s,en:s});
const ids={review:'b0000000-0000-4000-8000-000000000001',author:'b0000000-0000-4000-8000-000000000002',reviewer:'b0000000-0000-4000-8000-000000000003',admin:'b0000000-0000-4000-8000-000000000004',org:'b0000000-0000-4000-8000-000000000005',release:'b0000000-0000-4000-8000-000000000006'};
function fixture(n=2){
 const units=Array.from({length:n},(_,i)=>{
  const l='l'+(i+1),c='c'+(i+1),q='q'+(i+1),s='s'+(i+1);
  return {lesson:{id:l,version:1,moduleId:'m1',title:bi(l),blocks:[{id:l+'-b',type:'concept',ref:c}]},reader:{schemaVersion:2,lessonId:l,terms:{},steps:[{id:l+'-theory',type:'theory',title:bi('Theory'),blocks:[{type:'rich',content:{it:[{text:'Synthetic QA'}],en:[{text:'Synthetic QA'}]}},{type:'list',ordered:false,items:[bi('Example')]}]},{id:l+'-final',type:'final',title:bi('Practice'),questions:[q]}]},concepts:[{id:c,title:bi(c),text:bi('Synthetic'),source:s}],questions:[{id:q,prompt:bi('Question?'),options:[bi('A'),bi('B')],correct:0,concept:c,moduleId:'m1'}],sources:{[s]:{title:bi('Source'),file:'fixture',pages:'1'}}};
 });
 return parseCoursePackage(JSON.stringify({schemaVersion:1,id:'qa',version:1,title:bi('Synthetic'),description:bi('Synthetic'),modules:[{id:'m1',title:bi('Module')}],sources:Object.assign({},...units.map(u=>u.sources)),concepts:units.flatMap(u=>u.concepts),questions:units.flatMap(u=>u.questions),lessons:units.map(u=>u.lesson),readerLessons:Object.fromEntries(units.map(u=>[u.lesson.id,u.reader]))}));
}
const clone=x=>JSON.parse(JSON.stringify(x));
test('canonical release projection round-trips through actual cloud assembler',()=>{
 const source=fixture(),{bundle}=prepareCourseRelease(source,'practice-only');
 const v={id:ids.release,course_id:source.id,course_version:source.version,title:bundle.title,description:bundle.description,modules:bundle.modules,unit_count:bundle.units.length};
 const assembled=assembleCourse(v,bundle.units.map((u,i)=>({...u,position:i+1,version_id:ids.release})));
 assert.deepEqual(clone(assembled),clone(source));
});
test('reject any reserved assessment scope',()=>assert.throws(()=>prepareCourseRelease(fixture(),'reserved-exam'),{code:'reserved-assessment'}));
test('reject incomplete draft',()=>assert.throws(()=>prepareCourseRelease({schemaVersion:1,id:'qa'},'practice-only'),{code:'invalid-course'}));
test('reject unknown or confidential question fields instead of silently stripping',()=>{
 const source=clone(fixture());source.questions[0].privateExamKey='secret';
 assert.throws(()=>prepareCourseRelease(source,'practice-only'),{code:'noncanonical-course'});
});
test('reject unknown nested Reader fields instead of dropping them',()=>{
 const source=clone(fixture());source.readerLessons.l1.steps[0].blocks[0].secret='secret';
 assert.throws(()=>prepareCourseRelease(source,'practice-only'),{code:'noncanonical-course'});
});
test('reject invalid concept or source reference',()=>{
 const source=clone(fixture());source.concepts[0].source='missing';
 assert.throws(()=>prepareCourseRelease(source,'practice-only'),{code:'invalid-course'});
});
test('reject partial Reader coverage',()=>{
 const source=clone(fixture());delete source.readerLessons.l2;
 assert.throws(()=>prepareCourseRelease(source,'practice-only'),{code:'missing-reader'});
});
test('reject invalid correct option',()=>{
 const source=clone(fixture());source.questions[0].correct=9;
 assert.throws(()=>prepareCourseRelease(source,'practice-only'),{code:'invalid-course'});
});
test('reject unsafe links through real Reader parser',()=>{
 const source=clone(fixture());source.readerLessons.l1.steps[0].blocks[0].content.it[0].href='javascript:alert(1)';
 assert.throws(()=>prepareCourseRelease(source,'practice-only'),{code:'invalid-course'});
});
test('noncanonical reader array must be normalized before submission',()=>{
 const source=clone(fixture());source.readerPilots=Object.values(source.readerLessons);delete source.readerLessons;
 assert.throws(()=>prepareCourseRelease(source,'practice-only'),{code:'noncanonical-course'});
});
function publisher(overrides={}){
 const review={id:ids.review,organization_id:ids.org,author_id:ids.author,submitted_by:ids.author,reviewed_by:ids.reviewer,status:'approved',publication_scope:'practice-only',payload:fixture()};
 const user={id:ids.admin,is_anonymous:false,email_confirmed_at:'confirmed',email:'qa@example.invalid'};
 const commits=[],calls=[];
 const deps={verifyUser:async token=>{calls.push(['auth',token]);return user},readReview:async(token,id)=>{calls.push(['review',token,id]);return review},checkAdmin:async(token,id,org)=>{calls.push(['admin',token,id,org]);return true},commitRelease:async args=>{commits.push(args);return ids.release},...overrides};
 return {publish:createCoursePublisher(deps),review,user,commits,calls};
}
const command={token:'qa-token',body:{reviewId:ids.review,confirmPracticeRights:true}};
test('publisher obtains actor and payload from verified adapters, not request data',async()=>{
 const p=publisher();const r=await p.publish(command);
 assert.equal(r.status,200);assert.equal(r.body.releaseId,ids.release);assert.equal(p.commits.length,1);
 assert.equal(p.commits[0].p_actor,ids.admin);assert.deepEqual(clone(p.commits[0].p_source),clone(p.review.payload));assert.equal(p.calls.filter(x=>x[0]==='auth').length,2);
});
test('publisher rejects injected actor or payload',async()=>{
 const p=publisher();const r=await p.publish({...command,body:{...command.body,actor:ids.author,payload:{}}});assert.equal(r.status,400);assert.equal(p.commits.length,0);
});
test('publisher requires explicit rights confirmation',async()=>{
 const p=publisher();const r=await p.publish({...command,body:{...command.body,confirmPracticeRights:false}});assert.equal(r.status,400);assert.equal(p.commits.length,0);
});
test('publisher denies unauthorized organization',async()=>{
 const p=publisher({checkAdmin:async()=>false});assert.equal((await p.publish(command)).status,403);assert.equal(p.commits.length,0);
});
test('publisher denies author self-approval',async()=>{
 const p=publisher();p.review.reviewed_by=p.review.author_id;assert.equal((await p.publish(command)).status,409);assert.equal(p.commits.length,0);
});
test('publisher denies an unapproved snapshot',async()=>{
 const p=publisher();p.review.status='submitted';assert.equal((await p.publish(command)).status,409);assert.equal(p.commits.length,0);
});
test('publisher fails closed after membership revocation',async()=>{
 let calls=0;const p=publisher({checkAdmin:async()=>++calls===1});assert.equal((await p.publish(command)).status,403);assert.equal(p.commits.length,0);
});
test('publisher never commits invalid content',async()=>{
 const p=publisher();p.review.payload=clone(p.review.payload);p.review.payload.questions[0].correct=99;assert.equal((await p.publish(command)).status,422);assert.equal(p.commits.length,0);
});
test('publisher distinguishes database revision conflict from success',async()=>{
 const p=publisher({commitRelease:async()=>{const e=Error('conflict');e.code='40001';throw e}});assert.equal((await p.publish(command)).status,409);
});
test('publisher does not claim success without a release receipt',async()=>{
 const p=publisher({commitRelease:async()=>null});assert.equal((await p.publish(command)).status,502);
});

function directPublisher(overrides={}){
 const draft={id:ids.review,organization_id:ids.org,revision:1,payload:fixture()};
 const user={id:ids.author,is_anonymous:false,email_confirmed_at:'confirmed',email:'qa@example.invalid'};
 const commits=[],calls=[];
 const deps={verifyUser:async token=>{calls.push(['auth',token]);return user},readDraft:async(token,id)=>{calls.push(['draft',token,id]);return draft},commitRelease:async args=>{commits.push(args);return ids.release},...overrides};
 return {publish:createDirectCoursePublisher(deps),draft,user,commits,calls};
}
const directCommand={token:'qa-token',body:{draftId:ids.review,revision:1,confirmPracticeRights:true}};
test('teacher publishes their validated draft directly, with no reviewer or admin adapter',async()=>{
 const p=directPublisher(),r=await p.publish(directCommand);
 assert.equal(r.status,200);assert.equal(r.body.releaseId,ids.release);
 assert.equal(p.commits.length,1);assert.equal(p.commits[0].p_actor,ids.author);
 assert.equal(p.commits[0].p_draft,ids.review);assert.equal(p.commits[0].p_expected_revision,1);
 assert.deepEqual(clone(p.commits[0].p_source),clone(p.draft.payload));assert.equal(p.calls.filter(x=>x[0]==='auth').length,2);
});
test('direct publisher refuses injected data, no consent and stale revisions',async()=>{
 const p=directPublisher();
 for(const body of [{...directCommand.body,actor:ids.admin},{...directCommand.body,payload:{}},{...directCommand.body,confirmPracticeRights:false}])assert.equal((await p.publish({token:'qa-token',body})).status,400);
 assert.equal((await p.publish({...directCommand,body:{...directCommand.body,revision:2}})).status,409);
 assert.equal(p.commits.length,0);
});
test('direct publisher requires draft RLS visibility, verified identity and SQL scope',async()=>{
 const p=directPublisher({readDraft:async()=>null});assert.equal((await p.publish(directCommand)).status,403);
 const q=directPublisher({commitRelease:async()=>{throw Object.assign(Error('forbidden'),{code:'42501'})}});assert.equal((await q.publish(directCommand)).status,403);
 const a=directPublisher();a.user.is_anonymous=true;assert.equal((await a.publish(directCommand)).status,401);
 let n=0;const b=directPublisher({verifyUser:async()=>({id:++n===1?ids.author:ids.admin,is_anonymous:false,email_confirmed_at:'yes',email:'qa@example.invalid'})});assert.equal((await b.publish(directCommand)).status,403);
});
test('direct publisher does not accept bad content or invent a receipt',async()=>{
 const p=directPublisher();p.draft.payload.questions[0].correct=99;assert.equal((await p.publish(directCommand)).status,422);assert.equal(p.commits.length,0);
 const q=directPublisher({commitRelease:async()=>null});assert.equal((await q.publish(directCommand)).status,502);
});

test('tag-only question release preserves every tag without a fake concept or source',()=>{
 const source=clone(fixture());delete source.questions[0].concept;source.questions[0].tags=['Triage','Sicurezza'];source.questions[0].explanation=bi('Why');
 const {bundle}=prepareCourseRelease(source,'practice-only');
 const v={id:ids.release,course_id:source.id,course_version:source.version,title:bundle.title,description:bundle.description,modules:bundle.modules,unit_count:bundle.units.length};
 const assembled=assembleCourse(v,bundle.units.map((u,i)=>({...u,position:i+1,version_id:ids.release})));
 assert.deepEqual(clone(assembled),source);
 source.questions[0].tags=['Triage','triage'];assert.throws(()=>prepareCourseRelease(source,'practice-only'),{code:'invalid-course'});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {assembleCourse,createCourseCloud,personalRows,studyCatalogue} from '../src/course-cloud.js';
import {authoring} from '../scripts/course-unit-authoring.js';

const {U,S,P,Q}=authoring('sample','Synthetic fixture');
const question=Q('A?','A','B','C','Because A');
const unit=U(1,'lesson-one','Lesson','1',[S('Topic',[P('Theory')],question,question)],['Remember']);
const id='d2000000-0000-4000-8000-000000000001';
const version={id,course_id:'sample-course',course_version:3,unit_count:1,status:'draft',organization_id:'org',title:{it:'QA',en:'QA'},description:{it:'QA',en:'QA'},modules:[{id:'sample',title:{it:'Sample',en:'Sample'}}]};
const row={...unit,version_id:id};

test('assemble uses native Reader schema and real package validator',()=>{
 const course=assembleCourse(version,[row]);
 assert.equal(course.lessons.length,1);
 assert.equal(course.questions.length,2);
 assert.equal(course.readerLessons['lesson-one'].steps.length,4);
});
test('reject incomplete and mismatched units',()=>{
 assert.throws(()=>assembleCourse(version,[]));
 assert.throws(()=>assembleCourse(version,[{...row,position:2}]));
 assert.throws(()=>assembleCourse(version,[{...row,version_id:'other'}]));
 assert.throws(()=>assembleCourse(version,[{...row,reader:{...row.reader,lessonId:'other'}}]));
 assert.throws(()=>assembleCourse(version,[{...row,questions:[]}]));
});
const access={"course_uid":"d4000000-0000-4000-8000-000000000001","organization":"org","status":"draft","staff":true,"owner":true,"archived":false,"edition":null};
const edition='d3000000-0000-4000-8000-000000000001';
const publishedVersion={...version,status:'published'};
const learnerScope={...access,edition,staff:false,owner:false,status:'published'};
function fake({scopeRows=[access,access],identities=['user','user'],versionRows=[version,version],unitRows=[row],progressRows=[],writeRevision=1,readback=undefined,anonymous=false,confirmed=true,authError=null}={}){
 let authIndex=0,versionIndex=0,scopeIndex=0;
 const calls=[];
 const client={auth:{getUser:async()=>({error:authError,data:{user:{id:identities[Math.min(authIndex++,identities.length-1)],is_anonymous:anonymous,email_confirmed_at:confirmed?'yes':null}}}),stopAutoRefresh:async()=>calls.push('stop')},rpc:async(name,args)=>{calls.push(name);return {data:scopeRows[Math.min(scopeIndex++,scopeRows.length-1)]}},from(table){
   calls.push(table);
   const chain={select(){return chain},eq(){return chain},is(){return chain},order(){return chain},insert(){return chain},update(){return chain},limit:async()=>({data:versionRows}),maybeSingle:async()=>({data:table==='cri_course_progress'?(readback===undefined?{revision:writeRevision}:readback):versionRows[Math.min(versionIndex++,versionRows.length-1)]}),range:async()=>({data:unitRows}),then(resolve){resolve({data:progressRows})}};
   return chain;
 }};
 return {cloud:createCourseCloud({clientFactory:async()=>client}),calls};
}
test('load verifies identity and reads all expected units',async()=>{
 const {cloud,calls}=fake();
 const loaded=await cloud.load(id);
 assert.equal(loaded.course.id,'sample-course');
 assert.equal(loaded.previewOnly,true);assert.deepEqual(loaded.progress,[]);
 assert.deepEqual(calls,['cri_course_access_scope','cri_course_versions','cri_course_units','cri_course_versions','cri_course_access_scope','stop']);
});
test('reject anonymous, unconfirmed, changed account, changed or missing version',async()=>{
 await assert.rejects(fake({anonymous:true}).cloud.load(id));
 await assert.rejects(fake({confirmed:false}).cloud.load(id));
 await assert.rejects(fake({identities:['user','other']}).cloud.load(id));
 await assert.rejects(fake({versionRows:[version,{...version,status:'published'}]}).cloud.load(id));
 await assert.rejects(fake({versionRows:[null]}).cloud.load(id));
 await assert.rejects(fake({unitRows:[]}).cloud.load(id));
});
test('verify rejects a different signed-in identity',async()=>{
 await assert.rejects(fake({identities:['other']}).cloud.verify(id,'user'));
});

test('loads persistent study state only for an exact edition and rejects malformed rows',async()=>{const progressRows=[{kind:'reader',revision:2,payload:{schemaVersion:1,completed:['lesson-one']}}],scope={scopeRows:[learnerScope,learnerScope],versionRows:[publishedVersion,publishedVersion]};const loaded=await fake({...scope,progressRows}).cloud.load(id,edition);assert.equal(loaded.previewOnly,false);assert.deepEqual(loaded.progress,progressRows);await assert.rejects(fake({...scope,progressRows:[{kind:'other',revision:2,payload:{}}]}).cloud.load(id,edition));assert.deepEqual((await fake({progressRows}).cloud.load(id)).progress,[]);});
test('progress writes require the current account, exact edition and expected next revision',async()=>{assert.equal(await fake().cloud.saveProgress(id,'user','reader',0,{schemaVersion:1},edition),1);assert.equal(await fake({writeRevision:3}).cloud.saveProgress(id,'user','reader',2,{schemaVersion:1},edition),3);await assert.rejects(fake({writeRevision:2}).cloud.saveProgress(id,'user','reader',2,{},edition));await assert.rejects(fake({identities:['other']}).cloud.saveProgress(id,'user','reader',0,{},edition));await assert.rejects(fake().cloud.saveProgress(id,'user','reader',0,{}));});
test('progress readback requires an exact edition, valid payload and same account',async()=>{const saved={revision:3,payload:{completed:['lesson-one']}};assert.deepEqual(await fake({readback:saved}).cloud.readProgress(id,'user','reader',edition),saved);assert.equal(await fake({readback:null}).cloud.readProgress(id,'user','reader',edition),null);await assert.rejects(fake({readback:{revision:3,payload:[]}}).cloud.readProgress(id,'user','reader',edition));await assert.rejects(fake({identities:['user','other'],readback:saved}).cloud.readProgress(id,'user','reader',edition));await assert.rejects(fake({readback:saved}).cloud.readProgress(id,'user','reader'));});
test('transport failure is distinguished from denied authentication',async()=>{await assert.rejects(fake({authError:{name:'AuthRetryableFetchError'}}).cloud.verify(id,'user'),/network-unavailable/);await assert.rejects(fake({authError:{status:401}}).cloud.verify(id,'user'),/login-required/);});

test('exact edition scope is required and revalidated',async()=>{const ed='d3000000-0000-4000-8000-000000000001';const scoped={...access,edition:ed,staff:false,owner:false,status:'published'};const v={...version,status:'published'};const loaded=await fake({scopeRows:[scoped,scoped],versionRows:[v,v]}).cloud.load(id,ed);assert.equal(loaded.edition,ed);assert.equal(loaded.staff,false);await assert.rejects(fake({scopeRows:[scoped,null],versionRows:[v,v]}).cloud.load(id,ed));await assert.rejects(fake({scopeRows:[scoped]}).cloud.load(id));});
test('personal rows separate identical course names and edition identities',()=>{const a={id:'a',organization_id:'one',course_id:'opem',staff:false},b={id:'b',organization_id:'two',course_id:'opem',staff:true};const releases=[{...a,course_version:1,status:'published'},{...b,course_version:1,status:'published'}];const eds=[{...a,id:'ed1',course_version:1,title:'A'},{...b,id:'ed2',course_version:1,title:'B'}];const rows=personalRows([a,b],releases,eds);assert.deepEqual(rows.map(c=>[c.id,c.editions[0].id]),[['a','ed1'],['b','ed2']]);assert.equal(personalRows([a],releases,[eds[1]]).length,0)});

test('catalogue separates staff visibility from exact personal enrollments and progress',()=>{
 const course={id:'c',staff:true,editions:[{id:'a',course_version:1},{id:'b',course_version:2},{id:'c',course_version:1}],versions:[{id:'v1',course_version:1,status:'published',unit_count:4},{id:'v2',course_version:2,status:'published',unit_count:5}]};
 const enrollments=[{edition_id:'a',user_id:'me'},{edition_id:'b',user_id:'other'}];
 const progress=[{edition_id:'a',version_id:'v1',user_id:'me',completed:['l1','l1','l2']},{edition_id:'a',version_id:'v2',user_id:'me',completed:['l1']},{edition_id:'a',version_id:'v1',user_id:'other',completed:['l1']}];
 assert.deepEqual(studyCatalogue([course],enrollments,progress,'me').map(r=>[r.edition.id,r.completed]),[['a',2]]);
 assert.equal(studyCatalogue([course],enrollments,null,'me')[0].completed,null);
 assert.equal(studyCatalogue([course],enrollments,[],'me')[0].completed,0);
 assert.deepEqual(studyCatalogue([course],[],progress,'me'),[]);
 assert.deepEqual(studyCatalogue([course],[{edition_id:'missing',user_id:'me'}],progress,'me'),[]);
});

test('load rejects role, archive and ownership changes during content fetch',async()=>{
 for(const delta of [{owner:false},{archived:true},{organization:'other'},{course_uid:'d4000000-0000-4000-8000-000000000002'}])await assert.rejects(fake({scopeRows:[access,{...access,...delta}]}).cloud.load(id),/course-changed/);
 await assert.rejects(fake({scopeRows:[{...access,staff:false},{...access,staff:false}]}).cloud.load(id),/course-unavailable/);
});
test('duplicate progress kinds and null rows are not silently accepted',async()=>{
 const progress={kind:'reader',revision:2,payload:{completed:[]}},scope={scopeRows:[learnerScope,learnerScope],versionRows:[publishedVersion,publishedVersion]};
 await assert.rejects(fake({...scope,progressRows:[progress,progress]}).cloud.load(id,edition),/invalid-progress/);
 await assert.rejects(fake({...scope,progressRows:[null]}).cloud.load(id,edition),/invalid-progress/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {assembleCourse,createCourseCloud} from '../src/course-cloud.js';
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
function fake({identities=['user','user'],versionRows=[version,version],unitRows=[row],progressRows=[],writeRevision=1,anonymous=false,confirmed=true}={}){
 let authIndex=0,versionIndex=0;
 const calls=[];
 const client={auth:{getUser:async()=>({data:{user:{id:identities[Math.min(authIndex++,identities.length-1)],is_anonymous:anonymous,email_confirmed_at:confirmed?'yes':null}}}),stopAutoRefresh:async()=>calls.push('stop')},from(table){
   calls.push(table);
   const chain={select(){return chain},eq(){return chain},order(){return chain},insert(){return chain},update(){return chain},limit:async()=>({data:versionRows}),maybeSingle:async()=>({data:table==='cri_course_progress'?{revision:writeRevision}:versionRows[Math.min(versionIndex++,versionRows.length-1)]}),range:async()=>({data:unitRows}),then(resolve){resolve({data:progressRows})}};
   return chain;
 }};
 return {cloud:createCourseCloud({clientFactory:async()=>client}),calls};
}
test('load verifies identity and reads all expected units',async()=>{
 const {cloud,calls}=fake();
 const loaded=await cloud.load(id);
 assert.equal(loaded.course.id,'sample-course');
 assert.deepEqual(calls,['cri_course_versions','cri_course_units','cri_course_versions','cri_course_progress','stop']);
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

test('loads persistent study state and rejects malformed rows',async()=>{const progressRows=[{kind:'reader',revision:2,payload:{schemaVersion:1,completed:['lesson-one']}}];assert.deepEqual((await fake({progressRows}).cloud.load(id)).progress,progressRows);await assert.rejects(fake({progressRows:[{kind:'other',revision:2,payload:{}}]}).cloud.load(id));});
test('progress writes require the current account and expected next revision',async()=>{assert.equal(await fake().cloud.saveProgress(id,'user','reader',0,{schemaVersion:1}),1);assert.equal(await fake({writeRevision:3}).cloud.saveProgress(id,'user','reader',2,{schemaVersion:1}),3);await assert.rejects(fake({writeRevision:2}).cloud.saveProgress(id,'user','reader',2,{}));await assert.rejects(fake({identities:['other']}).cloud.saveProgress(id,'user','reader',0,{}));});

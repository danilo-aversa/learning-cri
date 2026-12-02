import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCoursePackage} from '../src/course-package.js';
import {prepareCourseRelease} from '../src/course-release.js';
import {bi,createStep,createBlock} from '../src/studio-core.js';
import {blankCourseDraft,removeCourseModule} from '../src/teacher-course-draft.js';
import {beginStudioDocument,discardStudioDocument,splitStudioPayload,stageStudioDocument,applyStudioDocument,previewStudioDocument,createStudioDraftSession} from '../src/teacher-studio-session.js';
const b=s=>bi(s,s),clone=x=>JSON.parse(JSON.stringify(x));
function fixture(){
 const course={schemaVersion:1,id:'qa-studio',version:7,title:b('Synthetic'),description:b('Synthetic'),modules:[{id:'m1',title:b('First')}],sources:{s1:{title:b('Source'),file:'fixture',pages:'1'}},concepts:[{id:'c1',title:b('Concept'),text:b('Synthetic concept'),source:'s1'}],questions:[{id:'q1',prompt:b('Question?'),options:[b('A'),b('B')],correct:0,concept:'c1',moduleId:'m1'}],lessons:[{id:'l1',version:3,moduleId:'m1',title:b('Lesson'),blocks:[{id:'l1-b',type:'concept',ref:'c1'}]}],readerLessons:{l1:{schemaVersion:2,lessonId:'l1',terms:{},steps:[{id:'l1-theory',type:'theory',title:b('Theory'),blocks:[{id:'l1-rich',type:'rich',content:{it:[{text:'Synthetic'}],en:[{text:'Synthetic'}]}}]},{id:'l1-final',type:'final',title:b('Final'),questions:['q1']}]}}};
 return parseCoursePackage(JSON.stringify(course));
}
function completed(course,moduleId='m1'){
 const {document:d}=beginStudioDocument(course,{moduleId,mode:'blank'});
 d.title=b('New lesson');d.objectives=b('Objective');d.audience=b('Audience');d.prerequisites=b('None');
 const s=createStep('theory');s.title=b('Theory');s.blocks[0].content={it:[{text:'Text'}],en:[{text:'Text'}]};
 const f=createStep('final');f.title=b('Final');f.questions=[course.questions[0]?.id||'q-new'];d.steps=[s,f];
 if(!course.questions.length){
  d.sources['s-new']={title:b('Source'),file:'fixture',pages:'1'};
  d.concepts=[{id:'c-new',title:b('Concept'),text:b('Synthetic concept'),source:'s-new'}];
  d.questions=[{id:'q-new',prompt:b('Question?'),options:[b('A'),b('B')],correct:0,concept:'c-new',moduleId,explanation:b('Explanation')}];
 }
 return d;
}
function session(payload=fixture(),opts={}){
 const row={id:'draft-id',organization_id:'org-id',course_id:payload.id,revision:8,payload};
 const {course,document}=beginStudioDocument(payload,opts);
 const calls=[];let invalidated=0;
 const service={saveDraft:async(org,id,courseId,rev,next)=>{calls.push({org,id,courseId,rev,next});return {...row,revision:rev+1,payload:clone(next)}},invalidate:()=>{invalidated++}};
 return {row,course,document,service,calls,get invalidated(){return invalidated},session:createStudioDraftSession({service,organization:'org-id',row,course,document})};
}
test('incomplete authoring round trips without affecting canonical lessons',()=>{
 const course=fixture(),before=JSON.stringify(course),{document}=beginStudioDocument(course,{moduleId:'m1'});
 document.title.it='Incompleta';const staged=stageStudioDocument(course,document);
 assert.equal(JSON.stringify(course),before);assert.deepEqual(clone(staged.lessons),clone(course.lessons));
 const reopened=beginStudioDocument(staged,{lessonId:document.id});
 assert.equal(reopened.document.title.it,'Incompleta');assert.equal(reopened.document.title.en,'');
 assert.equal(reopened.document.updatedAt,document.updatedAt);assert.equal(reopened.document.id,document.id);
 assert.throws(()=>prepareCourseRelease(staged,'practice-only'),{code:'noncanonical-course'});
});
test('unfinished documents coexist without overwriting one another',()=>{
 const course=fixture(),{document}=beginStudioDocument(course,{moduleId:'m1'});
 const staged=stageStudioDocument(course,document);const next=beginStudioDocument(staged,{lessonId:'l1'});const both=stageStudioDocument(staged,next.document);
 assert.equal(splitStudioPayload(both).documents.length,2);assert.equal(beginStudioDocument(both,{lessonId:document.id}).document.id,document.id);
 const applied=applyStudioDocument(both,next.document);assert.equal(splitStudioPayload(applied).documents.length,1);assert.equal(splitStudioPayload(applied).document.id,document.id);
 assert.equal(splitStudioPayload(discardStudioDocument(both,document.id)).document.id,'l1');
});
test('invalid course identity and module rejected',()=>{
 const course=fixture(),{document}=beginStudioDocument(course,{lessonId:'l1'});
 assert.throws(()=>stageStudioDocument(course,{...document,courseId:'other'}));
 assert.throws(()=>beginStudioDocument(course,{moduleId:'missing'}),{code:'module-unavailable'});
 assert.throws(()=>beginStudioDocument(course,{lessonId:'missing'}),{code:'lesson-unavailable'});
});
test('invalid or malformed pending document never silently discarded',()=>{
 const course=fixture();assert.throws(()=>splitStudioPayload({...course,studioWork:{schemaVersion:99,document:{}}}),{code:'invalid-studio-work'});
});
test('apply existing lesson changes only lesson revision, not release version',()=>{
 const course=fixture(),before=JSON.stringify(course),{document}=beginStudioDocument(course,{lessonId:'l1'});
 document.title=b('Revised');const applied=applyStudioDocument(course,document);
 assert.equal(applied.version,course.version);assert.equal(applied.lessons[0].version,4);
 assert.equal(applied.lessons[0].title.it,'Revised');assert.equal(JSON.stringify(course),before);
 assert.equal(Object.hasOwn(applied,'studioWork'),false);
 assert.deepEqual(clone(applied.questions),clone(course.questions));prepareCourseRelease(applied,'practice-only');
});
test('create first complete lesson in empty course while preserving another empty module',()=>{
 const course={...blankCourseDraft('new-course'),title:b('New course'),description:b('Description'),modules:[{id:'m1',title:b('One')},{id:'m2',title:b('Two')}]};
 const d=completed(course),applied=applyStudioDocument(course,d);
 assert.equal(applied.version,1);assert.equal(applied.lessons.length,1);assert.equal(applied.lessons[0].version,1);assert.equal(applied.lessons[0].id,d.id);
 assert.equal(applied.modules.length,2);assert.equal(applied.questions.length,1);assert.equal(applied.concepts.length,1);assert.equal(Object.keys(applied.sources).length,1);
 assert.throws(()=>prepareCourseRelease(applied,'practice-only'),{code:'invalid-course'});
});
test('new lesson preserves existing overlays and does not invent resources',()=>{
 const course=fixture(),d=completed(course),applied=applyStudioDocument(course,d);
 assert.equal(applied.lessons.length,2);assert.deepEqual(clone(applied.readerLessons.l1),clone(course.readerLessons.l1));
 assert.equal(applied.questions.length,course.questions.length);assert.equal(applied.concepts.length,course.concepts.length);
});
test('incomplete lesson cannot be applied but can be staged',()=>{
 const course=fixture(),{document}=beginStudioDocument(course,{moduleId:'m1'});
 stageStudioDocument(course,document);assert.throws(()=>applyStudioDocument(course,document));
});
test('preview is disposable and does not advance canonical versions',()=>{
 const course=fixture(),{document}=beginStudioDocument(course,{lessonId:'l1'});
 document.title=b('Preview');const before=JSON.stringify(document),p=previewStudioDocument(course,document);
 assert.equal(p.package.version,course.version);assert.equal(p.package.lessons[0].version,3);assert.equal(p.package.lessons[0].title.it,'Preview');
 assert.equal(JSON.stringify(document),before);assert.equal(course.lessons[0].title.it,'Lesson');
});
test('pending lesson protects its module against removal',()=>{
 const course={...fixture(),modules:[...fixture().modules,{id:'m2',title:b('Two')}]};
 const {document}=beginStudioDocument(course,{moduleId:'m2'});const staged=stageStudioDocument(course,document);
 assert.throws(()=>removeCourseModule(staged,'m2'),{code:'module-referenced'});
});
test('session saves via exact revision and accepts reordered JSON object keys',async()=>{
 const x=session(fixture(),{lessonId:'l1'}),s=x.session;
 x.service.saveDraft=async(org,id,courseId,rev,next)=>{x.calls.push({org,id,courseId,rev,next});return {...x.row,revision:rev+1,payload:Object.fromEntries(Object.entries(clone(next)).reverse())}};
 assert.equal(s.dirty(),true);await s.commit();assert.equal(s.status().revision,9);assert.equal(s.dirty(),false);
 s.read().title.it='Changed';s.change(s.read());await s.commit();assert.equal(x.calls[1].rev,9);assert.equal(s.status().revision,10);
});
test('session resumes persisted document as clean',()=>{
 const course=fixture(),{document}=beginStudioDocument(course,{lessonId:'l1'}),p=stageStudioDocument(course,document);
 const x=session(p,{lessonId:document.id});assert.equal(x.session.dirty(),false);
});
test('session retains edits and revision after CAS conflict',async()=>{
 const x=session(fixture(),{lessonId:'l1'}),s=x.session;s.read().title.it='Changed';s.change(s.read());
 x.service.saveDraft=async()=>{throw Object.assign(Error('conflict'),{code:'revision-conflict'})};
 await assert.rejects(s.commit(),{code:'revision-conflict'});assert.equal(s.status().revision,8);assert.equal(s.status().error,'revision-conflict');assert.equal(s.read().title.it,'Changed');assert.equal(s.dirty(),true);
});
test('session rejects missing or mismatched save acknowledgement',async()=>{
 const x=session(fixture(),{lessonId:'l1'});x.service.saveDraft=async()=>({...x.row,revision:9,payload:fixture()});
 await assert.rejects(x.session.commit(),{code:'save-unconfirmed'});assert.equal(x.session.status().revision,8);assert.equal(x.session.dirty(),true);
});
test('concurrent save blocked and invalidation suppresses late response',async()=>{
 const x=session(fixture(),{lessonId:'l1'});let finish;
 x.service.saveDraft=(org,id,courseId,rev,payload)=>new Promise(resolve=>{finish=()=>resolve({...x.row,revision:rev+1,payload})});
 const p=x.session.commit();assert.equal(x.session.status().busy,true);await assert.rejects(x.session.commit(),{code:'studio-busy'});
 x.session.invalidate();assert.equal(x.invalidated,1);finish();await assert.rejects(p,{code:'stale-request'});assert.equal(x.session.status().live,false);assert.equal(x.session.read(),null);
});
test('apply uses CAS and removes only private authoring work',async()=>{
 const x=session(fixture(),{lessonId:'l1'});x.session.read().title=b('Updated');x.session.change(x.session.read());
 await x.session.commit();await x.session.commit({apply:true});
 assert.equal(x.calls[1].rev,9);assert.equal(Object.hasOwn(x.calls[1].next,'studioWork'),false);
 assert.equal(x.calls[1].next.lessons[0].version,4);assert.equal(x.calls[1].next.version,7);assert.equal(x.session.status().applied,true);assert.equal(x.session.dirty(),false);
 await assert.rejects(x.session.commit(),{code:'studio-busy'});
});

test('discard removes only the matching pending authoring document',()=>{
 const course=fixture(),{document}=beginStudioDocument(course,{lessonId:'l1'}),p=stageStudioDocument(course,document);
 assert.throws(()=>discardStudioDocument(p,'other'),{code:'unfinished-lesson'});
 assert.deepEqual(clone(discardStudioDocument(p,document.id)),clone(course));
 assert.equal(Object.hasOwn(p,'studioWork'),true);
});
test('in-flight save refuses another editor change',async()=>{
 const x=session(fixture(),{lessonId:'l1'}),s=x.session;let finish;
 x.service.saveDraft=(org,id,courseId,rev,payload)=>new Promise(resolve=>{finish=()=>resolve({...x.row,revision:rev+1,payload})});
 const p=s.commit();assert.equal(s.change({...s.read(),title:b('Late')}),false);
 finish();await p;assert.equal(s.dirty(),false);
});

for(const lang of ['it','en'])test('monolingual '+lang+' course preserves empty inactive translations through editing and release',()=>{
 const local=s=>lang==='it'?{it:s,en:''}:{it:'',en:s},rich={it:[],en:[]};rich[lang]=[{text:'Synthetic'}];
 const course={schemaVersion:1,id:'mono-course',version:1,courseInfo:{languages:[lang],primaryLanguage:lang,durationMinutes:90,audience:local('Volunteers')},title:local('Course'),description:local('Description'),modules:[{id:'m1',title:local('Module')}],sources:{s1:{title:local('Source'),file:'fixture',pages:'1'}},concepts:[{id:'c1',title:local('Concept'),text:local('Text'),source:'s1'}],questions:[{id:'q1',prompt:local('Question'),options:[local('A'),local('B')],correct:0,concept:'c1',moduleId:'m1'}],lessons:[{id:'l1',version:1,moduleId:'m1',title:local('Lesson'),blocks:[{id:'b1',type:'heading',text:local('Lesson')}]}],readerLessons:{l1:{schemaVersion:2,lessonId:'l1',terms:{},steps:[{id:'st1',type:'theory',title:local('Theory'),blocks:[{id:'rich1',type:'rich',content:rich}]},{id:'st2',type:'final',title:local('Final'),questions:['q1']}]}}};
 const parsed=parseCoursePackage(JSON.stringify(course)), {document}=beginStudioDocument(parsed,{lessonId:'l1'});document.title=local('Revised');
 const updated=applyStudioDocument(parsed,document), release=prepareCourseRelease(updated,'practice-only');
 assert.deepEqual(release.bundle.courseInfo,course.courseInfo);
 const other=lang==='it'?'en':'it';assert.equal(release.bundle.units[0].lesson.title[other],'');assert.deepEqual(release.bundle.units[0].reader.steps[0].blocks[0].content[other],[]);
 assert.throws(()=>prepareCourseRelease({...updated,courseInfo:{...course.courseInfo,languages:['it','en']}},'practice-only'),{code:'invalid-course'});
});

test('lost cloud acknowledgement is recovered by an exact authoritative readback',async()=>{const x=session(fixture(),{lessonId:'l1'}),s=x.session;let remote=x.row;let writes=0;x.service.saveDraft=async(org,id,courseId,rev,payload)=>{writes++;remote={...x.row,revision:rev+1,payload:clone(payload)};throw Object.assign(Error('lost receipt'),{code:'request-failed'})};x.service.loadDraft=async()=>clone(remote);s.read().title.it='Saved despite lost receipt';s.change(s.read());const saved=await s.commit();assert.equal(saved.revision,9);assert.equal(s.status().error,null);assert.equal(s.dirty(),false);assert.equal(writes,1)});
test('retry reconciles previous staged write before sending subsequent edits',async()=>{const x=session(fixture(),{lessonId:'l1'}),s=x.session;let remote=x.row,available=false,writes=[];x.service.loadDraft=async()=>{if(!available)throw Error('offline');return clone(remote)};x.service.saveDraft=async(org,id,courseId,rev,payload)=>{writes.push(rev);assert.equal(rev,remote.revision);remote={...x.row,revision:rev+1,payload:clone(payload)};if(writes.length===1)throw Error('lost receipt');return clone(remote)};s.read().title.it='First';s.change(s.read());await assert.rejects(s.commit());assert.equal(s.dirty(),true);s.read().title.it='Second';s.change(s.read());available=true;await s.commit();assert.deepEqual(writes,[8,9]);assert.equal(s.status().revision,10);assert.equal(s.dirty(),false);assert.equal(splitStudioPayload(remote.payload).document.title.it,'Second')});
test('uncertain save never overwrites a different remote revision',async()=>{const x=session(fixture(),{lessonId:'l1'}),s=x.session;let writes=0;x.service.saveDraft=async()=>{writes++;throw Error('lost receipt')};x.service.loadDraft=async()=>({...x.row,revision:9,payload:fixture()});s.read().title.it='Unsaved';s.change(s.read());await assert.rejects(s.commit(),{code:'revision-conflict'});assert.equal(writes,1);assert.equal(s.dirty(),true);assert.equal(s.read().title.it,'Unsaved');await assert.rejects(s.commit(),{code:'revision-conflict'});assert.equal(writes,1)});

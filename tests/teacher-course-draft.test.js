import test from 'node:test';
import assert from 'node:assert/strict';
import * as model from '../src/teacher-course-draft.js';
const cases=[
["blank draft has stable course identity and no fabricated content",(m,a)=>{const d=m.blankCourseDraft('course-a');a.equal(d.id,'course-a');a.equal(d.modules.length,0);a.equal(d.lessons.length,0)}],
["append and rename preserve original draft and module ID",(m,a)=>{let d=m.blankCourseDraft('course-a');const x=m.appendCourseModule(d,'m1');const y=m.renameCourseModule(x,'m1','it','Teoria');a.equal(d.modules.length,0);a.equal(x.modules[0].title.it,'');a.equal(y.modules[0].id,'m1');a.equal(y.modules[0].title.it,'Teoria')}],
["reordering preserves module identities and lesson references",(m,a)=>{let d=m.appendCourseModule(m.appendCourseModule(m.blankCourseDraft('c'),'m1'),'m2');d={...d,lessons:[{id:'l1',moduleId:'m1'}]};const y=m.moveCourseModule(d,'m2',-1);a.deepEqual(y.modules.map(x=>x.id),['m2','m1']);a.deepEqual(y.lessons,d.lessons);a.deepEqual(d.modules.map(x=>x.id),['m1','m2'])}],
["edge movement does not change order",(m,a)=>{const d=m.appendCourseModule(m.blankCourseDraft('c'),'m1');a.equal(m.moveCourseModule(d,'m1',-1),d);a.equal(m.moveCourseModule(d,'m1',1),d)}],
["reject duplicate module IDs",(m,a)=>{const d=m.appendCourseModule(m.blankCourseDraft('c'),'m1');a.throws(()=>m.appendCourseModule(d,'m1'),{code:'duplicate-module'})}],
["reject removal of lesson-referenced module",(m,a)=>{const d={...m.appendCourseModule(m.blankCourseDraft('c'),'m1'),lessons:[{moduleId:'m1'}]};a.throws(()=>m.removeCourseModule(d,'m1'),{code:'module-referenced'})}],
["reject removal of question-referenced module",(m,a)=>{const d={...m.appendCourseModule(m.blankCourseDraft('c'),'m1'),questions:[{moduleId:'m1'}]};a.throws(()=>m.removeCourseModule(d,'m1'),{code:'module-referenced'})}],
["allow removal of empty draft module",(m,a)=>{const d=m.appendCourseModule(m.blankCourseDraft('c'),'m1');a.equal(m.removeCourseModule(d,'m1').modules.length,0);a.equal(d.modules.length,1)}],
["require both translations for metadata",(m,a)=>{const d={...m.blankCourseDraft('c'),title:{it:'a',en:'b'},description:{it:'a',en:'b'}};a.equal(m.validateCourseDraftMetadata(d),d);a.throws(()=>m.validateCourseDraftMetadata({...d,title:{it:'a',en:''}}),{code:'invalid-draft'})}],
["incomplete module is not silently saved",(m,a)=>{const d={...m.appendCourseModule(m.blankCourseDraft('c'),'m1'),title:{it:'a',en:'b'},description:{it:'a',en:'b'}};a.throws(()=>m.validateCourseDraftMetadata(d),{code:'invalid-draft'});const y=m.renameCourseModule(m.renameCourseModule(d,'m1','it','Teoria'),'m1','en','Theory');a.equal(m.validateCourseDraftMetadata(y),y)}],
["module capacity guarded",(m,a)=>{let d=m.blankCourseDraft('c');for(let i=0;i<100;i++)d=m.appendCourseModule(d,'m'+i);a.throws(()=>m.appendCourseModule(d,'extra'),{code:'module-capacity'})}]
];
for(const [name,fn] of cases)test(name,()=>fn(model,assert));

test('lesson reorder is confined to its module and preserves all Reader and question references',()=>{
 const d={...model.blankCourseDraft('c'),modules:[{id:'m1',title:{it:'A',en:'A'}},{id:'m2',title:{it:'B',en:'B'}}],lessons:[{id:'l1',moduleId:'m1'},{id:'l3',moduleId:'m2'},{id:'l2',moduleId:'m1'}],readerLessons:{l1:{lessonId:'l1'},l2:{lessonId:'l2'},l3:{lessonId:'l3'}},questions:[{id:'q',moduleId:'m1'}]};
 const next=model.moveCourseLesson(d,'l2',-1);
 assert.deepEqual(next.lessons.map(l=>l.id),['l2','l3','l1']);
 assert.equal(next.readerLessons,d.readerLessons);assert.equal(next.questions,d.questions);
 assert.deepEqual(d.lessons.map(l=>l.id),['l1','l3','l2']);
 assert.equal(model.moveCourseLesson(d,'l3',-1),d);
});
test('lesson rename preserves stable identity and unrelated Reader overlay',()=>{
 const d={...model.blankCourseDraft('c'),lessons:[{id:'l1',moduleId:'m1',title:{it:'A',en:'B'}}],readerLessons:{l1:{lessonId:'l1'}}};
 const next=model.renameCourseLesson(d,'l1','it','New');
 assert.equal(next.lessons[0].id,'l1');assert.equal(next.lessons[0].title.it,'New');assert.equal(d.lessons[0].title.it,'A');assert.equal(next.readerLessons,d.readerLessons);
});
test('reject invalid lesson movement or duplicate identity',()=>{
 const d={...model.blankCourseDraft('c'),modules:[{id:'m1',title:{it:'A',en:'B'}}],lessons:[{id:'l1',moduleId:'m1'},{id:'l1',moduleId:'m1'}]};
 assert.throws(()=>model.moveCourseLesson(d,'l1',1),{code:'invalid-lessons'});
 assert.throws(()=>model.moveCourseLesson(d,'l1',2),{code:'invalid-move'});
});

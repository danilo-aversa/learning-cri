import test from 'node:test';
import assert from 'node:assert/strict';
import {newCourseQuestion,saveCourseQuestion,removeCourseQuestion,questionProblem,questionReferenceCount,importCourseQuestion,normalizeQuestionTag,validQuestionTags,questionTags} from '../src/course-questions.js';
const bi=v=>({it:v,en:v});
const q={id:'q1',prompt:bi('Prompt'),options:[bi('A'),bi('B')],correct:0,explanation:bi('Explanation'),moduleId:'m1',concept:'c1'};
const course={id:'course',modules:[{id:'m1'}],concepts:[{id:'c1',source:'s1'}],sources:{s1:{}},questions:[q],lessons:[{id:'l1',blocks:[{type:'question',ref:'q1'}]}],readerLessons:{l1:{steps:[{type:'checkpoint',question:'q1',recovery:{question:'q1'}},{type:'final',questions:['q1'],classroomHiddenQuestions:['q1']}]}}};
test('direct edit is independent and preserves lesson references',()=>{const next=saveCourseQuestion(course,{...q,prompt:bi('Edited')},q.id);assert.equal(next.questions[0].id,'q1');assert.equal(next.questions[0].prompt.it,'Edited');assert.equal(course.questions[0].prompt.it,'Prompt');assert.equal(questionReferenceCount(next,'q1'),5);assert.throws(()=>removeCourseQuestion(next,'q1'),/question-in-use/)});
test('new imported copy has local identity and validates course mapping',()=>{const imported=importCourseQuestion(course,{id:'question-copy',prompt:bi('Other'),options:[bi('X'),bi('Y')],correct:1,explanation:bi('Why'),tags:['First aid','Safety']});assert.equal(questionProblem(course,imported),null);const next=saveCourseQuestion(course,imported);assert.equal(next.questions.length,2);assert.equal(next.questions[1].id,'question-copy');assert.equal(removeCourseQuestion(next,'question-copy').questions.length,1);assert.equal(course.questions.length,1)});
test('incomplete and duplicate options are rejected, monolingual question accepted',()=>{assert.equal(questionProblem(course,{...newCourseQuestion(course,'new'),tags:['Safety']}),'question-text');assert.equal(questionProblem(course,{...q,options:[bi('A'),bi(' a ')]}),'question-duplicate-options');const mono={...course,courseInfo:{languages:['it'],primaryLanguage:'it'}};assert.equal(questionProblem(mono,{...q,prompt:{it:'Domanda',en:''}}),null)});
test('historic pinned alias edit retargets the working course only',()=>{const old=JSON.parse(JSON.stringify(course).replaceAll('q1','qb-adopt-original'));const next=saveCourseQuestion(old,{...old.questions[0],prompt:bi('Edited')},'qb-adopt-original',()=> 'question-new');assert.equal(next.questions[0].id,'question-new');assert.equal(questionReferenceCount(next,'qb-adopt-original'),0);assert.equal(questionReferenceCount(next,'question-new'),5);assert.equal(old.questions[0].id,'qb-adopt-original')});

test('free tags need neither a concept nor a documentary source and retain original references',()=>{
 const tagged={...q,tags:['Primo soccorso','Rischi']};delete tagged.concept;
 assert.equal(questionProblem({...course,concepts:[],sources:{}},tagged),null);
 assert.deepEqual(saveCourseQuestion(course,tagged,q.id).questions[0],tagged);
 assert.equal(questionProblem(course,{...tagged,tags:['Primo soccorso','primo soccorso']}),'question-tags');
 assert.equal(questionProblem(course,{...tagged,tags:[]}),'question-tags');
 assert.equal(questionProblem(course,{...tagged,tags:['x'.repeat(121)]}),'question-tags');
 assert.equal(normalizeQuestionTag('  Primo   soccorso  '),'Primo soccorso');
 assert.ok(validQuestionTags(['Primo soccorso','Rischi']));
 assert.deepEqual(questionTags({...course,concepts:[{id:'c1',title:bi('Old concept')}]},q),['Old concept']);
 assert.deepEqual(questionTags(course,tagged),tagged.tags);
});

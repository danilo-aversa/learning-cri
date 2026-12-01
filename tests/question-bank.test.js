import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeQuestionText,questionDuplicateKeys,questionClusters,selectDistinctQuestions,scopePracticeQuestions} from '../src/question-bank-core.js';
import {generate} from '../src/assessment-core.js';
const bi=(it,en=it)=>({it,en});
const q=(id,it=id,en=it,objective='o1',group)=>({id,revision:1,type:'single',prompt:bi(it,en),options:[{id:'a',label:bi('A')},{id:'b',label:bi('B')},{id:'c',label:bi('C')}],correct:['a'],objective,topic:objective,difficulty:1,cognitive:'recall',importance:'ordinary',weight:1,expectedSeconds:0,source:'reference',explanation:bi('Explanation'),status:'published',...(group?{equivalenceGroup:group}:{})});
const cfg=(x={})=>({mode:'exam',count:10,min:1,max:5,options:3,seconds:0,totalSeconds:0,errorPercent:30,...x});
test('normalization handles case, Unicode, punctuation and whitespace without losing numbers or negations',()=>{
 assert.equal(normalizeQuestionText('  QUAL È L’ETÀ?  '),"qual è l'età");
 assert.equal(normalizeQuestionText('A, B; C!'),'a b c');
 assert.notEqual(normalizeQuestionText('Quale NON è corretto?'),normalizeQuestionText('Quale è corretto?'));
 assert.notEqual(normalizeQuestionText('1,5'),normalizeQuestionText('15'));
 assert.notEqual(normalizeQuestionText('2-3'),normalizeQuestionText('23'));
});
test('same ID or same normalized bilingual prompt is one cluster, regardless of option order',()=>{
 const a=q('a','Quanti sono?','How many?'),b={...q('b',' QUANTI  SONO! ','Different English'),options:[...a.options].reverse()},c=q('a','Different Italian','Different English');
 assert.equal(questionClusters([a,b,c]).length,1);
});
test('a confirmed group bridges prompt clusters transitively',()=>{
 const a=q('a','First','One','o1','g1'),b=q('b','Second','Two','o1','g1'),c=q('c','Second','Different','o2');
 assert.equal(questionClusters([a,b,c]).length,1);
 assert.equal(selectDistinctQuestions([a,b,c],3).length,1);
});
test('distinct questions on the same objective remain eligible',()=>{
 const a=q('a','How many?','How many?'),b=q('b','What are they?','What are they?');
 assert.equal(selectDistinctQuestions([a,b],2).length,2);
});
test('generic ordering/matching prompts preserve different task content and ignore display order',()=>{
 const a={...q('a','Sort these','Sort these'),type:'ordering'},b={...a,id:'b',options:[...a.options].reverse()},c={...a,id:'c',options:[{id:'x',label:bi('X')},{id:'y',label:bi('Y')}]};
 assert.equal(questionClusters([a,b,c]).length,2);
});
test('visual questions with different images do not collide on a generic prompt',()=>{
 const a={...q('a','Identify','Identify'),type:'visual',image:'data:image/png;base64,AAAA',alt:bi('Diagram')},b={...a,id:'b',image:'data:image/png;base64,BBBB'};
 assert.equal(questionClusters([a,b]).length,2);
});
test('quota assignment finds feasible matching rather than greedily consuming a shared group',()=>{
 const a=q('a','A','A','o1','g'),b=q('b','B','B','o2','g'),c=q('c','C','C','o1');
 const selected=selectDistinctQuestions([a,b,c],2,{o1:1,o2:1});
 assert.deepEqual(selected.map(x=>x.id),['c','b']);
});
test('quota impossible after deduplication fails explicitly',()=>{
 const a=q('a','Same','Same','o1'),b=q('b','Same?','Same!','o1');
 assert.throws(()=>selectDistinctQuestions([a,b],2,{o1:2}),/quota-unavailable/);
});
test('quota sum above requested size fails explicitly',()=>assert.throws(()=>selectDistinctQuestions([q('a'),q('b')],1,{o1:2}),/quota-unavailable/));
test('assessment generation reports dedup shortfall and keeps the selected answer key',()=>{
 const a=q('a','Same?','Same?'),b=q('b','SAME!','SAME!'),c=q('c','Different','Different');
 const g=generate([a,b,c],cfg(),[],()=>.5);
 assert.equal(g.items.length,2);assert.equal(g.shortfall,8);assert.ok(g.items.every(q=>q.options.some(o=>o.id===q.correct[0])));
});
test('private and reserved material cannot enter autonomous shared practice',()=>{
 const base={courseType:'opem',status:'published',sharedApproved:true};
 const rows=[{...base,id:'a',visibility:'shared'},{...base,id:'b',visibility:'private'},{...base,id:'c',visibility:'reserved'},{...base,id:'d',visibility:'shared',courseType:'tssa'},{...base,id:'e',visibility:'shared',sharedApproved:false},{...base,id:'f',visibility:'shared',status:'draft'}];
 assert.deepEqual(scopePracticeQuestions(rows,{kind:'autonomous',courseType:'opem'}).map(q=>q.id),['a']);
});
test('lesson scope requires the exact pinned revision and explicit adoption',()=>{
 const base={courseType:'opem',status:'published',visibility:'private',revisionId:'r1'};
 const rows=[{...base,id:'a',adoptions:[{courseUid:'course1',lessonId:'lesson1',revisionId:'r1'}]},{...base,id:'b',adoptions:[{courseUid:'course2',lessonId:'lesson1',revisionId:'r1'}]},{...base,id:'c',adoptions:[{courseUid:'course1',lessonId:'lesson1',revisionId:'r2'}]}];
 assert.deepEqual(scopePracticeQuestions(rows,{kind:'lesson',courseType:'opem',courseUid:'course1',lessonId:'lesson1'}).map(q=>q.id),['a']);
});

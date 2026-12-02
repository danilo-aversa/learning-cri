import test from 'node:test';import assert from 'node:assert/strict';import {newSession,sessionFor,canVisit,validAnswer,answer,advance,finalScore,parsePilot} from '../src/reader.js';
const steps=[{id:'a',type:'theory'},{id:'b',type:'checkpoint'},{id:'c',type:'final',questions:['q','r']}],q={options:['a','b'],correct:1};
test('no skip, immutable answer and recovery gate',()=>{const s=newSession();assert.equal(canVisit(s,2),false);assert.equal(canVisit(s,1),false);assert.ok(advance(s,steps));assert.equal(advance(s,steps),false);assert.ok(answer(s,'b',q,0));assert.equal(answer(s,'b',q,1),false);s.recovery.b='pending';assert.equal(advance(s,steps),false);s.recovery.b='done';assert.ok(advance(s,steps));assert.equal(advance(s,steps),false);assert.ok(answer(s,'c/0',q,1));assert.ok(answer(s,'c/1',q,0));assert.equal(finalScore(s,steps[2],()=>q),1);assert.ok(advance(s,steps));assert.equal(s.finished,true)});
test('pilot rejects unknown lesson',()=>assert.throws(()=>parsePilot({schemaVersion:2,lessonId:'x'},[],[],[])));

test('Reader resume preserves a legitimate recovery, final permutation and completed prefix',()=>{
 const quiz={q:{options:['A','B'],correct:1},r:{options:['A','B','C'],correct:2},a:{options:['A','B'],correct:0},b:{options:['A','B'],correct:1}};
 const sequence=[{id:'theory',type:'theory'},{id:'checkpoint',type:'checkpoint',question:'q',recovery:{question:'r'}},{id:'final',type:'final',questions:['a','b']}];
 const raw={index:2,done:[0,1],review:[1],answers:{checkpoint:0,'checkpoint/recovery':1,'final/0':1},recovery:{checkpoint:'done'},finalIndex:1,finished:false,presentationOrder:{'final/final':['b','a'],'options/final/0/b':[1,0]}};
 const normalized=sessionFor(raw,sequence,id=>quiz[id]);assert.deepEqual(normalized,raw);
 assert.equal(JSON.stringify(sessionFor(raw,sequence,id=>quiz[id])),JSON.stringify(normalized));
 const finished={...raw,done:[0,1,2],index:0,finished:true,answers:{...raw.answers,'final/1':0}};
 const resumed=sessionFor(finished,sequence,id=>quiz[id]);assert.equal(resumed.finished,true);assert.equal(resumed.index,0);assert.equal(canVisit(resumed,3),false);assert.equal(finalScore(resumed,{questions:['b','a'],id:'final'},id=>quiz[id]),2);
});
test('Reader resume discards impossible future progress and repairs incomplete recovery without losing valid answers',()=>{
 const quiz={q:{options:['A','B'],correct:1},r:{options:['A','B'],correct:1}};
 const sequence=[{id:'theory',type:'theory'},{id:'checkpoint',type:'checkpoint',question:'q',recovery:{question:'r'}},{id:'final',type:'final',questions:['q']}];
 const raw={index:99,done:[0,1,2,2,-1],review:[99,2],answers:{checkpoint:0,'checkpoint/recovery':99,'final/0':1},recovery:{checkpoint:'done'},finalIndex:-4,finished:true};
 const normalized=sessionFor(raw,sequence,id=>quiz[id]);assert.deepEqual(normalized.done,[0]);assert.equal(normalized.index,1);assert.deepEqual(normalized.answers,{checkpoint:0});assert.equal(normalized.recovery.checkpoint,'pending');assert.equal(normalized.finished,false);assert.equal(canVisit(normalized,2),false);assert.equal(advance(normalized,sequence),false);
});
test('Reader final recovery never reinterprets an invalid permutation or answers after a gap',()=>{
 const q={options:['A','B'],correct:1};
 const sequence=[{id:'theory',type:'theory'},{id:'final',type:'final',questions:['a','b','c']}];
 const raw={index:1,done:[0],answers:{'final/0':1,'final/2':0},presentationOrder:{'final/final':['b','a','c']},recovery:{},review:[]};
 const normalized=sessionFor(raw,sequence,()=>q);assert.deepEqual(normalized.answers,{'final/0':1});assert.equal(normalized.finalIndex,1);assert.deepEqual(normalized.presentationOrder['final/final'],['b','a','c']);
 const invalid=sessionFor({...raw,presentationOrder:{'final/final':['a','a','c']}},sequence,()=>q);assert.deepEqual(invalid.answers,{});assert.equal(invalid.finalIndex,0);
 const legacy=sessionFor({...raw,presentationOrder:undefined},sequence,()=>q);assert.deepEqual(legacy.presentationOrder['final/final'],['a','b','c']);
 assert.deepEqual(sessionFor(null,sequence,()=>q),newSession());
});

test('all confirmed final answers restore completion even when the final navigation receipt is missing',()=>{const sequence=[{id:'theory',type:'theory'},{id:'final',type:'final',questions:['q','r']}],raw={index:0,done:[0],answers:{'final/0':1,'final/1':0},presentationOrder:{'final/final':['r','q']}};const s=sessionFor(raw,sequence,()=>q);assert.deepEqual(s.done,[0,1]);assert.equal(s.finished,true);assert.equal(s.index,0);assert.equal(s.finalIndex,1);assert.deepEqual(s.answers,raw.answers);assert.equal(sessionFor({...raw,done:[]},sequence,()=>q).finished,false);assert.equal(sessionFor({...raw,answers:{'final/1':0}},sequence,()=>q).finished,false)});
test('advancing a corrupted non-contiguous frontier cannot mark a future step completed',()=>{const s=newSession();s.index=2;s.answers={'c/0':1,'c/1':1};assert.equal(advance(s,steps),false);assert.equal(s.finished,false);s.done=[1,0];assert.equal(advance(s,steps),false)});
test('legacy persisted answers must be canonical option indices',()=>{assert.equal(validAnswer(q,0),true);assert.equal(validAnswer(q,1),true);for(const v of [-1,2,null,'1',NaN,1.5,undefined])assert.equal(validAnswer(q,v),false);assert.equal(validAnswer(null,0),false)});

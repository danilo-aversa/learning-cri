// Private classroom domain. Caller identity is supplied exclusively by authenticated server middleware.
import {configuration,generate,createSession,enter,remaining,submit,move,finish,manualGrade,summary,mastery,profileMetrics,questionAnalytics,questionErrors,allowedErrors} from '../src/assessment-core.js';
export const newClassroomState=()=>({version:1,users:[],classes:[],assignments:[],attempts:[],audit:[]});
const copy=x=>JSON.parse(JSON.stringify(x));
export class ClassroomError extends Error{constructor(code,status=400){super(code);this.code=code;this.status=status}}
const fail=(code,status)=>{throw new ClassroomError(code,status)};
const requireRole=(actor,role)=>{if(!actor||actor.role!==role)fail('forbidden',403)};
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,100}$/.test(x);
const safeLabel=x=>typeof x==='string'&&x.trim().length>0&&x.length<=120;
const classFor=(db,actor,id)=>{
 const c=db.classes.find(x=>x.id===id);
 if(!c||!(actor?.role==='teacher'&&c.owner===actor.id||actor?.role==='student'&&c.members.includes(actor.id)))fail('not-found',404);
 return c;
};
const teacherClass=(db,actor,id)=>{requireRole(actor,'teacher');return classFor(db,actor,id)};
const assignmentFor=(db,actor,id)=>{
 const a=db.assignments.find(x=>x.id===id);if(!a)fail('not-found',404);const c=classFor(db,actor,a.classId);return {a,c};
};
const attemptFor=(db,actor,id)=>{
 const x=db.attempts.find(a=>a.session.id===id);if(!x)fail('not-found',404);
 const {a,c}=assignmentFor(db,actor,x.assignmentId);if(actor.role==='student'&&x.learnerId!==actor.id)fail('not-found',404);return {x,a,c};
};
const audit=(db,actor,action,target,at)=>{db.audit.push({actor:actor.id,action,target,at});if(db.audit.length>10000)db.audit.splice(0,db.audit.length-10000)};
export const publicUser=u=>({id:u.id,code:u.code,role:u.role});
export function createClass(db,actor,{id,name,courseId,courseVersion},now=Date.now()){
 requireRole(actor,'teacher');
 if(!safeId(id)||db.classes.some(c=>c.id===id)||!safeLabel(name)||!safeId(courseId)||!Number.isInteger(courseVersion)||courseVersion<1)fail('invalid-class');
 const c={id,name:name.trim(),courseId,courseVersion,owner:actor.id,members:[],bank:[]};db.classes.push(c);audit(db,actor,'class-created',id,now);return classHeader(c);
}
const classHeader=c=>({id:c.id,name:c.name,courseId:c.courseId,courseVersion:c.courseVersion});
export function addMember(db,actor,classId,user,now=Date.now()){
 const c=teacherClass(db,actor,classId);
 if(user?.role!=='student'||!db.users.some(x=>x.id===user.id)||c.members.includes(user.id))fail('invalid-member');
 c.members.push(user.id);audit(db,actor,'member-added',user.id,now);return publicUser(user);
}
export function putBank(db,actor,classId,pack,now=Date.now()){
 const c=teacherClass(db,actor,classId),qs=pack?.questions;
 if(pack?.version!==1||pack.courseId!==c.courseId||pack.courseVersion!==c.courseVersion||!Array.isArray(qs)||!qs.length||qs.length>2000||qs.some(q=>questionErrors(q).length)||new Set(qs.map(q=>q.id)).size!==qs.length)fail('invalid-bank');
 const old=new Map(c.bank.map(q=>[q.id,q]));
 for(const q of qs){const prior=old.get(q.id);if(prior&&(q.revision<prior.revision||q.revision===prior.revision&&JSON.stringify(q)!==JSON.stringify(prior)))fail('revision-conflict',409)}
 c.bank=copy(qs);audit(db,actor,'bank-replaced',classId,now);return {count:c.bank.length,published:c.bank.filter(q=>q.status==='published').length};
}
export function publishAssignment(db,actor,classId,{id,name,config},now=Date.now()){
 const c=teacherClass(db,actor,classId);
 if(!safeId(id)||!safeLabel(name)||db.assignments.some(a=>a.id===id)||!['verification','exam','diagnostic','challenge'].includes(config?.mode))fail('invalid-assignment');
 let g;try{g=generate(c.bank,configuration({...config,hints:false,revisit:false,skip:false,feedback:'final'}),[],Math.random,now)}catch{fail('unavailable-blueprint')}
 if(g.shortfall)fail('unavailable-blueprint');
 const a={id,classId,name:name.trim(),config:g.config,bank:copy(c.bank),createdAt:now,closed:false,released:false};db.assignments.push(a);audit(db,actor,'assignment-published',id,now);return assignmentHeader(a);
}
const assignmentHeader=a=>({id:a.id,name:a.name,mode:a.config.mode,count:a.config.count,seconds:a.config.seconds,totalSeconds:a.config.totalSeconds,errorPercent:a.config.errorPercent,closed:a.closed,released:a.released});
export function listClasses(db,actor){
 if(!actor)fail('unauthorized',401);
 return db.classes.filter(c=>actor.role==='teacher'?c.owner===actor.id:c.members.includes(actor.id)).map(c=>({...classHeader(c),members:actor.role==='teacher'?c.members.length:undefined}));
}
export function classDetail(db,actor,id,now=Date.now()){
 const c=classFor(db,actor,id),assignments=db.assignments.filter(a=>a.classId===id);
 if(actor.role==='student')return {...classHeader(c),assignments:assignments.map(a=>{const x=db.attempts.find(x=>x.assignmentId===a.id&&x.learnerId===actor.id);return {...assignmentHeader(a),attemptId:x?.session.id||null,status:x?.session.status||'not-started'}})};
 const attempts=db.attempts.filter(x=>assignments.some(a=>a.id===x.assignmentId));
 const learners=c.members.map(id=>db.users.find(u=>u.id===id)).filter(Boolean);
 return {...classHeader(c),bank:{count:c.bank.length,published:c.bank.filter(q=>q.status==='published').length},objectives:[...new Set(c.bank.filter(q=>q.status==='published').map(q=>q.objective))],learners:learners.map(u=>{const sessions=attempts.filter(x=>x.learnerId===u.id&&x.session.status==='finished').map(x=>x.session);return {...publicUser(u),mastery:mastery(sessions,c.bank,now),metrics:profileMetrics(sessions,c.bank,now)}}),assignments:assignments.map(a=>({...assignmentHeader(a),attempts:attempts.filter(x=>x.assignmentId===a.id).map(x=>({id:x.session.id,learnerId:x.learnerId,status:x.session.status,summary:x.session.status==='finished'?summary(x.session):null}))})),analytics:questionAnalytics(attempts.filter(x=>x.session.status==='finished').map(x=>x.session))};
}
export function startAssignment(db,actor,assignmentId,attemptId,now=Date.now(),rng=Math.random){
 requireRole(actor,'student');const {a}=assignmentFor(db,actor,assignmentId);
 let x=db.attempts.find(x=>x.assignmentId===a.id&&x.learnerId===actor.id);
 if(x)return studentAttempt(db,actor,x.session.id,now);
 if(a.closed)fail('assignment-closed',409);
 if(!safeId(attemptId)||db.attempts.some(x=>x.session.id===attemptId))fail('invalid-attempt');
 const g=generate(a.bank,a.config,[],rng,now);if(g.shortfall)fail('unavailable-blueprint',409);
 const session=createSession(g,attemptId,now);enter(session,now);x={assignmentId:a.id,learnerId:actor.id,session};db.attempts.push(x);audit(db,actor,'attempt-started',attemptId,now);return studentView(x,a,now);
}
function advanceOrFinish(s,now,reason='completed'){
 if(s.status!=='active')return;
 if(s.index+1<s.items.length)move(s,s.index+1,now);else finish(s,now,reason);
}
function checkDeadline(s,now){
 if(s.status!=='active')return false;
 if(s.config.totalSeconds&&now-s.startedAt>=s.config.totalSeconds*1000){if(!s.answers[s.index])submit(s,null,{now,timeout:true});finish(s,now,'time-limit');return true}
 if(remaining(s,now)<=0){submit(s,null,{now,timeout:true});advanceOrFinish(s,now,'time-limit');return true}
 return false;
}
const publicItem=q=>({id:q.id,type:q.type,prompt:copy(q.prompt),...(q.options?{options:q.options.map(o=>({id:o.id,label:copy(o.label)}))}:{}),...(q.type==='matching'?{pairs:q.pairs.map(p=>({id:p.id,label:copy(p.label)}))}:{}),...(q.type==='visual'?{image:q.image,alt:copy(q.alt)}:{})});
function studentView(x,a,now){
 const s=x.session,base={id:s.id,assignment:assignmentHeader(a),status:s.status,index:s.index,count:s.items.length};
 if(s.status==='finished')return {...base,reason:s.reason,result:a.released?summary(s):null};
 const ms=remaining(s,now);return {...base,remainingMs:Number.isFinite(ms)?ms:null,item:publicItem(s.items[s.index]),confidence:s.config.confidence};
}
export function studentAttempt(db,actor,id,now=Date.now()){
 requireRole(actor,'student');const {x,a}=attemptFor(db,actor,id);checkDeadline(x.session,now);return studentView(x,a,now);
}
function answerValid(q,value){
 if(['completion','open'].includes(q.type))return typeof value==='string'&&value.trim().length>0&&value.length<=10000;
 const ids=q.options.map(o=>o.id);
 if(q.type==='multiple')return Array.isArray(value)&&value.length>0&&value.length<=ids.length&&new Set(value).size===value.length&&value.every(v=>ids.includes(v));
 if(q.type==='ordering')return Array.isArray(value)&&value.length===ids.length&&new Set(value).size===value.length&&value.every(v=>ids.includes(v));
 if(q.type==='matching')return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===q.pairs.length&&q.pairs.every(p=>ids.includes(value[p.id]));
 return ids.includes(value);
}
export function submitAssignment(db,actor,id,{index,value,lang,confidence},now=Date.now()){
 requireRole(actor,'student');const {x,a}=attemptFor(db,actor,id),s=x.session;
 if(s.status!=='active')return studentView(x,a,now);
 if(checkDeadline(s,now))return studentView(x,a,now);
 if(index!==s.index||s.answers[s.index])fail('stale-answer',409);
 if(!['it','en'].includes(lang)||!answerValid(s.items[s.index],value))fail('invalid-answer');
 submit(s,value,{lang,confidence:s.config.confidence?confidence:null,now});advanceOrFinish(s,now);return studentView(x,a,now);
}
export function endAssignment(db,actor,id,now=Date.now()){
 requireRole(actor,'student');const {x,a}=attemptFor(db,actor,id);finish(x.session,now,'student-ended');return studentView(x,a,now);
}
export function teacherAttempt(db,actor,id,now=Date.now()){
 requireRole(actor,'teacher');const {x,a}=attemptFor(db,actor,id);checkDeadline(x.session,now);return {assignment:assignmentHeader(a),learner:publicUser(db.users.find(u=>u.id===x.learnerId)),session:copy(x.session),summary:summary(x.session)};
}
export function gradeAssignment(db,actor,id,{index,credit,feedback},now=Date.now()){
 requireRole(actor,'teacher');const {x,a}=attemptFor(db,actor,id);
 if(a.released)fail('released-result',409);
 if(!Number.isInteger(index)||typeof feedback!=='string'||feedback.length>10000||!manualGrade(x.session,index,credit,feedback))fail('invalid-grade');
 audit(db,actor,'manual-grade',id,now);return summary(x.session);
}
export function closeAssignment(db,actor,id,{release=false}={},now=Date.now()){
 requireRole(actor,'teacher');const {a}=assignmentFor(db,actor,id);
 if(a.released)return assignmentHeader(a);
 const attempts=db.attempts.filter(x=>x.assignmentId===a.id);
 if(release&&attempts.some(x=>summary(x.session).pending))fail('grading-pending',409);
 a.closed=true;
 for(const x of attempts)if(x.session.status==='active')finish(x.session,now,'teacher-closed');
 if(release)a.released=true;
 audit(db,actor,release?'results-released':'assignment-closed',id,now);return assignmentHeader(a);
}
export function resetLearnerPasswordAllowed(db,actor,classId,learnerId){const c=teacherClass(db,actor,classId);if(!c.members.includes(learnerId))fail('not-found',404);return db.users.find(u=>u.id===learnerId)}

// S19: static authored homework. Local synthetic pilot, not an authorization boundary.
import {grade} from './assessment-core.js?v=0.5.99';
export const clone=x=>JSON.parse(JSON.stringify(x));
export const uid=()=>globalThis.crypto.randomUUID();
export const types=['text','single','multiple','boolean','matching','ordering','completion','open'];
const str=(x,n=12000)=>typeof x==='string'&&x.length<=n&&x.trim().length>0;
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const distinct=x=>new Set(x).size===x.length;
const validList=x=>Array.isArray(x)&&x.length>=2&&x.length<=30&&x.every(o=>o&&id(o.id)&&str(o.text,1000))&&distinct(x.map(o=>o.id))&&distinct(x.map(o=>o.text.trim().normalize('NFKC').toLowerCase()));
const own=(o,k)=>Object.hasOwn(o,k);
export function createDocument(courseId){return {schema:1,id:uid(),courseId,title:'',instructions:'',modules:[],minutes:30,scored:true,steps:[{id:uid(),title:'',blocks:[]}]}}
export function createBlock(type){
 if(!types.includes(type))throw Error('type');
 const b={id:uid(),type,prompt:'',required:type!=='text',points:type==='text'?0:1};
 if(['single','multiple','boolean','matching','ordering'].includes(type)){
  b.options=[{id:uid(),text:type==='boolean'?'Vero':''},{id:uid(),text:type==='boolean'?'Falso':''}];b.correct=[];
 }
 if(type==='matching')b.pairs=[{id:uid(),prompt:'',answer:''},{id:uid(),prompt:'',answer:''}];
 if(type==='completion')b.accepted={it:[''],en:['']};
 if(type==='open')b.rubric='';
 return b;
}
export function diagnose(d,courseId){
 const errors=[],bad=(p,m)=>errors.push({path:p,message:m});
 if(!d||d.schema!==1||!id(d.id)||d.courseId!==courseId){bad('document','Invalid document or course');return errors}
 if(!str(d.title,200))bad('title','Title required');
 if(typeof d.instructions!=='string'||d.instructions.length>12000)bad('instructions','Invalid instructions');
 if(!Array.isArray(d.modules)||d.modules.length>100||!d.modules.every(id)||!distinct(d.modules))bad('modules','Invalid module references');
 if(!Number.isInteger(d.minutes)||d.minutes<1||d.minutes>600||typeof d.scored!=='boolean')bad('metadata','Invalid duration/scoring');
 if(!Array.isArray(d.steps)||!d.steps.length||d.steps.length>50){bad('steps','Add 1–50 sections');return errors}
 const ids=new Set(),checkId=(x,p)=>{if(!id(x)||ids.has(x))bad(p,'Invalid or duplicate ID');ids.add(x)};
 let count=0;
 d.steps.forEach((s,i)=>{
  const p='steps.'+i;if(!s){bad(p,'Invalid section');return}
  checkId(s.id,p);if(!str(s.title,200))bad(p,'Section title required');
  if(!Array.isArray(s.blocks)||!s.blocks.length||s.blocks.length>100){bad(p,'Add 1–100 blocks');return}
  s.blocks.forEach((b,j)=>{
   const q=p+'.blocks.'+j;if(!b){bad(q,'Invalid block');return}
   checkId(b.id,q);if(!types.includes(b.type)||!str(b.prompt))bad(q,'Type or prompt invalid');
   if(b.type==='text')return;count++;
   if(typeof b.required!=='boolean'||!Number.isInteger(b.points)||b.points<0||b.points>100)bad(q,'Invalid required/points');
   const choice=['single','multiple','boolean','matching','ordering'].includes(b.type);
   if(choice&&!validList(b.options)){bad(q,'Add distinct non-empty options');return}
   if(choice&&b.type!=='matching'){
    const c=b.correct,opts=b.options.map(o=>o.id);
    if(!Array.isArray(c)||!c.length||!distinct(c)||!c.every(x=>opts.includes(x))||(['single','boolean'].includes(b.type)&&c.length!==1)||(b.type==='ordering'&&c.length!==opts.length)||(b.type==='boolean'&&opts.length!==2))bad(q,'Invalid answer key');
   }
   if(b.type==='matching'&&(!Array.isArray(b.pairs)||b.pairs.length<2||b.pairs.length>30||!b.pairs.every(x=>x&&id(x.id)&&str(x.prompt,1000)&&b.options.some(o=>o.id===x.answer))||!distinct(b.pairs.map(x=>x.id))))bad(q,'Invalid pairs');
   if(b.type==='completion'&&(!b.accepted||!['it','en'].every(l=>Array.isArray(b.accepted[l])&&b.accepted[l].length>0&&b.accepted[l].length<=30&&b.accepted[l].every(x=>str(x,500)))))bad(q,'Accepted answers required in both languages');
   if(b.type==='open'&&!str(b.rubric))bad(q,'Rubric required');
  });
 });
 if(!count)bad('steps','At least one exercise required');
 if(d.scored&&!d.steps.some(s=>Array.isArray(s?.blocks)&&s.blocks.some(b=>b&&b.type!=='text'&&b.points>0)))bad('scored','At least one point required');
 return errors;
}
export const exercises=d=>d.steps.flatMap(s=>s.blocks.filter(b=>b.type!=='text'));
export function publish(d,versions,courseId,now=Date.now()){
 if(diagnose(d,courseId).length)throw Error('invalid-content');
 const version=1+Math.max(0,...versions.filter(v=>v.document.id===d.id).map(v=>v.version));
 return {id:uid(),version,publishedAt:now,document:clone(d)};
}
export function learnerDocument(d){
 return {schema:d.schema,id:d.id,courseId:d.courseId,title:d.title,instructions:d.instructions,modules:clone(d.modules),minutes:d.minutes,scored:d.scored,steps:d.steps.map(s=>({id:s.id,title:s.title,blocks:s.blocks.map(b=>({
  id:b.id,type:b.type,prompt:b.prompt,required:b.required,points:b.points,
  ...(b.options?{options:b.options.map(({id,text})=>({id,text}))}:{}),
  ...(b.pairs?{pairs:b.pairs.map(({id,prompt})=>({id,prompt}))}:{})
 }))}))};
}
export function createAssignment(version,{label,availableAt,dueAt,allowLate=false,lateUntil=null},now=Date.now()){
 if(!version?.id||!str(label,200)||!Number.isFinite(availableAt)||(dueAt!==null&&(!Number.isFinite(dueAt)||dueAt<availableAt))||typeof allowLate!=='boolean'||(lateUntil!==null&&(!allowLate||dueAt===null||!Number.isFinite(lateUntil)||lateUntil<dueAt)))throw Error('invalid-assignment');
 return {id:uid(),versionId:version.id,label,availableAt,dueAt,allowLate,lateUntil,createdAt:now,cancelled:false,cycle:1,step:0,responses:{},submissions:[],review:null,status:'ASSIGNED',revision:0};
}
export function canWrite(a,now=Date.now()){
 return !a.cancelled&&['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION'].includes(a.status)&&now>=a.availableAt&&(a.dueAt===null||now<=a.dueAt||a.allowLate&&(a.lateUntil===null||now<=a.lateUntil));
}
export function validResponse(b,v,partial=false){
 const opts=(b.options||[]).map(o=>o.id);
 if(v===null||v===undefined)return partial;
 if(['single','boolean'].includes(b.type))return opts.includes(v);
 if(['open','completion'].includes(b.type))return typeof v==='string'&&v.length<=12000&&(partial||v.trim().length>0);
 if(b.type==='multiple'||b.type==='ordering')return Array.isArray(v)&&distinct(v)&&v.every(x=>opts.includes(x))&&(partial||(b.type==='multiple'?v.length>0:v.length===opts.length));
 if(b.type==='matching')return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>b.pairs.some(p=>p.id===k)&&opts.includes(v[k]))&&(partial||b.pairs.every(p=>own(v,p.id)));
 return false;
}
export function missing(d,a){return exercises(d).filter(b=>b.required&&!validResponse(b,a.responses[b.id])).map(b=>b.id)}
export function saveResponse(a,d,blockId,value,expected,now=Date.now()){
 if(!canWrite(a,now)||a.revision!==expected)throw Error('write-conflict');
 const b=exercises(d).find(x=>x.id===blockId);
 if(!b||!validResponse(b,value,true))throw Error('invalid-response');
 if(value===null||value===undefined)delete a.responses[blockId];else a.responses[blockId]=clone(value);
 a.status='IN_PROGRESS';a.revision++;return a;
}
export function submit(a,d,{expected,opId,lang='it',now=Date.now()}){
 const prior=a.submissions.find(s=>s.opId===opId);
 if(prior){if(prior.cycle!==a.cycle||prior.expected!==expected||prior.lang!==lang)throw Error('replay-conflict');return prior}
 if(!id(opId)||!['it','en'].includes(lang)||!canWrite(a,now)||expected!==a.revision||missing(d,a).length)throw Error('cannot-submit');
 if(Object.keys(a.responses).some(k=>!exercises(d).some(b=>b.id===k&&validResponse(b,a.responses[k],true))))throw Error('invalid-response');
 const s={id:uid(),opId,expected,cycle:a.cycle,versionId:a.versionId,submittedAt:now,late:a.dueAt!==null&&now>a.dueAt,responses:clone(a.responses),lang};
 a.submissions.push(s);a.status='SUBMITTED';a.revision++;return s;
}
export function prepareReview(a,d){
 if(!['SUBMITTED','IN_REVIEW'].includes(a.status))throw Error('not-submitted');
 const s=a.submissions.at(-1);
 if(a.review?.submissionId===s.id)return a.review;
 const items=exercises(d).map(b=>{
  const v=s.responses[b.id],answered=validResponse(b,v);
  const max=d.scored?b.points:0;
  let points=null;
  if(!answered)points=0;
  else if(b.type!=='open')points=grade(b,v,s.lang).credit*max;
  return {id:b.id,max,points,feedback:'',overrideReason:'',manual:b.type==='open',answered};
 });
 a.review={id:uid(),submissionId:s.id,items,feedback:'',released:false};a.status='IN_REVIEW';a.revision++;return a.review;
}
export function setGrade(a,itemId,points,feedback,reason=''){
 const r=a.review,i=r?.items.find(x=>x.id===itemId);
 if(a.status!=='IN_REVIEW'||!i||r.released||!Number.isFinite(points)||points<0||points>i.max||typeof feedback!=='string'||feedback.length>12000||(!i.manual&&points!==i.points&&!str(reason,1000)))throw Error('invalid-grade');
 i.points=points;i.feedback=feedback;i.overrideReason=reason;a.revision++;
}
export function releaseReview(a,now=Date.now()){
 if(a.status!=='IN_REVIEW'||!a.review||a.review.items.some(i=>i.points===null))throw Error('incomplete-review');
 a.review.released=true;a.review.releasedAt=now;a.status='GRADED';a.revision++;
}
export function returnForRevision(a,{reason,dueAt},now=Date.now()){
 if(!['SUBMITTED','IN_REVIEW','GRADED'].includes(a.status)||!str(reason)||!Number.isFinite(dueAt)||dueAt<now)throw Error('invalid-return');
 a.history??=[];a.history.push({submissionId:a.submissions.at(-1).id,review:clone(a.review),reason,at:now});
 a.cycle++;a.availableAt=now;a.dueAt=dueAt;a.lateUntil=null;a.allowLate=false;a.status='RETURNED_FOR_REVISION';a.review=null;a.revision++;
}
export const reviewTotal=r=>r?.released?{points:r.items.reduce((s,i)=>s+i.points,0),max:r.items.reduce((s,i)=>s+i.max,0)}:null;
export function parseDocument(text,courseId){
 if(typeof text!=='string'||text.length>500000)throw Error('invalid-size');
 const d=parseDraft(text,courseId);if(diagnose(d,courseId).length)throw Error('invalid-content');return d;
}

export function parseDraft(text,courseId){
 if(typeof text!=='string'||text.length>500000)throw Error('invalid-size');
 const d=JSON.parse(text),isText=(x,n=12000)=>typeof x==='string'&&x.length<=n;
 const bad=()=>{throw Error('invalid-draft-shape')};
 if(!d||d.schema!==1||!id(d.id)||d.courseId!==courseId||!isText(d.title,200)||!isText(d.instructions)||!Number.isInteger(d.minutes)||d.minutes<0||d.minutes>600||typeof d.scored!=='boolean'||!Array.isArray(d.modules)||d.modules.length>100||!d.modules.every(id)||!Array.isArray(d.steps)||d.steps.length>50)bad();
 const ids=new Set(),checkId=x=>{if(!id(x)||ids.has(x))bad();ids.add(x)};
 return {schema:1,id:d.id,courseId:d.courseId,title:d.title,instructions:d.instructions,modules:[...new Set(d.modules)],minutes:d.minutes,scored:d.scored,steps:d.steps.map(s=>{
  if(!s||!isText(s.title,200)||!Array.isArray(s.blocks)||s.blocks.length>100)bad();checkId(s.id);
  return {id:s.id,title:s.title,blocks:s.blocks.map(b=>{
   if(!b||!types.includes(b.type)||!isText(b.prompt)||typeof b.required!=='boolean'||!Number.isInteger(b.points)||b.points<0||b.points>100)bad();checkId(b.id);
   const out={id:b.id,type:b.type,prompt:b.prompt,required:b.required,points:b.points};
   if(['single','multiple','boolean','matching','ordering'].includes(b.type)){
    if(!Array.isArray(b.options)||b.options.length>30||!Array.isArray(b.correct)||b.correct.length>30||!b.correct.every(id))bad();
    out.options=b.options.map(o=>{if(!o||!isText(o.text,1000))bad();checkId(o.id);return {id:o.id,text:o.text}});out.correct=[...b.correct];
   }
   if(b.type==='matching'){if(!Array.isArray(b.pairs)||b.pairs.length>30)bad();out.pairs=b.pairs.map(p=>{if(!p||!isText(p.prompt,1000)||!(p.answer===''||id(p.answer)))bad();checkId(p.id);return {id:p.id,prompt:p.prompt,answer:p.answer}})}
   if(b.type==='completion'){if(!b.accepted||!['it','en'].every(l=>Array.isArray(b.accepted[l])&&b.accepted[l].length<=30&&b.accepted[l].every(x=>isText(x,500))))bad();out.accepted={it:[...b.accepted.it],en:[...b.accepted.en]}}
   if(b.type==='open'){if(!isText(b.rubric))bad();out.rubric=b.rubric}
   return out;
  })};
 })};
}

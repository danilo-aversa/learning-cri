// Local synthetic Homework storage. No authorization or cross-device transaction guarantee.
import {parseDraft,parseDocument,exercises,validResponse,missing} from './homework-core.js?v=homework-dev3';
export const MAX_ARCHIVE=3500000;
export const emptyArchive=()=>({schema:1,drafts:[],versions:[],assignments:[]});
const invalid=()=>{throw Error('invalid-archive')};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const unique=x=>new Set(x).size===x.length;
const integer=(x,min,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const timestamp=x=>Number.isSafeInteger(x)&&x>=0&&x<=8640000000000000;
const string=(x,max)=>typeof x==='string'&&x.length<=max;
const states=['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION','SUBMITTED','IN_REVIEW','GRADED'];
const waiting=['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION'];
function responsesOk(value,d,final=false){
 if(!object(value))return false;
 const items=exercises(d);
 return Object.entries(value).every(([k,v])=>items.some(b=>b.id===k&&validResponse(b,v,true)))&&(!final||missing(d,{responses:value}).length===0);
}
function reviewOk(r,sub,d){
 if(!object(r)||!id(r.id)||r.submissionId!==sub.id||typeof r.released!=='boolean'||!string(r.feedback,12000)||!Array.isArray(r.items))return false;
 const items=exercises(d);
 if(r.items.length!==items.length||!unique(r.items.map(i=>i?.id)))return false;
 return items.every(b=>{const i=r.items.find(x=>x?.id===b.id),max=d.scored?b.points:0;return i&&i.max===max&&(i.points===null&&!r.released||typeof i.points==='number'&&Number.isFinite(i.points)&&i.points>=0&&i.points<=max)&&string(i.feedback,12000)&&string(i.overrideReason,1000)&&typeof i.manual==='boolean'&&typeof i.answered==='boolean'})&&(!r.released||timestamp(r.releasedAt));
}
export function decodeArchive(raw,courseId){
 if(raw===null)return emptyArchive();
 if(typeof raw!=='string'||raw.length>MAX_ARCHIVE)invalid();
 const x=JSON.parse(raw);
 if(!object(x)||x.schema!==1||!['drafts','versions','assignments'].every(k=>Array.isArray(x[k])&&x[k].length<=500))invalid();
 const drafts=x.drafts.map(d=>parseDraft(JSON.stringify(d),courseId));
 if(!unique(drafts.map(d=>d.id)))invalid();
 const versions=x.versions.map(v=>{if(!object(v)||!id(v.id)||!integer(v.version,1)||!timestamp(v.publishedAt))invalid();return {id:v.id,version:v.version,publishedAt:v.publishedAt,document:parseDocument(JSON.stringify(v.document),courseId)}});
 if(!unique(versions.map(v=>v.id))||!unique(versions.map(v=>v.document.id+':'+v.version)))invalid();
 const lookup=new Map(versions.map(v=>[v.id,v.document]));
 for(const a of x.assignments){
  const d=lookup.get(a?.versionId);
  if(!object(a)||!id(a.id)||!d||(a.documentId!==undefined&&a.documentId!==d.id)||!string(a.label,200)||!a.label.trim()||!timestamp(a.availableAt)||!(a.dueAt===null||timestamp(a.dueAt)&&a.dueAt>=a.availableAt)||typeof a.allowLate!=='boolean'||!(a.lateUntil===null||a.allowLate&&a.dueAt!==null&&timestamp(a.lateUntil)&&a.lateUntil>=a.dueAt)||!timestamp(a.createdAt)||typeof a.cancelled!=='boolean'||!states.includes(a.status)||!integer(a.cycle,1,1000)||!integer(a.step,0,d.steps.length)||!integer(a.revision,0)||!responsesOk(a.responses,d)||!Array.isArray(a.submissions)||a.submissions.length>1000)invalid();
  if(a.submissions.length!==a.cycle-(waiting.includes(a.status)?1:0))invalid();
  if(!unique(a.submissions.map(s=>s?.id))||!unique(a.submissions.map(s=>s?.opId)))invalid();
  for(let i=0;i<a.submissions.length;i++){const s=a.submissions[i];if(!object(s)||!id(s.id)||!id(s.opId)||s.cycle!==i+1||s.versionId!==a.versionId||!integer(s.expected,0)||!timestamp(s.submittedAt)||typeof s.late!=='boolean'||!['it','en'].includes(s.lang)||!responsesOk(s.responses,d,true))invalid()}
  if(a.status==='IN_REVIEW'||a.status==='GRADED'){if(!reviewOk(a.review,a.submissions.at(-1),d)||a.review.released!==(a.status==='GRADED'))invalid()}else if(a.review!==null)invalid();
  if(a.history!==undefined){if(!Array.isArray(a.history)||a.history.length!==a.cycle-1)invalid();for(let i=0;i<a.history.length;i++){const h=a.history[i],s=a.submissions[i];if(!object(h)||h.submissionId!==s?.id||!string(h.reason,12000)||!h.reason.trim()||!timestamp(h.at)||!(h.review===null||reviewOk(h.review,s,d)))invalid()}}else if(a.cycle>1)invalid();
 }
 if(!unique(x.assignments.map(a=>a.id)))invalid();
 return {schema:1,drafts,versions,assignments:x.assignments};
}
export function readArchive(storage,key,courseId){
 let raw=null;
 try{raw=storage.getItem(key);return {raw,db:decodeArchive(raw,courseId),error:null}}
 catch(e){return {raw,db:emptyArchive(),error:e?.message||'storage-read-failed'}}
}
export function encodeArchive(db,courseId){
 const raw=JSON.stringify(db);if(raw.length>MAX_ARCHIVE)throw Error('storage-limit');
 decodeArchive(raw,courseId);return raw;
}
export function writeArchive(storage,key,expected,raw,courseId){
 // Validation and compare-and-swap before the only mutation. localStorage is not transactional across tabs.
 decodeArchive(raw,courseId);
 if(storage.getItem(key)!==expected)throw Error('concurrent-storage-change');
 storage.setItem(key,raw);return raw;
}
export function backupArchive(raw,courseId,courseVersion){
 return JSON.stringify({kind:'learning-cri-homework-backup',schema:1,courseId,courseVersion,raw});
}
export function parseBackup(text,courseId,courseVersion){
 if(typeof text!=='string'||text.length>MAX_ARCHIVE*2+1024)invalid();
 const b=JSON.parse(text);if(!object(b)||b.kind!=='learning-cri-homework-backup'||b.schema!==1||b.courseId!==courseId||b.courseVersion!==courseVersion||typeof b.raw!=='string')invalid();
 return {raw:b.raw,db:decodeArchive(b.raw,courseId)};
}

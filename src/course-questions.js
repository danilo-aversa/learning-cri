// The canonical course owns question content; the database bank is a derived index.
// Pure helpers also cover editable imports and legacy pinned-copy migration.
import {courseLanguages,courseTextValid} from './course-info.js?v=2';
const clone=x=>JSON.parse(JSON.stringify(x));
const bi=()=>({it:'',en:''});
const normalized=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[‘’]/g,"'").replace(/[‐‑‒–—]/g,'-').trim().replace(/\s+/g,' ').replace(/[?!.,;:…]+$/,'').replace(/[,;:!?]+(?= )/g,'');
export const normalizeQuestionTag=v=>typeof v==='string'?v.normalize('NFKC').trim().replace(/\s+/gu,' '):'';
export const questionTagKey=v=>normalizeQuestionTag(v).toLowerCase();
export function validQuestionTags(tags){
 return Array.isArray(tags)&&tags.length>=1&&tags.length<=20&&tags.every(t=>typeof t==='string'&&t===normalizeQuestionTag(t)&&t.length>=1&&t.length<=120&&!/[\x00-\x1f\x7f]/u.test(t))&&new Set(tags.map(questionTagKey)).size===tags.length;
}
export function questionTags(course,q,lang='it'){
 if(Array.isArray(q.tags))return [...q.tags];
 const c=course.concepts.find(c=>c.id===q.concept),label=normalizeQuestionTag(c?.title?.[lang]||c?.title?.it||c?.title?.en);
 return label?[normalizeQuestionTag(label.slice(0,120))]:[];
}
const fail=code=>{const e=Error(code);e.code=code;throw e};
export function newCourseQuestion(course,id='question-'+crypto.randomUUID()){
 return {id,prompt:bi(),options:[bi(),bi()],correct:0,explanation:bi(),moduleId:course.modules.length===1?course.modules[0].id:'',tags:[]};
}
export function questionProblem(course,q){
 const langs=courseLanguages(course);
 if(!q||typeof q.id!=='string'||!q.id.match(/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/))return 'invalid-question';
 if(!course.modules.some(m=>m.id===q.moduleId))return 'question-mapping';
 const legacy=course.concepts.some(c=>c.id===q.concept&&Object.hasOwn(course.sources,c.source));
 if(q.concept!==undefined&&!legacy)return 'question-mapping';
 if(q.tags!==undefined&&!validQuestionTags(q.tags)||!legacy&&q.tags===undefined)return 'question-tags';
 if(!courseTextValid(q.prompt,langs,12000)||!courseTextValid(q.explanation,langs,12000))return 'question-text';
 if(!Array.isArray(q.options)||q.options.length<2||q.options.length>8||!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length||q.options.some(o=>!courseTextValid(o,langs,12000)))return 'question-options';
 for(const lang of langs)if(new Set(q.options.map(o=>normalized(o[lang]))).size!==q.options.length)return 'question-duplicate-options';
 return null;
}
// References have a fixed shape in Reader, legacy lessons and pending Studio documents.
// Never replace arbitrary text or concept IDs when converting a historic adoption.
function mapQuestionReferences(node,from,to){
 if(!node||typeof node!=='object')return 0;
 let count=0;
 if(Array.isArray(node)){for(const child of node)count+=mapQuestionReferences(child,from,to);return count}
 if(node.question===from){count++;if(to)node.question=to}
 if(node.type==='question'&&node.ref===from){count++;if(to)node.ref=to}
 for(const key of ['questions','classroomHiddenQuestions'])if(Array.isArray(node[key])){
  node[key]=node[key].map(v=>{if(v===from){count++;return to||v}return v});
 }
 for(const v of Object.values(node))if(v&&typeof v==='object')count+=mapQuestionReferences(v,from,to);
 return count;
}
export function questionReferenceCount(course,id){return mapQuestionReferences(clone(course),id,null)}
export function saveCourseQuestion(course,q,originalId=null,makeId=()=> 'question-'+crypto.randomUUID()){
 const problem=questionProblem(course,q);if(problem)fail(problem);
 const next=clone(course),copy=clone(q),index=originalId===null?-1:next.questions.findIndex(x=>x.id===originalId);
 if(originalId!==null&&index<0)fail('question-unavailable');
 if(originalId!==null&&originalId.startsWith('qb-adopt-')){
  // Historic aliases are pinned to source revisions. Make an independent local
  // question and retarget only the references in this working course.
  copy.id=makeId();mapQuestionReferences(next,originalId,copy.id);
 }else if(originalId!==null)copy.id=originalId;
 if(next.questions.some((x,i)=>i!==index&&x.id===copy.id))fail('question-id-conflict');
 if(index>=0)next.questions[index]=copy;
 else{if(next.questions.length>=2000)fail('question-capacity');next.questions.push(copy)}
 return next;
}
export function removeCourseQuestion(course,id){
 if(!course.questions.some(q=>q.id===id))fail('question-unavailable');
 if(questionReferenceCount(course,id))fail('question-in-use');
 const next=clone(course);next.questions=next.questions.filter(q=>q.id!==id);return next;
}
export function importCourseQuestion(course,payload){
 return {...newCourseQuestion(course,payload.id),prompt:clone(payload.prompt),options:clone(payload.options),correct:payload.correct,explanation:clone(payload.explanation),tags:validQuestionTags(payload.tags)?clone(payload.tags):[]};
}

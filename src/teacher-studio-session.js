import {createDraft,parseDraft,compileDraft,compilePreview,clone,safeId} from './studio-core.js?v=wiki-intro1';
const fail=code=>{const e=Error(code);e.code=code;throw e};
const canonical=v=>v===null||typeof v!=='object'?v:Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
const encode=v=>JSON.stringify(canonical(v));
const equal=(a,b)=>encode(a)===encode(b);
const size=value=>new TextEncoder().encode(JSON.stringify(value)).length;
const checkSize=value=>{if(size(value)>2000000)fail('draft-capacity');return value};
// One unfinished Studio document per course. Never mix this private authoring
// state into the canonical learner package. prepareCourseRelease rejects it.
export function splitStudioPayload(payload){
 if(!payload||payload.schemaVersion!==1||!safeId(payload.id)||!Number.isSafeInteger(payload.version)||payload.version<1||!Array.isArray(payload.modules)||!Array.isArray(payload.lessons)||!Array.isArray(payload.questions)||!Array.isArray(payload.concepts)||!payload.sources||typeof payload.sources!=='object'||Array.isArray(payload.sources))fail('invalid-course');
 const {studioWork,...course}=clone(payload);
 if(studioWork!==undefined&&(!studioWork||studioWork.schemaVersion!==1||!studioWork.document))fail('invalid-studio-work');
 const document=studioWork?parseDraft(JSON.stringify(studioWork.document),course):null;
 if(document)document.updatedAt=Number.isFinite(studioWork.document.updatedAt)?studioWork.document.updatedAt:0;
 return {course,document};
}
export function discardStudioDocument(payload,expectedId){
 if(!safeId(expectedId)||payload?.studioWork?.document?.id!==expectedId)fail('unfinished-lesson');
 const {course}=splitStudioPayload(payload);
 return course;
}
export function beginStudioDocument(payload,{lessonId=null,moduleId=null,mode='guided'}={}){
 const {course,document}=splitStudioPayload(payload);
 if(document){
  if(lessonId!==document.id||moduleId&&moduleId!==document.moduleId)fail('unfinished-lesson');
  return {course,document};
 }
 if(!['guided','blank','preset'].includes(mode))fail('invalid-mode');
 const lesson=lessonId===null?null:course.lessons.find(l=>l.id===lessonId);
 if(lessonId!==null&&!lesson)fail('lesson-unavailable');
 const selected=lesson?.moduleId||moduleId||course.modules[0]?.id;
 if(!course.modules.some(m=>m.id===selected))fail('module-unavailable');
 const next=createDraft(course,lesson,mode);
 next.moduleId=selected;
 return {course,document:next};
}
export function stageStudioDocument(course,document){
 // parseDraft allows incomplete authoring fields, but rejects unsafe or
 // incompatible identities and collisions. Retain the actual updatedAt value.
 const parsed=parseDraft(JSON.stringify(document),course);
 if(!course.modules.some(m=>m.id===parsed.moduleId))fail('module-unavailable');
 parsed.updatedAt=Number.isFinite(document.updatedAt)?document.updatedAt:0;
 return checkSize({...clone(course),studioWork:{schemaVersion:1,document:parsed}});
}
// The canonical course parser requires every module to have a lesson. During
// authoring, allow empty modules to remain in the working course, but validate
// all populated modules and all resources with the existing Studio compiler.
function compilationCourse(course,document){
 const used=new Set([...course.lessons.filter(l=>l.id!==document.id).map(l=>l.moduleId),document.moduleId,...course.questions.map(q=>q.moduleId),...document.questions.map(q=>q.moduleId).filter(Boolean)]);
 const modules=course.modules.filter(m=>used.has(m.id));
 // Existing question references can belong to a module currently being emptied.
 // Do not discard those questions to make validation pass.
 if([...used].some(id=>!modules.some(m=>m.id===id)))fail('module-unavailable');
 const lesson=course.lessons.find(l=>l.id===document.id);
 // diagnose checks original module only for membership, not for identity.
 if(lesson&&!modules.some(m=>m.id===lesson.moduleId))modules.push(course.modules.find(m=>m.id===lesson.moduleId));
 return {...course,modules};
}
export function applyStudioDocument(course,document){
 const staged=stageStudioDocument(course,document),d=staged.studioWork.document;
 const scoped=compilationCourse(course,d);
 // For a lesson moved out of its last populated module, compileDraft still
 // validates the source module. Refuse rather than dropping existing resources.
 const compiled=compileDraft(scoped,d);
 // The DB working revision is the concurrency token. Course version allocation
 // is reserved for publication; only the edited lesson version advances here.
 return checkSize({...compiled,version:course.version,modules:clone(course.modules)});
}
export function previewStudioDocument(course,document){
 const staged=stageStudioDocument(course,document);
 return compilePreview(compilationCourse(course,staged.studioWork.document),staged.studioWork.document);
}
export function createStudioDraftSession({service,organization,row,document,course}){
 if(!service||!row||row.course_id!==course.id||!Number.isSafeInteger(row.revision))fail('invalid-session');
 let live=true,busy=false,revision=row.revision,baseline=encode(row.payload),error=null,work=clone(document),applied=false,changed=!row.payload.studioWork;
 if(!changed){try{changed=encode(stageStudioDocument(course,work))!==baseline}catch{changed=true}}
 const read=()=>work;
 const snapshot=()=>stageStudioDocument(course,work);
 function change(next){if(!live||applied||busy)return false;work=next;changed=true;return true}
 function dirty(){return live&&!applied&&changed}
 async function commit({apply=false}={}){
  if(!live||busy||applied)fail('studio-busy');
  const current=work;
  const payload=apply?applyStudioDocument(course,current):snapshot();
  busy=true;error=null;
  try{
   const saved=await service.saveDraft(organization,row.id,course.id,revision,payload);
   if(!live)fail('stale-request');
   if(!saved||saved.id!==row.id||saved.organization_id!==organization||saved.course_id!==course.id||saved.revision!==revision+1||!equal(saved.payload,payload))fail('save-unconfirmed');
   revision=saved.revision;baseline=encode(payload);applied=apply;changed=false;
   if(!apply){try{changed=encode(snapshot())!==baseline}catch{changed=true}}
   return saved;
  }catch(e){if(live)error=e.code||'save-failed';throw e}
  finally{busy=false}
 }
 function invalidate(){live=false;work=null;baseline='';changed=false;service.invalidate?.()}
 return {read,change,dirty,commit,invalidate,status:()=>({live,busy,error,revision,applied})};
}

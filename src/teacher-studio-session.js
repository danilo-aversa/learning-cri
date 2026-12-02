import {createDraft,parseDraft,compileDraft,compilePreview,clone,safeId} from './studio-core.js?v=0.7.14';
const fail=code=>{const e=Error(code);e.code=code;throw e};
const canonical=v=>v===null||typeof v!=='object'?v:Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
const encode=v=>JSON.stringify(canonical(v));
const equal=(a,b)=>encode(a)===encode(b);
const size=value=>new TextEncoder().encode(JSON.stringify(value)).length;
const checkSize=value=>{if(size(value)>2000000)fail('draft-capacity');return value};
// Pending lessons are private working material, never part of a published release.
// Keep compatibility with existing single-document drafts.
export function studioDocuments(payload){
 const work=payload?.studioWork;
 if(work===undefined)return [];
 if(!work||typeof work!=='object')fail('invalid-studio-work');
 const docs=work.schemaVersion===1&&work.document?[work.document]:work.schemaVersion===2&&Array.isArray(work.documents)?work.documents:null;
 if(!docs||!docs.length||docs.length>500||docs.some(d=>!safeId(d?.id))||new Set(docs.map(d=>d.id)).size!==docs.length)fail('invalid-studio-work');
 return docs;
}
function withDocuments(course,docs){
 const {studioWork,...base}=clone(course);
 return checkSize(docs.length?{...base,studioWork:docs.length===1?{schemaVersion:1,document:docs[0]}:{schemaVersion:2,documents:docs}}:base);
}
function parseDocument(course,document){
 const parsed=parseDraft(JSON.stringify(document),course);
 if(!course.modules.some(m=>m.id===parsed.moduleId))fail('module-unavailable');
 parsed.updatedAt=Number.isFinite(document.updatedAt)?document.updatedAt:0;
 return parsed;
}
export function splitStudioPayload(payload){
 if(!payload||payload.schemaVersion!==1||!safeId(payload.id)||!Number.isSafeInteger(payload.version)||payload.version<1||!Array.isArray(payload.modules)||!Array.isArray(payload.lessons)||!Array.isArray(payload.questions)||!Array.isArray(payload.concepts)||!payload.sources||typeof payload.sources!=='object'||Array.isArray(payload.sources))fail('invalid-course');
 const {studioWork,...course}=clone(payload);
 const documents=studioDocuments(payload).map(document=>parseDocument(course,document));
 return {course,documents,document:documents[0]||null};
}
export function discardStudioDocument(payload,expectedId){
 const {course,documents}=splitStudioPayload(payload);
 if(!safeId(expectedId)||!documents.some(d=>d.id===expectedId))fail('unfinished-lesson');
 return withDocuments(course,documents.filter(d=>d.id!==expectedId));
}
export function beginStudioDocument(payload,{lessonId=null,moduleId=null,mode='guided'}={}){
 const {course,documents}=splitStudioPayload(payload);
 const document=documents.find(d=>d.id===lessonId);
 if(document){if(moduleId&&moduleId!==document.moduleId)fail('module-unavailable');return {course,document,documents}}
 if(!['guided','blank','preset'].includes(mode))fail('invalid-mode');
 const lesson=lessonId===null?null:course.lessons.find(l=>l.id===lessonId);
 if(lessonId!==null&&!lesson)fail('lesson-unavailable');
 const selected=lesson?.moduleId||moduleId||course.modules[0]?.id;
 if(!course.modules.some(m=>m.id===selected))fail('module-unavailable');
 const next=createDraft(course,lesson,mode);
 next.moduleId=selected;
 return {course,document:next,documents};
}
export function stageStudioDocument(course,document,documents=studioDocuments(course)){
 const {studioWork,...base}=course;
 const parsed=parseDocument(base,document);
 const others=documents.filter(d=>d.id!==parsed.id);
 const next=documents.some(d=>d.id===parsed.id)?documents.map(d=>d.id===parsed.id?parsed:d):[...others,parsed];
 return withDocuments(base,next);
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
export function applyStudioDocument(course,document,documents=studioDocuments(course)){
 const {studioWork,...base}=course;const d=parseDocument(base,document);course=base;
 const scoped=compilationCourse(course,d);
 // For a lesson moved out of its last populated module, compileDraft still
 // validates the source module. Refuse rather than dropping existing resources.
 const compiled=compileDraft(scoped,d);
 // The DB working revision is the concurrency token. Course version allocation
 // is reserved for publication; only the edited lesson version advances here.
 const next={...compiled,version:course.version,modules:clone(course.modules)};const remaining=documents.filter(x=>x.id!==d.id);for(const other of remaining)parseDocument(next,other);return withDocuments(next,remaining);
}
export function previewStudioDocument(course,document){
 const {studioWork,...base}=course;const parsed=parseDocument(base,document);
 return compilePreview(compilationCourse(base,parsed),parsed);
}
export function createStudioDraftSession({service,organization,row,document,course}){
 if(!service||!row||row.course_id!==course.id||!Number.isSafeInteger(row.revision))fail('invalid-session');
 const documents=studioDocuments(row.payload);
 let live=true,busy=false,revision=row.revision,baseline=encode(row.payload),error=null,work=clone(document),applied=false,flight=null,changed=!documents.some(d=>d.id===document.id);
 if(!changed){try{changed=encode(stageStudioDocument(course,work,documents))!==baseline}catch{changed=true}}
 const read=()=>work;
 const snapshot=()=>stageStudioDocument(course,work,documents);
 function change(next){if(!live||applied||busy)return false;work=next;changed=true;return true}
 function dirty(){return live&&!applied&&changed}
 const identity=saved=>saved&&saved.id===row.id&&saved.organization_id===organization&&saved.course_id===course.id;
 const matches=(saved,pending)=>identity(saved)&&saved.revision===pending.revision+1&&equal(saved.payload,pending.payload);
 async function readBack(pending){
  if(typeof service.loadDraft!=='function')return {kind:'unknown'};
  let remote;try{remote=await service.loadDraft(organization,row.id)}catch{return {kind:'unknown'}}
  if(!live)fail('stale-request');
  if(matches(remote,pending))return {kind:'saved',row:remote};
  if(identity(remote)&&remote.revision===pending.revision&&encode(remote.payload)===baseline)return {kind:'unchanged'};
  return {kind:'conflict'};
 }
 function accept(saved,pending){
  revision=saved.revision;baseline=encode(pending.payload);applied=pending.apply;flight=null;changed=false;
  if(!applied){try{changed=encode(snapshot())!==baseline}catch{changed=true}}
  return saved;
 }
 async function commit({apply=false}={}){
  if(!live||busy||applied)fail('studio-busy');
  const current=work;
  busy=true;error=null;
  try{
   const payload=apply?applyStudioDocument(course,current,documents):snapshot();
   if(flight&&typeof service.loadDraft==='function'){
    const prior=flight,observed=await readBack(prior);
    if(!live)fail('stale-request');
    if(observed.kind==='saved'){
     if(prior.apply&&(!apply||!equal(payload,prior.payload)))fail('revision-conflict');
     if(prior.apply===apply&&equal(payload,prior.payload))return accept(observed.row,prior);
     accept(observed.row,prior);changed=true;
    }else if(observed.kind==='unchanged')flight=null;
    else fail(observed.kind==='conflict'?'revision-conflict':'save-unconfirmed');
   }
   const pending={revision,payload,apply};flight=pending;
   let saved;
   try{
    saved=await service.saveDraft(organization,row.id,course.id,revision,payload);
    if(!live)fail('stale-request');
    if(!matches(saved,pending))fail('save-unconfirmed');
   }catch(e){
    if(!live)fail('stale-request');
    if(e.code&&!['request-failed','save-failed','save-unconfirmed'].includes(e.code)){flight=null;throw e}
    const observed=await readBack(pending);
    if(!live)fail('stale-request');
    if(observed.kind==='saved')return accept(observed.row,pending);
    if(observed.kind==='unchanged')flight=null;
    if(observed.kind==='conflict')fail('revision-conflict');
    throw e;
   }
   return accept(saved,pending);
  }catch(e){if(live)error=e.code||'save-failed';throw e}
  finally{busy=false}
 }
 function invalidate(){live=false;work=null;baseline='';flight=null;changed=false;service.invalidate?.()}
 return {read,change,dirty,commit,invalidate,status:()=>({live,busy,error,revision,applied})};
}

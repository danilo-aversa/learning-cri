import {courseLanguages,courseTextValid} from './course-info.js?v=1';
// Course Builder operates only on editable drafts. It does not publish or mutate a release.
const key=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/.test(x)&&x!=='prototype'&&!Object.hasOwn(Object.prototype,x);
const fail=code=>{const e=Error(code);e.code=code;throw e};
function rows(d){
  if(!d||!Array.isArray(d.modules)||d.modules.length>100)fail('invalid-modules');
  const ids=new Set();
  for(const m of d.modules){
    if(!key(m?.id)||ids.has(m.id)||!m.title||typeof m.title.it!=='string'||typeof m.title.en!=='string')fail('invalid-modules');
    ids.add(m.id);
  }
  return d.modules;
}
function index(d,id){
  const found=rows(d).findIndex(m=>m.id===id);
  if(found<0)fail('module-unavailable');
  return found;
}
export function blankCourseDraft(id){
  if(!key(id))fail('invalid-course');
  return {schemaVersion:1,id,version:1,title:{it:'',en:''},description:{it:'',en:''},modules:[],sources:{},concepts:[],questions:[],lessons:[]};
}
export function appendCourseModule(d,id){
  const modules=rows(d);
  if(!key(id)||modules.some(m=>m.id===id))fail('duplicate-module');
  if(modules.length>=100)fail('module-capacity');
  return {...d,modules:[...modules,{id,title:{it:'',en:''}}]};
}
export function renameCourseModule(d,id,locale,value){
  const i=index(d,id);
  if(!['it','en'].includes(locale)||typeof value!=='string'||value.length>12000)fail('invalid-module-title');
  return {...d,modules:d.modules.map((m,j)=>j===i?{...m,title:{...m.title,[locale]:value}}:m)};
}
export function moveCourseModule(d,id,delta){
  const i=index(d,id);
  if(![-1,1].includes(delta))fail('invalid-move');
  const j=i+delta;
  if(j<0||j>=d.modules.length)return d;
  const modules=[...d.modules];[modules[i],modules[j]]=[modules[j],modules[i]];
  return {...d,modules};
}
export function moduleReferenced(d,id){
  if(!Array.isArray(d.lessons)||!Array.isArray(d.questions))fail('invalid-draft');
  return d.lessons.some(l=>l.moduleId===id)||d.questions.some(q=>q.moduleId===id)||(d.studioWork?.documents||[d.studioWork?.document]).some(doc=>doc&&(doc.moduleId===id||doc.questions?.some(q=>q.moduleId===id)));
}
export function removeCourseModule(d,id){
  const i=index(d,id);
  if(moduleReferenced(d,id))fail('module-referenced');
  return {...d,modules:d.modules.filter((_,j)=>j!==i)};
}
export function validateCourseDraftMetadata(d){
  if(!key(d?.id)||d.schemaVersion!==1)fail('invalid-course');
  const bilingual=x=>courseTextValid(x,courseLanguages(d));
  if(!bilingual(d.title)||!bilingual(d.description)||rows(d).some(m=>!bilingual(m.title)))fail('invalid-draft');
  return d;
}

// Lesson order is local to the module. Never change lesson IDs, versions, Reader
// overlays, or referenced question IDs while moving a lesson.
export function moveCourseLesson(d,id,delta){
 if(![-1,1].includes(delta)||!Array.isArray(d?.lessons)||d.lessons.length>500)fail('invalid-move');
 const ids=new Set(),moduleIds=new Set(rows(d).map(m=>m.id));
 for(const l of d.lessons){
  if(!key(l?.id)||ids.has(l.id)||!moduleIds.has(l.moduleId))fail('invalid-lessons');
  ids.add(l.id);
 }
 const i=d.lessons.findIndex(l=>l.id===id);
 if(i<0)fail('lesson-unavailable');
 const indices=d.lessons.map((l,j)=>l.moduleId===d.lessons[i].moduleId?j:-1).filter(j=>j>=0);
 const next=indices[indices.indexOf(i)+delta];
 if(next===undefined)return d;
 const lessons=[...d.lessons];[lessons[i],lessons[next]]=[lessons[next],lessons[i]];
 return {...d,lessons};
}
export function renameCourseLesson(d,id,locale,value){
 if(!Array.isArray(d?.lessons)||!['it','en'].includes(locale)||typeof value!=='string'||value.length>12000)fail('invalid-lesson-title');
 const match=d.lessons.filter(l=>l.id===id);
 if(match.length!==1)fail('lesson-unavailable');
 return {...d,lessons:d.lessons.map(l=>l.id===id?{...l,title:{...l.title,[locale]:value}}:l)};
}

/* Insert at a target edge, preserving identifiers and all other module slots. */
function insertAtEdge(items,id,target,after){
 const from=items.findIndex(x=>x.id===id),to=items.findIndex(x=>x.id===target);
 if(from<0||to<0)fail('invalid-move');
 if(from===to)return items;
 const result=items.slice(),[item]=result.splice(from,1);
 const edge=result.findIndex(x=>x.id===target)+(after?1:0);
 result.splice(edge,0,item);
 return result.every((x,i)=>x===items[i])?items:result;
}
export function reorderCourseItem(d,kind,id,target,after=false){
 if(typeof after!=='boolean')fail('invalid-move');
 if(kind==='module'){
  const modules=rows(d),next=insertAtEdge(modules,id,target,after);
  return next===modules?d:{...d,modules:next};
 }
 if(kind!=='lesson'||!Array.isArray(d?.lessons)||d.lessons.length>500)fail('invalid-move');
 const source=d.lessons.find(l=>l.id===id),destination=d.lessons.find(l=>l.id===target);
 if(!source||!destination||source.moduleId!==destination.moduleId)fail('invalid-move');
 const moduleIds=new Set(rows(d).map(m=>m.id)),ids=new Set();
 for(const l of d.lessons){if(!key(l?.id)||ids.has(l.id)||!moduleIds.has(l.moduleId))fail('invalid-lessons');ids.add(l.id)}
 const group=d.lessons.filter(l=>l.moduleId===source.moduleId),next=insertAtEdge(group,id,target,after);
 if(next===group)return d;
 let i=0;return {...d,lessons:d.lessons.map(l=>l.moduleId===source.moduleId?next[i++]:l)};
}
// Count stored learning content once, in the chosen locale; never count IDs, URLs or base64.
export function courseModuleRecap(d,moduleId,locale){
 const result={lessons:0,steps:0,words:0,diagrams:0,images:0,tables:0,other:0,legacy:0};
 if(!['it','en'].includes(locale))return result;
 const diagrams=new Set(['diagram','flowchart','hierarchy','timeline','sequence','site-plan']);
 const simple=new Set(['rich','heading','text','list','key-points','recap','concept','question']);
 const count=s=>typeof s==='string'?(s.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)||[]).length:0;
 const words=v=>{
  if(!v||typeof v!=='object')return 0;
  if(Object.hasOwn(v,'it')&&Object.hasOwn(v,'en')){
   const local=v[locale];
   if(typeof local==='string')return count(local);
   if(Array.isArray(local))return count(local.map(x=>typeof x==='string'?x:x?.text??x?.label??'').join(' '));
   return 0;
  }
  if(Array.isArray(v))return v.reduce((n,x)=>n+words(x),0);
  return Object.values(v).reduce((n,x)=>n+words(x),0);
 };
 const questions=new Map((d.questions||[]).map(q=>[q.id,q]));
 const concepts=new Map((d.concepts||[]).map(c=>[c.id,c]));
 const qWords=id=>words(questions.get(id));
 const overlays=new Map((d.readerPilots||[]).map(x=>[x.lessonId,x]));
 if(d.readerPilot)overlays.set(d.readerPilot.lessonId,d.readerPilot);
 for(const [id,overlay] of Object.entries(d.readerLessons||{}))overlays.set(id,overlay);
 const block=b=>{
  result.words+=words(b);
  if(diagrams.has(b.type))result.diagrams++;
  else if(b.type==='image')result.images++;
  else if(b.type==='gallery')result.images+=(b.items||[]).length;
  else if(b.type==='table')result.tables++;
  else if(!simple.has(b.type))result.other++;
 };
 for(const l of d.lessons||[]){
  if(l.moduleId!==moduleId)continue;
  result.lessons++;result.words+=words(l.title);
  const overlay=overlays.get(l.id);
  if(Array.isArray(overlay?.steps)){
   result.steps+=overlay.steps.length;
   for(const step of overlay.steps){
    result.words+=words(step.title);
    for(const b of step.blocks||[])block(b);
    if(step.type==='checkpoint'){result.words+=qWords(step.question)+words(step.recovery?.text)+qWords(step.recovery?.question)}
    if(step.type==='final')for(const q of step.questions||[])result.words+=qWords(q);
   }
  }else{
   result.legacy++;
   for(const b of l.blocks||[]){
    block(b);
    if(b.type==='concept')result.words+=words(concepts.get(b.ref));
    if(b.type==='question')result.words+=qWords(b.ref);
    if(b.type==='sequence')for(const id of b.refs||[])result.words+=words(concepts.get(id));
   }
  }
 }
 return result;
}

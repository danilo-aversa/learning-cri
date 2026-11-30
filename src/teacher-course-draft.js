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
  return d.lessons.some(l=>l.moduleId===id)||d.questions.some(q=>q.moduleId===id)||d.studioWork?.document?.moduleId===id||d.studioWork?.document?.questions?.some(q=>q.moduleId===id)===true;
}
export function removeCourseModule(d,id){
  const i=index(d,id);
  if(moduleReferenced(d,id))fail('module-referenced');
  return {...d,modules:d.modules.filter((_,j)=>j!==i)};
}
export function validateCourseDraftMetadata(d){
  if(!key(d?.id)||d.schemaVersion!==1)fail('invalid-course');
  const bilingual=x=>x&&['it','en'].every(k=>typeof x[k]==='string'&&x[k].trim().length>0&&x[k].length<=12000);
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

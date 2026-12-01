
import {createCategoryStepper} from './category-stepper.js?v=1';
export const teacherSections=[
 ['courses','Corsi','Courses','book-open'],
 ['homework','Compiti','Homework','clipboard-check'],
 ['calendar','Calendario','Calendar','calendar-days'],
 ['wiki','Enciclopedia','Encyclopaedia','library']
];
export function teacherSummary(snapshot,metrics,now=Date.now()){
 const courses=snapshot.courses.filter(c=>c.staff&&!c.archived);
 const editions=new Set(courses.flatMap(c=>c.editions.map(e=>e.id)));
 const rows=Array.isArray(metrics)?metrics.filter(m=>editions.has(m.edition_id)):null;
 const pending=snapshot.invitations.filter(i=>i.status==='pending'&&Date.parse(i.expires_at)>now&&i.invited_by===snapshot.user&&courses.some(c=>c.id===i.course_uid));
 const incoming=snapshot.invitations.filter(i=>i.kind==='collaborator'&&i.status==='pending'&&Date.parse(i.expires_at)>now&&i.invited_by!==snapshot.user);
 return {courses,editions,active:courses.filter(c=>c.versions.some(v=>v.status==='published')).length,drafts:courses.filter(c=>c.draft).length,
  enrolled:rows?rows.reduce((n,r)=>n+Number(r.enrolled||0),0):null,waiting:rows?rows.reduce((n,r)=>n+Number(r.waiting||0),0):null,pending:pending.length,incoming:incoming.length};
}
export function createTeacherNavigation({h,icon,language,selected,onNavigate,reviewerOnly=false,homeworkEnabled=true}){
 const en=language()==='en';
 return createCategoryStepper({h,icon,label:en?'Teacher workspace sections':'Sezioni dell’Area docente',className:'teacher-area-stepper',dataAttribute:'data-teacher-section',items:teacherSections.filter(s=>!reviewerOnly||s[0]==='wiki').filter(s=>homeworkEnabled||s[0]!=='homework').map(([id,it,eng,glyph])=>({id,label:en?eng:it,icon:glyph})),selected,onSelect:key=>{if(key!==selected)onNavigate(key)}});
}

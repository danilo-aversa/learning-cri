import {createPortalClient} from './supabase-auth-client.js';
import {loadLiveSdk} from './live-cloud-api.js?v=0.5.74';
import {romeClock} from './calendar-core.js?v=homework-dev6';
import {validateEvent} from './calendar-core.js?v=2';
const result=r=>{if(r.error)throw Error(r.error.code||'calendar-cloud');return r.data};
export function createCalendarCloud({clientFactory=async()=>createPortalClient(await loadLiveSdk()),homeworkEnabled=false}={}){
 async function use(fn){const c=await clientFactory();try{const r=await c.auth.getUser();if(r.error?.name==='AuthSessionMissingError'||(!r.error&&!r.data?.user))return {signedOut:true};if(r.error||!r.data?.user||r.data.user.is_anonymous||!r.data.user.email_confirmed_at)throw Error('login');return await fn(c,r.data.user.id)}finally{await c.auth.stopAutoRefresh?.()}}
 async function read(course){return use(async(c,id)=>{
  const members=result(await c.from('cri_memberships').select('organization_id,role').eq('user_id',id).eq('active',true))||[];
  const orgs=result(await c.from('cri_organizations').select('id,name'))||[];
  const staff=orgs.filter(o=>members.some(m=>m.organization_id===o.id&&['admin','teacher'].includes(m.role))).map(o=>({...o,admin:members.some(m=>m.organization_id===o.id&&m.role==='admin')}));
  const editions=(result(await c.from('cri_course_editions').select('id,organization_id,course_id,course_version,title').eq('course_id',course.id).eq('course_version',course.version).order('title'))||[]).map(e=>({...e,staff:staff.some(o=>o.id===e.organization_id),admin:staff.some(o=>o.id===e.organization_id&&o.admin),organization:orgs.find(o=>o.id===e.organization_id)?.name||''}));
  let events=[];
  if(editions.length){
    const rows=result(await c.from('cri_calendar_events').select('id,edition_id,type,title,event_date,start_time,end_time,place,notes,lesson_ids,repeat_count,revision').in('edition_id',editions.map(e=>e.id)).order('event_date').limit(1000))||[];
    events=rows.map(r=>({...validateEvent({id:r.id,type:r.type,title:r.title,date:r.event_date,start:r.start_time.slice(0,5),end:r.end_time.slice(0,5),place:r.place,notes:r.notes,courseId:course.id,lessons:r.lesson_ids,repeat:r.repeat_count}),source:'official',editionId:r.edition_id,editionTitle:editions.find(e=>e.id===r.edition_id)?.title||'',revision:r.revision}));
  }
  let homeworkError=false;
  if(homeworkEnabled){
   try{
    const rows=result(await c.rpc('cri_homework_learner_list',{p_course:course.id,p_course_version:course.version}))||[];
    if(!Array.isArray(rows))throw Error('invalid-homework-list');
    for(const a of rows){
     if(!a.dueAt||['CANCELLED','WITHDRAWN','REVOKED'].includes(a.state))continue;
     const dueAt=Date.parse(a.dueAt);
     if(!Number.isFinite(dueAt)||!editions.some(e=>e.id===a.editionId)||typeof a.id!=='string'||!/^[A-Za-z0-9_-]+$/.test(a.id)||typeof a.title!=='string'||!a.title.trim()||a.title.length>200)throw Error('invalid-homework-deadline');
     const d=romeClock(new Date(dueAt));
     events.push({id:'homework-'+a.id,source:'homework',cloud:true,assignmentId:a.id,editionId:a.editionId,editionTitle:a.editionTitle,type:'deadline',title:a.title,date:d.date,start:d.time,end:d.time,dueAt,repeat:1,courseId:course.id,lessons:[]});
    }
   }catch{events=events.filter(e=>e.source!=='homework');homeworkError=true}
  }
  return {signedOut:false,staff,editions,events,homeworkError};
 })}
 async function mutate(fn){const r=await use(fn);if(r?.signedOut)throw Error('login');return r}
 const createEdition=(course,organization,title)=>mutate(async c=>{result(await c.from('cri_course_editions').insert({organization_id:organization,course_id:course.id,course_version:course.version,title:title.trim()}));return true});
 const renameEdition=(id,title)=>mutate(async c=>{const rows=result(await c.from('cri_course_editions').update({title:title.trim()}).eq('id',id).select('id'));if(rows?.length!==1)throw Error('conflict');return true});
 const saveEvent=(event,edition,revision=null)=>mutate(async c=>{const e=validateEvent(event);if(e.type==='personal')throw Error('type');const row={type:e.type,title:e.title,event_date:e.date,start_time:e.start,end_time:e.end,place:e.place,notes:e.notes,lesson_ids:e.lessons,repeat_count:e.repeat};if(revision===null){result(await c.from('cri_calendar_events').insert({...row,edition_id:edition}));return true}const rows=result(await c.from('cri_calendar_events').update(row).eq('id',e.id).eq('edition_id',edition).eq('revision',revision).select('id'));if(rows?.length!==1)throw Error('conflict');return true});
 const deleteEvent=(id,edition,revision)=>mutate(async c=>{const rows=result(await c.from('cri_calendar_events').delete().eq('id',id).eq('edition_id',edition).eq('revision',revision).select('id'));if(rows?.length!==1)throw Error('conflict');return true});
 const roster=edition=>mutate(async c=>result(await c.rpc('cri_calendar_roster',{p_edition:edition}))||[]);
 const enroll=(edition,user,active)=>mutate(async c=>{if(active)result(await c.from('cri_course_enrollments').insert({edition_id:edition,user_id:user}));else{const rows=result(await c.from('cri_course_enrollments').delete().eq('edition_id',edition).eq('user_id',user).select('user_id'));if(rows?.length!==1)throw Error('conflict')}return true});
 return {read,createEdition,renameEdition,saveEvent,deleteEvent,roster,enroll};
}

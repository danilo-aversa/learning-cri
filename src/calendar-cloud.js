import {createPortalClient} from './supabase-auth-client.js';
import {loadLiveSdk} from './live-cloud-api.js?v=0.5.74';
import {romeClock,validateCourseEvent} from './calendar-core.js?v=homework-dev8';
const result=r=>{if(r.error)throw Error(r.error.code||'calendar-cloud');return r.data};
// Page through API rows instead of silently omitting schedules at the PostgREST cap.
async function paged(query){const out=[];for(let start=0;start<10000;start+=200){const q=query();const rows=result(await (typeof q.range==='function'?q.range(start,start+199):q))||[];out.push(...rows);if(rows.length<200||typeof q.range!=='function')return out}throw Error('calendar-capacity')}

export function createCalendarCloud({clientFactory=async()=>createPortalClient(await loadLiveSdk()),homeworkEnabled=false}={}){
 let account=null,readGeneration=0;function invalidate(){account=null;readGeneration++}
 async function use(fn){const c=await clientFactory();try{const r=await c.auth.getUser();if(r.error?.name==='AuthSessionMissingError'||(!r.error&&!r.data?.user))return {signedOut:true};if(r.error||!r.data?.user||r.data.user.is_anonymous||!r.data.user.email_confirmed_at)throw Error('login');return await fn(c,r.data.user.id)}finally{await c.auth.stopAutoRefresh?.()}}
 async function read(course){const generation=++readGeneration;account=null;const snapshot=await use(async(c,id)=>{
  const members=await paged(()=>c.from('cri_memberships').select('organization_id,role').eq('user_id',id).eq('active',true).order('organization_id').order('role'));
  const orgs=await paged(()=>c.from('cri_organizations').select('id,name').order('id'));
  const staff=orgs.filter(o=>members.some(m=>m.organization_id===o.id&&['admin','teacher'].includes(m.role))).map(o=>({...o,admin:members.some(m=>m.organization_id===o.id&&m.role==='admin')}));
  const editions=(await paged(()=>c.from('cri_course_editions').select('id,organization_id,course_id,course_version,title').eq('course_id',course.id).eq('course_version',course.version).order('id'))).map(e=>({...e,staff:staff.some(o=>o.id===e.organization_id),admin:staff.some(o=>o.id===e.organization_id&&o.admin),organization:orgs.find(o=>o.id===e.organization_id)?.name||''}));
  let events=[];
  if(editions.length){
    const rows=[];for(let i=0;i<editions.length;i+=40){const ids=editions.slice(i,i+40).map(e=>e.id);rows.push(...await paged(()=>c.from('cri_calendar_events').select('id,edition_id,type,title,event_date,start_time,end_time,place,notes,lesson_ids,repeat_count,revision,delivery_mode,meeting_url,equipment').in('edition_id',ids).order('id')));if(rows.length>10000)throw Error('calendar-capacity')}
    events=rows.map(r=>({...validateCourseEvent({id:r.id,type:r.type,title:r.title,date:r.event_date,start:r.start_time.slice(0,5),end:r.end_time.slice(0,5),place:r.place,notes:r.notes,courseId:course.id,lessons:r.lesson_ids,repeat:r.repeat_count,mode:r.delivery_mode,meetingUrl:r.meeting_url,equipment:r.equipment},{legacy:true}),source:'official',editionId:r.edition_id,editionTitle:editions.find(e=>e.id===r.edition_id)?.title||'',revision:r.revision}));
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
  return {signedOut:false,staff,editions,events,homeworkError,userId:id};
 });if(generation!==readGeneration)throw Error('stale-read');account=snapshot.signedOut?null:snapshot.userId;return snapshot}
 async function mutate(fn){const expected=account,generation=readGeneration;if(!expected)throw Error('login');const r=await use((c,id)=>{if(id!==expected||generation!==readGeneration||account!==expected)throw Error('account-changed');return fn(c,id)});if(r?.signedOut)throw Error('login');return r}
 const createEdition=(course,organization,title)=>mutate(async c=>{result(await c.from('cri_course_editions').insert({organization_id:organization,course_id:course.id,course_version:course.version,title:title.trim()}));return true});
 const renameEdition=(id,title)=>mutate(async c=>{const rows=result(await c.from('cri_course_editions').update({title:title.trim()}).eq('id',id).select('id'));if(rows?.length!==1)throw Error('conflict');return true});
 const saveEvent=(event,edition,revision=null)=>mutate(async c=>{const e=validateCourseEvent(event,{legacy:revision!==null&&event.type==='deadline'});if(e.mode==='unspecified')throw Error('invalid-delivery');const row={type:e.type,title:e.title,event_date:e.date,start_time:e.start,end_time:e.end,place:e.place,notes:e.notes,lesson_ids:e.lessons,repeat_count:e.repeat,delivery_mode:e.mode,meeting_url:e.meetingUrl,equipment:e.equipment};if(revision===null){result(await c.from('cri_calendar_events').insert({...row,edition_id:edition}));return true}const rows=result(await c.from('cri_calendar_events').update(row).eq('id',e.id).eq('edition_id',edition).eq('revision',revision).select('id'));if(rows?.length!==1)throw Error('conflict');return true});
 const deleteEvent=(id,edition,revision)=>mutate(async c=>{const rows=result(await c.from('cri_calendar_events').delete().eq('id',id).eq('edition_id',edition).eq('revision',revision).select('id'));if(rows?.length!==1)throw Error('conflict');return true});
 const roster=edition=>mutate(async c=>result(await c.rpc('cri_calendar_roster',{p_edition:edition}))||[]);
 const enroll=(edition,user,active)=>mutate(async c=>{if(active)result(await c.from('cri_course_enrollments').insert({edition_id:edition,user_id:user}));else{const rows=result(await c.from('cri_course_enrollments').delete().eq('edition_id',edition).eq('user_id',user).select('user_id'));if(rows?.length!==1)throw Error('conflict')}return true});
 return {read,createEdition,renameEdition,saveEvent,deleteEvent,roster,enroll,invalidate};
}

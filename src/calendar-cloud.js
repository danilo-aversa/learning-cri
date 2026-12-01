import {createPortalClient} from './supabase-auth-client.js';
import {loadLiveSdk} from './live-cloud-api.js?v=0.5.74';
import {romeClock,validateCourseEvent} from './calendar-core.js?v=homework2';
const result=r=>{if(r.error)throw Error(r.error.code||'calendar-cloud');return r.data};
// Page through API rows instead of silently omitting schedules at the PostgREST cap.
async function paged(query){const out=[];for(let start=0;start<10000;start+=200){const q=query();const rows=result(await (typeof q.range==='function'?q.range(start,start+199):q))||[];out.push(...rows);if(rows.length<200||typeof q.range!=='function')return out}throw Error('calendar-capacity')}

export function createCalendarCloud({clientFactory=async()=>createPortalClient(await loadLiveSdk()),homeworkEnabled=false}={}){
 let account=null,readGeneration=0;function invalidate(){account=null;readGeneration++}
 async function identity(c){const r=await c.auth.getUser();if(r.error?.name==='AuthSessionMissingError'||(!r.error&&!r.data?.user))return null;if(r.error||!r.data?.user||r.data.user.is_anonymous||!r.data.user.email_confirmed_at)throw Error('login');return r.data.user.id}
 async function use(fn){const c=await clientFactory();try{const id=await identity(c);if(!id)return {signedOut:true};const value=await fn(c,id);if(await identity(c)!==id)throw Error('account-changed');return value}finally{await c.auth.stopAutoRefresh?.()}}
 async function read(course){const generation=++readGeneration;account=null;const snapshot=await use(async(c,id)=>{
  const catalog=result(await c.rpc('cri_course_personal_catalog'));if(!Array.isArray(catalog))throw Error('catalog');
  const matching=entry=>entry.course_id===course.id&&(!course.cloudOrganization||entry.organization_id===course.cloudOrganization);
  const scope=course.cloudAll?(course.cloudStaffOnly?catalog.filter(c=>c.staff&&!c.archived):catalog):catalog.filter(matching);
  const staff=course.cloudAll?[]:scope.filter(c=>c.staff&&!c.archived).map(c=>({id:c.organization_id,name:c.organization_name,admin:c.owner}));
  const query=()=>{let q=c.from('cri_course_editions').select('id,organization_id,course_id,course_version,title');if(!course.cloudAll){q=q.eq('course_id',course.id).eq('course_version',course.version);if(course.cloudOrganization)q=q.eq('organization_id',course.cloudOrganization);if(course.cloudEdition)q=q.eq('id',course.cloudEdition)}return q.order('id')};
  const editions=(await paged(query)).filter(e=>scope.some(c=>c.organization_id===e.organization_id&&c.course_id===e.course_id)).map(e=>{const c=scope.find(c=>c.organization_id===e.organization_id&&c.course_id===e.course_id);return {...e,staff:!course.cloudAll&&c.staff&&!c.archived,admin:!course.cloudAll&&c.owner,organization:c.organization_name}});
  let events=[];
  if(editions.length){
    const rows=[];for(let i=0;i<editions.length;i+=40){const ids=editions.slice(i,i+40).map(e=>e.id);rows.push(...await paged(()=>c.from('cri_calendar_events').select('id,edition_id,type,title,event_date,start_time,end_time,place,notes,lesson_ids,repeat_count,revision,delivery_mode,meeting_url,equipment').in('edition_id',ids).order('id')));if(rows.length>10000)throw Error('calendar-capacity')}
    events=rows.map(r=>({...validateCourseEvent({id:r.id,type:r.type,title:r.title,date:r.event_date,start:r.start_time.slice(0,5),end:r.end_time.slice(0,5),place:r.place,notes:r.notes,courseId:editions.find(e=>e.id===r.edition_id)?.course_id||course.id,lessons:r.lesson_ids,repeat:r.repeat_count,mode:r.delivery_mode,meetingUrl:r.meeting_url,equipment:r.equipment},{legacy:true}),source:'official',editionId:r.edition_id,editionTitle:editions.find(e=>e.id===r.edition_id)?.title||'',revision:r.revision}));
  }
  let homeworkError=false;
  if(homeworkEnabled&&!course.cloudStaffOnly){
   try{
    const rows=result(await c.rpc('cri_homework_learner_list',{p_course:course.cloudAll?null:course.id,p_course_version:course.cloudAll?null:course.version,p_organization:course.cloudOrganization||null,p_edition:course.cloudEdition||null}))||[];
    if(!Array.isArray(rows))throw Error('invalid-homework-list');
    for(const a of rows){
     if(!a.dueAt||!['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION'].includes(a.state))continue;
     const dueAt=Date.parse(a.dueAt),edition=editions.find(e=>e.id===a.editionId);
     if(!edition||!Number.isFinite(dueAt)||typeof a.id!=='string'||!/^[A-Za-z0-9_-]+$/.test(a.id)||typeof a.title!=='string'||!a.title.trim()||a.title.length>200)throw Error('invalid-homework-deadline');
     const d=romeClock(new Date(dueAt));events.push({id:'homework-'+a.id,source:'homework',cloud:true,assignmentId:a.id,editionId:a.editionId,editionTitle:a.editionTitle,type:'deadline',title:a.title,date:d.date,start:d.time,end:d.time,dueAt,repeat:1,courseId:edition.course_id,lessons:[]});
    }
   }catch{events=events.filter(e=>e.source!=='homework');homeworkError=true}
  }
  return {signedOut:false,staff,editions,events,homeworkError,userId:id};
 });if(generation!==readGeneration)throw Error('stale-read');account=snapshot.signedOut?null:snapshot.userId;return snapshot}
 async function mutate(fn){const expected=account,generation=readGeneration;if(!expected)throw Error('login');const r=await use((c,id)=>{if(id!==expected||generation!==readGeneration||account!==expected)throw Error('account-changed');return fn(c,id)});if(r?.signedOut)throw Error('login');if(generation!==readGeneration||account!==expected)throw Error('stale-operation');return r}
 const createEdition=(course,organization,title)=>mutate(async c=>{result(await c.from('cri_course_editions').insert({organization_id:organization,course_id:course.id,course_version:course.version,title:title.trim()}));return true});
 const renameEdition=(id,title)=>mutate(async c=>{const rows=result(await c.from('cri_course_editions').update({title:title.trim()}).eq('id',id).select('id'));if(rows?.length!==1)throw Error('conflict');return true});
 const saveEvent=(event,edition,revision=null)=>mutate(async c=>{const e=validateCourseEvent(event,{legacy:revision!==null&&event.type==='deadline'});if(e.mode==='unspecified')throw Error('invalid-delivery');const row={type:e.type,title:e.title,event_date:e.date,start_time:e.start,end_time:e.end,place:e.place,notes:e.notes,lesson_ids:e.lessons,repeat_count:e.repeat,delivery_mode:e.mode,meeting_url:e.meetingUrl,equipment:e.equipment};if(revision===null){result(await c.from('cri_calendar_events').insert({...row,edition_id:edition}));return true}const rows=result(await c.from('cri_calendar_events').update(row).eq('id',e.id).eq('edition_id',edition).eq('revision',revision).select('id'));if(rows?.length!==1)throw Error('conflict');return true});
 const deleteEvent=(id,edition,revision)=>mutate(async c=>{const rows=result(await c.from('cri_calendar_events').delete().eq('id',id).eq('edition_id',edition).eq('revision',revision).select('id'));if(rows?.length!==1)throw Error('conflict');return true});
 const roster=edition=>mutate(async c=>result(await c.rpc('cri_calendar_roster',{p_edition:edition}))||[]);
 const enroll=(edition,user,active)=>mutate(async c=>{if(active)throw Error('invitation-required');else{const rows=result(await c.from('cri_course_enrollments').delete().eq('edition_id',edition).eq('user_id',user).select('user_id'));if(rows?.length!==1)throw Error('conflict')}return true});
 return {read,createEdition,renameEdition,saveEvent,deleteEvent,roster,enroll,invalidate};
}

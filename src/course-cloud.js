import {initialCourseInfo} from './course-info.js?v=1';
import {parseCoursePackage} from './course-package.js?v=teacherflow3';
import {createPortalClient} from './supabase-auth-client.js';
import {loadLiveSdk} from './live-cloud-api.js?v=0.5.74';
const transportFailure=e=>!!e&&(e.name==='AuthRetryableFetchError'||e.status===0||Number(e.status)>=500||/failed to fetch|network error|network request failed|load failed/i.test(String(e.message||'')));
const result=r=>{if(r.error)throw Error(transportFailure(r.error)?'network-unavailable':r.error.code||'course-cloud');return r.data};
const columns='id,organization_id,course_id,course_version,title,description,modules,unit_count,status,course_info';
const id=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export function assembleCourse(v,units){
 if(!id(v?.id)||!Number.isInteger(v.unit_count)||v.unit_count<1||v.unit_count>500||!Array.isArray(units)||units.length!==v.unit_count)throw Error('incomplete-course');
 const sources=Object.create(null),concepts=[],questions=[],lessons=[],readerPilots=[];
 for(const [i,u] of units.entries()){
  if(u.version_id!==v.id||u.position!==i+1||u.lesson_id!==u.lesson?.id||u.lesson_id!==u.reader?.lessonId||!Array.isArray(u.concepts)||!Array.isArray(u.questions)||!u.sources||typeof u.sources!=='object'||Array.isArray(u.sources))throw Error('invalid-unit');
  for(const [k,s] of Object.entries(u.sources)){if(Object.hasOwn(sources,k))throw Error('duplicate-source');sources[k]=s}
  concepts.push(...u.concepts);questions.push(...u.questions);lessons.push(u.lesson);readerPilots.push(u.reader);
 }
 return parseCoursePackage(JSON.stringify({schemaVersion:1,id:v.course_id,version:v.course_version,...(v.course_info?{courseInfo:v.course_info}:{}),title:v.title,description:v.description,modules:v.modules,sources,concepts,questions,lessons,readerPilots}));
}

const keyOf=x=>x.organization_id+'/'+x.course_id;
async function paged(make){const rows=[];for(let start=0;start<10000;start+=100){const part=result(await make().range(start,start+99));if(!Array.isArray(part))throw Error('catalog-invalid');rows.push(...part);if(part.length<100)return rows}throw Error('catalog-capacity')}
export function personalRows(catalog,versions,editions,drafts=[]){
 const byKey=new Map(catalog.map(c=>[keyOf(c),{...c,versions:[],editions:[],draft:null}]));
 for(const v of versions){const c=byKey.get(keyOf(v));if(c)c.versions.push(v)}
 for(const e of editions){const c=byKey.get(keyOf(e));if(c&&c.versions.some(v=>v.course_version===e.course_version&&v.status==='published'))c.editions.push(e)}
 for(const d of drafts){const c=byKey.get(keyOf(d));if(c?.staff)c.draft=d}
 return [...byKey.values()].filter(c=>c.staff||c.editions.length>0).map(c=>({...c,versions:c.versions.sort((a,b)=>b.course_version-a.course_version),editions:c.editions.sort((a,b)=>a.title.localeCompare(b.title))}));
}
// Staff visibility is not an enrollment. Match the exact edition and version.
export function studyCatalogue(courses,enrollments,progress,user){
 const enrolled=new Set(enrollments.filter(r=>r.user_id===user).map(r=>r.edition_id));
 const saved=new Map((progress||[]).filter(r=>r.edition_id&&r.user_id===user).map(r=>[r.edition_id+'/'+r.version_id,r.completed]));
 return courses.flatMap(course=>course.editions.filter(e=>enrolled.has(e.id)).flatMap(edition=>{
  const version=course.versions.find(v=>v.course_version===edition.course_version&&v.status==='published');
  if(!version)return [];
  const completed=saved.get(edition.id+'/'+version.id);
  const total=version.unit_count;
  const count=progress===null||!Number.isInteger(total)||total<1?null:Math.min(total,new Set(Array.isArray(completed)?completed.filter(x=>typeof x==='string'&&x):[]).size);
  return [{course,edition,version,completed:count}];
 }));
}
export function pendingReceived(rows,user,email,now=Date.now()){const recipient=String(email||'').trim().toLowerCase();return recipient?rows.filter(i=>i.recipient_email===recipient&&i.invited_by!==user&&i.status==='pending'&&Date.parse(i.expires_at)>now):[]}
export function createCourseCloud({clientFactory=async()=>createPortalClient(await loadLiveSdk())}={}){
 async function verified(c){const r=await c.auth.getUser();if(r.error&&transportFailure(r.error))throw Error('network-unavailable');if(r.error||!r.data?.user||r.data.user.is_anonymous||!r.data.user.email_confirmed_at)throw Error('login-required');return r.data.user.id}
 async function use(fn){const c=await clientFactory();try{const user=await verified(c),value=await fn(c,user);if(await verified(c)!==user)throw Error('account-changed');return value}finally{await c.auth.stopAutoRefresh?.()}}
 const find=async(c,version)=>{if(!id(version))throw Error('invalid-version');const row=result(await c.from('cri_course_versions').select(columns).eq('id',version).maybeSingle());if(!row)throw Error('course-unavailable');return row};
 async function scope(c,version,edition=null){if(!id(version)||edition!==null&&!id(edition))throw Error('invalid-scope');const s=result(await c.rpc('cri_course_access_scope',{p_version:version,p_edition:edition}));if(!s||s.edition!==edition||!id(s.course_uid)||typeof s.staff!=='boolean'||typeof s.owner!=='boolean')throw Error('course-unavailable');return s}
 const progressQuery=(query,edition)=>edition===null?query.is('edition_id',null):query.eq('edition_id',edition);
 async function list(){return use(async(c,user)=>{
   const [catalog,versions,editions,drafts,invitations,collaborators,types,members,orgs,enrollments]=await Promise.all([
    c.rpc('cri_course_personal_catalog').then(result),paged(()=>c.from('cri_course_versions').select(columns).order('id')),
    paged(()=>c.from('cri_course_editions').select('id,organization_id,course_id,course_version,title').order('id')),
    paged(()=>c.from('cri_course_drafts').select('id,organization_id,course_id,title:payload->title').order('id')),
    paged(()=>c.from('cri_course_invitations').select('*').order('created_at',{ascending:false}).order('id')),
    paged(()=>c.from('cri_course_collaborators').select('course_uid,user_id').order('course_uid').order('user_id')),
    paged(()=>c.from('cri_course_types').select('code,label').order('code')),
    paged(()=>c.from('cri_memberships').select('organization_id,role').eq('user_id',user).eq('active',true).order('organization_id').order('role')),
    paged(()=>c.from('cri_organizations').select('id,name').order('id')),
    paged(()=>c.from('cri_course_enrollments').select('edition_id,user_id').eq('user_id',user).order('edition_id'))
   ]);
   if(!Array.isArray(catalog)||catalog.length>10000)throw Error('catalog-capacity');
   const staffOrgs=orgs.filter(o=>members.some(m=>m.organization_id===o.id&&['teacher','admin'].includes(m.role)));
   const courses=personalRows(catalog,versions,editions,drafts);
   let progress=[];
   if(enrollments.length)try{progress=await paged(()=>c.from('cri_course_progress').select('edition_id,version_id,user_id,completed:payload->completed').eq('user_id',user).eq('kind','reader').order('version_id').order('edition_id'))}catch{progress=null}
   return {user,courses,study:studyCatalogue(courses,enrollments,progress,user),invitations,collaborators,types,staffOrgs};
 })}
 async function unitsFor(c,v){const units=[];if(!Number.isInteger(v.unit_count)||v.unit_count<1||v.unit_count>500)throw Error('invalid-count');for(let start=0;start<v.unit_count;start+=50){const rows=result(await c.from('cri_course_units').select('version_id,position,lesson_id,lesson,reader,concepts,questions,sources').eq('version_id',v.id).order('position').range(start,Math.min(start+49,v.unit_count-1)));if(!Array.isArray(rows))throw Error('invalid-units');units.push(...rows)}return units}
 async function load(version,edition=null){return use(async(c,user)=>{const s=await scope(c,version,edition),v=await find(c,version),units=await unitsFor(c,v),checked=await find(c,version),after=await scope(c,version,edition);if(checked.status!==v.status||checked.unit_count!==v.unit_count||checked.organization_id!==v.organization_id||checked.course_id!==v.course_id||checked.course_version!==v.course_version||['status','staff','owner','archived','course_uid','organization','edition'].some(k=>s[k]!==after[k]))throw Error('course-changed');if(edition===null&&!after.staff)throw Error('course-unavailable');
 const previewOnly=after.staff&&edition===null;
 const progress=previewOnly?[]:result(await progressQuery(c.from('cri_course_progress').select('kind,revision,payload').eq('version_id',version).eq('user_id',user),edition));
 if(!Array.isArray(progress)||progress.length>2||new Set(progress.map(r=>r?.kind)).size!==progress.length||progress.some(r=>!r||!['reader','assessment'].includes(r.kind)||!Number.isInteger(r.revision)||r.revision<1||!r.payload||typeof r.payload!=='object'||Array.isArray(r.payload)))throw Error('invalid-progress');
 return {...after,user,version,course:assembleCourse(v,units),progress,previewOnly}})}
 async function verify(version,user,edition=null){return use(async(c,current)=>{if(current!==user)throw Error('account-changed');return scope(c,version,edition)})}
 async function saveProgress(version,user,kind,revision,payload,edition=null){return use(async(c,current)=>{if(current!==user||!id(version)||!id(edition)||!['reader','assessment'].includes(kind)||!Number.isInteger(revision)||revision<0||!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('invalid-progress');const query=revision===0?c.from('cri_course_progress').insert({version_id:version,edition_id:edition,kind,payload}):progressQuery(c.from('cri_course_progress').update({payload,revision:revision+1}).eq('version_id',version).eq('user_id',user).eq('kind',kind).eq('revision',revision),edition);const row=result(await query.select('revision').maybeSingle());if(row?.revision!==revision+1)throw Error('progress-conflict');return row.revision})}
 async function receivedInvitations(){return use(async(c,user)=>{const auth=await c.auth.getUser(),identity=auth.data?.user,email=String(identity?.email||'').trim().toLowerCase();if(auth.error||identity?.id!==user||!identity.email_confirmed_at||identity.is_anonymous||!email)throw Error('account-changed');const rows=await paged(()=>c.from('cri_course_invitations').select('id,kind,recipient_email,invited_by,course_label,edition_label,organization_label,teacher_label,status,expires_at').eq('recipient_email',email).eq('status','pending').order('created_at',{ascending:false}).order('id'));return {user,invitations:pendingReceived(rows,user,email)}})}
 async function readProgress(version,user,kind,edition=null){return use(async(c,current)=>{if(current!==user||!id(version)||!id(edition)||!['reader','assessment'].includes(kind))throw Error('invalid-progress');const row=result(await progressQuery(c.from('cri_course_progress').select('revision,payload').eq('version_id',version).eq('user_id',user).eq('kind',kind),edition).maybeSingle());if(row===null)return null;if(!Number.isInteger(row?.revision)||row.revision<1||!row.payload||typeof row.payload!=='object'||Array.isArray(row.payload))throw Error('invalid-progress');return row})}
 const asUser=(expected,fn)=>use((c,user)=>{if(user!==expected)throw Error('account-changed');return fn(c,user)});
 const rpc=(expected,name,args)=>asUser(expected,async c=>result(await c.rpc(name,args)));
 const invite=(user,course,edition,email,kind)=>rpc(user,'cri_course_invite',{p_course:course,p_edition:edition,p_email:email.trim(),p_kind:kind});
 const accept=(user,invitation)=>rpc(user,'cri_course_invite_accept',{p_invite:invitation});
 const revoke=(user,invitation)=>rpc(user,'cri_course_invite_revoke',{p_invite:invitation});
 const removeCollaborator=(user,course,target)=>rpc(user,'cri_course_collaborator_remove',{p_course:course,p_user:target});
 const setType=(user,course,type)=>rpc(user,'cri_course_set_type',{p_course:course,p_type:type});
 const archive=(user,course,value)=>rpc(user,'cri_course_archive',{p_course:course,p_archive:value});
 const roster=(user,edition)=>rpc(user,'cri_calendar_roster',{p_edition:edition});
 const editionMetrics=user=>rpc(user,'cri_teacher_edition_metrics',{p_edition:null});
 const editionResults=(user,edition)=>rpc(user,'cri_teacher_edition_results',{p_edition:edition});
 const removeEnrollment=(user,edition,target)=>asUser(user,async c=>{const rows=result(await c.from('cri_course_enrollments').delete().eq('edition_id',edition).eq('user_id',target).select('user_id'));if(rows?.length!==1)throw Error('enrollment-conflict');return true});
 const createEdition=(user,course,version,title)=>asUser(user,async c=>{const rows=result(await c.from('cri_course_editions').insert({organization_id:course.organization_id,course_id:course.course_id,course_version:version.course_version,title:title.trim()}).select('id'));if(rows?.length!==1)throw Error('edition-conflict');return rows[0].id});
 async function createDraft(user,organization,title,type='other',sourceVersion=null,locale='it'){return asUser(user,async(c,current)=>{
   const courseId='course-'+globalThis.crypto.randomUUID();let payload;
   if(sourceVersion){const access=await scope(c,sourceVersion);if(!access.owner||!access.staff||access.organization!==organization)throw Error('course-forbidden');const v=await find(c,sourceVersion);payload={...assembleCourse(v,await unitsFor(c,v)),id:courseId,version:1,title:{it:title,en:title}}}
   else payload={schemaVersion:1,id:courseId,version:1,courseInfo:initialCourseInfo(locale),title:{it:locale==='en'?'':title,en:locale==='en'?title:''},description:{it:'',en:''},modules:[],sources:{},concepts:[],questions:[],lessons:[]};
   const rows=result(await c.rpc('cri_personal_create_classified_draft',{p_expected_user:current,p_org:organization,p_course_id:courseId,p_payload:payload,p_type:type}));
   if(rows?.length!==1)throw Error('draft-conflict');return rows[0];
 })}
 return {list,receivedInvitations,load,verify,saveProgress,readProgress,invite,accept,revoke,removeCollaborator,setType,archive,roster,editionMetrics,editionResults,removeEnrollment,createEdition,createDraft};
}

import {parseCoursePackage} from './course-package.js?v=0.5.105';
import {createPortalClient} from './supabase-auth-client.js';
import {loadLiveSdk} from './live-cloud-api.js?v=0.5.74';
const result=r=>{if(r.error)throw Error(r.error.code||'course-cloud');return r.data};
const columns='id,organization_id,course_id,course_version,title,description,modules,unit_count,status';
const id=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export function assembleCourse(v,units){
 if(!id(v?.id)||!Number.isInteger(v.unit_count)||v.unit_count<1||v.unit_count>500||!Array.isArray(units)||units.length!==v.unit_count)throw Error('incomplete-course');
 const sources=Object.create(null),concepts=[],questions=[],lessons=[],readerPilots=[];
 for(const [i,u] of units.entries()){
  if(u.version_id!==v.id||u.position!==i+1||u.lesson_id!==u.lesson?.id||u.lesson_id!==u.reader?.lessonId||!Array.isArray(u.concepts)||!Array.isArray(u.questions)||!u.sources||typeof u.sources!=='object'||Array.isArray(u.sources))throw Error('invalid-unit');
  for(const [k,s] of Object.entries(u.sources)){if(Object.hasOwn(sources,k))throw Error('duplicate-source');sources[k]=s}
  concepts.push(...u.concepts);questions.push(...u.questions);lessons.push(u.lesson);readerPilots.push(u.reader);
 }
 return parseCoursePackage(JSON.stringify({schemaVersion:1,id:v.course_id,version:v.course_version,title:v.title,description:v.description,modules:v.modules,sources,concepts,questions,lessons,readerPilots}));
}
export function createCourseCloud({clientFactory=async()=>createPortalClient(await loadLiveSdk())}={}){
 async function verified(c){const r=await c.auth.getUser();if(r.error||!r.data?.user||r.data.user.is_anonymous||!r.data.user.email_confirmed_at)throw Error('login-required');return r.data.user.id}
 async function use(fn){const c=await clientFactory();try{const user=await verified(c),value=await fn(c,user);if(await verified(c)!==user)throw Error('account-changed');return value}finally{await c.auth.stopAutoRefresh?.()}}
 const find=async(c,version)=>{if(!id(version))throw Error('invalid-version');const row=result(await c.from('cri_course_versions').select(columns).eq('id',version).maybeSingle());if(!row)throw Error('course-unavailable');return row};
 async function list(){return use(async(c,user)=>{const rows=result(await c.from('cri_course_versions').select(columns).order('created_at',{ascending:false}).order('id').limit(101));if(!Array.isArray(rows)||rows.length>100)throw Error('catalog-capacity');return {user,rows}})}
 async function load(version){return use(async(c,user)=>{const v=await find(c,version),units=[];if(!Number.isInteger(v.unit_count)||v.unit_count<1||v.unit_count>500)throw Error('invalid-count');for(let start=0;start<v.unit_count;start+=50){const rows=result(await c.from('cri_course_units').select('version_id,position,lesson_id,lesson,reader,concepts,questions,sources').eq('version_id',version).order('position').range(start,Math.min(start+49,v.unit_count-1)));if(!Array.isArray(rows))throw Error('invalid-units');units.push(...rows)}const checked=await find(c,version);if(checked.status!==v.status||checked.unit_count!==v.unit_count)throw Error('course-changed');return {user,version,status:v.status,organization:v.organization_id,course:assembleCourse(v,units)}})}
 async function verify(version,user){return use(async(c,current)=>{if(current!==user)throw Error('account-changed');return (await find(c,version)).status})}
 return {list,load,verify};
}

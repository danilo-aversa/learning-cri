import {createPortalClient} from './supabase-auth-client.js';
import {loadLiveSdk} from './live-cloud-api.js?v=0.5.74';
import {parseWikiMeta} from './wiki-core.js?v=wiki3';
const result=r=>{if(r.error)throw Error(r.error.code||'wiki-cloud');return r.data};
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/.test(x)&&!Object.hasOwn(Object.prototype,x)&&x!=='prototype';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const text=x=>typeof x==='string'&&x.trim()&&x.length<=12000;
const bi=x=>{if(!x||!text(x.it)||!text(x.en))throw Error('wiki-bilingual');return{it:x.it,en:x.en}};
const clone=x=>JSON.parse(JSON.stringify(x));
export function cleanSources(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length>1000)throw Error('wiki-sources');
 const out=Object.create(null);for(const [k,s] of Object.entries(raw)){if(!id(k)||!s||!text(s.file)||!text(s.pages))throw Error('wiki-source');out[k]={title:bi(s.title),file:s.file,pages:s.pages}}
 return out;
}
export function normalizeCloudPayload(p,concepts,self,revision){
 if(!p||!id(p.source))throw Error('wiki-payload');
 const sources=cleanSources(p.sources);if(!Object.hasOwn(sources,p.source))throw Error('wiki-source');
 const title=bi(p.title),text=bi(p.text),own=[...concepts.filter(c=>c.id!==self),{id:self,title,text}];
 return {title,text,source:p.source,sources,wiki:parseWikiMeta({...p.wiki,revision},own,sources,self)};
}
export function makeWikiPayload(title,summary,meta,primary,course,self,revision){
 const used=new Set([primary,...meta.citations.map(c=>c.sourceId)]);
 for(const b of meta.blocks){if(['image','reference'].includes(b.type))used.add(b.source);if(b.type==='gallery')for(const x of b.items)used.add(x.source)}
 return normalizeCloudPayload({title,text:summary,source:primary,sources:Object.fromEntries([...used].map(k=>[k,course.sources[k]])),wiki:meta},course.concepts.some(c=>c.id===self)?course.concepts:[...course.concepts,{id:self}],self,revision);
}
// Build a course-shaped Reader input without mutating the local course. Source snapshots
// with equal names but different metadata get distinct, stable entry-specific keys.
export function catalogueFromRows(org,entries,revisions,{publishedOnly=true}={}){
 const byId=new Map(entries.filter(e=>e.organization_id===org&&uuid(e.id)&&id(e.entry_key)).map(e=>[e.id,e]));
 const chosen=new Map();
 for(const r of revisions){if(r.organization_id!==org||!byId.has(r.entry_id)||!Number.isSafeInteger(r.revision)||r.revision<1||(publishedOnly&&r.status!=='published'))continue;const prev=chosen.get(r.entry_id);if(!prev||r.revision>prev.revision)chosen.set(r.entry_id,r)}
 const sources=Object.create(null),concepts=[],bad=[],rows=new Map();
 const refs=[...chosen.keys()].map(k=>({id:byId.get(k).entry_key}));
 for(const [entryId,r] of chosen){const e=byId.get(entryId);try{
  const p=normalizeCloudPayload(r.payload,refs,e.entry_key,r.revision),map=new Map(),reserved=new Set(Object.keys(sources));
  for(const [k,v] of Object.entries(p.sources)){let next=k;if(reserved.has(k)&&(!Object.hasOwn(sources,k)||JSON.stringify(sources[k])!==JSON.stringify(v))){let n=0;do{next='s-'+entryId+'-'+(++n)}while(reserved.has(next)||Object.hasOwn(p.sources,next))}reserved.add(next);map.set(k,next)}
  const remap=k=>map.get(k)||k,meta=clone(p.wiki);
  for(const c of meta.citations)c.sourceId=remap(c.sourceId);
  for(const b of meta.blocks){if(['image','reference'].includes(b.type))b.source=remap(b.source);if(b.type==='gallery')for(const x of b.items)x.source=remap(x.source)}
  for(const [k,v] of Object.entries(p.sources))sources[remap(k)]=v;
  concepts.push({id:e.entry_key,title:p.title,text:p.text,source:remap(p.source),wiki:meta});
  rows.set(e.entry_key,{...r,entry:e});
 }catch{bad.push(e.entry_key)}}
 return {course:{id:'wiki-'+org,version:1,concepts,sources,modules:[],lessons:[],questions:[]},rows,bad};
}
async function paged(make){const out=[];for(let i=0;i<10000;i+=200){const q=make(),rows=result(await q.range(i,i+199))||[];out.push(...rows);if(rows.length<200)return out}throw Error('wiki-capacity')}
export function createWikiCloud({clientFactory=async()=>createPortalClient(await loadLiveSdk())}={}){
 async function use(fn,expected){const c=await clientFactory();try{const r=await c.auth.getUser();if(r.error?.name==='AuthSessionMissingError'||(!r.error&&!r.data?.user))return {signedOut:true};const u=r.data?.user;if(r.error||!u||u.is_anonymous||!u.email_confirmed_at)throw Error('login');if(expected&&expected!==u.id)throw Error('account-changed');const value=await fn(c,u.id);const after=await c.auth.getUser();if(after.error||after.data?.user?.id!==u.id||after.data.user.is_anonymous)throw Error('account-changed');return value}finally{await c.auth.stopAutoRefresh?.()}}
 const organizations=()=>use(async(c,userId)=>{const members=await paged(()=>c.from('cri_memberships').select('organization_id,role').eq('user_id',userId).eq('active',true).order('organization_id'));const orgs=await paged(()=>c.from('cri_organizations').select('id,name').order('id'));return{userId,organizations:orgs.filter(o=>members.some(m=>m.organization_id===o.id)).map(o=>({...o,roles:members.filter(m=>m.organization_id===o.id).map(m=>m.role)}))}});
 async function read(org,course=null){if(!uuid(org))throw Error('wiki-organization');return use(async(c,userId)=>{
  const members=result(await c.from('cri_memberships').select('role').eq('user_id',userId).eq('organization_id',org).eq('active',true))||[];
  if(!members.length)throw Error('wiki-forbidden');
  const roles=members.map(x=>x.role),staff=roles.some(r=>['teacher','admin','reviewer'].includes(r));
  const entries=await paged(()=>c.from('cri_wiki_entries').select('id,organization_id,entry_key').eq('organization_id',org).order('id'));
  const metas=await paged(()=>c.from('cri_wiki_revisions').select('id,entry_id,organization_id,revision,status,updated_at').eq('organization_id',org).order('entry_id').order('revision',{ascending:false}));
  const pub=new Map(),edit=new Map();for(const r of metas){if(!edit.has(r.entry_id))edit.set(r.entry_id,r.id);if(r.status==='published'&&!pub.has(r.entry_id))pub.set(r.entry_id,r.id)}
  const ids=[...new Set([...pub.values(),...(staff?edit.values():[])])],revisions=[];
  for(let i=0;i<ids.length;i+=40){const data=result(await c.from('cri_wiki_revisions').select('id,entry_id,organization_id,revision,status,updated_at,payload').eq('organization_id',org).in('id',ids.slice(i,i+40)))||[];revisions.push(...data)}
  const bookmarks=await paged(()=>c.from('cri_wiki_bookmarks').select('entry_id').eq('user_id',userId).eq('organization_id',org).order('entry_id'));
  const courses=roles.some(r=>['teacher','admin'].includes(r))?await paged(()=>c.from('cri_course_versions').select('course_id,course_version,title,status').eq('organization_id',org).order('course_id').order('course_version')):[];
  const refs=course&&id(course.id)&&Number.isSafeInteger(course.version)?await paged(()=>c.from('cri_wiki_course_refs').select('concept_id,entry_id,pinned_revision_id').eq('organization_id',org).eq('course_id',course.id).eq('course_version',course.version).order('concept_id')):[];
  return{userId,org,roles,published:catalogueFromRows(org,entries,revisions),editorial:staff?catalogueFromRows(org,entries,revisions,{publishedOnly:false}):null,bookmarks:bookmarks.map(b=>b.entry_id),courses,refs};
 })}
 async function mutate(expected,fn){const r=await use(fn,expected);if(r?.signedOut)throw Error('login');return r}
 const createDraft=(snapshot,key,expected,payload)=>mutate(snapshot.userId,async c=>result(await c.rpc('cri_wiki_create_draft',{p_organization:snapshot.org,p_entry_key:key,p_expected_revision:expected,p_payload:payload})));
 const update=(snapshot,row,changes)=>mutate(snapshot.userId,async c=>{const rows=result(await c.from('cri_wiki_revisions').update(changes).eq('id',row.id).eq('organization_id',snapshot.org).eq('status',row.status).eq('updated_at',row.updated_at).select('id'));if(rows?.length!==1)throw Error('wiki-conflict');return true});
 const bookmark=(snapshot,entry,enabled)=>mutate(snapshot.userId,async c=>{if(enabled)result(await c.from('cri_wiki_bookmarks').insert({entry_id:entry.id,organization_id:snapshot.org}));else result(await c.from('cri_wiki_bookmarks').delete().eq('entry_id',entry.id).eq('organization_id',snapshot.org).eq('user_id',snapshot.userId));return true});
 const importCourse=(snapshot,course)=>mutate(snapshot.userId,async c=>result(await c.rpc('cri_wiki_import_course',{p_organization:snapshot.org,p_course:course.course_id,p_version:course.course_version})));
 return{organizations,read,createDraft,update,bookmark,importCourse};
}

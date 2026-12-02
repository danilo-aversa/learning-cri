import {prepareCourseRelease} from './course-release.js?v=0.7.15';
import {assembleCourse} from './course-cloud.js?v=0.7.15';
// Shared teacher access and draft transport. Never trust a cached role for a mutation.
export class TeacherWorkspaceError extends Error {
  constructor(code){super(code);this.code=code;}
}
const fail=code=>{throw new TeacherWorkspaceError(code)};
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const courseKey=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/.test(value)&&value!=='prototype'&&!Object.hasOwn(Object.prototype,value);
const validRev=value=>Number.isSafeInteger(value)&&value>=1&&value<2147483647;
const result=(response, fallback='request-failed')=>{
  if(!response||response.error){
    const code=response?.error?.code;
    fail(code==='23505'||code==='40001'?'revision-conflict':code==='42501'?'forbidden':code==='55000'?'draft-under-review':code==='23514'?'invalid-draft':code==='42P01'||code==='PGRST205'?'schema-unavailable':fallback);
  }
  return response.data;
};
const columns='id,organization_id,course_id,base_version_id,revision,payload,updated_at,created_by';
const reviewColumns='id,draft_id,organization_id,course_id,draft_revision,publication_scope,author_id,submitted_by,submitted_at,status,reviewed_by,reviewed_at,review_note,published_by,published_at,release_id';
const releaseColumns='id,organization_id,course_id,course_version,title,description,status,unit_count,course_info';
function draftPayload(courseId,value){
  if(!courseKey(courseId)||!value||typeof value!=='object'||Array.isArray(value)||value.id!==courseId||value.schemaVersion!==1)fail('invalid-draft');
  let serialized;
  try{serialized=JSON.stringify(value)}catch{fail('invalid-draft')}
  if(typeof serialized!=='string'||new TextEncoder().encode(serialized).length>2000000)fail('invalid-draft');
  const clean=JSON.parse(serialized);
  if(clean.id!==courseId||clean.schemaVersion!==1)fail('invalid-draft');
  return clean;
}
export function createTeacherWorkspace({clientFactory}){
  if(typeof clientFactory!=='function')fail('sdk-unavailable');
  let generation=0, scope=null;
  function invalidate(){generation++;scope=null}
  async function identity(c){
    const r=await c.auth.getUser();
    if(r?.error?.name==='AuthSessionMissingError'||(!r?.error&&!r?.data?.user))fail('signed-out');
    if(r?.error)fail('auth-unavailable');
    const u=r?.data?.user;
    if(!uuid(u?.id)||u.is_anonymous===true||!u.email_confirmed_at||!u.email)fail('account-unverified');
    if(result(await c.rpc('cri_account_access'))!==true)fail('forbidden');
    return u.id;
  }
  async function memberships(c,user){
    const rows=result(await c.from('cri_memberships').select('organization_id,role,active').eq('user_id',user).eq('active',true).order('organization_id').order('role').limit(201));
    if(!Array.isArray(rows)||rows.length>200)fail('membership-capacity');
    const map=new Map();
    for(const m of rows){
      if(m.active!==true||!uuid(m.organization_id)||!['admin','teacher','reviewer'].includes(m.role))continue;
      if(!map.has(m.organization_id)||m.role==='admin'||m.role==='teacher'&&map.get(m.organization_id)==='reviewer')map.set(m.organization_id,m.role);
    }
    return map;
  }
  async function use(fn){
    const c=await clientFactory();
    try{return await fn(c)}finally{await c.auth.stopAutoRefresh?.()}
  }
  function checkGeneration(expected){if(expected!==generation)fail('stale-request')}
  async function access(){
    invalidate();const g=generation;
    return use(async c=>{
      const user=await identity(c), roles=await memberships(c,user);
      if(!roles.size)fail('forbidden');
      const orgs=result(await c.from('cri_organizations').select('id,name').in('id',[...roles.keys()]).order('name').order('id').limit(201));
      if(!Array.isArray(orgs)||orgs.length>200)fail('membership-capacity');
      if(await identity(c)!==user)fail('account-changed');
      const fresh=await memberships(c,user);checkGeneration(g);
      const organizations=orgs.filter(o=>roles.has(o.id)&&fresh.has(o.id)).map(o=>({id:o.id,name:o.name,role:fresh.get(o.id)}));
      if(!organizations.length)fail('forbidden');
      scope={user,organizations:new Map(organizations.map(o=>[o.id,o.role]))};
      return {user,organizations};
    });
  }
  async function scoped(org,fn){
    const g=generation,s=scope;
    if(!uuid(org)||!s?.organizations.has(org))fail('forbidden');
    return use(async c=>{
      const user=await identity(c);
      if(user!==s.user)fail('account-changed');
      const roles=await memberships(c,user), role=roles.get(org);
      if(!role)fail('forbidden');
      checkGeneration(g);
      const data=await fn(c,user,role);
      if(await identity(c)!==user)fail('account-changed');
      if((await memberships(c,user)).get(org)!==role)fail('forbidden');
      checkGeneration(g);return data;
    });
  }
  function pageRows(rows,limit){if(!Array.isArray(rows)||rows.length>limit)fail('page-capacity');return rows}
  function listVersions(org,offset=0,courseId=null){
    if(!Number.isSafeInteger(offset)||offset<0||offset>10000)fail('invalid-page');
    return scoped(org,async c=>{let q=c.from('cri_course_versions').select(releaseColumns).eq('organization_id',org);if(courseId!==null)q=q.eq('course_id',courseId);return pageRows(result(await q.order('course_id').order('course_version',{ascending:false}).range(offset,offset+49)),50)});
  }
  function listDrafts(org,offset=0){
    if(!Number.isSafeInteger(offset)||offset<0||offset>10000)fail('invalid-page');
    return scoped(org,async(c,user,role)=>{if(role==='reviewer')fail('forbidden');return pageRows(result(await c.from('cri_course_drafts').select('id,organization_id,course_id,base_version_id,revision,updated_at,created_by,title:payload->title').eq('organization_id',org).order('course_id').range(offset,offset+49)),50)});
  }
  function loadDraft(org,id){
    if(!uuid(id))fail('invalid-draft');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const row=result(await c.from('cri_course_drafts').select(columns).eq('organization_id',org).eq('id',id).maybeSingle());
      if(!row)fail('draft-unavailable');
      return row;
    });
  }
  function createDraft(org,courseId,payload,baseVersionId=null){
    if(baseVersionId!==null&&!uuid(baseVersionId))fail('invalid-version');
    const clean=draftPayload(courseId,payload);
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const rows=result(await c.rpc('cri_teacher_create_draft',{p_expected_user:user,p_org:org,p_course_id:courseId,p_base_version:baseVersionId,p_payload:clean}));
      const row=Array.isArray(rows)&&rows.length===1?rows[0]:null;
      if(!row)fail('draft-unavailable');
      return row;
    });
  }
  function saveDraft(org,id,courseId,expected,payload){
    if(!uuid(id)||!validRev(expected))fail('invalid-revision');
    const clean=draftPayload(courseId,payload);
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const rows=result(await c.rpc('cri_teacher_save_draft',{p_expected_user:user,p_org:org,p_id:id,p_course_id:courseId,p_expected_revision:expected,p_payload:clean}));
      const row=Array.isArray(rows)&&rows.length===1?rows[0]:null;
      if(!row)fail('revision-conflict');
      return row;
    });
  }
  function listReviews(org,offset=0,courseId=null){
    if(!Number.isSafeInteger(offset)||offset<0||offset>10000)fail('invalid-page');
    return scoped(org,async c=>{let q=c.from('cri_course_reviews').select(reviewColumns+',title:payload->title').eq('organization_id',org);if(courseId!==null)q=q.eq('course_id',courseId);return pageRows(result(await q.order('submitted_at',{ascending:false}).order('id').range(offset,offset+49)),50)});
  }
  function loadReview(org,id){
    if(!uuid(id))fail('invalid-review');
    return scoped(org,async c=>{
      const row=result(await c.from('cri_course_reviews').select(reviewColumns+',payload').eq('organization_id',org).eq('id',id).maybeSingle());
      if(!row)fail('review-unavailable');
      return row;
    });
  }
  function submitReview(org,id,revision,confirmPracticeRights){
    if(!uuid(id)||!validRev(revision)||confirmPracticeRights!==true)fail('invalid-review');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const draft=result(await c.from('cri_course_drafts').select(columns).eq('organization_id',org).eq('id',id).maybeSingle());
      if(!draft||draft.revision!==revision)fail('revision-conflict');
      prepareCourseRelease(draft.payload,'practice-only');
      const rows=result(await c.rpc('cri_teacher_submit_review',{p_expected_user:user,p_org:org,p_draft:id,p_revision:revision,p_scope:'practice-only'}));
      if(!Array.isArray(rows)||rows.length!==1)fail('review-unavailable');
      return rows[0];
    });
  }
  function decideReview(org,id,status,note=''){
    if(!uuid(id)||!['approved','rejected','withdrawn'].includes(status)||typeof note!=='string'||note.length>2000)fail('invalid-review');
    return scoped(org,async(c,user,role)=>{
      if(status!=='withdrawn'&&!['admin','reviewer'].includes(role))fail('forbidden');
      const rows=result(await c.rpc('cri_teacher_decide_review',{p_expected_user:user,p_org:org,p_review:id,p_status:status,p_note:note}));
      if(!Array.isArray(rows)||rows.length!==1)fail('review-unavailable');
      return rows[0];
    });
  }
  function publishReview(org,id,confirmPracticeRights){
    if(!uuid(id)||confirmPracticeRights!==true)fail('invalid-review');
    return scoped(org,async(c,user,role)=>{
      if(role!=='admin')fail('forbidden');
      const review=result(await c.from('cri_course_reviews').select(reviewColumns+',payload').eq('organization_id',org).eq('id',id).maybeSingle());
      if(!review||!['approved','published'].includes(review.status)||review.publication_scope!=='practice-only')fail('review-unavailable');
      prepareCourseRelease(review.payload,'practice-only');
      const response=await c.functions.invoke('course-publish',{body:{reviewId:id,confirmPracticeRights:true}});
      if(response.error){
        const body=await response.error.context?.json?.().catch(()=>null);
        const code=body?.code;
        fail(['forbidden','review-conflict','publisher-unavailable','publication-unconfirmed','invalid-course','missing-reader','noncanonical-course','unit-capacity'].includes(code)?code:'publication-unconfirmed');
      }
      if(!uuid(response.data?.releaseId))fail('publication-unconfirmed');
      return response.data.releaseId;
    });
  }
  function publishDraft(org,id,revision,confirmPracticeRights){
    if(!uuid(id)||!validRev(revision)||confirmPracticeRights!==true)fail('invalid-review');
    return scoped(org,async(c,user,role)=>{
      if(!['teacher','admin'].includes(role))fail('forbidden');
      const draft=result(await c.from('cri_course_drafts').select(columns).eq('organization_id',org).eq('id',id).maybeSingle());
      if(!draft||draft.revision!==revision)fail('revision-conflict');
      prepareCourseRelease(draft.payload,'practice-only');
      const response=await c.functions.invoke('course-publish',{body:{draftId:id,revision,confirmPracticeRights:true}});
      if(response.error){
        const body=await response.error.context?.json?.().catch(()=>null);
        const code=body?.code;
        fail(['forbidden','review-conflict','publisher-unavailable','publication-unconfirmed','invalid-course','missing-reader','noncanonical-course','unit-capacity'].includes(code)?code:'publication-unconfirmed');
      }
      if(!uuid(response.data?.releaseId))fail('publication-unconfirmed');
      return response.data.releaseId;
    });
  }
  function adoptVersion(org,versionId){
    if(!uuid(versionId))fail('invalid-version');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const find=async()=>result(await c.from('cri_course_versions').select(releaseColumns+',modules').eq('organization_id',org).eq('id',versionId).maybeSingle());
      const v=await find();
      if(!v||!['draft','published'].includes(v.status)||!Number.isInteger(v.unit_count)||v.unit_count<1||v.unit_count>500)fail('invalid-version');
      const units=[];
      for(let offset=0;offset<v.unit_count;offset+=50){
        const rows=result(await c.from('cri_course_units').select('version_id,position,lesson_id,lesson,reader,concepts,questions,sources').eq('version_id',versionId).order('position').range(offset,Math.min(offset+49,v.unit_count-1)));
        if(!Array.isArray(rows))fail('invalid-version');units.push(...rows);
      }
      const checked=await find();
      if(!checked||JSON.stringify(checked)!==JSON.stringify(v))fail('revision-conflict');
      const payload=assembleCourse(v,units);
      const rows=result(await c.rpc('cri_teacher_create_draft',{p_expected_user:user,p_org:org,p_course_id:v.course_id,p_base_version:versionId,p_payload:payload}));
      if(!Array.isArray(rows)||rows.length!==1)fail('draft-unavailable');
      return rows[0];
    });
  }
  // Recover a historical snapshot as a NEW working revision; history never mutates.
  async function restoreReview(org,draftId,expected,reviewId){
    const snapshot=await loadReview(org,reviewId);
    if(snapshot.draft_id!==draftId||snapshot.status!=='published')fail('invalid-review');
    return saveDraft(org,draftId,snapshot.course_id,expected,snapshot.payload);
  }
  function listBankCourses(org){
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')return [];
      const rows=result(await c.rpc('cri_course_personal_catalog'));
      if(!Array.isArray(rows)||rows.length>2000)fail('page-capacity');
      return rows.filter(x=>x.organization_id===org&&x.staff===true&&x.archived!==true&&uuid(x.id)&&courseKey(x.course_id)).map(x=>({id:x.id,courseId:x.course_id,type:x.type_code,owner:x.owner===true}));
    });
  }
  function questionBank(org,course,after=null,query=''){
    if(!uuid(course)||after!==null&&!uuid(after)||typeof query!=='string'||query.length>200)fail('invalid-page');
    query=query.trim();
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const rows=result(await c.rpc(query?'cri_qb_search_course_bank':'cri_qb_course_bank',{p_course:course,p_after:after,p_limit:50,...(query?{p_query:query}:{})}));
      return pageRows(rows,50);
    });
  }
  function questionShareQueue(org,after=null){
    if(after!==null&&!uuid(after))fail('invalid-page');
    return scoped(org,async(c,user,role)=>{
      if(!['admin','reviewer'].includes(role))fail('forbidden');
      return pageRows(result(await c.rpc('cri_qb_share_review_queue',{p_org:org,p_after:after,p_limit:50})),50);
    });
  }
  function requestQuestionShare(org,question,revision,rights){
    if(!uuid(question)||!uuid(revision)||rights!==true)fail('invalid-review');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const receipt=result(await c.rpc('cri_qb_request_share',{p_question:question,p_revision:revision,p_confirm_rights:true}));
      if(!uuid(receipt))fail('review-unavailable');return receipt;
    });
  }
  function shareQuestionDirect(org,question,revision,rights){
    if(!uuid(question)||!uuid(revision)||rights!==true)fail('invalid-review');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const receipt=result(await c.rpc('cri_qb_share_direct',{p_question:question,p_revision:revision,p_confirm_rights:true}));
      if(!uuid(receipt))fail('review-unavailable');return receipt;
    });
  }
  function decideQuestionShare(org,request,decision,note=''){
    if(!uuid(request)||!['approved','rejected','withdrawn'].includes(decision)||typeof note!=='string'||note.length>2000)fail('invalid-review');
    return scoped(org,async(c,user,role)=>{
      if(decision==='withdrawn'?role==='reviewer':!['admin','reviewer'].includes(role))fail('forbidden');
      const receipt=result(await c.rpc('cri_qb_review_share',{p_request:request,p_decision:decision,p_note:note}));
      if(receipt!==request)fail('review-unavailable');return receipt;
    });
  }
  function revokeQuestionShare(org,question,revision){
    if(!uuid(question)||!uuid(revision))fail('invalid-review');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      if(result(await c.rpc('cri_qb_revoke_share',{p_question:question,p_revision:revision}))!==true)fail('review-unavailable');
      return true;
    });
  }
  function bankMetadata(org,course){
    if(!uuid(course))fail('invalid-page');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const value=result(await c.rpc('cri_qb_authoring_metadata',{p_course:course}));
      if(!value||!Array.isArray(value.objectives)||!Array.isArray(value.groups)||value.topics!==undefined&&(!Array.isArray(value.topics)||value.topics.some(t=>!uuid(t.id)||typeof t.title?.it!=='string'||typeof t.title?.en!=='string')))fail('request-failed');
      return value;
    });
  }
  function saveQuestion(org,course,{question=null,expected=null,payload,objective=null,objectiveTitle=null,source=null,difficulty=null,topics=null,newTopics=null}){
    if(!uuid(course)||question!==null&&!uuid(question)||expected!==null&&!uuid(expected)||(question===null)!==(expected===null)||objective!==null&&!uuid(objective))fail('invalid-question');
    const classified=topics!==null||newTopics!==null;
    if(classified&&(!Array.isArray(topics)||topics.length>20||!topics.every(uuid)||!Array.isArray(newTopics)||newTopics.length>10||newTopics.some(t=>typeof t?.it!=='string'||typeof t?.en!=='string'||!t.it.trim()||!t.en.trim()||t.it.length>200||t.en.length>200)))fail('invalid-question');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const args={p_course:course,p_question:question,p_expected:expected,p_payload:payload,p_objective:objective,p_objective_title:objectiveTitle,p_source:source,p_difficulty:difficulty};
      const value=result(await c.rpc(classified?'cri_qb_save_classified_question':'cri_qb_save_question',classified?{...args,p_topic_ids:topics,p_new_topics:newTopics}:args));
      if(!uuid(value?.id)||!uuid(value?.revisionId)||!validRev(value?.revision)||question&&value.id!==question)fail('request-failed');
      return value;
    });
  }
  function setQuestionGroup(org,course,question,expected,group,label=null){
    if(!uuid(course)||!uuid(question)||expected!==null&&!uuid(expected)||group!==null&&!uuid(group)||label!==null&&typeof label!=='string')fail('invalid-question');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const value=result(await c.rpc('cri_qb_set_group',{p_course:course,p_question:question,p_expected:expected,p_group:group,p_label:label}));
      if(value!==null&&!uuid(value))fail('request-failed');return value;
    });
  }
  function duplicateCandidates(org,course,prompt,exclude=null){
    if(!uuid(course)||exclude!==null&&!uuid(exclude))fail('invalid-question');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      return pageRows(result(await c.rpc('cri_qb_duplicate_candidates',{p_course:course,p_prompt:prompt,p_exclude:exclude})),50);
    });
  }
  function equivalenceCandidates(org,course,revision,query=''){
    if(!uuid(course)||!uuid(revision)||typeof query!=='string'||query.length>200)fail('invalid-question');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const rows=pageRows(result(await c.rpc('cri_qb_equivalence_candidates',{p_course:course,p_revision:revision,p_query:query})),50);
      if(rows.some(r=>!uuid(r.id)||!uuid(r.revisionId)||r.revisionId===revision||typeof r.own!=='boolean'||typeof r.linked!=='boolean'||typeof r.exact!=='boolean'||typeof r.prompt?.it!=='string'||typeof r.prompt?.en!=='string'||Object.keys(r).some(k=>!['id','revisionId','prompt','own','linked','exact'].includes(k))))fail('request-failed');
      return rows;
    });
  }
  function setQuestionEquivalence(org,course,revision,peer,link){
    if(!uuid(course)||!uuid(revision)||!uuid(peer)||peer===revision||typeof link!=='boolean')fail('invalid-question');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      if(result(await c.rpc('cri_qb_set_equivalence',{p_course:course,p_revision:revision,p_peer:peer,p_link:link}))!==true)fail('request-failed');
      return true;
    });
  }
  function courseQuestionImportCatalog(org,course,query='',after=null,includeSimilar=false){
    if(!uuid(course)||typeof query!=='string'||query.length>200||after!==null&&!uuid(after)||typeof includeSimilar!=='boolean')fail('invalid-page');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const rows=pageRows(result(await c.rpc('cri_qb_course_import_catalog',{p_course:course,p_query:query,p_after:after,p_limit:30,p_include_similar:includeSimilar})),30);
      if(rows.some(r=>!uuid(r.id)||!uuid(r.revisionId)||!validRev(r.revision)||typeof r.similar!=='boolean'||typeof r.courseType!=='string'||typeof r.prompt?.it!=='string'||typeof r.prompt?.en!=='string'))fail('request-failed');
      return rows;
    });
  }
  function courseQuestionTags(org,course,query){
    if(!uuid(course)||typeof query!=='string'||query.length>120)fail('invalid-page');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const rows=result(await c.rpc('cri_qb_course_tag_suggestions',{p_course:course,p_query:query}));
      if(!Array.isArray(rows)||rows.length>20||rows.some(t=>typeof t!=='string'||!t.trim()||t.length>120))fail('request-failed');
      return rows;
    });
  }
  function copyCourseQuestion(org,course,question,revision){
    if(!uuid(course)||!uuid(question)||!uuid(revision))fail('invalid-question');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const q=result(await c.rpc('cri_qb_copy_course_question',{p_course:course,p_question:question,p_revision:revision}));
      const bi=v=>typeof v?.it==='string'&&typeof v?.en==='string';
      if(!/^question-[0-9a-f-]{36}$/.test(q?.id||'')||!bi(q.prompt)||!bi(q.explanation)||!Array.isArray(q.options)||q.options.length<2||q.options.length>8||!q.options.every(bi)||!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length)fail('request-failed');
      return q;
    });
  }
  function bankAdoptionCatalog(org,course,query='',after=null){
    if(!uuid(course)||typeof query!=='string'||query.length>200||after!==null&&!uuid(after))fail('invalid-page');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const rows=pageRows(result(await c.rpc('cri_qb_adoption_catalog',{p_course:course,p_query:query,p_after:after,p_limit:30})),30);
      if(rows.some(r=>!uuid(r.id)||!uuid(r.revisionId)||!validRev(r.revision)||typeof r.own!=='boolean'||typeof r.prompt?.it!=='string'||typeof r.prompt?.en!=='string'))fail('request-failed');
      return rows;
    });
  }
  function adoptQuestionRevision(org,course,question,revision,concept,module){
    if(!uuid(course)||!uuid(question)||!uuid(revision)||!courseKey(concept)||!courseKey(module))fail('invalid-question');
    return scoped(org,async(c,user,role)=>{
      if(role==='reviewer')fail('forbidden');
      const receipt=result(await c.rpc('cri_qb_adopt_revision',{p_course:course,p_question:question,p_revision:revision,p_concept:concept,p_module:module}));
      const q=receipt?.payload,bi=v=>typeof v?.it==='string'&&v.it.trim()&&typeof v?.en==='string'&&v.en.trim();
      if(!uuid(receipt?.adoptionId)||receipt.questionId!==question||receipt.revisionId!==revision||!validRev(receipt.revision)||q?.id!=='qb-adopt-'+receipt.adoptionId||q.concept!==concept||q.moduleId!==module||!bi(q.prompt)||!bi(q.explanation)||!Array.isArray(q.options)||q.options.length<2||q.options.length>8||!q.options.every(bi)||!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length)fail('request-failed');
      return receipt;
    });
  }
  return Object.freeze({access,invalidate,listVersions,listDrafts,loadDraft,createDraft,saveDraft,listReviews,loadReview,submitReview,decideReview,publishReview,publishDraft,adoptVersion,restoreReview,listBankCourses,questionBank,questionShareQueue,requestQuestionShare,shareQuestionDirect,decideQuestionShare,revokeQuestionShare,bankMetadata,saveQuestion,setQuestionGroup,duplicateCandidates,equivalenceCandidates,setQuestionEquivalence,bankAdoptionCatalog,adoptQuestionRevision,courseQuestionImportCatalog,copyCourseQuestion,courseQuestionTags});
}

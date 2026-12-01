// Candidate cloud adapter. No localStorage, no privileged key, no local fallback.
import {createPortalClient} from './supabase-auth-client.js';
import {loadLiveSdk} from './live-cloud-api.js?v=0.5.74';
export function createHomeworkCloud({clientFactory=async()=>createPortalClient(await loadLiveSdk())}={}){
 async function use(fn,expectedUser=null){
  const c=await clientFactory();
  try{
   const r=await c.auth.getUser(),u=r.data?.user;
   if(r.error||!u?.id||u.is_anonymous||!u.email_confirmed_at)throw Error('login');
   if(expectedUser!==null&&u.id!==expectedUser)throw Error('account-changed');
   const data=await fn(c,u.id);
   const fresh=await c.auth.getUser();if(fresh.error||fresh.data?.user?.id!==u.id||fresh.data.user.is_anonymous||!fresh.data.user.email_confirmed_at)throw Error('account-changed');
   return {userId:u.id,data};
  }finally{await c.auth.stopAutoRefresh?.()}
 }
 const result=r=>{if(r.error)throw Error(r.error.code||'cloud-request-failed');return r.data};
 const invoke=(name,params,expected=null)=>use(async c=>result(await c.rpc('cri_homework_'+name,params)),expected);
 const course=c=>({p_course:c.id??null,p_course_version:c.version??null,p_organization:c.cloudOrganization??null,p_edition:c.cloudEdition??null});
 return {
  identity:()=>use(async()=>true),
  learnerList:(c,u)=>invoke('learner_list',course(c),u),
  learnerGet:(id,u)=>invoke('learner_get',{p_recipient:id},u),
  history:(id,u)=>invoke('learner_history',{p_recipient:id},u),
  save:(id,revision,responses,op,u)=>invoke('responses_save',{p_recipient:id,p_expected:revision,p_responses:responses,p_op:op},u),
  submit:(id,revision,op,lang,u)=>invoke('submission_create',{p_recipient:id,p_expected:revision,p_op:op,p_language:lang},u),
  editions:(c,u)=>invoke('staff_editions',course(c),u),
  assignmentOptions:(id,u)=>invoke('assignment_options',{p_edition:id},u),
  documents:(c,u)=>invoke('document_list',course(c),u),
  getDocument:(id,u)=>invoke('document_get',{p_document:id},u),
  createDocument:(edition,draft,u)=>invoke('document_create',{p_edition:edition,p_draft:draft},u),
  saveDocument:(id,revision,draft,u)=>invoke('document_save',{p_document:id,p_expected:revision,p_draft:draft},u),
  publishDocument:(id,revision,u)=>invoke('document_publish',{p_document:id,p_expected:revision},u),
  requestReview:(id,revision,u)=>invoke('document_request_review',{p_document:id,p_expected:revision},u),
  decide:(id,revision,approve,note,u)=>invoke('document_decide',{p_document:id,p_expected:revision,p_approve:approve,p_note:note},u),
  versions:(edition,u)=>invoke('versions_list',{p_edition:edition},u),
  assign:(edition,version,policy,u)=>invoke('assignment_create',{p_edition:edition,p_version:version,p_event:policy.event??null,p_recipients:policy.recipients??null,p_available:policy.available??null,p_due:policy.due??null,p_allow_late:policy.allowLate===true,p_late_until:policy.lateUntil??null,p_request:policy.request},u),
  assignments:(edition,u)=>invoke('staff_assignments',{p_edition:edition},u),
  recipients:(assignment,u)=>invoke('staff_recipients',{p_assignment:assignment},u),
  staffRecipient:(id,u)=>invoke('staff_recipient',{p_recipient:id},u),
  startReview:(id,revision,reason,u)=>invoke('review_start',{p_recipient:id,p_expected:revision,p_correction_reason:reason??null},u),
  saveReview:(id,review,revision,items,feedback,u)=>invoke('review_save',{p_recipient:id,p_review:review,p_expected:revision,p_items:items,p_feedback:feedback},u),
  release:(id,review,revision,u)=>invoke('review_release',{p_recipient:id,p_review:review,p_expected:revision},u),
  returnWork:(id,revision,reason,due,u)=>invoke('recipient_return',{p_recipient:id,p_expected:revision,p_reason:reason,p_due:due},u),
  extend:(id,revision,due,u)=>invoke('recipient_extend',{p_recipient:id,p_expected:revision,p_due:due},u),
  cancel:(id,revision,u)=>invoke('assignment_cancel',{p_assignment:id,p_expected:revision},u)
 };
}
// One in-memory workspace. No automatic replay with a different payload or identity.
const copy=x=>JSON.parse(JSON.stringify(x));
export function createCloudWorkspace(api,detail,userId,makeId=()=>globalThis.crypto.randomUUID()){
 let data=copy(detail),draft=copy(detail.responses||{}),pending=null,busy=false,dirty=false,disposed=false;
 const ensure=()=>{if(disposed)throw Error('workspace-disposed');if(busy)throw Error('busy')};
 const state=()=>({detail:copy(data),responses:copy(draft),dirty,busy,pending:pending?.kind??null,disposed});
 function edit(id,value){
  ensure();if(pending||!['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION'].includes(data.state))throw Error('write-blocked');
  if(value===undefined||value===null)delete draft[id];else draft[id]=copy(value);dirty=true;
 }
 async function send(kind,lang){
  ensure();
  if(pending&&pending.kind!==kind)throw Error('operation-pending');
  if(!pending){
   if(kind==='save'&&!dirty)return state();
   if(kind==='submit'&&dirty)throw Error('save-required');
   if(!['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION'].includes(data.state))throw Error('write-blocked');
   pending={kind,op:makeId(),revision:data.revision,responses:copy(draft),lang};
  }
  busy=true;
  try{
   const p=pending;
   const res=kind==='save'?await api.save(data.id,p.revision,p.responses,p.op,userId):await api.submit(data.id,p.revision,p.op,p.lang,userId);
   if(disposed)throw Error('workspace-disposed');
   if(res.userId!==userId)throw Error('account-changed');
   if(kind==='save'){
    if(res.data?.id!==data.id||res.data.revision!==p.revision+1||res.data.state!=='IN_PROGRESS')throw Error('invalid-ack');
    data={...data,...res.data,responses:copy(p.responses)};dirty=false;
   }else{
    if(!res.data?.id||res.data.state!=='SUBMITTED'||res.data.versionId!==data.versionId||!res.data.submittedAt||res.data.cycle!==data.cycle)throw Error('invalid-receipt');
    data={...data,state:'SUBMITTED',revision:p.revision+1,receipt:res.data};dirty=false;
   }
   pending=null;return state();
  }finally{busy=false}
 }
 function dispose(){disposed=true;draft={};data={};pending=null;dirty=false}
 return {state,edit,save:()=>send('save'),submit:lang=>send('submit',lang),dispose};
}

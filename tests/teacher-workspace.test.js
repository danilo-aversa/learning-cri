import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeacherWorkspace} from '../src/teacher-workspace-service.js';
function fixture(create){
 const A='a1000000-0000-4000-8000-000000000001',B='a1000000-0000-4000-8000-000000000002',U='a2000000-0000-4000-8000-000000000001',V='a2000000-0000-4000-8000-000000000002',D='a3000000-0000-4000-8000-000000000001';
 const s={user:{id:U,email:'qa@example.invalid',email_confirmed_at:'confirmed',is_anonymous:false},account:true,members:[{organization_id:A,user_id:U,role:'teacher',active:true},{organization_id:B,user_id:U,role:'learner',active:true}],organizations:[{id:A,name:'A'},{id:B,name:'B'}],versions:[{id:D,organization_id:A,course_id:'qa',course_version:1},{id:B,organization_id:B,course_id:'other',course_version:1}],drafts:[],calls:[],missing:false};
 const ok=data=>({data,error:null}),err=code=>({data:null,error:{code}});
 function from(table){
   let filter=[],offset=0,limit=Infinity;
   const q={select(){return q},eq(k,v){filter.push(r=>r[k]===v);return q},in(k,vs){filter.push(r=>vs.includes(r[k]));return q},order(){return q},limit(n){limit=n;return q},range(a,b){offset=a;limit=b-a+1;return q},maybeSingle(){return read(true)},then(resolve,reject){return read(false).then(resolve,reject)}};
   async function read(single){
     s.calls.push(['query',table]);
     if(s.beforeRead)await s.beforeRead(table);
     if(table==='cri_course_drafts'&&s.missing)return err('PGRST205');
     const data=({cri_memberships:s.members,cri_organizations:s.organizations,cri_course_versions:s.versions,cri_course_drafts:s.drafts})[table];
     const rows=data.filter(r=>filter.every(f=>f(r))).slice(offset,offset+limit).map(r=>({...r}));
     return ok(single?rows[0]||null:rows);
   }
   return q;
 }
 const client={auth:{getUser:async()=>ok({user:s.user}),stopAutoRefresh:async()=>{}},from,rpc:async(name,args)=>{
   s.calls.push(['rpc',name,args]);
   if(name==='cri_account_access')return ok(s.account);
   if(s.beforeRpc)await s.beforeRpc(name,args);
   if(args.p_expected_user!==s.user?.id)return err('42501');
   if(name==='cri_teacher_create_draft'){
     // Simulate the server's course ownership RLS: only the authorized release in A may be adopted.
     if(args.p_base_version!==null&&args.p_base_version!==undefined&&!s.versions.some(v=>v.id===args.p_base_version&&v.organization_id===args.p_org&&v.course_id===args.p_course_id))return err('42501');
     if(s.drafts.some(r=>r.course_id===args.p_course_id&&r.organization_id===args.p_org))return err('23505');
     const row={id:D,organization_id:args.p_org,course_id:args.p_course_id,revision:1,payload:args.p_payload,created_by:args.p_expected_user};s.drafts.push(row);return ok([{...row}]);
   }
   if(name==='cri_teacher_save_draft'){
     const row=s.drafts.find(r=>r.id===args.p_id&&r.organization_id===args.p_org&&r.course_id===args.p_course_id&&r.revision===args.p_expected_revision);
     if(!row)return err('40001');row.revision++;row.payload=args.p_payload;return ok([{...row}]);
   }
   return err('PGRST202');
 }};
 const workspace=create({clientFactory:async()=>client});
 const payload=(id='qa')=>({schemaVersion:1,id,title:{it:'Test',en:'Test'},lessons:[]});
 return {A,B,U,V,D,s,workspace,payload};
}
const cases=[
["teacher receives only authorized organizations",async(create,a)=>{const f=fixture(create),r=await f.workspace.access();a.equal(r.user,f.U);a.deepEqual(r.organizations,[{id:f.A,name:'A',role:'teacher'}])}],
["learner denied",async(create,a)=>{const f=fixture(create);f.s.members[0].role='learner';await a.rejects(()=>f.workspace.access(),{code:'forbidden'})}],
["anonymous denied",async(create,a)=>{const f=fixture(create);f.s.user.is_anonymous=true;await a.rejects(()=>f.workspace.access(),{code:'account-unverified'})}],
["unconfirmed account denied",async(create,a)=>{const f=fixture(create);delete f.s.user.email_confirmed_at;await a.rejects(()=>f.workspace.access(),{code:'account-unverified'})}],
["signed out denied",async(create,a)=>{const f=fixture(create);f.s.user=null;await a.rejects(()=>f.workspace.access(),{code:'signed-out'})}],
["account access denied",async(create,a)=>{const f=fixture(create);f.s.account=false;await a.rejects(()=>f.workspace.access(),{code:'forbidden'})}],
["cross-organization read rejected before query",async(create,a)=>{const f=fixture(create);await f.workspace.access();const n=f.s.calls.length;await a.rejects(()=>f.workspace.listVersions(f.B),{code:'forbidden'});a.equal(f.s.calls.length,n)}],
["revoked membership rejected",async(create,a)=>{const f=fixture(create);await f.workspace.access();f.s.members[0].active=false;await a.rejects(()=>f.workspace.listVersions(f.A),{code:'forbidden'})}],
["changed account cannot write",async(create,a)=>{const f=fixture(create);await f.workspace.access();f.s.user.id=f.V;await a.rejects(()=>f.workspace.createDraft(f.A,'qa',f.payload()),{code:'account-changed'});a.equal(f.s.drafts.length,0)}],
["version list filtered to organization",async(create,a)=>{const f=fixture(create);await f.workspace.access();const rows=await f.workspace.listVersions(f.A);a.equal(rows.length,1);a.equal(rows[0].course_id,'qa')}],
["missing cloud schema reported, not substituted",async(create,a)=>{const f=fixture(create);await f.workspace.access();f.s.missing=true;await a.rejects(()=>f.workspace.listDrafts(f.A),{code:'schema-unavailable'})}],
["create sends immutable expected account and cloned content",async(create,a)=>{const f=fixture(create);await f.workspace.access();const p=f.payload();const row=await f.workspace.createDraft(f.A,'qa',p);p.title.it='changed locally';a.equal(row.revision,1);a.equal(row.payload.title.it,'Test');a.equal(f.s.calls.find(x=>x[1]==='cri_teacher_create_draft')[2].p_expected_user,f.U)}],
["teacher can adopt an authorized version but cannot adopt a foreign release",async(create,a)=>{const f=fixture(create);await f.workspace.access();await a.rejects(()=>f.workspace.createDraft(f.A,'qa',f.payload(),f.B),{code:'forbidden'});a.equal(f.s.drafts.length,0);const row=await f.workspace.createDraft(f.A,'qa',f.payload(),f.D);a.equal(row.course_id,'qa');a.equal(f.s.calls.filter(x=>x[1]==='cri_teacher_create_draft').at(-1)[2].p_base_version,f.D)}],
["admin can request explicit adoption",async(create,a)=>{const f=fixture(create);f.s.members[0].role='admin';await f.workspace.access();const row=await f.workspace.createDraft(f.A,'qa',f.payload(),f.D);a.equal(row.course_id,'qa')}],
["save uses compare-and-swap and stale revisions fail",async(create,a)=>{const f=fixture(create);await f.workspace.access();const row=await f.workspace.createDraft(f.A,'qa',f.payload());const saved=await f.workspace.saveDraft(f.A,row.id,'qa',1,{...f.payload(),title:{it:'Nuovo',en:'New'}});a.equal(saved.revision,2);await a.rejects(()=>f.workspace.saveDraft(f.A,row.id,'qa',1,f.payload()),{code:'revision-conflict'});a.equal((await f.workspace.loadDraft(f.A,row.id)).payload.title.it,'Nuovo')}],
["invalid payload and prototype identifier rejected",async(create,a)=>{const f=fixture(create);await f.workspace.access();await a.rejects(async()=>f.workspace.createDraft(f.A,'qa',f.payload('wrong')),{code:'invalid-draft'});await a.rejects(async()=>f.workspace.createDraft(f.A,'constructor',f.payload('constructor')),{code:'invalid-draft'});a.equal(f.s.drafts.length,0)}],
["oversized payload rejected",async(create,a)=>{const f=fixture(create);await f.workspace.access();await a.rejects(async()=>f.workspace.createDraft(f.A,'qa',{...f.payload(),extra:'x'.repeat(2000001)}),{code:'invalid-draft'})}],
["invalidation discards an in-flight response",async(create,a)=>{const f=fixture(create);await f.workspace.access();let enter,release;const ready=new Promise(r=>enter=r),hold=new Promise(r=>release=r);f.s.beforeRead=async table=>{if(table==='cri_course_versions'){enter();await hold}};const pending=f.workspace.listVersions(f.A);await ready;f.workspace.invalidate();release();await a.rejects(()=>pending,{code:'stale-request'})}],
["identity rechecked after read",async(create,a)=>{const f=fixture(create);await f.workspace.access();f.s.beforeRead=async t=>{if(t==='cri_course_versions')f.s.user.id=f.V};await a.rejects(()=>f.workspace.listVersions(f.A),{code:'account-changed'})}],
["RPC rejects account switch during mutation",async(create,a)=>{const f=fixture(create);await f.workspace.access();f.s.beforeRpc=async name=>{if(name==='cri_teacher_create_draft')f.s.user.id=f.V};await a.rejects(()=>f.workspace.createDraft(f.A,'qa',f.payload()),{code:'forbidden'});a.equal(f.s.drafts.length,0)}]
];
for(const [name,fn] of cases)test(name,()=>fn(createTeacherWorkspace,assert));

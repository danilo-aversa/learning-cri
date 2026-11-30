import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountService} from '../src/supabase-auth-service.js';
import {createPortalClient} from '../src/supabase-auth-client.js';
import {preferenceDefaults,validatePreferences,localPreferences,writePreferenceHandoff,readPreferenceHandoff,clearPreferenceHandoff,preferenceHandoffKey} from '../src/supabase-preferences.js';
const user={id:'a',email:'qa@invalid.example',email_confirmed_at:'confirmed',is_anonymous:false};
const ok=data=>({data,error:null});
const storage=()=>{const m=new Map;return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
function fixture({authUser=user,allowed=true,responses={},authError=null,rpcError=null}={}){
 const calls=[];const auth={
  getUser:async()=>{calls.push(['getUser']);return {data:{user:authUser},error:authError}},
  signInWithPassword:async body=>{calls.push(['login',body]);return ok({})},
  signOut:async body=>{calls.push(['logout',body]);return ok({})},
  resetPasswordForEmail:async(email,options)=>{calls.push(['reset',email,options]);return ok({})},
  updateUser:async body=>{calls.push(['password',body]);return ok({})}
 };
 const client={auth,rpc:async name=>{calls.push(['rpc',name]);return {data:allowed,error:rpcError}},from:table=>{
   const trace=[table];calls.push(trace);
   const get=()=>responses[table]??ok(null);
   const query={then:(resolve,reject)=>Promise.resolve(get()).then(resolve,reject),maybeSingle:()=>{trace.push(['maybeSingle']);return Promise.resolve(get())}};
   for(const method of ['select','eq','insert','update'])query[method]=(...args)=>{trace.push([method,...args]);return query};
   return query;
 }};
 return {service:createAccountService(client),calls};
}
test('preferences reject arbitrary keys and invalid types; local import whitelists only settings',()=>{
 assert.deepEqual(validatePreferences({theme:'dark'}),{...preferenceDefaults,theme:'dark'});
 for(const value of [null,[],{theme:'unknown'},{scale:'175'},{motion:1},{history:[]},{language:'ar'}])assert.throws(()=>validatePreferences(value));
 assert.deepEqual(localPreferences({theme:'dark',scale:175,notes:{secret:'do not send'},history:[1]}),{...preferenceDefaults,theme:'dark',scale:175});
});
test('handoff validates, uses version and does not clear a newer value',()=>{
 const s=storage();assert.equal(readPreferenceHandoff(s),null);writePreferenceHandoff(s,{theme:'dark'});
 const a=readPreferenceHandoff(s);assert.equal(a.preferences.theme,'dark');writePreferenceHandoff(s,{theme:'light'});clearPreferenceHandoff(s,a.raw);
 assert.equal(readPreferenceHandoff(s).preferences.theme,'light');clearPreferenceHandoff(s,readPreferenceHandoff(s).raw);assert.equal(s.getItem(preferenceHandoffKey),null);
 s.setItem(preferenceHandoffKey,'{"version":2,"preferences":{}}');assert.throws(()=>readPreferenceHandoff(s));
});
test('SDK client selects bounded public configuration, PKCE and sessionStorage-like storage',()=>{
 const s=storage();const result=createPortalClient((url,key,options)=>({url,key,options}),undefined,s);
 assert.match(result.url,/^https:\/\/[a-z0-9]+\.supabase\.co$/);assert.match(result.key,/^sb_publishable_/);
 assert.equal(result.options.auth.storage,s);assert.equal(result.options.auth.flowType,'pkce');assert.equal(result.options.auth.detectSessionInUrl,true);
 assert.equal(result.options.auth.persistSession,true);assert.equal(s.getItem('learning-cri-auth-probe'),null);
 const blocked={setItem(){throw Error('blocked')}};
 const fallback=createPortalClient((u,k,o)=>o.auth.storage,undefined,blocked);fallback.setItem('test','a');assert.equal(fallback.getItem('test'),'a');fallback.removeItem('test');assert.equal(fallback.getItem('test'),null);
});
test('signed-out, unconfirmed and anonymous identities do not read account tables',async()=>{
 const absent=fixture({authUser:null});assert.deepEqual(await absent.service.snapshot(),{status:'signed-out'});assert.deepEqual(absent.calls,[['getUser']]);
 const unverified=fixture({authUser:{...user,email_confirmed_at:null}});await assert.rejects(unverified.service.snapshot(),{code:'account-unverified'});assert.equal(unverified.calls.length,1);
 const anonymous=fixture({authUser:{...user,is_anonymous:true}});await assert.rejects(anonymous.service.snapshot(),{code:'account-unverified'});assert.equal(anonymous.calls.length,1);
});
test('no active membership or nonboolean response fails closed',async()=>{
 for(const allowed of [false,null,1,'true']){const f=fixture({allowed});const state=await f.service.snapshot();assert.equal(state.status,'unassigned');assert.equal(f.calls.length,2)}
 const f=fixture({rpcError:{message:'failure'}});await assert.rejects(f.service.snapshot(),{code:'request-failed'});assert.equal(f.calls.length,2);
});
test('snapshot reads only account tables and maps active roles against visible organizations',async()=>{
 const f=fixture({responses:{cri_profiles:ok({display_name:'QA'}),cri_memberships:ok([{organization_id:'o',role:'teacher',active:true},{organization_id:'x',role:'admin',active:true},{organization_id:'o',role:'reviewer',active:false}]),cri_organizations:ok([{id:'o',name:'Committee'}]),cri_user_preferences:ok({preferences:{theme:'dark'},revision:7})}});
 const s=await f.service.snapshot();assert.equal(s.status,'active');assert.deepEqual(s.roles,[{organization:'Committee',role:'teacher'}]);assert.equal(s.preferences.theme,'dark');assert.equal(s.revision,7);
 assert.deepEqual(f.calls[2],['cri_profiles',['select','display_name'],['eq','user_id','a'],['maybeSingle']]);
 assert.equal(f.calls.some(c=>c[0].includes('lesson')),false);
});
test('profile update uses verified identity; insert does not expose identity column in update',async()=>{
 const f=fixture({responses:{cri_profiles:ok({display_name:'Name'})}});await f.service.saveProfile('a',' Name ',true);
 assert.deepEqual(f.calls[2],['cri_profiles',['update',{display_name:'Name'}],['eq','user_id','a'],['select','display_name'],['maybeSingle']]);
 const g=fixture({responses:{cri_profiles:ok({display_name:'Name'})}});await g.service.saveProfile('a','Name',false);assert.deepEqual(g.calls[2][1],['insert',{user_id:'a',display_name:'Name'}]);
 await assert.rejects(f.service.saveProfile('other','Name',true),{code:'access-revoked'});
});
test('preference save compares revision; conflict and invalid inputs do not overwrite',async()=>{
 const f=fixture({responses:{cri_user_preferences:ok({preferences:{theme:'dark'},revision:2})}});
 const s=await f.service.savePreferences('a',{theme:'dark'},1);assert.equal(s.revision,2);
 assert.deepEqual(f.calls[2][1],['update',{preferences:{...preferenceDefaults,theme:'dark'}}]);assert.deepEqual(f.calls[2][3],['eq','revision',1]);
 const g=fixture({responses:{cri_user_preferences:ok(null)}});await assert.rejects(g.service.savePreferences('a',{theme:'dark'},1),{code:'conflict'});
 const h=fixture();await assert.rejects(h.service.savePreferences('a',{history:[]},1));assert.equal(h.calls.length,2);
 const i=fixture({responses:{cri_user_preferences:ok({preferences:{},revision:1})}});await i.service.savePreferences('a',{},null);assert.equal(i.calls[2][1][0],'insert');
});
test('revoked user cannot write even with stale local account snapshot',async()=>{
 const f=fixture({allowed:false});await assert.rejects(f.service.saveProfile('a','Name',true),{code:'access-revoked'});
 await assert.rejects(f.service.savePreferences('a',{},1),{code:'access-revoked'});assert.equal(f.calls.some(c=>c[0].startsWith('cri_')),false);
});
test('Auth delegates passwords, recovery and local sign-out to official SDK',async()=>{
 const f=fixture();await f.service.login(' qa@invalid.example ',' pass ');await f.service.reset('qa@invalid.example','https://example.test/account.html');await f.service.changePassword('longpassword123');await f.service.logout();
 assert.deepEqual(f.calls,[['login',{email:'qa@invalid.example',password:' pass '}],['reset','qa@invalid.example',{redirectTo:'https://example.test/account.html'}],['getUser'],['password',{password:'longpassword123'}],['logout',{scope:'local'}]]);
 await assert.rejects(f.service.changePassword('short'),{code:'password-length'});assert.equal('signup' in f.service,false);
});

test('portal greeting fetches only the verified account display name',async()=>{
 const active=fixture({responses:{cri_profiles:ok({display_name:'  Mario Rossi  '})}});
 assert.equal(await active.service.displayName(),'Mario Rossi');
 assert.deepEqual(active.calls,[['getUser'],['rpc','cri_account_access'],['cri_profiles',['select','display_name'],['eq','user_id','a'],['maybeSingle']]]);
 for(const config of [{authUser:null},{allowed:false}]){const f=fixture(config);assert.equal(await f.service.displayName(),'');assert.ok(!f.calls.some(c=>c[0]==='cri_profiles'))}
 assert.equal(await fixture().service.displayName(),'');
});

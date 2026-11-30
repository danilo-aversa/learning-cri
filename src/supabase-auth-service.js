import {validatePreferences} from './supabase-preferences.js';
export class AccountError extends Error{constructor(code){super(code);this.code=code}}
function fail(code){throw new AccountError(code)}
function result(response,code='request-failed'){if(response?.error)fail(code);return response?.data}
export function createAccountService(client){
  async function verifiedUser(){
    const response=await client.auth.getUser();
    if(response?.error){
      if(response.error.name==='AuthSessionMissingError'||response.error.code==='session_not_found')return null;
      fail('auth-unavailable');
    }
    const user=response?.data?.user;
    if(!user)return null;
    if(user.is_anonymous===true||!user.email_confirmed_at||!user.email)fail('account-unverified');
    return {id:user.id,email:user.email};
  }
  async function access(){
    const user=await verifiedUser();
    if(!user)return {status:'signed-out'};
    const permitted=result(await client.rpc('cri_account_access'));
    if(permitted!==true)return {status:'unassigned',user};
    return {status:'active',user};
  }
  async function requireUser(expected){
    const state=await access();
    if(state.status!=='active'||state.user.id!==expected)fail('access-revoked');
    return state.user;
  }
  // Only fetch the current verified account's display name for the portal greeting.
  async function displayName(){
    const state=await access();
    if(state.status!=='active')return '';
    const p=result(await client.from('cri_profiles').select('display_name').eq('user_id',state.user.id).maybeSingle());
    return typeof p?.display_name==='string'?p.display_name.trim():'';
  }
  async function snapshot(){
    const state=await access();if(state.status!=='active')return state;
    const id=state.user.id;
    const [profile,members,organizations,prefs]=await Promise.all([
      client.from('cri_profiles').select('display_name').eq('user_id',id).maybeSingle(),
      client.from('cri_memberships').select('organization_id,role,active').eq('user_id',id).eq('active',true),
      client.from('cri_organizations').select('id,name'),
      client.from('cri_user_preferences').select('preferences,revision').eq('user_id',id).maybeSingle()
    ]);
    const p=result(profile),m=result(members),o=result(organizations),s=result(prefs);
    const orgs=new Map((o||[]).map(x=>[x.id,x.name]));
    return {...state,profile:p,roles:(m||[]).filter(x=>x.active===true&&orgs.has(x.organization_id)).map(x=>({organization:orgs.get(x.organization_id),role:x.role})),preferences:s?validatePreferences(s.preferences):validatePreferences({}),revision:s?.revision??null};
  }
  async function login(email,password){
    if(typeof email!=='string'||!email.trim()||typeof password!=='string'||!password)fail('credentials');
    result(await client.auth.signInWithPassword({email:email.trim(),password}),'credentials');
  }
  async function logout(){result(await client.auth.signOut({scope:'local'}),'logout-failed')}
  async function reset(email,redirectTo){
    if(typeof email!=='string'||!email.trim())fail('credentials');
    result(await client.auth.resetPasswordForEmail(email.trim(),{redirectTo}),'reset-failed');
  }
  async function changePassword(password){
    if(typeof password!=='string'||password.length<12)fail('password-length');
    if(!await verifiedUser())fail('access-revoked');
    result(await client.auth.updateUser({password}),'password-failed');
  }
  async function saveProfile(userId,name,exists){
    const user=await requireUser(userId);
    if(typeof name!=='string'||name.trim().length>120)fail('profile-invalid');
    let query=exists?client.from('cri_profiles').update({display_name:name.trim()}).eq('user_id',user.id):
      client.from('cri_profiles').insert({user_id:user.id,display_name:name.trim()});
    const updated=result(await query.select('display_name').maybeSingle(),'conflict');
    if(!updated)fail('conflict');return updated;
  }
  async function savePreferences(userId,preferences,expectedRevision){
    const user=await requireUser(userId);
    const clean=validatePreferences(preferences);
    if(expectedRevision!==null&&(!Number.isSafeInteger(expectedRevision)||expectedRevision<1))fail('conflict');
    let query=expectedRevision===null?client.from('cri_user_preferences').insert({user_id:user.id,preferences:clean}):
      client.from('cri_user_preferences').update({preferences:clean}).eq('user_id',user.id).eq('revision',expectedRevision);
    const updated=result(await query.select('preferences,revision').maybeSingle(),'conflict');
    if(!updated)fail('conflict');return {preferences:validatePreferences(updated.preferences),revision:updated.revision};
  }
  return Object.freeze({verifiedUser,access,displayName,snapshot,login,logout,reset,changePassword,saveProfile,savePreferences});
}

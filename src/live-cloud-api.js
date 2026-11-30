import {supabaseConfig} from './supabase-config.js';
import {createPortalClient} from './supabase-auth-client.js';
export const liveTokenPattern=/^[A-Za-z0-9_-]{32}$/;
export function liveToken(random=globalThis.crypto){
 const bytes=random.getRandomValues(new Uint8Array(24));
 return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
}
export function timerText(s,now=Date.now()){
 const total=Math.max(0,Math.floor((s?.timerSeconds||0)+(s?.timerStarted?Math.max(0,now-Date.parse(s.timerStarted))/1000:0)));
 return String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0');
}
let sdkPromise;
export function loadLiveSdk(){
 if(globalThis.supabase?.createClient)return Promise.resolve(globalThis.supabase.createClient);
 if(!sdkPromise)sdkPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=new URL('../vendor/supabase.js',import.meta.url).href;
  script.onload=()=>globalThis.supabase?.createClient?resolve(globalThis.supabase.createClient):reject(Error('sdk'));
  script.onerror=()=>reject(Error('sdk'));document.head.append(script);
 }).catch(e=>{sdkPromise=null;throw e});
 return sdkPromise;
}
export async function teacherClient(){
 const client=createPortalClient(await loadLiveSdk());
 const {data,error}=await client.auth.getUser();
 if(error||!data?.user||data.user.is_anonymous||!data.user.email_confirmed_at){await client.auth.stopAutoRefresh();throw Error('login')}
 return client;
}
export async function teacherRequest(client,action,session=null,data={}){
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),6000);
 try{
  const result=await client.rpc('cri_live_teacher',{p_action:action,p_session:session,p_data:data}).abortSignal(abort.signal);
  if(result.error){const err=Error('request');err.code=result.error.code;throw err}return result.data;
 }finally{clearTimeout(timer)}
}
export async function phoneRequest(action,token,data={},fetcher=globalThis.fetch){
 if(!liveTokenPattern.test(token))throw Error('invalid-token');
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),6000);
 try{
  const res=await fetcher(supabaseConfig.url+'/rest/v1/rpc/cri_live_phone',{method:'POST',headers:{apikey:supabaseConfig.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({p_action:action,p_token:token,p_data:data}),signal:abort.signal,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
  if(!res.ok){const err=Error('request');err.status=res.status;throw err}return await res.json();
 }finally{clearTimeout(timer)}
}

export async function publishPreview(client,session,state,frames){
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),8000);
 try{
  const {data,error}=await client.rpc('cri_live_preview_write',{p_session:session,p_index:state.index,p_revealed:!!state.revealed,p_frames:frames}).abortSignal(abort.signal);
  if(error)throw Error('preview');return data===true;
 }finally{clearTimeout(timer)}
}
export async function fetchPreview(token,state,fetcher=globalThis.fetch){
 if(!liveTokenPattern.test(token))throw Error('invalid-token');
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),8000);
 try{
  const res=await fetcher(supabaseConfig.url+'/rest/v1/rpc/cri_live_preview_read',{method:'POST',headers:{apikey:supabaseConfig.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({p_token:token,p_index:state.index,p_revealed:!!state.revealed}),signal:abort.signal,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
  if(!res.ok){const e=Error('preview');e.status=res.status;throw e}return await res.json();
 }finally{clearTimeout(timer)}
}

export async function teacherLaserSignal(client,session,action,generation=null,sdp=null){
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),6000);
 try{
  const {data,error}=await client.rpc('cri_live_laser_teacher',{p_action:action,p_session:session,p_generation:generation,p_sdp:sdp}).abortSignal(abort.signal);
  if(error)throw Error('laser signaling');return data;
 }finally{clearTimeout(timer)}
}
export async function phoneLaserSignal(token,action,generation,sdp=null,fetcher=globalThis.fetch){
 if(!liveTokenPattern.test(token))throw Error('invalid-token');
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),6000);
 try{
  const res=await fetcher(supabaseConfig.url+'/rest/v1/rpc/cri_live_laser_phone',{method:'POST',headers:{apikey:supabaseConfig.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({p_action:action,p_token:token,p_generation:generation,p_sdp:sdp}),signal:abort.signal,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error('laser signaling');return await res.json();
 }finally{clearTimeout(timer)}
}

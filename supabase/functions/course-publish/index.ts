// DEV deployment candidate. Shared dependencies are bundled from src by
// scripts/build-course-publisher.mjs, never copied by hand.
import {createCoursePublisher} from './shared/course-publisher.js';

const url=Deno.env.get('SUPABASE_URL')?.replace(/\/$/,'');
const anon=Deno.env.get('SUPABASE_ANON_KEY');
const privileged=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const origin=Deno.env.get('COURSE_PUBLISH_ORIGIN')||'https://danilo-aversa.github.io';
// Explicit deployment enables the publisher; an emergency environment override can stop it.
const enabled=Deno.env.get('COURSE_PUBLISH_ENABLED')!=='false';
function json(status:number,body:unknown,requestOrigin:string|null){
 const headers:Record<string,string>={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
 if(requestOrigin===origin)headers['Access-Control-Allow-Origin']=origin;
 return new Response(JSON.stringify(body),{status,headers});
}
async function request(path:string,token:string,key:string,init:RequestInit={}){
 const response=await fetch(url+path,{...init,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json',...init.headers},redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok){
  const body=await response.json().catch(()=>({}));
  const e=new Error('upstream-error') as Error&{code?:string};e.code=typeof body.code==='string'?body.code:response.status===401||response.status===403?'42501':'upstream-error';throw e;
 }
 return await response.json();
}
function verifyUser(token:string){
 return request('/auth/v1/user',token,anon!);
}
async function readReview(token:string,id:string){
 const query=new URLSearchParams({select:'id,organization_id,author_id,submitted_by,reviewed_by,status,publication_scope,payload',id:'eq.'+id,limit:'2'});
 const rows=await request('/rest/v1/cri_course_reviews?'+query,token,anon!);
 return Array.isArray(rows)&&rows.length===1?rows[0]:null;
}
async function checkAdmin(token:string,user:string,org:string){
 const query=new URLSearchParams({select:'role',user_id:'eq.'+user,organization_id:'eq.'+org,role:'eq.admin',active:'eq.true',limit:'2'});
 const rows=await request('/rest/v1/cri_memberships?'+query,token,anon!);
 return Array.isArray(rows)&&rows.length===1&&rows[0].role==='admin';
}
function commitRelease(args:Record<string,unknown>){
 return request('/rest/v1/rpc/cri_teacher_commit_release',privileged!,privileged!,{method:'POST',body:JSON.stringify(args)});
}
const publish=createCoursePublisher({verifyUser,readReview,checkAdmin,commitRelease});
Deno.serve(async req=>{
 const requestOrigin=req.headers.get('origin');
 if(requestOrigin&&requestOrigin!==origin)return json(403,{code:'forbidden'},requestOrigin);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Vary':'Origin'}});
 if(req.method!=='POST')return json(405,{code:'method-not-allowed'},requestOrigin);
 if(!enabled||!url||!anon||!privileged)return json(503,{code:'publisher-unavailable'},requestOrigin);
 const token=req.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
 if(!token)return json(401,{code:'login-required'},requestOrigin);
 // Tiny command body; no content or actor identity is accepted from the browser.
 const length=req.headers.get('content-length');
 if(length!==null&&Number(length)>1024)return json(413,{code:'invalid-request'},requestOrigin);
 let body:unknown;
 try{
  const reader=req.body?.getReader();
  if(!reader)return json(400,{code:'invalid-request'},requestOrigin);
  const bytes:number[]=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(bytes.length+value.length>1024){await reader.cancel();return json(413,{code:'invalid-request'},requestOrigin)}bytes.push(...value)}}finally{reader.releaseLock()}
  body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(bytes)));
 }catch{return json(400,{code:'invalid-request'},requestOrigin)}
 const response=await publish({token,body});
 return json(response.status,response.body,requestOrigin);
});

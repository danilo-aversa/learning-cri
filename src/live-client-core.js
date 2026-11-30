// Shared transport and deterministic accidental-mismatch detection. No course contents are sent.
export function courseFingerprint(course){
 const text=JSON.stringify(course);let a=2166136261,b=0x9e3779b9;
 for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,2246822519)}
 return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
export function elapsedText(ms){const seconds=Math.floor(Math.max(0,Number(ms)||0)/1000);return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')}
export async function liveRequest(route,body,{token,timeout=3500,fetcher=globalThis.fetch,signal}={}){
 const ctrl=new AbortController(),abort=()=>ctrl.abort();if(signal?.aborted)ctrl.abort();else signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,timeout);
 try{
  const res=await fetcher('/api/live/'+route,{method:body===undefined?'GET':'POST',headers:{'X-Learning-Live':'v1',...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},cache:'no-store',signal:ctrl.signal,...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await res.json();if(!res.ok)throw Object.assign(Error(data?.error||'request-failed'),{status:res.status});if(!data||typeof data!=='object'||Array.isArray(data))throw Error('invalid-response');return data;
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}

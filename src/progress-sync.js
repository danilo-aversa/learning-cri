// Session-scoped write queue. No persistent client cache; never overwrite another
// device's revision. Retain the uncertain in-flight snapshot before newer edits.
const stable=value=>value===null||typeof value!=='object'?value:Array.isArray(value)?value.map(stable):Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])]));
const encode=value=>JSON.stringify(stable(JSON.parse(JSON.stringify(value))));
export function createProgressSync({saved=[],write,read,onChange=()=>{},maxBytes=1500000}){
 const ack=new Map(),desired=new Map(),revisions=new Map();
 for(const kind of ['reader','assessment'])revisions.set(kind,0);
 for(const row of saved){const raw=encode(row.payload);ack.set(row.kind,raw);desired.set(row.kind,raw);revisions.set(row.kind,row.revision)}
 let flight=null,running=false,failed=null,disposed=false,task=Promise.resolve(),invalid=new Set();
 const dirty=()=>!!flight||invalid.size>0||[...desired].some(([k,v])=>v!==ack.get(k));
 const status=()=>({pending:running,dirty:dirty(),failed,conflict:failed==='progress-conflict'});
 const notify=()=>{if(!disposed)onChange(status())};
 const failure=e=>e?.message==='progress-conflict'?'progress-conflict':'progress-save';
 const accept=(f,revision)=>{if(revision!==f.revision+1)throw Error('progress-conflict');ack.set(f.kind,f.raw);revisions.set(f.kind,revision);flight=null};
 function drain(reconcile=false){
  if(disposed||running||!dirty()||failed&&!reconcile)return task;
  running=true;failed=null;
  task=Promise.resolve().then(async()=>{
   while(!disposed){
    if(flight&&reconcile){
     const remote=await read(flight.kind);
     if(disposed)return;
     const revision=remote?.revision??0;
     if(revision===flight.revision+1&&remote&&encode(remote.payload)===flight.raw){accept(flight,revision);reconcile=false;continue}
     if(revision!==flight.revision||revision>0&&encode(remote.payload)!==ack.get(flight.kind))throw Error('progress-conflict');
    }
    reconcile=false;
    if(!flight){
     const next=[...desired].find(([k,v])=>!invalid.has(k)&&v!==ack.get(k));
     if(!next)break;
     flight={kind:next[0],raw:next[1],revision:revisions.get(next[0])};
    }
    const f=flight,revision=await write(f.kind,f.revision,JSON.parse(f.raw));
    if(disposed)return;
    accept(f,revision);
   }
   if(invalid.size)failed='progress-capacity';
  }).catch(e=>{if(!disposed)failed=failure(e)}).finally(()=>{running=false;notify();if(!disposed&&!failed&&dirty())drain()});
  notify();return task;
 }
 function enqueue(kind,payload){
  if(disposed||!revisions.has(kind)||!payload||typeof payload!=='object'||Array.isArray(payload))return false;
  let raw;try{raw=encode(payload)}catch{invalid.add(kind);failed=failed||'progress-capacity';notify();return false}
  // UTF-8 byte limit, not UTF-16 code-unit count.
  if(typeof raw!=='string'||new TextEncoder().encode(raw).length>maxBytes){invalid.add(kind);failed=failed||'progress-capacity';notify();return false}
  invalid.delete(kind);desired.set(kind,raw);
  if(failed==='progress-capacity')failed=null;
  if(!failed)drain();notify();return true;
 }
 function retry(){if(disposed||running||failed==='progress-conflict')return task;return drain(true)}
 function dispose(){disposed=true;flight=null;desired.clear();ack.clear();invalid.clear()}
 return {enqueue,retry,dispose,status,settled:()=>task};
}

import {decodeInk,normalizeInk,inkKey} from './live-cloud-ink.js?v=0.5.80';
// Only ephemeral laser coordinates use WebRTC. All classroom commands remain authoritative RPCs.
export const LASER_INTERVAL=33, LASER_HEARTBEAT=650, LASER_TIMEOUT=2500;
const AUTH_TIMEOUT=2500, RETRY=12000, CONNECT_TIMEOUT=18000, SIGNAL_LIMIT=32768;
const LABEL='cri-laser-v1';
const validRevision=r=>Number.isSafeInteger(r)&&r>=1;
export function decodeLaser(raw){
 if(typeof raw!=='string'||raw.length>240)return null;
 try{const p=JSON.parse(raw);
  if(!p||!Number.isSafeInteger(p.n)||p.n<1)return null;
  if(p.t==='ack')return {t:'ack',n:p.n};
  if(p.t!=='p'||!validRevision(p.r)||typeof p.on!=='boolean')return null;
  if(p.on&&(!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1))return null;
  return {t:'p',n:p.n,r:p.r,on:p.on,x:p.on?p.x:0,y:p.on?p.y:0};
 }catch{return null}
}
function validSdp(s){return typeof s==='string'&&s.startsWith('v=0')&&s.length<=SIGNAL_LIMIT}
async function gather(pc,description){
 await pc.setLocalDescription(description);
 if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
  let timer;const done=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',changed);resolve()};
  const changed=()=>{if(pc.iceGatheringState==='complete'||pc.signalingState==='closed')done()};
  pc.addEventListener('icegatheringstatechange',changed);timer=setTimeout(done,3000);changed();
 });
 const s=pc.localDescription?.sdp;
 if(!validSdp(s)||!s.includes('a=candidate:'))throw Error('no ICE candidates');
 return s;
}
export function createLaserLink({role,signal,onChange=()=>{},annotations=false,onInk=()=>{},now=()=>performance.now(),Peer=globalThis.RTCPeerConnection,uuid=()=>crypto.randomUUID(),iceServers=[{urls:'stun:stun.cloudflare.com:3478'}]}){
 let state=null,verified=-Infinity,pc=null,channel=null,generation=null,epoch=0,syncing=false,lastSync=-Infinity,retryAt=0,started=0,answerSet=false;
 let inkChannel=null,inkSeq=0,inkSeen=0,inkLast='',inkAt=-Infinity,inkView=null;
 let sent=0,seen=0,acked=0,lastAck=-Infinity,lastRx=-Infinity,lastReply=-Infinity,lastTx=-Infinity,lastPayload='',point=null;
 const allowed=()=>!!(Peer&&state?.phone==='approved'&&!state.closed&&now()-verified<AUTH_TIMEOUT);
 const open=()=>allowed()&&channel?.readyState==='open';
 const ready=()=>!!(open()&&now()-(role==='phone'?lastAck:lastRx)<LASER_TIMEOUT);
 const view=()=>({direct:ready(),point:ready()&&point&&point.r===state?.revision&&!state.blank&&!state.pauseUntil&&point.on?{x:point.x,y:point.y}:null});
 function disconnect(delay=0){
  epoch++;const old=pc,dc=channel,ic=inkChannel;pc=null;channel=null;inkChannel=null;inkSeq=inkSeen=0;inkLast='';inkAt=-Infinity;inkView=null;onInk(null);try{ic?.close()}catch{}generation=null;answerSet=false;started=0;
  sent=seen=acked=0;lastAck=lastRx=lastReply=lastTx=-Infinity;lastPayload='';point=null;retryAt=now()+delay;lastSync=-Infinity;
  try{dc?.close()}catch{}try{old?.close()}catch{}onChange();
 }
 function close(){state=null;verified=-Infinity;disconnect()}
 function update(s){
  const was=state;state=s;verified=now();
  if(!allowed()){if(pc||channel)disconnect();return}
  if(inkKey(was)!==inkKey(s)){inkView=null;inkLast='';onInk(null)}
  if(was?.revision!==s.revision||was?.blank!==s.blank){point=null;onChange()}
 }
 function safeSend(packet){
  if(!open()||channel.bufferedAmount>1024)return false;
  try{channel.send(JSON.stringify(packet));return true}catch{return false}
 }
 function attach(dc,owner){
  if(pc!==owner||dc.label!==LABEL||dc.ordered!==false||dc.maxRetransmits!==0||channel){try{dc.close()}catch{}return}
  channel=dc;
  dc.onmessage=e=>{
   if(pc!==owner||channel!==dc||!allowed())return;
   const p=decodeLaser(e.data);if(!p)return;
   if(role==='phone'){
    if(p.t==='ack'&&p.n>acked&&p.n<=sent){acked=p.n;lastAck=now();onChange()}return;
   }
   if(p.t!=='p'||p.n<=seen)return;
   seen=p.n;lastRx=now();point=p.r===state.revision?p:null;
   if(now()-lastReply>=400&&safeSend({t:'ack',n:p.n}))lastReply=now();
   onChange();
  };
  dc.onopen=()=>{if(pc===owner)onChange()};
  dc.onclose=()=>{if(pc===owner)disconnect(RETRY)};
  dc.onerror=()=>{if(pc===owner)disconnect(RETRY)};
 }
 function attachInk(dc,owner){
  if(!annotations||pc!==owner||dc.label!=='cri-ink-v1'||dc.ordered!==true||dc.maxRetransmits!==null||inkChannel){try{dc.close()}catch{}return}
  inkChannel=dc;inkLast='';inkSeen=0;
  dc.onmessage=e=>{
   if(role!=='teacher'||pc!==owner||inkChannel!==dc||!allowed())return;
   const p=decodeInk(e.data);if(!p||p.n<=inkSeen||p.r!==state.revision||p.k!==inkKey(state))return;
   inkSeen=p.n;inkView=p.lines;onInk(inkView);
  };
  dc.onclose=()=>{if(inkChannel===dc){inkChannel=null;inkView=null;onInk(null)}};
  dc.onerror=()=>{try{dc.close()}catch{}};
 }
 function inkReady(){return !!(ready()&&inkChannel?.readyState==='open'&&inkKey(state))}
 function sendInk(lines,version){
  if(role!=='phone'||!inkReady()||inkChannel.bufferedAmount>24000||now()-inkAt<65)return false;
  const k=inkKey(state),key=k+'/'+state.revision+'/'+version;
  if(key===inkLast&&now()-inkAt<1500)return false;
  const valid=normalizeInk(lines);if(!valid)return false;
  try{const raw=JSON.stringify({t:'ink',n:++inkSeq,r:state.revision,k,lines:valid});if(raw.length>18000)return false;inkChannel.send(raw);inkAt=now();inkLast=key;return true}catch{return false}
 }
 function getInk(){return inkReady()?inkView:null}
 function make(gen){
  const conn=new Peer({iceServers});pc=conn;generation=gen;started=now();
  conn.onconnectionstatechange=()=>{if(pc===conn&&['failed','closed'].includes(conn.connectionState))disconnect(RETRY)};
  if(role==='teacher')conn.ondatachannel=e=>e.channel.label==='cri-ink-v1'?attachInk(e.channel,conn):attach(e.channel,conn);
  else{attach(conn.createDataChannel(LABEL,{ordered:false,maxRetransmits:0}),conn);if(annotations)attachInk(conn.createDataChannel('cri-ink-v1',{ordered:true}),conn)}
  return conn;
 }
 async function sync(){
  if(!allowed()||syncing||now()<retryAt)return;
  if(pc&&!ready()&&now()-started>CONNECT_TIMEOUT){disconnect(RETRY);return}
  // Keep the signaling read slow; it is not the coordinate transport.
  if(now()-lastSync<(ready()?2500:750))return;
  if(role==='phone'&&ready())return;
  lastSync=now();syncing=true;let stamp=epoch;
  try{
   if(role==='phone'){
    if(!pc){
     const gen=uuid(),conn=make(gen);
     const sdp=await gather(conn,await conn.createOffer());
     if(stamp!==epoch||!allowed())return;
     await signal('offer',gen,sdp);
    }else if(!answerSet){
     const conn=pc,gen=generation,r=await signal('read',gen,null);
     if(stamp!==epoch||!allowed()||conn!==pc)return;
     if(r?.generation===gen&&validSdp(r.answer)){await conn.setRemoteDescription({type:'answer',sdp:r.answer});if(stamp===epoch)answerSet=true}
    }
   }else{
    const r=await signal('read',null,null);
    if(stamp!==epoch||!allowed())return;
    if(!r){if(pc)disconnect();return}
    if(!validSdp(r.offer)||typeof r.generation!=='string')return;
    if(generation===r.generation)return;
    if(r.answered)return; // Phone will retry with a new generation if its peer is gone.
    if(pc){disconnect();stamp=epoch}
    const conn=make(r.generation);
    await conn.setRemoteDescription({type:'offer',sdp:r.offer});
    const sdp=await gather(conn,await conn.createAnswer());
    if(stamp!==epoch||!allowed()||pc!==conn)return;
    const result=await signal('answer',r.generation,sdp);
    if(stamp===epoch&&!result?.accepted)disconnect(RETRY);
   }
  }catch{if(stamp===epoch)disconnect(RETRY)}
  finally{syncing=false}
 }
 function send(p){
  if(role!=='phone'||!open()||!validRevision(state?.revision))return false;
  const visible=!!p?.on&&!state.blank&&!state.pauseUntil&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
  const payload={r:state.revision,on:visible,x:visible?p.x:0,y:visible?p.y:0};
  const key=JSON.stringify(payload),elapsed=now()-lastTx;
  if((elapsed<31&&visible)||key===lastPayload&&elapsed<LASER_HEARTBEAT&&!(p.repeat&&!visible&&elapsed>=30))return false;
  sent++;if(!safeSend({t:'p',n:sent,...payload})){sent--;return false}
  lastPayload=key;lastTx=now();return true;
 }
 return {update,sync,send,ready,view,close,inkReady,sendInk,getInk};
}
// Interpolate on the projector clock; never rerender the slide for pointer packets.
export function createLaserPainter(element,raf,caf){
 let id=null,current=null,target=null,at=null,tau=45;
 function apply(p){element.hidden=false;element.style.left=p.x*100+'%';element.style.top=p.y*100+'%'}
 function step(t){
  id=null;if(!target||!current)return;
  const dt=at===null?16:Math.min(64,Math.max(1,t-at));at=t;
  const alpha=1-Math.exp(-dt/tau);
  current={x:current.x+(target.x-current.x)*alpha,y:current.y+(target.y-current.y)*alpha};
  const done=Math.hypot(target.x-current.x,target.y-current.y)<.0008;
  if(done)current={...target};apply(current);if(!done)id=raf(step);
 }
 function hide(){if(id!==null)caf(id);id=null;current=target=null;at=null;element.hidden=true}
 function set(p,direct=false){
  if(!p){hide();return}
  tau=direct?24:100;
  if(!current){current=target={...p};apply(current);return}
  if(target?.x===p.x&&target?.y===p.y)return;
  target={...p};if(id===null){at=null;id=raf(step)}
 }
 return {set,close:hide};
}

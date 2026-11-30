// Local presentation host. No cloud, no account login, no persisted session.
import http from 'node:http';
import {networkInterfaces} from 'node:os';
import {randomBytes,randomInt,randomUUID,timingSafeEqual} from 'node:crypto';
import {readFile,realpath,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {newLiveState,startLive,snapshot,command} from './live-core.js';
const root=await realpath(fileURLToPath(new URL('../',import.meta.url)));
const port=Number(process.env.CRI_LIVE_PORT||8781),lan=process.env.CRI_LIVE_LAN==='1';
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid CRI_LIVE_PORT');
const ips=Object.values(networkInterfaces()).flat().filter(x=>x&&x.family==='IPv4'&&!x.internal).map(x=>x.address);
const localHosts=new Set(['127.0.0.1:'+port,'localhost:'+port]),lanHosts=new Set(lan?ips.map(ip=>ip+':'+port):[]);
const urls=[...lanHosts].map(h=>'http://'+h+'/live-companion');
const db=newLiveState();let pin=null,pending=null,controller=null,rate={count:0,until:0},pointerAt=-Infinity,pairRevision=0;
const clock=()=>performance.now();
const secret=()=>randomBytes(32).toString('base64url');
function clearPair(){pin=null;pending=null;controller=null;pointerAt=-Infinity;if(db.session)db.session.pointer=null;pairRevision++}
function expire(now=Date.now()){if((pin&&pin.until<=now)||(pending&&pending.until<=now)||(controller&&(controller.until<=now||controller.absolute<=now)))clearPair()}
const reject=(code,status=400)=>{throw Object.assign(new Error(code),{status,code})};
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const headers={'Cache-Control':'no-store','Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Cross-Origin-Resource-Policy':'same-origin'};
function send(res,status,value){res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value))}
async function readBody(req){if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))reject('json-required',415);if(Number(req.headers['content-length']||0)>8192){req.resume();reject('body-too-large',413)}let n=0;const chunks=[];for await(const chunk of req){n+=chunk.length;if(n>8192)reject('body-too-large',413);chunks.push(chunk)}try{const b=JSON.parse(Buffer.concat(chunks).toString());if(!b||typeof b!=='object'||Array.isArray(b))throw Error();return b}catch{reject('invalid-json')}}
function isLocal(req){return ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&localHosts.has(req.headers.host)}
function localState(){expire();return {...snapshot(db,clock()),pair:{urls,enabled:lan,revision:pairRevision,pin:pin?.value||null,expires:pin?.until||null,pending:!!pending&&!pending.approved,approved:!!pending?.approved,connected:!!controller,online:!!controller&&Date.now()-controller.lastSeen<8000}}}
function remoteState(){const {revision,session:s}=snapshot(db,clock());return {revision,session:s?{id:s.id,index:s.index,count:s.count,blank:s.blank,revealed:s.revealed,elapsed:s.elapsed,timerRunning:s.timerStarted!==null}:null}}
function remoteAuth(req){expire();const given=Buffer.from(req.headers.authorization||''),expected=Buffer.from('Bearer '+(controller?.token||''));if(!controller||!db.session||controller.ip!==req.socket.remoteAddress||given.length!==expected.length||!timingSafeEqual(given,expected))reject('unauthorized',401);controller.lastSeen=Date.now();controller.until=controller.lastSeen+30*60*1000}
function pairGuard(b){if(!db.session||b.sessionId!==db.session.id||b.pairRevision!==pairRevision)reject('stale-pairing',409)}
function pairLimit(now){if(rate.until<=now)rate={count:0,until:now+60000};if(++rate.count>10)reject('rate-limited',429)}
async function api(req,res,route,local){
 if(req.headers['x-learning-live']!=='v1'||req.headers['sec-fetch-site']==='cross-site')reject('client-required',403);
 if(!['GET','POST'].includes(req.method))reject('method',405);
 if(req.method==='POST'&&req.headers.origin!=='http://'+req.headers.host)reject('origin',403);
 const b=req.method==='POST'?await readBody(req):null;expire();
 if(local){
  if(route==='state'&&req.method==='GET')return send(res,200,localState());
  if(!b)reject('method',405);
  if(route==='start'){startLive(db,{id:randomUUID(),lessonId:b.lessonId,count:b.count,courseId:b.courseId,courseVersion:b.courseVersion,language:b.language,fingerprint:b.fingerprint},clock());clearPair()}
  else if(route==='pair-open'){if(!db.session||!lan)reject('lan-disabled');pairGuard(b);clearPair();pin={value:String(randomInt(100000,1000000)),until:Date.now()+120000}}
  else if(route==='approve'){pairGuard(b);if(!pending||pending.approved)reject('no-pending');pending.approved=true;pending.until=Date.now()+120000;pairRevision++}
  else if(route==='revoke'){pairGuard(b);clearPair()}
  else if(route==='command'){command(db,b,clock());if(!db.session)clearPair()}
  else reject('not-found',404);
  return send(res,200,localState());
 }
 if(!lan)reject('lan-disabled',403);
 if(route==='pair'&&b){pairLimit(Date.now());if(!db.session||!pin||pending||b.pin!==pin.value)reject('invalid-pairing',403);pending={ticket:secret(),ip:req.socket.remoteAddress,until:Date.now()+120000,approved:false};pin=null;pairRevision++;return send(res,200,{ticket:pending.ticket})}
 if(route==='pair-cancel'&&b){if(!pending||pending.ip!==req.socket.remoteAddress||b.ticket!==pending.ticket)reject('invalid-ticket',403);clearPair();return send(res,200,{ok:true})}
 if(route==='pair-status'&&b){if(!pending||pending.ip!==req.socket.remoteAddress||b.ticket!==pending.ticket)reject('invalid-ticket',403);if(!pending.approved)return send(res,200,{approved:false,token:null});const now=Date.now();controller={token:secret(),ip:pending.ip,until:now+30*60*1000,absolute:now+8*60*60*1000,lastSeen:now,pointerSeq:0};pending=null;pairRevision++;return send(res,200,{approved:true,token:controller.token})}
 remoteAuth(req);
 if(route==='disconnect'&&b){clearPair();return send(res,200,{ok:true})}
 if(route==='state'&&req.method==='GET')return send(res,200,remoteState());
 if(route==='command'&&b){
  if(!['next','previous','goto','reveal','blank','timer','reset-timer','pointer','pointer-hide'].includes(b.type))reject('forbidden',403);
  const now=clock();
  if(b.type==='pointer'||b.type==='pointer-hide'){
   if(b.sessionId!==db.session.id||b.revision!==db.revision)reject('stale-revision',409);
   if(b.index!==db.session.index||!Number.isSafeInteger(b.pointerSeq)||b.pointerSeq<=controller.pointerSeq)reject('stale-pointer',409);
   if(b.type==='pointer'&&(db.session.blank||!Number.isFinite(b.x)||!Number.isFinite(b.y)||b.x<0||b.x>1||b.y<0||b.y>1))reject('invalid-pointer');
   controller.pointerSeq=b.pointerSeq;
   if(b.type==='pointer'&&now-pointerAt<70)return send(res,200,remoteState());
   if(b.type==='pointer')pointerAt=now;
  }
  command(db,b,now);return send(res,200,remoteState());
 }
 reject('not-found',404);
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
async function serve(req,res,u,local){
 if(!['GET','HEAD'].includes(req.method))reject('method',405);
 const remotePaths={'/live-companion':'server/live-companion.html','/live-companion.js':'server/live-companion.js','/live-client-core.js':'src/live-client-core.js','/styles/tokens.css':'styles/tokens.css','/styles/live.css':'styles/live.css'};
 let name=remotePaths[u.pathname];
 if(!name&&local){if(u.pathname==='/')name='index.html';else if(/^\/(src|styles)\/[A-Za-z0-9_.\/-]+$/.test(u.pathname))name=u.pathname.slice(1)}
 if(!name)reject('not-found',404);
 const candidate=path.resolve(root,name);if(!candidate.startsWith(root+path.sep))reject('not-found',404);
 let actual;try{actual=await realpath(candidate);if(!actual.startsWith(root+path.sep)||actual!==candidate||!(await stat(actual)).isFile())throw Error()}catch{reject('not-found',404)}
 const type=mime[path.extname(actual)];if(!type)reject('not-found',404);
 let data=await readFile(actual);
 if(name==='index.html')data=Buffer.from(data.toString().replace("connect-src 'none'","connect-src 'self'").replace('</head>','<meta name="live-classroom" content="enabled"></head>'));
 res.writeHead(200,{...headers,'Content-Type':type,'Content-Length':data.length});res.end(req.method==='HEAD'?undefined:data);
}
const server=http.createServer(async(req,res)=>{try{
 const local=isLocal(req);
 if(!local&&!lanHosts.has(req.headers.host))reject('host-rejected',403);
 const u=new URL(req.url,'http://local.invalid');
 if(u.pathname.startsWith('/api/live/'))await api(req,res,u.pathname.slice(10),local);else await serve(req,res,u,local);
 }catch(e){if(!res.headersSent)send(res,e.status||(['stale-revision','session-exists','no-session'].includes(e.code)?409:e.code?400:500),{error:e.code||'internal-error'});else res.end()}});
server.requestTimeout=10000;server.headersTimeout=5000;server.keepAliveTimeout=3000;server.maxConnections=80;
server.listen(port,lan?'0.0.0.0':'127.0.0.1',()=>{console.log('Presenter: http://127.0.0.1:'+port);if(lan)console.log('Trusted LAN only (HTTP): '+urls.join(' , '))});

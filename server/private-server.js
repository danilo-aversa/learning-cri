// Optional private pilot. Build dist first. Single-process service; no external runtime dependencies.
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,readFileSync,writeFileSync,renameSync,realpathSync,existsSync,statSync,openSync,closeSync,unlinkSync,chmodSync} from 'node:fs';
import {randomBytes,randomUUID,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import {newClassroomState,ClassroomError,publicUser,createClass,addMember,putBank,publishAssignment,listClasses,classDetail,startAssignment,studentAttempt,submitAssignment,endAssignment,teacherAttempt,gradeAssignment,closeAssignment,resetLearnerPasswordAllowed} from './classroom-core.js';
const root=realpathSync(fileURLToPath(new URL('../',import.meta.url))),dist=realpathSync(path.join(root,'dist'));
const configuredDir=process.env.CRI_DATA_DIR;
if(!configuredDir||!path.isAbsolute(configuredDir))throw Error('Set CRI_DATA_DIR to an absolute private directory outside the repository.');
mkdirSync(configuredDir,{recursive:true,mode:0o700});
const dir=realpathSync(configuredDir);
const contained=(base,p)=>{const rel=path.relative(base,p);return rel===''||!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel)};
if(contained(root,dir)||contained(dir,root))throw Error('CRI_DATA_DIR must be separate from the repository and its parents.');
const host=process.env.CRI_HOST||'127.0.0.1',port=Number(process.env.CRI_PORT||8780),secure=process.env.CRI_SECURE_COOKIE==='1';
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid port');
if(!['127.0.0.1','::1','localhost'].includes(host)&&!secure)throw Error('Non-loopback deployment requires TLS and CRI_SECURE_COOKIE=1.');
const origins=new Set(process.env.CRI_ORIGIN?[new URL(process.env.CRI_ORIGIN).origin]:['http://127.0.0.1:'+port,'http://localhost:'+port,'http://[::1]:'+port]);
if(secure&&![...origins].every(o=>o.startsWith('https://')))throw Error('Secure deployment requires an explicit https CRI_ORIGIN.');
const file=path.join(dir,'state.json'),lock=path.join(dir,'process.lock'),fd=openSync(lock,'wx',0o600);writeFileSync(fd,String(process.pid));closeSync(fd);
process.on('exit',()=>{try{unlinkSync(lock)}catch{}});process.on('SIGINT',()=>process.exit(0));process.on('SIGTERM',()=>process.exit(0));
const safeCode=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/.test(x);
const passwordOk=p=>typeof p==='string'&&p.length>=12&&p.length<=256;
const passwordHash=p=>{const salt=randomBytes(16);return {salt:salt.toString('hex'),hash:scryptSync(p,salt,64).toString('hex')}};
const dummy=passwordHash(randomBytes(24).toString('hex'));
function passwordMatches(p,record){if(typeof p!=='string'||p.length>256)return false;try{return timingSafeEqual(scryptSync(p,Buffer.from(record.salt,'hex'),64),Buffer.from(record.hash,'hex'))}catch{return false}}
function store(state){
 const json=JSON.stringify(state);if(Buffer.byteLength(json)>64*1024*1024)throw new ClassroomError('storage-limit',507);
 const tmp=path.join(dir,'state-'+randomUUID()+'.tmp');
 try{writeFileSync(tmp,json,{mode:0o600,flag:'wx'});renameSync(tmp,file);chmodSync(file,0o600)}catch(e){try{unlinkSync(tmp)}catch{}throw e}
}
let db;
if(existsSync(file)){db=JSON.parse(readFileSync(file,'utf8'));if(db.version!==1||!['users','classes','assignments','attempts','audit'].every(k=>Array.isArray(db[k])))throw Error('Invalid private state');}
else{
 const code=process.env.CRI_TEACHER_CODE||'teacher',password=process.env.CRI_TEACHER_PASSWORD;
 if(!safeCode(code)||!passwordOk(password))throw Error('First run requires a valid teacher code and a password of 12–256 characters.');
 db=newClassroomState();db.users.push({id:randomUUID(),code,role:'teacher',password:passwordHash(password)});store(db);
}
delete process.env.CRI_TEACHER_PASSWORD;
const sessions=new Map(),loginRates=new Map(),ttl=8*60*60*1000,digest=t=>createHash('sha256').update(t).digest('hex');
const cookieName='cri_private_session';
const tokenFrom=req=>{const value=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);return value&&/^[A-Za-z0-9_-]{43}$/.test(value)?value:null};
const sessionCookie=(token,maxAge)=>cookieName+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(secure?'; Secure':'');
function authenticate(req){const token=tokenFrom(req),key=token?digest(token):null,s=key?sessions.get(key):null;if(!s||s.expires<=Date.now()){if(key)sessions.delete(key);return null}return db.users.find(u=>u.id===s.userId)||null}
function revokeUser(id){for(const [key,s] of sessions)if(s.userId===id)sessions.delete(key)}
setInterval(()=>{const now=Date.now();for(const [k,s] of sessions)if(s.expires<=now)sessions.delete(k);for(const [k,r] of loginRates)if(r.until<=now)loginRates.delete(k)},60000).unref();
function respond(res,status,data,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin',...headers});res.end(JSON.stringify(data))}
function reject(code,status=400){throw new ClassroomError(code,status)}
async function body(req){
 if(!(req.headers['content-type']||'').startsWith('application/json'))reject('json-required',415);
 const chunks=[];let n=0;for await(const chunk of req){n+=chunk.length;if(n>8*1024*1024)reject('body-too-large',413);chunks.push(chunk)}
 try{const b=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!b||typeof b!=='object'||Array.isArray(b))throw Error();return b}catch{reject('invalid-json')}
}
function transaction(fn){const next=JSON.parse(JSON.stringify(db)),result=fn(next);if(JSON.stringify(next)!==JSON.stringify(db)){store(next);db=next}return result}
function guard(req){if(req.headers['x-learning-cri']!=='private-v1')reject('client-header-required',403);if(req.headers.origin&&!origins.has(req.headers.origin)||req.headers['sec-fetch-site']==='cross-site')reject('origin-rejected',403)}
async function api(req,res,url){
 guard(req);const method=req.method,parts=url.pathname.slice('/api/assessment/'.length).split('/').filter(Boolean).map(decodeURIComponent),action=parts[0];
 if(method==='GET'&&action==='me'&&parts.length===1){const u=authenticate(req);return respond(res,200,{user:u?publicUser(u):null})}
 if(method==='POST'&&action==='login'&&parts.length===1){
  const b=await body(req),ip=req.socket.remoteAddress||'unknown',now=Date.now(),rate=loginRates.get(ip);
  if(rate&&rate.until>now&&rate.count>=12)reject('rate-limited',429);
  const entry=rate&&rate.until>now?rate:{count:0,until:now+600000};entry.count++;loginRates.set(ip,entry);
  const user=safeCode(b.code)?db.users.find(u=>u.code.toLowerCase()===b.code.toLowerCase()):null,ok=passwordMatches(b.password,user?.password||dummy);
  if(!user||!ok)reject('invalid-credentials',401);
  loginRates.delete(ip);const previous=tokenFrom(req);if(previous)sessions.delete(digest(previous));
  if(sessions.size>=5000)reject('session-limit',503);
  const token=randomBytes(32).toString('base64url');sessions.set(digest(token),{userId:user.id,expires:now+ttl});
  return respond(res,200,{user:publicUser(user)},{'Set-Cookie':sessionCookie(token,ttl/1000)});
 }
 if(method==='POST'&&action==='logout'&&parts.length===1){const token=tokenFrom(req);if(token)sessions.delete(digest(token));return respond(res,200,{ok:true},{'Set-Cookie':sessionCookie('',0)})}
 const b=method==='POST'?await body(req):null,actor=authenticate(req);
 if(!actor)reject('unauthorized',401);
 if(method==='POST'&&action==='password'&&parts.length===1){
  if(!passwordMatches(b.current,actor.password)||!passwordOk(b.next))reject('invalid-password');
  transaction(d=>{d.users.find(u=>u.id===actor.id).password=passwordHash(b.next)});revokeUser(actor.id);return respond(res,200,{ok:true},{'Set-Cookie':sessionCookie('',0)});
 }
 let result;
 if(action==='classes'){
  if(method==='GET'&&parts.length===1)result=listClasses(db,actor);
  else if(method==='POST'&&parts.length===1)result=transaction(d=>createClass(d,actor,{id:randomUUID(),name:b.name,courseId:b.courseId,courseVersion:b.courseVersion}));
  else if(method==='GET'&&parts.length===2)result=classDetail(db,actor,parts[1]);
  else if(method==='POST'&&parts.length===3&&parts[2]==='bank')result=transaction(d=>putBank(d,actor,parts[1],b));
  else if(method==='POST'&&parts.length===3&&parts[2]==='members'){
   if(actor.role!=='teacher')reject('forbidden',403);if(!safeCode(b.code))reject('invalid-code');
   const password=randomBytes(18).toString('base64url');
   result=transaction(d=>{if(d.users.some(u=>u.code.toLowerCase()===b.code.toLowerCase()))reject('duplicate-code',409);const user={id:randomUUID(),code:b.code,role:'student',password:passwordHash(password)};d.users.push(user);return {user:addMember(d,actor,parts[1],user),password}});
  }else if(method==='POST'&&parts.length===4&&parts[2]==='reset'){
   const password=randomBytes(18).toString('base64url'),id=parts[3];
   result=transaction(d=>{const u=resetLearnerPasswordAllowed(d,actor,parts[1],id);if(!u)reject('not-found',404);u.password=passwordHash(password);return {user:publicUser(u),password}});revokeUser(id);
  }else if(method==='POST'&&parts.length===3&&parts[2]==='assignments')result=transaction(d=>publishAssignment(d,actor,parts[1],{id:randomUUID(),name:b.name,config:b.config}));
  else reject('not-found',404);
 }else if(action==='assignments'&&method==='POST'&&parts.length===3){
  if(parts[2]==='start')result=transaction(d=>startAssignment(d,actor,parts[1],randomUUID()));
  else if(parts[2]==='close')result=transaction(d=>closeAssignment(d,actor,parts[1],{release:b.release===true}));
  else reject('not-found',404);
 }else if(action==='attempts'){
  const id=parts[1];
  if(method==='GET'&&parts.length===2)result=transaction(d=>actor.role==='teacher'?teacherAttempt(d,actor,id):studentAttempt(d,actor,id));
  else if(method==='POST'&&parts.length===3&&parts[2]==='answer')result=transaction(d=>submitAssignment(d,actor,id,b));
  else if(method==='POST'&&parts.length===3&&parts[2]==='finish')result=transaction(d=>endAssignment(d,actor,id));
  else if(method==='POST'&&parts.length===3&&parts[2]==='grade')result=transaction(d=>gradeAssignment(d,actor,id,b));
  else reject('not-found',404);
 }else reject('not-found',404);
 respond(res,200,result);
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8','.woff2':'font/woff2'};
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
function staticFile(req,res,url){
 if(!['GET','HEAD'].includes(req.method))return respond(res,405,{error:'method-not-allowed'});
 const requested=decodeURIComponent(url.pathname)==='/'?'index.html':decodeURIComponent(url.pathname).replace(/^\/+/,'');
 const candidate=path.resolve(dist,requested);if(!contained(dist,candidate)||!existsSync(candidate))return respond(res,404,{error:'not-found'});
 const actual=realpathSync(candidate);if(!contained(dist,actual)||!statSync(actual).isFile())return respond(res,404,{error:'not-found'});
 const ext=path.extname(actual);if(!Object.hasOwn(mime,ext))return respond(res,404,{error:'not-found'});
 let bytes=readFileSync(actual);
 if(actual===path.join(dist,'index.html'))bytes=Buffer.from(bytes.toString('utf8').replace("connect-src 'none'","connect-src 'self'").replace('</head>','<meta name="private-classroom" content="enabled"></head>'));
 res.writeHead(200,{'Content-Type':mime[ext],'Content-Length':bytes.length,'Cache-Control':'no-store','Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Cross-Origin-Resource-Policy':'same-origin'});
 res.end(req.method==='HEAD'?undefined:bytes);
}
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://local.invalid');if(url.pathname.startsWith('/api/assessment/'))await api(req,res,url);else staticFile(req,res,url)}catch(e){if(!res.headersSent)respond(res,e instanceof ClassroomError?e.status:500,{error:e instanceof ClassroomError?e.code:'internal-error'});else res.end()}});
server.requestTimeout=30000;server.headersTimeout=10000;
server.listen(port,host,()=>console.log('Learning CRI private pilot listening on '+host+':'+port));

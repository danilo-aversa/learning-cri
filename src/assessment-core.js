import {selectDistinctQuestions} from './question-bank-core.js?v=qb1';
// Learning CRI assessment domain. Pure, dependency-free; browser and Node compatible.
export const MODES=['training','verification','exam','recovery','review','adaptive','challenge','diagnostic'];
export const TYPES=['single','multiple','boolean','ordering','matching','completion','scenario','visual','open'];
export const COGNITIVE=['recall','understand','apply','analyse','evaluate','create'];
export const IMPORTANCE=['secondary','ordinary','fundamental','critical'];
export const PROFILES=Object.freeze({
 easy:{min:1,max:2,options:3,seconds:0,totalSeconds:0,errorPercent:100,hints:true,revisit:true,skip:true},
 normal:{min:1,max:3,options:4,seconds:90,totalSeconds:0,errorPercent:30,hints:false,revisit:true,skip:true},
 hard:{min:2,max:4,options:4,seconds:60,totalSeconds:0,errorPercent:20,hints:false,revisit:true,skip:true},
 expert:{min:3,max:5,options:5,seconds:45,totalSeconds:0,errorPercent:10,hints:false,revisit:false,skip:false},
 extreme:{min:4,max:5,options:6,seconds:30,totalSeconds:0,errorPercent:5,hints:false,revisit:false,skip:false}
});
const clone=x=>JSON.parse(JSON.stringify(x));
const int=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const text=x=>typeof x==='string'&&x.trim().length>0;
const bilingual=x=>x&&text(x.it)&&text(x.en);
const unique=x=>new Set(x).size===x.length;
const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,100}$/.test(x);
export const localize=(v,lang='it')=>typeof v==='string'?v:v?.[lang]??v?.it??'';
export function shuffle(items,rng=Math.random){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
export function questionErrors(q){
 const e=[];if(!q||!validId(q.id))return ['id'];
 if(!int(q.revision,1,100000))e.push('revision');
 if(!TYPES.includes(q.type))e.push('type');
 if(!bilingual(q.prompt))e.push('prompt');
 if(!validId(q.objective)||!text(q.topic))e.push('objective');
 if(!int(q.difficulty,1,5))e.push('difficulty');
 if(!COGNITIVE.includes(q.cognitive))e.push('cognitive');
 if(!IMPORTANCE.includes(q.importance))e.push('importance');
 if(!int(q.weight,1,100)||!int(q.expectedSeconds,0,3600))e.push('weight/time');
 if(!['draft','review','published','archived'].includes(q.status))e.push('status');
 if(!bilingual(q.explanation)||!text(q.source))e.push('explanation/source');
 if(['single','multiple','boolean','scenario','visual','ordering','matching'].includes(q.type)){
  if(!Array.isArray(q.options)||q.options.length<2||q.options.length>12||!q.options.every(o=>validId(o?.id)&&bilingual(o.label))||!unique(q.options.map(o=>o.id))||!['it','en'].every(l=>unique(q.options.map(o=>o.label[l].trim().toLocaleLowerCase(l)))))e.push('options');
  else if(q.type==='matching'){
   if(!Array.isArray(q.pairs)||q.pairs.length<2||!q.pairs.every(p=>validId(p.id)&&bilingual(p.label)&&q.options.some(o=>o.id===p.answer))||!unique(q.pairs.map(p=>p.id))||!unique(q.pairs.map(p=>p.answer)))e.push('pairs');
  }else if(!Array.isArray(q.correct)||!unique(q.correct)||!q.correct.every(id=>q.options.some(o=>o.id===id))||
   (q.type==='multiple'?q.correct.length<2||q.correct.length>=q.options.length:q.type==='ordering'?q.correct.length!==q.options.length:q.correct.length!==1))e.push('correct');
  if(q.type==='boolean'&&q.options?.length!==2)e.push('boolean');
 }else if(q.type==='completion'){
  if(!q.accepted||!['it','en'].every(l=>Array.isArray(q.accepted[l])&&q.accepted[l].length&&q.accepted[l].every(text)))e.push('accepted');
 }else if(q.type==='open'&&!bilingual(q.rubric))e.push('rubric');
 if(q.type==='visual'&&(!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(q.image||'')||q.image.length>350000||!bilingual(q.alt)))e.push('image/alt');
 return e;
}
export function questionTopics(q){return [...new Set([q.topic||q.objective,...(Array.isArray(q.tags)?q.tags:[])].filter(text))]}
const topicKey=v=>v.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
const hasTopic=(q,topics)=>questionTopics(q).some(t=>topics.has(topicKey(t)));
export function legacyBank(course){
 return course.questions.map(q=>{
  const c=course.concepts.find(c=>c.id===q.concept),overlays=[course.readerPilot,...Object.values(course.readerLessons||{})].filter(Boolean);
  const overlay=overlays.find(p=>p.steps?.some(s=>s.question===q.id||s.recovery?.question===q.id||s.questions?.includes(q.id)));
  const lesson=course.lessons.find(l=>l.id===overlay?.lessonId||l.blocks?.some(b=>b.ref===q.id));
  const options=q.options.map((label,i)=>({id:'o'+i,label}));
  return {id:q.id,revision:1,type:'single',prompt:q.prompt,options,correct:['o'+q.correct],objective:q.concept||q.moduleId||q.id,topic:q.tags?.[0]||q.concept||q.moduleId||q.id,...(Array.isArray(q.tags)?{tags:[...q.tags]}:{}),moduleId:q.moduleId||lesson?.moduleId||'',lessonId:lesson?.id||'',difficulty:1,cognitive:'recall',importance:'ordinary',weight:1,expectedSeconds:0,source:c?.source||'legacy',explanation:q.explanation||c?.text||q.options[q.correct],status:'published',estimated:true};
 });
}
export function bankFor(course,overrides=[]){const m=new Map(legacyBank(course).map(q=>[q.id,q]));for(const q of overrides)if(!questionErrors(q).length)m.set(q.id,q);return [...m.values()]}
export function configuration(input={}){
 const p={...PROFILES.normal,...input};
 if(!MODES.includes(p.mode)||!int(p.count,1,200)||!int(p.min,1,5)||!int(p.max,p.min,5)||!int(p.options,2,12)||!int(p.seconds,0,3600)||!int(p.totalSeconds,0,14400)||!int(p.errorPercent,0,100))throw new Error('invalid-config');
 for(const k of ['hints','revisit','skip','stopOnErrors','criticalGate','confidence','strictOptions'])p[k]=p[k]===true;
 if(!['none','immediate','final'].includes(p.feedback))p.feedback=p.mode==='training'||p.mode==='recovery'||p.mode==='review'?'immediate':'final';
 if(p.feedback==='immediate')p.revisit=false;
 if(['exam','verification','diagnostic'].includes(p.mode)){p.hints=false;p.feedback='final'}
 if(p.feedback==='immediate')p.revisit=false;
 if(p.stopOnErrors||p.mode==='adaptive'||!p.skip)p.revisit=false;
 p.moduleId=p.moduleId||'';p.lessonId=p.lessonId||'';
 p.topics=Array.isArray(p.topics)?p.topics.filter(text):[];
 p.types=Array.isArray(p.types)?p.types.filter(t=>TYPES.includes(t)):[...TYPES];
 p.quotas=p.quotas&&typeof p.quotas==='object'?Object.fromEntries(Object.entries(p.quotas).filter(([k,v])=>validId(k)&&int(v,1,200))):{};
 return p;
}
export function attempts(sessions){return sessions.flatMap(s=>s.items.flatMap((q,i)=>{const a=s.answers[i];return a&&a.status!=='skipped'?[{...a,q,mode:s.config.mode,sessionId:s.id}]:[]}))}
export function mastery(sessions,bank,now=Date.now()){
 const eligible=attempts(sessions).filter(a=>a.status==='graded'&&!a.hints&&!a.revealedBefore&&bank.some(q=>q.id===a.q.id&&q.revision===a.q.revision));
 const objectives=[...new Set(bank.filter(q=>q.status==='published').map(q=>q.objective))];
 return objectives.map(objective=>{
  const all=eligible.filter(a=>a.q.objective===objective).sort((a,b)=>a.at-b.at);
  const first=new Map(),latest=new Map();
  for(const a of all){const k=a.q.id+'@'+a.q.revision;if(!first.has(k))first.set(k,a);latest.set(k,a)}
  const evidence=[...latest.values()],n=evidence.length;
  const accuracy=n?evidence.reduce((v,a)=>v+a.credit,0)/n:null;
  const retained=evidence.filter(a=>a.at-first.get(a.q.id+'@'+a.q.revision).at>=7*86400000);
  const fresh=evidence.filter(a=>now-a.at<=30*86400000);
  const firstAccuracy=n?[...first.values()].reduce((v,a)=>v+a.credit,0)/n:null;
  const retention=retained.length?retained.reduce((v,a)=>v+a.credit,0)/retained.length:null;
  const independent=n>=3;const last=n?Math.max(...evidence.map(a=>a.at)):null;
  return {objective,n,accuracy,firstAccuracy,retention,last,due:last===null||now-last>=7*86400000,coverage:Math.min(1,n/Math.max(1,bank.filter(q=>q.objective===objective&&q.status==='published').length)),state:!independent?'insufficient':accuracy>=.85&&fresh.length>=2?'consolidated':accuracy>=.65?'developing':'weak'};
 });
}
export function generate(bank,input,sessions=[],rng=Math.random,now=Date.now()){
 const config=configuration(input),m=new Map(mastery(sessions,bank,now).map(x=>[x.objective,x])),topics=new Set(config.topics.map(topicKey));
 let pool=shuffle(bank.filter(q=>q.status==='published'&&!questionErrors(q).length&&q.difficulty>=config.min&&q.difficulty<=config.max&&(!config.moduleId||q.moduleId===config.moduleId)&&(!config.lessonId||q.lessonId===config.lessonId)&&(!topics.size||hasTopic(q,topics))&&config.types.includes(q.type)&&(!config.strictOptions||!['single','scenario','visual','multiple'].includes(q.type)||q.options.length>=config.options&&(q.type!=='multiple'||q.correct.length<config.options))),rng);
 if(['recovery','adaptive','review'].includes(config.mode))pool.sort((a,b)=>{
  const priority=q=>{const x=m.get(q.objective);return config.mode==='review'?(x?.due?2:0)+(x?.n?1:0):x?.state==='weak'?4:x?.state==='insufficient'?3:x?.due?2:1};
  return priority(b)-priority(a);
 });
 const items=selectDistinctQuestions(pool,config.count,config.quotas).map(q=>present(q,config,rng));
 if(!items.length)throw new Error('empty-pool');
 return {config,items,shortfall:config.count-items.length};
}
export function present(q,config,rng=Math.random){
 const item=clone(q);if(!item.options)return item;
 if(['single','multiple','scenario','visual'].includes(item.type)){
  const right=item.options.filter(o=>item.correct.includes(o.id)),wrong=shuffle(item.options.filter(o=>!item.correct.includes(o.id)),rng);
  item.options=shuffle([...right,...wrong.slice(0,Math.max(1,config.options-right.length))],rng);
 }else item.options=shuffle(item.options,rng);
 return item;
}
export function createSession(g,id,now=Date.now()){
 return {id,createdAt:now,startedAt:null,openedAt:null,elapsed:{},index:0,skipped:{},answers:{},drafts:{},hints:{},changes:{},config:clone(g.config),items:clone(g.items),status:'ready',shortfall:g.shortfall};
}
export function enter(s,now=Date.now()){if(s.status==='ready'){s.status='active';s.startedAt=now}if(s.status==='active'&&s.openedAt===null)s.openedAt=now;return s}
export function elapsed(s,now=Date.now()){return (s.elapsed[s.index]||0)+(s.openedAt===null?0:Math.max(0,now-s.openedAt))}
export function remaining(s,now=Date.now()){
 const a=s.config.seconds&&!s.answers[s.index]?Math.max(0,s.config.seconds*1000-elapsed(s,now)):Infinity;
 const b=s.config.totalSeconds&&s.startedAt!==null?Math.max(0,s.config.totalSeconds*1000-(now-s.startedAt)):Infinity;
 return Math.min(a,b);
}
function closeClock(s,now){s.elapsed[s.index]=elapsed(s,now);s.openedAt=null}
export function draft(s,value){if(s.status!=='active'||s.answers[s.index]&&(!s.config.revisit||s.answers[s.index].status==='timeout'))return;const i=s.index;if(Object.hasOwn(s.drafts,i)&&JSON.stringify(s.drafts[i])!==JSON.stringify(value))s.changes[i]=(s.changes[i]||0)+1;s.drafts[i]=clone(value)}
export function hint(s){if(s.status!=='active'||!s.config.hints||!s.items[s.index].hint||s.answers[s.index])return false;s.hints[s.index]=(s.hints[s.index]||0)+1;return true}
const norm=(s,l)=>String(s).normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase(l);
// Reject malformed responses without turning them into scored learner errors.
export function validResponse(q,value){
 if(!q)return false;
 if(q.type==='completion'||q.type==='open')return typeof value==='string'&&value.trim().length>0;
 const allowed=new Set(q.options?.map(o=>o.id)||[]);
 if(q.type==='matching')return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===q.pairs.length&&q.pairs.every(p=>Object.hasOwn(value,p.id)&&allowed.has(value[p.id]));
 if(q.type==='ordering'||q.type==='multiple')return Array.isArray(value)&&value.length>0&&unique(value)&&value.every(v=>allowed.has(v))&&(q.type!=='ordering'||value.length===allowed.size);
 return allowed.has(value);
}
export function totalExpired(s,now=Date.now()){return s.config.totalSeconds>0&&s.startedAt!==null&&now-s.startedAt>=s.config.totalSeconds*1000}
export function grade(q,value,lang='it'){
 if(q.type==='open')return {status:'pending',credit:null};
 let correct=false;
 if(q.type==='completion')correct=q.accepted[lang]?.some(v=>norm(v,lang)===norm(value,lang))||false;
 else if(q.type==='matching')correct=q.pairs.every(p=>value?.[p.id]===p.answer);
 else if(q.type==='ordering')correct=Array.isArray(value)&&JSON.stringify(value)===JSON.stringify(q.correct);
 else if(q.type==='multiple')correct=Array.isArray(value)&&unique(value)&&value.length===q.correct.length&&q.correct.every(id=>value.includes(id));
 else correct=q.correct[0]===value;
 return {status:'graded',credit:correct?1:0};
}
export function submit(s,value,{lang='it',confidence=null,now=Date.now(),timeout=false}={}){
 if(s.status!=='active')return false;
 const i=s.index,q=s.items[i],previous=s.answers[i],expired=totalExpired(s,now);
 // Do not replace a confirmed answer when the overall deadline expires.
 if(expired&&previous){finish(s,now,'time-limit');return true}
 if(previous&&(!s.config.revisit||previous.status==='timeout'||timeout))return false;
 timeout=timeout||remaining(s,now)<=0;
 if(!timeout&&!validResponse(q,value))return false;
 const result=timeout?{status:'timeout',credit:0}:grade(q,value,lang);
 closeClock(s,now);
 if(s.skipped)delete s.skipped[i];
 s.answers[i]={...result,value:timeout?null:clone(value),lang,confidence:int(confidence,1,5)?confidence:null,hints:s.hints[i]||0,changes:s.changes[i]||0,ms:s.elapsed[i],at:now,revealedBefore:!!s.answers[i]&&s.config.feedback==='immediate',timedOut:timeout};
 if(expired)finish(s,now,'time-limit');
 else if(s.config.stopOnErrors&&summary(s).errors>allowedErrors(s))finish(s,now,'error-limit');
 else if(s.config.mode==='adaptive'&&result.status==='graded')adaptNext(s,result.credit);
 return true;
}
export function allowedErrors(s){return Math.floor(s.items.length*s.config.errorPercent/100)}
// Visiting a question is distinct from changing a graded answer.
export function canMove(s,index){
 if(s.status!=='active'||!int(index,0,s.items.length-1)||index===s.index)return false;
 if(!s.answers[s.index]&&!s.config.skip)return false;
 if(index===s.index+1)return true;
 if(!s.config.skip)return false;
 if(s.config.mode==='adaptive'||s.config.stopOnErrors)return !!s.answers[index]||s.skipped?.[index]!==undefined;
 return true;
}
export function move(s,index,now=Date.now()){
 if(!canMove(s,index))return false;
 if(!s.answers[s.index])markSkipped(s,now);
 closeClock(s,now);s.index=index;s.openedAt=now;return true;
}
// Prefer the next unanswered question and wrap around before finishing.
export function nextUnanswered(s){
 for(let offset=1;offset<s.items.length;offset++){const i=(s.index+offset)%s.items.length;if(!s.answers[i]&&canMove(s,i))return i}
 return null;
}
// Explicit skips remain revisitable until a response is submitted.
export function markSkipped(s,now=Date.now()){
 if(s.status!=='active'||!s.config.skip||s.answers[s.index])return false;
 (s.skipped||={})[s.index]=now;return true;
}
export function questionProgress(s,i){
 const a=s.answers[i],current=s.status==='active'&&i===s.index;
 if(a?.status==='skipped'||!a&&s.skipped?.[i]!==undefined&&!current)return 'skipped';
 if(a){
  // A simulation must not reveal correctness before completion.
  if(s.status!=='finished'&&s.config.feedback!=='immediate')return 'recorded';
  if(a.status==='pending')return 'recorded';
  return a.credit===1?'correct':'incorrect';
 }
 return current?'current':'unanswered';
}
export function finish(s,now=Date.now(),reason='completed'){
 if(s.status!=='active')return false;
 closeClock(s,now);s.status='finished';s.finishedAt=now;s.reason=reason;
 for(let i=0;i<s.items.length;i++)if(!s.answers[i])s.answers[i]={status:'skipped',credit:0,value:null,ms:s.elapsed[i]||0,hints:s.hints[i]||0,changes:s.changes[i]||0,at:now};
 return true;
}
export function manualGrade(s,index,credit,feedback=''){
 const a=s.answers[index];if(s.status!=='finished'||!a||!['pending','graded'].includes(a.status)||s.items[index].type!=='open'||![0,.5,1].includes(credit))return false;
 Object.assign(a,{status:'graded',credit,manualFeedback:String(feedback)});return true;
}
export function summary(s){
 let score=0,total=0,errors=0,pending=0,critical=0,answered=0;
 s.items.forEach((q,i)=>{total+=q.weight;const a=s.answers[i];if(!a)return;if(a.status==='pending'){pending++;answered++;return}if(a.status!=='skipped')answered++;score+=(a.credit||0)*q.weight;if(a.credit!==1){errors++;if(q.importance==='critical')critical++}});
 return {score,total,errors,pending,critical,answered,percent:total?Math.round(score/total*100):0,passed:s.status!=='finished'||pending?null:errors<=allowedErrors(s)&&(!s.config.criticalGate||!critical)};
}
export function questionAnalytics(sessions){
 const groups=new Map();
 for(const a of attempts(sessions).filter(a=>a.status==='graded')){
  const key=a.q.id+'@'+a.q.revision+':'+a.q.options?.length+':'+a.mode;
  const g=groups.get(key)||{id:a.q.id,revision:a.q.revision,options:a.q.options?.length||0,mode:a.mode,n:0,correct:0,ms:0,timedN:0,choices:{}};
  g.n++;g.correct+=a.credit;if(Number.isFinite(a.ms)){g.ms+=a.ms;g.timedN++;}for(const choice of Array.isArray(a.value)?a.value:[a.value])if(typeof choice==='string'&&a.q.options?.some(o=>o.id===choice))g.choices[choice]=(g.choices[choice]||0)+1;
  groups.set(key,g);
 }
 return [...groups.values()].map(g=>({...g,accuracy:g.correct/g.n,meanMs:g.timedN?g.ms/g.timedN:null,review:g.n>=20&&g.correct/g.n<.3}));
}

export function adaptNext(s,credit){
 const i=s.index+1;if(i>=s.items.length||s.config.mode!=='adaptive')return false;
 const current=s.items[s.index],target=Math.max(s.config.min,Math.min(s.config.max,current.difficulty+(credit===1?1:-1)));
 if(s.answers[i]||Object.hasOwn(s.drafts,i)||Object.hasOwn(s.elapsed,i)||s.skipped?.[i]!==undefined)return false;
 let best=i,rank=-Infinity;
 for(let j=i;j<s.items.length;j++){if(s.answers[j]||Object.hasOwn(s.drafts,j)||Object.hasOwn(s.elapsed,j)||s.skipped?.[j]!==undefined)continue;const q=s.items[j],v=(q.objective===current.objective&&credit!==1?3:0)-Math.abs(q.difficulty-target);if(v>rank){rank=v;best=j}}
 if(best!==i){[s.items[i],s.items[best]]=[s.items[best],s.items[i]];return true}return false;
}
export function legacyObservation(course,question,index,{lessonId='',mode='training',at=Date.now(),id,lang='it',order}={}){
 const q=legacyBank(course).find(x=>x.id===question.id);
 if(!q||!Number.isInteger(index)||!q.options[index])return null;
 q.lessonId=lessonId||q.lessonId;
 if(Array.isArray(order)&&order.length===q.options.length&&unique(order)&&order.every(i=>int(i,0,q.options.length-1)))q.options=order.map(i=>q.options[i]);
 const s=createSession({config:configuration({mode,count:1,seconds:0,totalSeconds:0,errorPercent:100,options:q.options.length}),items:[q],shortfall:0},id,at);
 s.startedAt=at;s.finishedAt=at;s.status='finished';s.reason='reader';s.answers[0]={...grade(q,'o'+index,lang),value:'o'+index,lang,confidence:null,hints:0,changes:null,ms:null,at,revealedBefore:false};return s;
}
export function profileMetrics(sessions,bank,now=Date.now()){
 const a=attempts(sessions),graded=a.filter(x=>x.status==='graded'),timed=graded.map(x=>x.ms).filter(Number.isFinite).sort((a,b)=>a-b),objectives=mastery(sessions,bank,now);
 const average=rows=>rows.length?rows.reduce((n,x)=>n+x.credit,0)/rows.length:null;
 const by=key=>[...new Set(graded.map(x=>x.q[key]))].map(value=>{const rows=graded.filter(x=>x.q[key]===value);return {value,n:rows.length,accuracy:average(rows)}});
 const confidence=graded.filter(x=>Number.isInteger(x.confidence)),retained=objectives.filter(x=>x.retention!==null);
 return {attempts:a.length,graded:graded.length,accuracy:average(graded),autonomy:graded.length?graded.filter(x=>!x.hints).length/graded.length:null,coverage:objectives.length?objectives.filter(x=>x.n).length/objectives.length:null,retention:retained.length?retained.reduce((n,x)=>n+x.retention,0)/retained.length:null,medianMs:timed.length?(timed[Math.floor((timed.length-1)/2)]+timed[Math.ceil((timed.length-1)/2)])/2:null,confidence:confidence.length?confidence.reduce((n,x)=>n+x.confidence,0)/confidence.length:null,highConfidenceErrors:confidence.filter(x=>x.confidence>=4&&x.credit!==1).length,byCognitive:by('cognitive'),byDifficulty:by('difficulty'),byType:by('type')};
}
export function validSession(s){
 if(!s||!validId(s.id)||s.status!=='finished'||!Number.isFinite(s.createdAt)||!Array.isArray(s.items)||!s.items.length||s.items.length>200||!s.items.every(q=>!questionErrors(q).length)||!s.answers||typeof s.answers!=='object')return false;
 try{configuration(s.config)}catch{return false}
 return !Array.isArray(s.answers)&&Object.keys(s.answers).length===s.items.length&&s.items.every((q,i)=>{
  const a=s.answers[i];if(!a||!['graded','pending','skipped','timeout'].includes(a.status)||!Number.isFinite(a.at)||a.ms!=null&&(!Number.isFinite(a.ms)||a.ms<0))return false;
  if(a.status==='skipped'||a.status==='timeout')return a.credit===0&&a.value===null;
  if(!validResponse(q,a.value))return false;
  if(a.status==='pending')return q.type==='open'&&a.credit===null;
  if(q.type==='open')return [0,.5,1].includes(a.credit);
  return a.credit===grade(q,a.value,a.lang==='en'?'en':'it').credit;
 });
}


// Learner presets are a thin layer on the existing engine. Advanced configuration
// and private assignments retain their strict authored difficulty filters.
export function guidedConfig(mode,profile){
 if(!['training','exam'].includes(mode)||!Object.hasOwn(PROFILES,profile))throw new Error('invalid-guided-preset');
 return configuration({...PROFILES[profile],mode,count:mode==='exam'?30:10,
  errorPercent:mode==='exam'&&profile==='easy'?40:PROFILES[profile].errorPercent,
  feedback:mode==='exam'?'final':'immediate',hints:mode==='training'&&PROFILES[profile].hints,
  types:TYPES.filter(t=>t!=='open'),guided:true,guidedProfile:profile});
}
export function generateGuided(bank,mode,profile,sessions=[],rng=Math.random,now=Date.now(),scope={}){
 const config={...guidedConfig(mode,profile),moduleId:scope.moduleId||'',lessonId:scope.lessonId||''};
 const pool=bank.filter(q=>q.status==='published'&&!questionErrors(q).length&&config.types.includes(q.type)&&(!config.moduleId||q.moduleId===config.moduleId)&&(!config.lessonId||q.lessonId===config.lessonId));
 const matching=pool.filter(q=>q.difficulty>=config.min&&q.difficulty<=config.max);
 if(matching.length)return generate(matching,config,sessions,rng,now);
 // Older packages have no authored level. Never reclassify them as difficult.
 // If no authored item matches, retain the preset's time/options/error rules
 // and explicitly mark the provisional item selection.
 const legacy=pool.filter(q=>q.estimated===true);
 if(!legacy.length)throw new Error('empty-pool');
 return generate(legacy,{...config,min:1,max:5,guidedFallback:true},sessions,rng,now);
}


// Counts for the learner-facing report are item counts, never weighted points.
export function resultDetails(s){
 const m=summary(s),groups=new Map(),counts={correct:0,incorrect:0,skipped:0,pending:0,partial:0,timeout:0};
 let timed=0,ms=0;
 for(const [i,q] of s.items.entries()){
  const a=s.answers[i],state=!a||a.status==='skipped'?'skipped':a.status==='pending'?'pending':a.credit===1?'correct':'incorrect';
  counts[state]++;
  if(a?.status==='timeout')counts.timeout++;
  if(a?.credit===.5)counts.partial++;
  if(a&&state!=='skipped'&&Number.isFinite(a.ms)&&a.ms>=0){timed++;ms+=a.ms}
  const key=q.topic||q.objective;
  if(!groups.has(key))groups.set(key,{topic:key,total:0,correct:0,incorrect:0,skipped:0,pending:0,lessons:[]});
  const g=groups.get(key);g.total++;g[state]++;
  if((state==='incorrect'||state==='skipped')&&q.lessonId&&!g.lessons.includes(q.lessonId))g.lessons.push(q.lessonId);
 }
 const elapsedMs=s.reason!=='reader'&&Number.isFinite(s.startedAt)&&Number.isFinite(s.finishedAt)&&s.finishedAt>=s.startedAt?s.finishedAt-s.startedAt:null;
 return {...m,...counts,questions:s.items.length,elapsedMs,meanMs:timed?ms/timed:null,
  topics:[...groups.values()].sort((a,b)=>(b.incorrect+b.skipped)-(a.incorrect+a.skipped)||a.topic.localeCompare(b.topic))};
}
// Reader observations are evidence, not standalone test attempts.
export function learnerTests(sessions){return sessions.filter(s=>s.status==='finished'&&s.reason!=='reader'&&s.items.length).sort((a,b)=>a.finishedAt-b.finishedAt)}
export function comparableTests(sessions,reference){
 const signature=s=>JSON.stringify([s.config.mode,s.config.guidedProfile||'',s.config.min,s.config.max,s.config.options,s.config.seconds,s.config.totalSeconds,s.config.errorPercent,s.config.feedback,s.config.hints,s.config.skip,s.config.revisit,s.config.criticalGate,s.config.stopOnErrors,s.config.moduleId||'',s.config.lessonId||'',s.config.guidedFallback===true,!!s.config.strictOptions,[...(s.config.topics||[])].sort(),[...(s.config.types||[])].sort(),Object.entries(s.config.quotas||{}).sort(),s.items.length]);
 return learnerTests(sessions).filter(s=>s.reason==='completed'&&!summary(s).pending&&!resultDetails(s).skipped&&signature(s)===signature(reference)&&s.finishedAt<=reference.finishedAt);
}
export function recoveryCandidates(bank,reference){
 if(reference?.status!=='finished')return [];
 const topics=new Set(reference.items.flatMap((q,i)=>{const a=reference.answers[i];return !a||a.status==='skipped'||a.status!=='pending'&&a.credit!==1?questionTopics(q).map(topicKey):[]}));
 return bank.filter(q=>q.status==='published'&&!questionErrors(q).length&&hasTopic(q,topics)&&q.type!=='open');
}
export function generateRecovery(bank,reference,sessions=[],rng=Math.random,now=Date.now()){
 if(reference?.status!=='finished'||!resultDetails(reference).topics.some(g=>g.incorrect||g.skipped))throw Error('no-recovery-topics');
 const eligible=recoveryCandidates(bank,reference);
 if(!eligible.length)throw Error('empty-pool');
 return generate(eligible,{...PROFILES.easy,mode:'recovery',count:Math.min(10,eligible.length),min:1,max:5,
  feedback:'immediate',guided:true,guidedProfile:null,recoveryFrom:reference.id,types:TYPES.filter(t=>t!=='open')},sessions,rng,now);
}

// S17: ephemeral authoritative classroom state. No learning progress or account data.
export function newLiveState(){return {revision:0,session:null}}
const error=code=>{throw Object.assign(new Error(code),{code})};
export function startLive(db,{id,lessonId,count,courseId,courseVersion,language,fingerprint},now=Date.now()){
 if(typeof fingerprint!=='string'||!/^[a-f0-9]{16}$/.test(fingerprint))error('invalid-fingerprint');
 if(typeof courseId!=='string'||!courseId||courseId.length>100||!Number.isSafeInteger(courseVersion)||courseVersion<1||!['it','en'].includes(language))error('invalid-course');
 if(typeof id!=='string'||!id||typeof lessonId!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(lessonId)||!Number.isInteger(count)||count<1||count>1000)error('invalid-session');
 if(db.session)error('session-exists');
 db.session={id,lessonId,count,courseId,courseVersion,language,fingerprint,index:0,revealed:false,blank:false,timerStarted:null,timerElapsed:0,pointer:null,startedAt:now};
 db.revision++;return snapshot(db,now);
}
export function snapshot(db,now=Date.now()){
 const s=db.session;if(!s)return {revision:db.revision,session:null};
 return {revision:db.revision,session:{...s,pointer:s.pointer&&s.pointer.until>now?{x:s.pointer.x,y:s.pointer.y}:null,elapsed:s.timerElapsed+(s.timerStarted===null?0:Math.max(0,now-s.timerStarted))}};
}
export function command(db,c,now=Date.now()){
 const s=db.session;if(!s||c?.sessionId!==s.id)error('no-session');
 if(c.revision!==db.revision)error('stale-revision');
 const old=s.index;
 switch(c.type){
 case 'next':s.index=Math.min(s.count-1,s.index+1);break;
 case 'previous':s.index=Math.max(0,s.index-1);break;
 case 'goto':if(!Number.isInteger(c.index)||c.index<0||c.index>=s.count)error('invalid-index');s.index=c.index;break;
 case 'reveal':s.revealed=!s.revealed;break;
 case 'blank':s.blank=!s.blank;s.pointer=null;break;
 case 'timer':if(s.timerStarted===null)s.timerStarted=now;else{s.timerElapsed+=Math.max(0,now-s.timerStarted);s.timerStarted=null}break;
 case 'reset-timer':s.timerElapsed=0;s.timerStarted=null;break;
 case 'pointer':if(s.blank||c.index!==s.index||!Number.isFinite(c.x)||!Number.isFinite(c.y)||c.x<0||c.x>1||c.y<0||c.y>1)error('invalid-pointer');s.pointer={x:c.x,y:c.y,until:now+1200};return snapshot(db,now);
 case 'pointer-hide':if(c.index!==s.index)error('invalid-pointer');s.pointer=null;return snapshot(db,now);
 case 'end':db.session=null;db.revision++;return snapshot(db,now);
 default:error('invalid-command');
 }
 if(old!==s.index){s.revealed=false;s.pointer=null}
 db.revision++;return snapshot(db,now);
}

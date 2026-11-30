// Classroom displays the published lesson, never the autonomous practice pool.
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/.test(v);
const fail=()=>{throw Error('classroom-question-manifest-invalid')};
export function validateClassroomManifest(value,version,lesson,displayedIds){
 if(!uuid(version)||!id(lesson)||!Array.isArray(displayedIds)||!displayedIds.every(id)||!value||value.versionId!==version||value.lessonId!==lesson||!['legacy','pinned'].includes(value.status)||!Array.isArray(value.items)||value.items.length>1000)fail();
 if(value.status==='legacy'){if(value.items.length)fail();return {status:'legacy',count:0}}
 const paths=new Set(),byId=new Map();
 for(const x of value.items){
  if(!x||!id(x.legacyId)||!uuid(x.questionId)||!uuid(x.revisionId)||!Number.isSafeInteger(x.revision)||x.revision<1||typeof x.path!=='string'||! /^(legacy\/[1-9]\d*|reader\/[1-9]\d*\/(checkpoint|recovery|final\/[1-9]\d*))$/.test(x.path)||paths.has(x.path)||Object.keys(x).some(k=>!['path','legacyId','questionId','revisionId','revision'].includes(k)))fail();
  paths.add(x.path);
  const old=byId.get(x.legacyId);
  if(old&&(old.questionId!==x.questionId||old.revisionId!==x.revisionId||old.revision!==x.revision))fail();
  byId.set(x.legacyId,x);
 }
 if(displayedIds.some(x=>!byId.has(x)))fail();
 return {status:'pinned',count:new Set(displayedIds).size};
}
export async function verifyClassroomQuestions(client,version,lesson,displayedIds){
 if(!uuid(version)||!id(lesson))fail();
 const result=await client.rpc('cri_qb_classroom_manifest',{p_version:version,p_lesson:lesson});
 if(result?.error)throw Error('classroom-question-manifest-unavailable');
 return validateClassroomManifest(result?.data,version,lesson,displayedIds);
}

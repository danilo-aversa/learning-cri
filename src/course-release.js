import {parseCoursePackage} from './course-package.js?v=teacherflow3';
// Same canonical parser as Reader and Studio. A review is an exact immutable
// snapshot: if normalization would discard or alter anything, refuse publication.
export const COURSE_RELEASE_VALIDATOR='course-package-v1-reader-v2-tw1';
export class CourseReleaseError extends Error{constructor(code){super(code);this.code=code}}
const fail=code=>{throw new CourseReleaseError(code)};
const canonical=value=>{
 if(value===null||typeof value!=='object')return value;
 if(Array.isArray(value))return value.map(canonical);
 const out=Object.create(null);
 for(const key of Object.keys(value).sort())out[key]=canonical(value[key]);
 return out;
};
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const chunk=(rows,n,i)=>rows.slice(Math.floor(i*rows.length/n),Math.floor((i+1)*rows.length/n));
export function prepareCourseRelease(payload,scope){
 if(scope!=='practice-only')fail('reserved-assessment');
 let raw,normalized;
 try{
  raw=JSON.stringify(payload);
  if(typeof raw!=='string'||new TextEncoder().encode(raw).length>2000000)fail('invalid-course');
  normalized=parseCoursePackage(raw);
 }catch(e){if(e instanceof CourseReleaseError)throw e;fail('invalid-course')}
 // Only canonical Reader map accepted by the shared cloud projection; imported
 // legacy readerPilot/readerPilots must be explicitly normalized before review.
 if(!equal(JSON.parse(raw),normalized))fail('noncanonical-course');
 const n=normalized.lessons.length;
 if(!normalized.readerLessons||normalized.readerPilot||Object.keys(normalized.readerLessons).length!==n||
 normalized.lessons.some(l=>!Object.hasOwn(normalized.readerLessons,l.id)))fail('missing-reader');
 // Existing database contract: 1–100 concepts and questions per unit.
 if(normalized.concepts.length<n||normalized.questions.length<n||
 normalized.concepts.length>n*100||normalized.questions.length>n*100)fail('unit-capacity');
 const entries=Object.entries(normalized.sources);
 const units=normalized.lessons.map((lesson,i)=>({
  lesson_id:lesson.id,lesson,reader:normalized.readerLessons[lesson.id],
  concepts:chunk(normalized.concepts,n,i),questions:chunk(normalized.questions,n,i),
  sources:Object.fromEntries(chunk(entries,n,i))
 }));
 const bundle={classification:scope,...(normalized.courseInfo?{courseInfo:normalized.courseInfo}:{}),title:normalized.title,description:normalized.description,modules:normalized.modules,units};
 if(new TextEncoder().encode(JSON.stringify(bundle)).length>4000000)fail('release-capacity');
 return {source:JSON.parse(raw),bundle,validator:COURSE_RELEASE_VALIDATOR};
}

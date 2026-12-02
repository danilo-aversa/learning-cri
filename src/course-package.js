import {validQuestionTags} from './course-questions.js?v=0.7.15';
import {parseCourseInfo,courseLanguages,courseTextValid} from './course-info.js?v=1';
import {visibilityFields,questionVisibilityFields} from './classroom-visibility.js?v=classroom2';
import {parseWikiMeta} from './wiki-core.js?v=wiki3';
import {parsePilot} from './reader.js?v=teacherflow3';
// Strict local course interchange, schema v1. Imported URLs and executable markup are never accepted.
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/.test(x)&&!Object.hasOwn(Object.prototype,x)&&x!=='prototype';
const string=x=>typeof x==='string'&&x.trim().length>0&&x.length<=12000;
const fail=()=>{throw new Error('Invalid local course package')};

function list(x,max){if(!Array.isArray(x)||!x.length||x.length>max)fail();return x}
function unique(items){const ids=new Set();for(const x of items){if(!id(x.id)||ids.has(x.id))fail();ids.add(x.id)}return ids}
export function parseCoursePackage(raw){
 if(typeof raw!=='string'||raw.length>2000000)fail();
 const d=JSON.parse(raw);
 if(!d||d.schemaVersion!==1||!id(d.id)||!Number.isSafeInteger(d.version)||d.version<1)fail();
 const info=d.courseInfo===undefined?null:parseCourseInfo(d.courseInfo),languages=courseLanguages({courseInfo:info});const bi=x=>{if(!courseTextValid(x,languages))fail();return {it:x.it,en:x.en}};
 const modules=list(d.modules,100).map(m=>({id:m.id,title:bi(m.title)})),mids=unique(modules);
 if(!d.sources||typeof d.sources!=='object'||Array.isArray(d.sources))fail();
 const sources=Object.create(null);
 for(const [key,value] of Object.entries(d.sources)){if(!id(key)||!value||!string(value.file)||!string(value.pages))fail();sources[key]={title:bi(value.title),file:value.file,pages:value.pages}}
 if(!Object.keys(sources).length||Object.keys(sources).length>1000)fail();
 const concepts=list(d.concepts,1000).map(c=>{if(!Object.hasOwn(sources,c.source))fail();return{id:c.id,title:bi(c.title),text:bi(c.text),source:c.source}}),cids=unique(concepts);
 for(let i=0;i<concepts.length;i++)if(d.concepts[i].wiki!==undefined)concepts[i].wiki=parseWikiMeta(d.concepts[i].wiki,concepts,sources,concepts[i].id);
 const questions=list(d.questions,2000).map(q=>{const options=list(q.options,8).map(bi);if(options.length<2||!Number.isInteger(q.correct)||q.correct<0||q.correct>=options.length||!mids.has(q.moduleId)||q.concept!==undefined&&!cids.has(q.concept)||q.tags!==undefined&&!validQuestionTags(q.tags)||q.concept===undefined&&q.tags===undefined)fail();return{id:q.id,prompt:bi(q.prompt),options,correct:q.correct,...(q.concept!==undefined?{concept:q.concept}:{}),...(q.tags!==undefined?{tags:[...q.tags]}:{}),moduleId:q.moduleId,...(q.explanation?{explanation:bi(q.explanation)}:{})}}),qids=unique(questions);
 const blockIds=new Set();
 const lessons=list(d.lessons,500).map(l=>{
  if(!mids.has(l.moduleId)||!Number.isSafeInteger(l.version)||l.version<1)fail();
  const blocks=list(l.blocks,200).map(b=>{
   if(!id(b.id)||blockIds.has(b.id))fail();blockIds.add(b.id);
   const basic={id:b.id,type:b.type,...visibilityFields(b,fail)};
   if(b.type==='text'||b.type==='heading')return{...basic,text:bi(b.text)};
   if(b.type==='concept'&&cids.has(b.ref)||b.type==='question'&&qids.has(b.ref))return{...basic,ref:b.ref};
   if(b.type==='sequence'){const refs=list(b.refs,20);if(refs.some(ref=>!cids.has(ref)))fail();return{...basic,refs:[...refs]}}
   return fail();
  });
  return{id:l.id,version:l.version,moduleId:l.moduleId,title:bi(l.title),blocks};
 });unique(lessons);
 if(modules.some(m=>!lessons.some(l=>l.moduleId===m.id)))fail();
 const parseOverlay=raw=>{const overlay=parsePilot(raw,concepts,questions,lessons,languages);for(const s of overlay.steps)for(const b of s.blocks||[]){if(["image","reference"].includes(b.type)&&!Object.hasOwn(sources,b.source))fail();if(b.type==="gallery"&&b.items.some(x=>!Object.hasOwn(sources,x.source)))fail();}return overlay};
 const readerLessons=Object.create(null),seenOverlays=new Set();
 const register=raw=>{const overlay=parseOverlay(raw);if(seenOverlays.has(overlay.lessonId))fail();seenOverlays.add(overlay.lessonId);return overlay};
 const legacy=d.readerPilot!==undefined?register(d.readerPilot):null;
 if(d.readerLessons!==undefined){if(!d.readerLessons||typeof d.readerLessons!=="object"||Array.isArray(d.readerLessons)||Object.keys(d.readerLessons).length>lessons.length)fail();for(const [key,value] of Object.entries(d.readerLessons)){if(key!==value?.lessonId||!lessons.some(l=>l.id===key))fail();readerLessons[key]=register(value)}}
 if(d.readerPilots!==undefined){for(const raw of list(d.readerPilots,lessons.length)){const overlay=register(raw);readerLessons[overlay.lessonId]=overlay}}
 // Normalize the content branch array to the editor's map. Retain the old singular
 // field for backwards compatibility, but never represent one lesson twice.

 return{schemaVersion:1,id:d.id,version:d.version,...(info?{courseInfo:info}:{}),title:bi(d.title),description:bi(d.description),modules,sources,concepts,questions,lessons,...(legacy?{readerPilot:legacy}:{}),...(Object.keys(readerLessons).length?{readerLessons}:{})};
}
export function questionOrder(d,mode,moduleId,shuffle){
 const pool=d.questions.filter(q=>!moduleId||q.moduleId===moduleId),limit=Math.min(pool.length,mode==='exam'?30:10);
 if(!d.modules||moduleId||mode!=='exam')return shuffle(pool.map(q=>q.id)).slice(0,limit);
 // Proportional, with a round-robin distribution for remaining places.
 const groups=d.modules.map(m=>shuffle(pool.filter(q=>q.moduleId===m.id).map(q=>q.id))),out=[];
 for(const g of groups)out.push(...g.splice(0,Math.floor(g.length*limit/pool.length)));
 while(out.length<limit){let advanced=false;for(const g of groups){if(g.length&&out.length<limit){out.push(g.shift());advanced=true}}if(!advanced)break}
 return shuffle(out);
}

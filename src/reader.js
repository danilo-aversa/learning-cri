import {courseTextValid,supportedCourseLanguages} from './course-info.js?v=1';
import {visibilityFields,questionVisibilityFields} from './classroom-visibility.js?v=classroom2';
import {parseHotspots} from "./image-hotspots.js?v=0.5.87";
import {hasIcon} from "./icons.js?v=0.5.16";
import {visualTypes,parseVisual} from "./reader-visual-schema.js?v=teacherflow3";
export const stepTypes={theory:"book-open",deepening:"search",example:"lightbulb",procedure:"workflow",checkpoint:"circle-help",recap:"list-checks",final:"clipboard-check"};
export const termTypes={acronym:"hash",medical:"heart-pulse",legal:"scale",organization:"building-2",role:"user-round",concept:"lightbulb","procedure-term":"workflow"};
export function newSession(){return {index:0,done:[],review:[],answers:{},recovery:{},finalIndex:0,finished:false}}
export function sessionFor(raw,steps){if(!raw||!Number.isInteger(raw.index)||raw.index<0||raw.index>=steps.length||!Array.isArray(raw.done)||!raw.answers||!raw.recovery||!Array.isArray(raw.review))return newSession();return raw}
export function canVisit(s,i){return Number.isInteger(i)&&i>=0&&(i===s.index||s.done.includes(i)||i===s.done.length)}
export function answer(s,key,q,value){if(Object.hasOwn(s.answers,key)||!Number.isInteger(value)||value<0||value>=q.options.length)return false;s.answers[key]=value;return true}
export function advance(s,steps){const step=steps[s.index];if(step.type==="checkpoint"){if(!Object.hasOwn(s.answers,step.id))return false;if(["pending","active"].includes(s.recovery[step.id]))return false}if(step.type==="final"&&step.questions.some((q,i)=>!Object.hasOwn(s.answers,step.id+"/"+i)))return false;if(!s.done.includes(s.index))s.done.push(s.index);if(s.index===steps.length-1){s.finished=true;return true}s.index++;return true}
export function finalScore(s,step,questionBy){return step.questions.reduce((n,id,i)=>n+(s.answers[step.id+"/"+i]===questionBy(id).correct?1:0),0)}
// The v2 pilot is an optional overlay. The original v1 lesson is kept for compatibility.
export function parsePilot(raw,concepts,questions,lessons,languages=supportedCourseLanguages){
 const fail=()=>{throw Error("Invalid reader pilot")};
 const bi=x=>{if(!courseTextValid(x,languages))fail();return {it:x.it,en:x.en}};
 const list=(x,n)=>{if(!Array.isArray(x)||!x.length||x.length>n)fail();return x};
 const id=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/.test(x)&&!Object.hasOwn(Object.prototype,x)&&x!=="prototype";
 if(!raw||raw.schemaVersion!==2||!lessons.some(l=>l.id===raw.lessonId))fail();
 const cs=new Set(concepts.map(c=>c.id)),qs=new Set(questions.map(q=>q.id)),ids=new Set(),used=new Set();
 const unique=x=>{if(!id(x)||ids.has(x))fail();ids.add(x);return x};
 const question=x=>{if(!qs.has(x)||used.has(x))fail();used.add(x);return x};
 const terms=Object.create(null);if(raw.terms!==undefined&&(!raw.terms||typeof raw.terms!=="object"||Array.isArray(raw.terms)||Object.keys(raw.terms).length>1000))fail();for(const [k,v] of Object.entries(raw.terms||{})){if(!id(k)||!cs.has(k)||!v||!Object.hasOwn(termTypes,v.category)||v.fields!==undefined&&(!Array.isArray(v.fields)||v.fields.length>8))fail();terms[k]={category:v.category,...(v.expanded?{expanded:bi(v.expanded)}:{}),fields:(v.fields||[]).map(f=>({label:bi(f.label),value:bi(f.value)}))};if(terms[k].fields.length>8)fail()}
 function block(b){if(!b||typeof b!=="object")fail();const type=b.type,base={...(b.id!==undefined?{id:unique(b.id)}:{}),...visibilityFields(b,fail)};if(visualTypes.has(type))return{...base,...parseVisual(b,{bi,list,id,fail,languages})};if(type==="rich"||type==="heading"){const content={};for(const lang of supportedCourseLanguages)content[lang]=(!languages.includes(lang)&&Array.isArray(b.content?.[lang])&&b.content[lang].length===0?[]:list(b.content?.[lang],100)).map(s=>{if(!s||typeof s!=="object")fail();if(typeof s.text==="string"&&s.text.length<=12000){if(s.href!==undefined&&(typeof s.href!=="string"||s.href.length>2048||!/^https:\/\/[^\s]+$/i.test(s.href)))fail();return{text:s.text,...(s.bold===true?{bold:true}:{}),...(s.italic===true?{italic:true}:{}),...(typeof s.href==="string"&&s.href.length<=2048&&/^https:\/\/[^\s]+$/i.test(s.href)?{href:s.href}:{})}};if(!Object.hasOwn(terms,s.ref)||typeof s.label!=="string"||!s.label.trim()||s.label.length>120)fail();return{ref:s.ref,label:s.label}});if(languages.some(lang=>!content[lang].some(s=>s.text?.trim()||s.label?.trim())))fail();return{...base,type,content}}
 if(type==="list")return{...base,type,items:list(b.items,12).map(bi),ordered:b.ordered===true};
 if(type==="table"){const columns=list(b.columns,6).map(bi);if(columns.length<2)fail();const rows=list(b.rows,20).map(row=>{if(!Array.isArray(row)||row.length!==columns.length)fail();return row.map(bi)});return{...base,type,columns,rows}}
 if(["key-points","sequence","recap"].includes(type))return{...base,type,items:list(b.items,12).map(bi)};
 if(type==="comparison")return{...base,type,items:list(b.items,6).map(x=>{if(x.icon!==undefined&&!hasIcon(x.icon))fail();return{title:bi(x.title),text:bi(x.text),...(x.icon!==undefined?{icon:x.icon}:{})}})};
 if(type==="image"){if(typeof b.src!=="string"||b.src.length>350000||!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(b.src)||!id(b.source))fail();return{...base,type,src:b.src,alt:bi(b.alt),caption:bi(b.caption),source:b.source,...(b.hotspots!==undefined?{hotspots:parseHotspots(b.hotspots,{bi,id,fail})}:{})}}
 if(["example","warning"].includes(type))return{...base,type,text:bi(b.text)};
 fail()}
 const steps=list(raw.steps,50).map(s=>{if(!Object.hasOwn(stepTypes,s.type))fail();const base={id:unique(s.id),type:s.type,title:bi(s.title),...visibilityFields(s,fail)};
 if(s.type==="checkpoint"){const out={...base,question:question(s.question)};if(s.recovery){out.recovery={text:bi(s.recovery.text),question:question(s.recovery.question)}}return out}
 if(s.type==="final")return{...base,questions:list(s.questions,10).map(question),...questionVisibilityFields(s,fail)};
 return{...base,blocks:list(s.blocks,40).map(block)}});
 if(steps[0].type==="checkpoint"||steps[0].type==="final"||steps.filter(s=>s.type==="final").length!==1||steps.at(-1).type!=="final")fail();
 return{schemaVersion:2,lessonId:raw.lessonId,terms,steps,...Object.fromEntries(["objectives","audience","prerequisites"].filter(k=>raw[k]&&courseTextValid(raw[k],languages)).map(k=>[k,bi(raw[k])]))};
}

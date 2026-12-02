import {courseLanguages,courseTextValid} from './course-info.js?v=1';
import {visibilityFields,questionVisibilityFields} from './classroom-visibility.js?v=classroom2';
import {parseHotspots} from "./image-hotspots.js?v=0.5.87";
import {componentTypes,newVisualBlock} from "./component-registry.js?v=0.5.95";
import {parseDiagram,newDiagram} from "./diagram-model.js?v=teacherflow3";
import {hasIcon} from "./icons.js?v=0.5.16";
import {visualTypes,parseVisual} from "./reader-visual-schema.js?v=teacherflow3";
// Proprietary, serializable draft model. No DOM, AI, HTML or persistence dependency.
import {validQuestionTags} from './course-questions.js?v=0.7.15';
import {parseCoursePackage} from './course-package.js?v=0.7.15';
import {stepTypes,termTypes} from './reader.js?v=teacherflow3';
const visualBlock=(b,draft=false,languages=['it','en'])=>parseVisual(b,{draft,languages,bi:x=>{if(!x||typeof x.it!=="string"||typeof x.en!=="string"||(!draft&&languages.some(l=>!x[l].trim()))||x.it.length>12000||x.en.length>12000)throw Error("Invalid visual translation");return {it:x.it,en:x.en}},list:(x,n)=>{if(!Array.isArray(x)||!x.length||x.length>n)throw Error("Invalid visual list");return x},id:safeId,fail:()=>{throw Error("Invalid visual block")}});
// The canvas may show a complete current-language visual before the other
// course language is ready. This is a read-only projection, not publication validation.
export function visualPreviewBlock(block,language,sources={}){
 if(!visualTypes.has(block?.type)||!['it','en'].includes(language))return null;
 try{
  const value=visualBlock(block,false,[language]);
  const refs=value.type==='gallery'?value.items.map(item=>item.source):value.type==='reference'?[value.source]:[];
  if(refs.some(id=>!Object.hasOwn(sources,id)))return null;
  return value;
 }catch{return null}
}
export const blockTypes=componentTypes;
export const clone=x=>JSON.parse(JSON.stringify(x));
export const uid=(prefix='b')=>prefix+'-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
export const bi=(it='',en='')=>({it,en});
export const validImage=x=>typeof x==='string'&&x.length<=350000&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(x);
export const safeId=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/.test(x)&&!Object.hasOwn(Object.prototype,x)&&x!=='prototype';
export const pilotFor=(course,id)=>(course.readerLessons&&Object.hasOwn(course.readerLessons,id)?course.readerLessons[id]:null)||(course.readerPilot?.lessonId===id?course.readerPilot:null);
export function createBlock(type='rich'){
 const base={id:uid(),type};
 if(type==='diagram')return {...base,...newDiagram()};
 if(visualTypes.has(type))return {...base,...newVisualBlock(type,{uid,bi})};
 if(type==='rich'||type==='heading')return {...base,content:{it:[{text:''}],en:[{text:''}]}};
 if(type==='table')return {...base,columns:[bi(),bi()],rows:[[bi(),bi()]]};
 if(type==='list')return {...base,ordered:false,items:[bi()]};
 if(type==='comparison')return {...base,items:[{title:bi(),text:bi()},{title:bi(),text:bi()}]};
 if(['key-points','sequence','recap'].includes(type))return {...base,items:[bi()]};
 if(type==='image')return {...base,src:'',alt:bi(),caption:bi(),source:''};
 return {...base,text:bi()};
}
export function createStep(type='theory'){
 const b={id:uid('step'),type,title:bi()};
 if(type==='checkpoint')return {...b,question:''};
 if(type==='final')return {...b,questions:[]};
 return {...b,blocks:[createBlock(type==='recap'?'recap':type==='procedure'?'sequence':type==='example'?'example':'rich')]};
}
export function createDraft(course,lesson=null,mode='guided',preset='theory'){
 const draft={schemaVersion:2,id:lesson?.id||uid('lesson'),lessonId:lesson?.id||null,courseId:course.id,baseVersion:lesson?.version||0,courseVersion:course.version,title:clone(lesson?.title||bi()),moduleId:lesson?.moduleId||course.modules?.[0]?.id||'demo-module',audience:bi(),prerequisites:bi(),objectives:bi(),steps:[],terms:{},concepts:[],questions:[],sources:{},wizard:mode==='guided'?0:null,updatedAt:Date.now()};
 const pilot=lesson&&pilotFor(course,lesson.id);
 if(pilot){draft.steps=clone(pilot.steps).map(s=>({...s,...(s.blocks?{blocks:s.blocks.map(b=>({...b,id:b.id||uid()}))}:{})}));draft.terms=clone(pilot.terms);for(const k of ['objectives','audience','prerequisites'])if(pilot[k])draft[k]=clone(pilot[k]);draft.wizard=null;return draft}
 if(lesson){
  let group=null;
  const start=()=>{group=createStep('theory');group.title=clone(lesson.title);group.blocks=[];draft.steps.push(group);return group};
  for(const b of lesson.blocks||[]){
   if(b.type==='question'){const s=createStep('checkpoint');s.question=b.ref;if(b.classroomVisible===false)s.classroomVisible=false;s.title=bi('Verifica intermedia','Checkpoint');draft.steps.push(s);group=null;continue}
   if(b.type==='heading'){start().title=clone(b.text);continue}
   const s=group||start();
   if(b.type==='text')s.blocks.push({id:b.id,type:'rich',...visibilityFields(b,()=>{throw Error('Invalid visibility')}),content:{it:[{text:b.text.it}],en:[{text:b.text.en}]}});
   if(b.type==='concept'){
    const c=course.concepts.find(x=>x.id===b.ref);if(!c)continue;
    draft.terms[c.id]={category:'concept',fields:[]};
    s.blocks.push({id:b.id,type:'rich',...visibilityFields(b,()=>{throw Error('Invalid visibility')}),content:Object.fromEntries(['it','en'].map(lang=>[lang,[{ref:c.id,label:c.title[lang]},{text:' — '+c.text[lang]}]]))});
   }
   if(b.type==='sequence')s.blocks.push({id:b.id,type:'sequence',...visibilityFields(b,()=>{throw Error('Invalid visibility')}),items:b.refs.map(id=>clone(course.concepts.find(c=>c.id===id)?.title||bi()))});
  }
  for(const s of draft.steps)if(s.blocks&&!s.blocks.length)s.blocks.push(createBlock());
  if(!draft.steps.length||['checkpoint','final'].includes(draft.steps[0].type))draft.steps.unshift(createStep());
 }else if(mode!=='blank'){
  const type=['theory','procedure','deepening'].includes(preset)?preset:'theory';
  draft.steps=[createStep(type)];
  if(preset==='verification')draft.steps.push(createStep('checkpoint'));
  if(mode==='guided')draft.steps.push(createStep('checkpoint'),createStep('recap'));
 }
 if(mode!=='blank'||lesson){const final=createStep('final');final.title=bi('Test finale','Final check');draft.steps.push(final)}
 return draft;
}
export function resourceIndex(course,draft){
 return {concepts:[...course.concepts,...draft.concepts],questions:[...course.questions,...draft.questions],sources:{...course.sources,...draft.sources}};
}
export function move(items,index,delta){
 const dest=index+delta;if(dest<0||dest>=items.length)return false;
 [items[index],items[dest]]=[items[dest],items[index]];return true;
}
// Keep a valid final assessment last, while allowing repair of imported drafts.
export function canReorderStep(steps,from,to){
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=steps.length||to>=steps.length||from===to)return false;
 const final=steps.findIndex(s=>s.type==='final');
 if(final<0)return true;
 if(steps[from].type==='final')return to===steps.length-1;
 if(final===steps.length-1)return to<final;
 return true;
}
export function reorderStep(steps,from,to){
 if(!canReorderStep(steps,from,to))return false;
 const [step]=steps.splice(from,1);steps.splice(to,0,step);return true;
}
export function changeStepType(steps,index,type){
 const previous=steps[index];
 if(!previous||!Object.hasOwn(stepTypes,type)||previous.type===type||type==='final'&&steps.some(s=>s.type==='final'))return false;
 const next=createStep(type);next.id=previous.id;next.title=previous.title;
 if(Object.hasOwn(previous,'classroomVisible'))next.classroomVisible=previous.classroomVisible;
 if(Array.isArray(previous.blocks)&&Array.isArray(next.blocks))next.blocks=previous.blocks;
 steps[index]=next;
 if(type==='final'&&index!==steps.length-1){steps.splice(index,1);steps.push(next)}
 return true;
}
export function duplicateStep(step){const s=clone(step);s.id=uid('step');if(s.blocks)s.blocks=s.blocks.map(b=>({...b,id:uid()}));if(s.type==='checkpoint'){s.question='';delete s.recovery}if(s.type==='final'){s.questions=[];delete s.classroomHiddenQuestions}return s}
export function duplicateBlock(block){return {...clone(block),id:uid()}}
export function splitSegment(segment,start,end,patch){
 if(typeof segment.text!=='string'||start<0||end>segment.text.length||end<=start)return null;
 const {text,...format}=segment;return [...(start?[{text:text.slice(0,start),...format}]:[]),{text:text.slice(start,end),...format,...patch},...(end<text.length?[{text:text.slice(end),...format}]:[])];
}
export function linkSegment(segment,start,end,ref){
 const parts=splitSegment(segment,start,end,{});if(!parts)return null;
 parts[start?1:0]={ref,label:segment.text.slice(start,end)};return parts;
}
const isBi=x=>x&&['it','en'].every(l=>typeof x[l]==='string'&&x[l].trim()&&x[l].length<=12000);
export function diagnose(course,d){
 const languages=courseLanguages(course);const out=[],add=(code,path,step=null,block=null,severity='error')=>out.push({code,path,step,block,severity});
 const biCheck=(x,path,s=null,b=null)=>{if(!courseTextValid(x,languages))add('translation',path,s,b)};
 const {concepts,questions,sources}=resourceIndex(course,d),cs=new Set(concepts.map(x=>x.id)),qs=new Set(questions.map(x=>x.id));
 const existing=course.lessons.find(l=>l.id===d.id);
 if(!safeId(d.id)||d.courseId&&d.courseId!==course.id||d.courseVersion!==course.version||existing&&(d.lessonId!==existing.id||d.baseVersion!==existing.version)||!existing&&(d.lessonId!==null||d.baseVersion!==0))add('baseConflict','title');
 const modules=course.modules||[{id:'demo-module'}];if(!modules.some(m=>m.id===d.moduleId))add('moduleMissing','moduleId');
 const collisions=(entries,original,path)=>{const seen=new Set(original.map(x=>x.id));for(const e of entries){if(!safeId(e.id)||seen.has(e.id))add('resourceConflict',path+'/'+e.id);seen.add(e.id)}};
 collisions(d.concepts,course.concepts,'concept');collisions(d.questions,course.questions,'question');
 for(const id of Object.keys(d.sources))if(!safeId(id)||Object.hasOwn(course.sources,id))add('resourceConflict','source/'+id);
 biCheck(d.title,'title');if(!courseTextValid(d.objectives,languages))add('objectives','objectives',null,null,'warning');
 if(!d.steps.length)add('noSteps','steps');
 if(d.steps.length>50)add('limit','steps');
 const finals=d.steps.filter(s=>s.type==='final');
 if(finals.length!==1||d.steps.at(-1)?.type!=='final')add('finalLast','steps');
 if(['checkpoint','final'].includes(d.steps[0]?.type))add('firstTheory','steps',d.steps[0]?.id);
 const ids=new Set(),used=new Set();
 const question=(ref,s,path)=>{if(!qs.has(ref)){add('questionMissing',path,s.id);return}if(used.has(ref))add('questionDuplicate',path,s.id);used.add(ref)};
 for(const s of d.steps){
  if(!safeId(s.id)||ids.has(s.id)||!Object.hasOwn(stepTypes,s.type))add('invalidStep','type',s.id);ids.add(s.id);
  biCheck(s.title,'title',s.id);
  if(s.type==='checkpoint'){question(s.question,s,'question');if(s.recovery){biCheck(s.recovery.text,'recovery',s.id);question(s.recovery.question,s,'recovery')}else add('noRecovery','recovery',s.id,null,'warning');continue}
  if(s.type==='final'){if(!s.questions?.length)add('questionMissing','questions',s.id);else {if(s.questions.length<3)add('fewQuestions','questions',s.id,null,'warning');if(s.questions.length>10)add('limit','questions',s.id);s.questions.forEach(q=>question(q,s,'questions'))}continue}
  if(!s.blocks?.length)add('noBlocks','blocks',s.id);
  if(s.blocks?.length>40)add('limit','blocks',s.id);
  for(const b of s.blocks||[]){
   if(!safeId(b.id)||ids.has(b.id)||(!blockTypes.includes(b.type)&&!visualTypes.has(b.type)))add('invalidBlock','type',s.id,b.id);ids.add(b.id);
   if(visualTypes.has(b.type)){try{visualBlock(b,false,languages);if((b.type==="gallery"&&b.items.some(x=>!Object.hasOwn(sources,x.source)))||(b.type==="reference"&&!Object.hasOwn(sources,b.source)))add('sourceMissing','source',s.id,b.id)}catch{add('invalidBlock','type',s.id,b.id)}}else if(b.type==='rich'||b.type==='heading'){
    for(const lang of languages){
     const segs=b.content?.[lang];if(!Array.isArray(segs)||!segs.length||segs.length>100||!segs.some(x=>x.text?.trim()||x.label?.trim()))add('translation','content.'+lang,s.id,b.id);
     for(const x of segs||[]){if(typeof x.text!=='string'&&(!safeId(x.ref)||!cs.has(x.ref)||!Object.hasOwn(d.terms,x.ref)||!x.label?.trim()||x.label.length>120))add('termMissing','content.'+lang,s.id,b.id);if(typeof x.text==='string'&&x.text.length>12000)add('limit','content.'+lang,s.id,b.id);if(x.href&&(x.href.length>2048||!/^https:\/\/[^\s]+$/i.test(x.href)))add('link','content.'+lang,s.id,b.id)}
    }
   }else if(b.type==='table'){if(!Array.isArray(b.columns)||b.columns.length<2||b.columns.length>6||!Array.isArray(b.rows)||!b.rows.length||b.rows.length>20||b.rows.some(row=>row.length!==b.columns.length))add('tableShape','table',s.id,b.id);else {b.columns.forEach((v,i)=>biCheck(v,'columns.'+i,s.id,b.id));b.rows.forEach((row,i)=>row.forEach((v,j)=>biCheck(v,'rows.'+i+'.'+j,s.id,b.id)))}}
   else if(b.type==='image'){if(!validImage(b.src))add('imageMissing','image',s.id,b.id);biCheck(b.alt,'alt',s.id,b.id);biCheck(b.caption,'caption',s.id,b.id);if(!Object.hasOwn(sources,b.source))add('sourceMissing','source',s.id,b.id);if(b.hotspots!==undefined){try{parseHotspots(b.hotspots,{bi:x=>{if(!courseTextValid(x,languages))throw Error('translation');return x},id:safeId,fail:()=>{throw Error('hotspot')}})}catch{add('invalidBlock','hotspots',s.id,b.id)}}}
   else if(b.items){if(!b.items.length||b.items.length>(b.type==='comparison'?6:12))add('limit','items',s.id,b.id);b.items.forEach((v,i)=>{if(b.type==='comparison'){for(const key of ['title','text'])for(const lang of languages){const value=v[key]?.[lang];if(typeof value!=='string'||!value.trim()||value.length>12000)add('translation','items.'+i+'.'+key+'.'+lang,s.id,b.id)}if(v.icon!==undefined&&!hasIcon(v.icon))add('invalidBlock','items.'+i+'.icon',s.id,b.id)}else biCheck(v,'items.'+i,s.id,b.id)})}
   else biCheck(b.text,'text',s.id,b.id);
  }
 }
 for(const [id,m] of Object.entries(d.terms)){if(!cs.has(id)||!Object.hasOwn(termTypes,m.category))add('termMissing','term/'+id);if(m.expanded)biCheck(m.expanded,'term/'+id);if((m.fields||[]).length>8)add('limit','term/'+id);for(const f of m.fields||[]){biCheck(f.label,'term/'+id);biCheck(f.value,'term/'+id)}}
 for(const c of d.concepts){biCheck(c.title,'concept/'+c.id);biCheck(c.text,'concept/'+c.id);if(!Object.hasOwn(sources,c.source))add('sourceMissing','concept/'+c.id)}
 for(const q of d.questions){biCheck(q.prompt,'question/'+q.id);biCheck(q.explanation,'question/'+q.id);if(q.concept!==undefined&&!cs.has(q.concept)||q.tags!==undefined&&!validQuestionTags(q.tags)||q.concept===undefined&&!validQuestionTags(q.tags))add('termMissing','question/'+q.id);if(!q.options||q.options.length<2||q.options.length>8||!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length)add('solution','question/'+q.id);if(q.moduleId&&!modules.some(m=>m.id===q.moduleId))add('moduleMissing','question/'+q.id);for(const o of q.options||[])biCheck(o,'question/'+q.id);for(const lang of languages){const values=(q.options||[]).map(o=>o[lang]?.trim().toLocaleLowerCase()).filter(Boolean);if(new Set(values).size!==values.length)add('duplicateOption','question/'+q.id)}}
 for(const [id,s] of Object.entries(d.sources)){biCheck(s.title,'source/'+id);if(!s.file?.trim()||!s.pages?.trim())add('sourceMissing','source/'+id)}
 return out;
}
export function compileDraft(course,d,{increment=true}={}){
 const errors=diagnose(course,d).filter(x=>x.severity==='error');if(errors.length)throw Error('Invalid draft: '+errors[0].code);
 if(d.courseVersion!==course.version||d.courseId&&d.courseId!==course.id)throw Error('Draft base version changed');
 const pkg=clone(course),r=resourceIndex(course,d);
 const fallbackModule={id:'demo-module',title:bi('Modulo dimostrativo','Demo module')};
 pkg.modules=pkg.modules||[fallbackModule];pkg.title=pkg.title||bi('Protezione civile — Demo','Civil protection — Demo');pkg.description=pkg.description||clone(pkg.title);
 pkg.sources=Object.fromEntries(Object.entries(r.sources).map(([id,s])=>[id,{title:s.title,file:s.file||s.url||s.title.it,pages:s.pages||'N/A'}]));
 pkg.concepts=r.concepts;pkg.questions=r.questions.map(q=>({...q,moduleId:q.moduleId||pkg.modules[0].id}));
 pkg.lessons=pkg.lessons.map(l=>({...l,moduleId:l.moduleId||pkg.modules[0].id}));
 const l=pkg.lessons.find(x=>x.id===d.id),version=increment?(l?.version||0)+1:l?.version||1;
 const lesson={id:d.id,version,moduleId:d.moduleId,title:clone(d.title),blocks:l?.blocks||[{id:uid(),type:'heading',text:clone(d.title)}]};
 if(l)pkg.lessons[pkg.lessons.indexOf(l)]=lesson;else pkg.lessons.push(lesson);
 const overlay={schemaVersion:2,lessonId:d.id,terms:clone(d.terms),steps:clone(d.steps),objectives:clone(d.objectives),audience:clone(d.audience),prerequisites:clone(d.prerequisites)};
 pkg.readerLessons={...(pkg.readerPilot?{[pkg.readerPilot.lessonId]:pkg.readerPilot}:{}),...pkg.readerLessons,[d.id]:overlay};delete pkg.readerPilot;
 if(increment){if(!Number.isSafeInteger(pkg.version+1))throw Error('Version limit');pkg.version++}
 return parseCoursePackage(JSON.stringify(pkg));
}
// Preview is a disposable projection. Export still uses the strict bilingual validator.
export function compilePreview(course,d){
 const draft=clone(d);let missingComparisonFields=0;
 for(const step of draft.steps)for(const block of step.blocks||[]){
  if(block.type!=='comparison'||!Array.isArray(block.items))continue;
  for(const item of block.items)for(const key of ['title','text']){
   const value=item[key];
   if(!value||typeof value.it!=='string'||typeof value.en!=='string')continue;
   const it=value.it.trim(),en=value.en.trim();
   if(courseLanguages(course).includes('it')&&!it){missingComparisonFields++;value.it=en?value.en:key==='title'?'[Titolo da compilare]':'[Spiegazione da compilare]'}
   if(courseLanguages(course).includes('en')&&!en){missingComparisonFields++;value.en=it?value.it:key==='title'?'[Title to complete]':'[Explanation to complete]'}
  }
 }
 return {package:compileDraft(course,draft,{increment:false}),missingComparisonFields};
}
export function historyFor(){const past=[],future=[];const trim=items=>{let bytes=items.reduce((n,x)=>n+JSON.stringify(x).length,0);while(items.length>1&&(items.length>80||bytes>8000000))bytes-=JSON.stringify(items.shift()).length};return{past,future,push(d){past.push(clone(d));trim(past);future.length=0},undo(d){if(!past.length)return null;future.push(clone(d));trim(future);return past.pop()},redo(d){if(!future.length)return null;past.push(clone(d));trim(past);return future.pop()}}}

/** Bounded draft recovery. Blank fields and unresolved references are intentional. */
export function parseDraft(text,course){
 const fail=()=>{throw Error('Invalid draft backup')};
 if(typeof text!=='string'||text.length>2000000)fail();
 const d=JSON.parse(text);
 const id=safeId;
 const ref=x=>{if(x!==''&&!id(x))fail();return x};
 const str=(x,max=12000)=>{if(typeof x!=='string'||x.length>max)fail();return x};
 const local=x=>{if(!x||typeof x!=='object')fail();return {it:str(x.it),en:str(x.en)}};
 const list=(x,n,fn)=>{if(!Array.isArray(x)||x.length>n)fail();return x.map(fn)};
 const dict=(x,n,fn)=>{if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length>n)fail();return Object.fromEntries(Object.entries(x).map(([k,v])=>{if(!id(k))fail();return[k,fn(v,k)]}))};
 if(!d||d.schemaVersion!==2||!id(d.id)||d.courseVersion!==course.version||d.courseId&&d.courseId!==course.id||!Number.isSafeInteger(d.baseVersion)||d.baseVersion<0||!id(d.moduleId))fail();
 if(d.lessonId!==null&&!id(d.lessonId))fail();
 const existing=course.lessons.find(l=>l.id===d.id);if(existing&&(d.lessonId!==existing.id||d.baseVersion!==existing.version)||!existing&&(d.lessonId!==null||d.baseVersion!==0))fail();
 const seen=new Set(),unique=x=>{if(!id(x)||seen.has(x))fail();seen.add(x);return x};
 const segment=x=>{if(!x||typeof x!=='object')fail();if(typeof x.text==='string'){const out={text:str(x.text)};if(x.bold===true)out.bold=true;if(x.italic===true)out.italic=true;if(typeof x.href==='string')out.href=str(x.href,2048);return out}return{ref:ref(x.ref),label:str(x.label,120)}};
 const block=x=>{
  if(!x||(!blockTypes.includes(x.type)&&!visualTypes.has(x.type)))fail();
  const b={id:unique(x.id),type:x.type,...visibilityFields(x,fail)};
  if(x.type==='diagram')return{...b,...parseDiagram(x,{draft:true})};
  if(visualTypes.has(x.type))return{...b,...visualBlock(x,true)};
  if(x.type==='rich'||x.type==='heading')return{...b,content:{it:list(x.content?.it,100,segment),en:list(x.content?.en,100,segment)}};
  if(x.type==='table')return{...b,columns:list(x.columns,6,local),rows:list(x.rows,20,row=>list(row,6,local))};
  if(x.type==='image')return{...b,src:x.src===''?'':validImage(x.src)?x.src:fail(),alt:local(x.alt),caption:local(x.caption),source:ref(x.source),...(x.hotspots!==undefined?{hotspots:parseHotspots(x.hotspots,{bi:local,id,fail})}:{})};
  if(x.type==='comparison')return{...b,items:list(x.items,6,v=>{if(v.icon!==undefined&&!hasIcon(v.icon))fail();return{title:local(v.title),text:local(v.text),...(v.icon!==undefined?{icon:v.icon}:{})}})};
  if(['key-points','sequence','recap','list'].includes(x.type))return{...b,items:list(x.items,12,local),...(x.type==='list'?{ordered:x.ordered===true}:{})};
  return{...b,text:local(x.text)};
 };
 const steps=list(d.steps,50,s=>{if(!s||!Object.hasOwn(stepTypes,s.type))fail();const b={id:unique(s.id),type:s.type,title:local(s.title),...visibilityFields(s,fail)};if(s.type==='checkpoint')return{...b,question:ref(s.question),...(s.recovery?{recovery:{text:local(s.recovery.text),question:ref(s.recovery.question)}}:{})};if(s.type==='final')return{...b,questions:list(s.questions,10,ref),...questionVisibilityFields(s,fail)};return{...b,blocks:list(s.blocks,40,block)}});
 const terms=dict(d.terms,1000,m=>{if(!m||!Object.hasOwn(termTypes,m.category))fail();return{category:m.category,...(m.expanded?{expanded:local(m.expanded)}:{}),fields:list(m.fields,8,f=>({label:local(f.label),value:local(f.value)}))}});
 const concepts=list(d.concepts,1000,c=>({id:unique(c.id),title:local(c.title),text:local(c.text),source:ref(c.source)}));
 const questions=list(d.questions,2000,q=>{if(!Number.isInteger(q.correct)||q.correct<-1||q.correct>7)fail();return{id:unique(q.id),prompt:local(q.prompt),options:list(q.options,8,local),correct:q.correct,...(q.concept!==undefined?{concept:ref(q.concept)}:{}),...(q.tags!==undefined?(validQuestionTags(q.tags)?{tags:[...q.tags]}:fail()):{}),explanation:local(q.explanation),moduleId:ref(q.moduleId)}});
 const sources=dict(d.sources,1000,s=>({title:local(s.title),file:str(s.file),pages:str(s.pages)}));
 if(concepts.some(c=>course.concepts.some(x=>x.id===c.id))||questions.some(q=>course.questions.some(x=>x.id===q.id))||Object.keys(sources).some(k=>Object.hasOwn(course.sources,k)))fail();
 return{schemaVersion:2,id:d.id,lessonId:d.lessonId,courseId:course.id,courseVersion:course.version,baseVersion:d.baseVersion,moduleId:d.moduleId,title:local(d.title),audience:local(d.audience),prerequisites:local(d.prerequisites),objectives:local(d.objectives),steps,terms,concepts,questions,sources,wizard:Number.isInteger(d.wizard)&&d.wizard>=0&&d.wizard<=5?d.wizard:null,updatedAt:Date.now()};
}

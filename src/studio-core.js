// Proprietary, serializable draft model. No DOM, AI, HTML or persistence dependency.
import {parseCoursePackage} from './course-package.js?v=0.5.0';
import {stepTypes,termTypes} from './reader.js?v=0.5.0';
export const blockTypes=['rich','key-points','comparison','example','warning','sequence','recap','image'];
export const clone=x=>JSON.parse(JSON.stringify(x));
export const uid=(prefix='b')=>prefix+'-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
export const bi=(it='',en='')=>({it,en});
export const validImage=x=>typeof x==='string'&&x.length<=350000&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(x);
export const pilotFor=(course,id)=>course.readerLessons?.[id]||(course.readerPilot?.lessonId===id?course.readerPilot:null);
export function createBlock(type='rich'){
 const base={id:uid(),type};
 if(type==='rich')return {...base,content:{it:[{text:''}],en:[{text:''}]}};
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
 const draft={schemaVersion:2,id:lesson?.id||uid('lesson'),lessonId:lesson?.id||null,baseVersion:lesson?.version||0,courseVersion:course.version,title:clone(lesson?.title||bi()),moduleId:lesson?.moduleId||course.modules?.[0]?.id||'demo-module',audience:bi(),prerequisites:bi(),objectives:bi(),steps:[],terms:{},concepts:[],questions:[],sources:{},wizard:mode==='guided'?0:null,updatedAt:Date.now()};
 const pilot=lesson&&pilotFor(course,lesson.id);
 if(pilot){draft.steps=clone(pilot.steps).map(s=>({...s,...(s.blocks?{blocks:s.blocks.map(b=>({...b,id:b.id||uid()}))}:{})}));draft.terms=clone(pilot.terms);draft.wizard=null;return draft}
 if(lesson){
  let group=null;
  const start=()=>{group=createStep('theory');group.title=clone(lesson.title);group.blocks=[];draft.steps.push(group);return group};
  for(const b of lesson.blocks||[]){
   if(b.type==='question'){const s=createStep('checkpoint');s.question=b.ref;s.title=bi('Verifica intermedia','Checkpoint');draft.steps.push(s);group=null;continue}
   if(b.type==='heading'){start().title=clone(b.text);continue}
   const s=group||start();
   if(b.type==='text')s.blocks.push({id:b.id,type:'rich',content:{it:[{text:b.text.it}],en:[{text:b.text.en}]}});
   if(b.type==='concept'){
    const c=course.concepts.find(x=>x.id===b.ref);if(!c)continue;
    draft.terms[c.id]={category:'concept',fields:[]};
    s.blocks.push({id:b.id,type:'rich',content:Object.fromEntries(['it','en'].map(lang=>[lang,[{ref:c.id,label:c.title[lang]},{text:' — '+c.text[lang]}]]))});
   }
   if(b.type==='sequence')s.blocks.push({id:b.id,type:'sequence',items:b.refs.map(id=>clone(course.concepts.find(c=>c.id===id)?.title||bi()))});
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
export function duplicateStep(step){const s=clone(step);s.id=uid('step');if(s.blocks)s.blocks=s.blocks.map(b=>({...b,id:uid()}));if(s.type==='checkpoint'){s.question='';delete s.recovery}if(s.type==='final')s.questions=[];return s}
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
 const out=[],add=(code,path,step=null,block=null,severity='error')=>out.push({code,path,step,block,severity});
 const biCheck=(x,path,s=null,b=null)=>{if(!isBi(x))add('translation',path,s,b)};
 const {concepts,questions,sources}=resourceIndex(course,d),cs=new Set(concepts.map(x=>x.id)),qs=new Set(questions.map(x=>x.id));
 biCheck(d.title,'title');if(!isBi(d.objectives))add('objectives','objectives',null,null,'warning');
 if(!d.steps.length)add('noSteps','steps');
 if(d.steps.length>50)add('limit','steps');
 const finals=d.steps.filter(s=>s.type==='final');
 if(finals.length!==1||d.steps.at(-1)?.type!=='final')add('finalLast','steps');
 if(['checkpoint','final'].includes(d.steps[0]?.type))add('firstTheory','steps',d.steps[0]?.id);
 const ids=new Set(),used=new Set();
 const question=(ref,s,path)=>{if(!qs.has(ref)){add('questionMissing',path,s.id);return}if(used.has(ref))add('questionDuplicate',path,s.id);used.add(ref)};
 for(const s of d.steps){
  if(ids.has(s.id)||!Object.hasOwn(stepTypes,s.type))add('invalidStep','type',s.id);ids.add(s.id);
  biCheck(s.title,'title',s.id);
  if(s.type==='checkpoint'){question(s.question,s,'question');if(s.recovery){biCheck(s.recovery.text,'recovery',s.id);question(s.recovery.question,s,'recovery')}else add('noRecovery','recovery',s.id,null,'warning');continue}
  if(s.type==='final'){if(!s.questions?.length)add('questionMissing','questions',s.id);else {if(s.questions.length<3)add('fewQuestions','questions',s.id,null,'warning');if(s.questions.length>10)add('limit','questions',s.id);s.questions.forEach(q=>question(q,s,'questions'))}continue}
  if(!s.blocks?.length)add('noBlocks','blocks',s.id);
  if(s.blocks?.length>40)add('limit','blocks',s.id);
  for(const b of s.blocks||[]){
   if(!blockTypes.includes(b.type))add('invalidBlock','type',s.id,b.id);
   if(b.type==='rich'){
    for(const lang of ['it','en']){
     const segs=b.content?.[lang];if(!Array.isArray(segs)||!segs.length||segs.length>100||!segs.some(x=>x.text?.trim()||x.label?.trim()))add('translation','content.'+lang,s.id,b.id);
     for(const x of segs||[]){if(x.ref&&(!cs.has(x.ref)||!d.terms[x.ref]||!x.label?.trim()))add('termMissing','content.'+lang,s.id,b.id);if(typeof x.text==='string'&&x.text.length>12000)add('limit','content.'+lang,s.id,b.id);if(x.href&&!/^https:\/\/[^\s]+$/i.test(x.href))add('link','content.'+lang,s.id,b.id)}
    }
   }else if(b.type==='image'){if(!validImage(b.src))add('imageMissing','image',s.id,b.id);biCheck(b.alt,'alt',s.id,b.id);biCheck(b.caption,'caption',s.id,b.id);if(!Object.hasOwn(sources,b.source))add('sourceMissing','source',s.id,b.id)}
   else if(b.items){if(!b.items.length||b.items.length>(b.type==='comparison'?6:12))add('limit','items',s.id,b.id);b.items.forEach((v,i)=>{if(b.type==='comparison'){biCheck(v.title,'items.'+i+'.title',s.id,b.id);biCheck(v.text,'items.'+i+'.text',s.id,b.id)}else biCheck(v,'items.'+i,s.id,b.id)})}
   else biCheck(b.text,'text',s.id,b.id);
  }
 }
 for(const [id,m] of Object.entries(d.terms)){if(!cs.has(id)||!Object.hasOwn(termTypes,m.category))add('termMissing','term/'+id);if(m.expanded)biCheck(m.expanded,'term/'+id);for(const f of m.fields||[]){biCheck(f.label,'term/'+id);biCheck(f.value,'term/'+id)}}
 for(const c of d.concepts){biCheck(c.title,'concept/'+c.id);biCheck(c.text,'concept/'+c.id);if(!Object.hasOwn(sources,c.source))add('sourceMissing','concept/'+c.id)}
 for(const q of d.questions){biCheck(q.prompt,'question/'+q.id);biCheck(q.explanation,'question/'+q.id);if(!cs.has(q.concept))add('termMissing','question/'+q.id);if(!q.options||q.options.length<2||q.options.length>8||!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length)add('solution','question/'+q.id);for(const o of q.options||[])biCheck(o,'question/'+q.id)}
 for(const [id,s] of Object.entries(d.sources)){biCheck(s.title,'source/'+id);if(!s.file?.trim()||!s.pages?.trim())add('sourceMissing','source/'+id)}
 return out;
}
export function compileDraft(course,d,{increment=true}={}){
 const errors=diagnose(course,d).filter(x=>x.severity==='error');if(errors.length)throw Error('Invalid draft: '+errors[0].code);
 if(d.courseVersion!==course.version)throw Error('Draft base version changed');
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
 pkg.readerLessons={...pkg.readerLessons,...(pkg.readerPilot?{[pkg.readerPilot.lessonId]:pkg.readerPilot}:{}),[d.id]:overlay};delete pkg.readerPilot;
 if(increment)pkg.version++;
 return parseCoursePackage(JSON.stringify(pkg));
}
export function historyFor(){const past=[],future=[];return{past,future,push(d){past.push(clone(d));if(past.length>80)past.shift();future.length=0},undo(d){if(!past.length)return null;future.push(clone(d));return past.pop()},redo(d){if(!future.length)return null;past.push(clone(d));return future.pop()}}}

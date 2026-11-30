import {parsePilot,termTypes} from './reader.js?v=0.5.87';
export const wikiTopics={
 'red-cross':{it:'Croce Rossa',en:'Red Cross',icon:'building-2'},
 'civil-protection':{it:'Protezione Civile',en:'Civil protection',icon:'shield'},
 health:{it:'Area sanitaria',en:'Health',icon:'heart-pulse'},
 law:{it:'Normativa',en:'Law',icon:'scale'},
 logistics:{it:'Logistica',en:'Logistics',icon:'package'},
 safety:{it:'Sicurezza',en:'Safety',icon:'shield'},
 communication:{it:'Comunicazione',en:'Communication',icon:'message-circle'}
};
export const wikiTypes={...termTypes,event:'history',equipment:'package',document:'file-text'};
export const wikiRelations={
 related:['Correlato a','Related to'],partOf:['Fa parte di','Part of'],contains:['Comprende','Contains'],
 regulatedBy:['Regolamentato da','Regulated by'],requires:['Richiede','Requires'],
 distinctFrom:['Si distingue da','Distinct from'],replaces:['Sostituisce','Replaces']
};
const inverse={related:'related',partOf:'contains',contains:'partOf',distinctFrom:'distinctFrom'};
const fail=()=>{throw Error('Invalid wiki metadata')};
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/.test(x)&&!Object.hasOwn(Object.prototype,x)&&x!=='prototype';
const str=(x,max=12000)=>typeof x==='string'&&x.trim().length>0&&x.length<=max?x:fail();
const bi=x=>{if(!x||typeof x!=='object'||Array.isArray(x))fail();return{it:str(x.it),en:str(x.en)}};
const arr=(x,max,fn)=>{if(!Array.isArray(x)||x.length>max)fail();return x.map(fn)};
const unique=(xs,key=x=>x)=>{if(new Set(xs.map(key)).size!==xs.length)fail();return xs};
export const wikiBlockTypes=new Set(['rich','heading','list','table','image','reference','key-points','comparison','example','warning','recap','sequence','timeline','hierarchy','diagram','flowchart','site-plan','gallery','bar-chart','formula','checklist','flashcards']);
// Intro formatting is optional, strictly text-only, and must match the plain
// title and summary retained for indexing, references and older clients.
export function parseWikiIntro(raw,plain){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail();
 const out={};
 for(const key of Object.keys(raw)){
  if(!['title','summary'].includes(key))fail();
  const localized=raw[key];if(!localized||typeof localized!=='object'||Array.isArray(localized))fail();
  out[key]={};
  for(const lang of Object.keys(localized)){
   if(!['it','en'].includes(lang))fail();
   const segs=arr(localized[lang],100,s=>{
    if(!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).some(k=>!['text','bold','italic','underline'].includes(k))||typeof s.text!=='string'||!s.text.length||s.text.length>12000||['bold','italic','underline'].some(k=>s[k]!==undefined&&typeof s[k]!=='boolean'))fail();
    return {text:s.text,...(s.bold?{bold:true}:{}),...(s.italic?{italic:true}:{}),...(s.underline?{underline:true}:{})};
   });
   const text=segs.map(s=>s.text).join('');
   if(!text.trim()||text.length>12000||key==='title'&&/[\r\n]/.test(text)||plain?.[key]?.[lang]!==undefined&&plain[key][lang]!==text)fail();
   if(segs.some(s=>s.bold||s.italic||s.underline))out[key][lang]=segs;
  }
  if(!Object.keys(out[key]).length)delete out[key];
 }
 return out;
}
// Preserve schema-v1 concept identities. Wiki is an optional strictly validated extension.
export function parseWikiMeta(raw,concepts,sources,self){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail();
 const cs=new Set(concepts.map(c=>c.id)),sourceOK=s=>typeof s==='string'&&Object.hasOwn(sources,s);
 const type=raw.type??'concept';if(typeof type!=='string'||!Object.hasOwn(wikiTypes,type))fail();
 const revision=raw.revision??1;if(!Number.isSafeInteger(revision)||revision<1)fail();
 const topics=unique(arr(raw.topics??[],30,x=>typeof x==='string'&&Object.hasOwn(wikiTopics,x)?x:fail()));
 if(raw.aliases!=null&&(typeof raw.aliases!=='object'||Array.isArray(raw.aliases)))fail();
 const aliases={it:unique(arr(raw.aliases?.it??[],40,x=>str(x,160))),en:unique(arr(raw.aliases?.en??[],40,x=>str(x,160)))};
 const fields=arr(raw.fields??[],30,f=>({label:bi(f?.label),value:bi(f?.value)}));
 const relations=unique(arr(raw.relations??[],100,r=>{if(!r||typeof r.type!=='string'||!Object.hasOwn(wikiRelations,r.type)||!cs.has(r.target)||r.target===self)fail();return{type:r.type,target:r.target}}),r=>r.type+'/'+r.target);
 const citations=unique(arr(raw.citations??[],100,c=>{if(!c||!sourceOK(c.sourceId))fail();return{sourceId:c.sourceId,...(c.locator!==undefined?{locator:str(c.locator,500)}:{})}}),c=>c.sourceId+'/'+(c.locator||''));
 const blocks=arr(raw.blocks??[],200,b=>{if(!b||!id(b.id)||!wikiBlockTypes.has(b.type))fail();return b});
 unique(blocks,b=>b.id);
 // Use exactly the Reader's content validator, without requiring an actual lesson or quiz.
 // A synthetic envelope is discarded after validation; never inserted into course data.
 const normalized=[],reserved=new Set(blocks.map(b=>b.id));
 for(let i=0;i<blocks.length;i+=40){
  const chunk=blocks.slice(i,i+40),terms=Object.create(null);
  for(const b of chunk)if(['rich','heading'].includes(b.type))for(const lang of ['it','en'])if(Array.isArray(b.content?.[lang]))for(const s of b.content[lang])if(s&&typeof s.ref==='string'&&cs.has(s.ref))terms[s.ref]={category:'concept',fields:[]};
 let a='wiki-validation-body',z='wiki-validation-end';while(reserved.has(a))a+='x';while(reserved.has(z))z+='x';
  const p=parsePilot({schemaVersion:2,lessonId:'wiki-validation',terms,steps:[{id:a,type:'theory',title:{it:'Voce',en:'Entry'},blocks:chunk},{id:z,type:'final',title:{it:'Fine',en:'End'},questions:['wiki-validation-q']}]},concepts,[{id:'wiki-validation-q'}],[{id:'wiki-validation'}]);
  for(const b of p.steps[0].blocks){if(['rich','heading'].includes(b.type)&&!['it','en'].every(l=>b.content[l].some(s=>s.text?.trim()||s.label?.trim())))fail();if(['image','reference'].includes(b.type)&&!sourceOK(b.source))fail();if(b.type==='gallery'&&b.items.some(x=>!sourceOK(x.source)))fail();normalized.push(b)}
 }
 const own=concepts.find(c=>c.id===self),intro=raw.intro!==undefined?parseWikiIntro(raw.intro,{title:own?.title,summary:own?.text}):{};
 const updatedAt=raw.updatedAt;if(updatedAt!==undefined&&(typeof updatedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(updatedAt)||!Number.isFinite(Date.parse(updatedAt))||new Date(updatedAt).toISOString()!==updatedAt))fail();
 return{type,revision,topics,aliases,fields,relations,citations,blocks:normalized,...(Object.keys(intro).length?{intro}:{}),...(raw.expanded!==undefined?{expanded:bi(raw.expanded)}:{}),...(updatedAt?{updatedAt}:{})};
}
export function normalizeWikiPreferences(raw,ids){
 const valid=x=>typeof x==='string'&&ids.has(x);
 return{bookmarks:[...new Set((Array.isArray(raw?.bookmarks)?raw.bookmarks:[]).filter(valid))],recent:[...new Set((Array.isArray(raw?.recent)?raw.recent:[]).filter(valid))].slice(0,50)};
}
export const wikiArticleRoute=id=>'library/article/'+encodeURIComponent(id);
export const WIKI_QUERY_LIMIT=256;
export const boundedWikiQuery=q=>String(q??'').slice(0,WIKI_QUERY_LIMIT);
export function parseWikiRoute(route){
 const raw=String(route||'').replace(/^#/,'').slice(0,8192),cut=raw.indexOf('?'),path=cut<0?raw:raw.slice(0,cut),incoming=new URLSearchParams(cut<0?'':raw.slice(cut+1)),parts=path.split('/'),params=new URLSearchParams();
 const decode=s=>{try{return decodeURIComponent(s||'')}catch{return ''}};
 const result=(view,articleId)=>({view,...(articleId!==undefined?{id:articleId}:{}),params});
 if(parts[0]!=='library')return result('index');
 if(parts[1]==='article'&&parts.length===3){const section=incoming.get('section');if(section&&/^wiki-(?:block-[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}|related|sources)$/.test(section))params.set('section',section);const a=decode(parts[2]);return result('article',id(a)?a:'')}
 if(parts[1]==='edit'&&parts.length===3){const a=decode(parts[2]);return result('edit',id(a)?a:'')}
 if(parts[1]==='new'&&parts.length===2)return result('new');
 const view=parts.length===2&&['bookmarks','recent'].includes(parts[1])?parts[1]:'index';
 const q=boundedWikiQuery(parts.length===2&&parts[1]&&view==='index'?decode(parts[1]):incoming.get('q'));
 if(q)params.set('q',q);
 const valid={topic:v=>Object.hasOwn(wikiTopics,v),type:v=>Object.hasOwn(wikiTypes,v),module:id,source:id,letter:v=>/^[A-Z#]$/.test(v),sort:v=>['az','za','relevance','updated',...(view==='recent'?['recent']:[])].includes(v)};
 for(const [k,check] of Object.entries(valid)){const v=incoming.get(k);if(v&&check(v))params.set(k,v)}
 return result(view);
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function buildWiki(course){
 const byId=new Map(course.concepts.map(c=>[c.id,{...c,summary:c.text,type:'concept',topics:[],aliases:{it:[],en:[]},fields:[],relations:[],citations:[],blocks:[],revision:1,lessons:new Set(),modules:new Set(),questions:new Set(),backlinks:new Set(),conflicts:[]}]));
 const questions=new Map((course.questions||[]).map(q=>[q.id,q]));
 const observations=new Map();
 const overlays=[course.readerPilot,...Object.values(course.readerLessons||{})].filter(Boolean);
 const byLesson=new Map(overlays.map(p=>[p.lessonId,p]));
 const visit=(ref,lesson)=>{const a=byId.get(ref);if(a&&lesson){a.lessons.add(lesson.id);if(lesson.moduleId)a.modules.add(lesson.moduleId)}};
 const qvisit=(ref,l)=>visit(questions.get(ref)?.concept,l);
 const walkRefs=(value,fn)=>{if(!value||typeof value!=='object')return;if(Array.isArray(value)){value.forEach(x=>walkRefs(x,fn));return}if(typeof value.ref==='string')fn(value.ref);for(const v of Object.values(value))walkRefs(v,fn)};
 for(const l of course.lessons||[]){
  for(const b of l.blocks||[]){if(b.type==='concept')visit(b.ref,l);if(b.type==='sequence')for(const ref of b.refs||[])visit(ref,l);if(b.type==='question')qvisit(b.ref,l)}
  const p=byLesson.get(l.id);if(!p)continue;
  for(const [ref,m] of Object.entries(p.terms||{})){if(!byId.has(ref))continue;const list=observations.get(ref)||[];list.push(m);observations.set(ref,list)}
  for(const step of p.steps||[]){for(const b of step.blocks||[])walkRefs(b,ref=>visit(ref,l));for(const q of [...(step.questions||[]),step.question,step.recovery?.question].filter(Boolean))qvisit(q,l)}
 }
 for(const q of questions.values()){const a=byId.get(q.concept);if(a){a.questions.add(q.id);if(q.moduleId)a.modules.add(q.moduleId)}}
 for(const a of byId.values()){
  const obs=observations.get(a.id)||[];
  for(const [key,target] of [['category','type'],['expanded','expanded'],['fields','fields']]){
   const vals=obs.map(o=>o[key]).filter(v=>v!==undefined&&(!Array.isArray(v)||v.length));
   if(vals.length&&vals.every(v=>equal(v,vals[0])))a[target]=vals[0];else if(vals.length)a.conflicts.push(key);
  }
  if(course.id==='pc-demo')a.topics=['civil-protection'];
  if(a.wiki){Object.assign(a,a.wiki);a.relations=a.relations.map(r=>({...r}));a.conflicts=[]}
  if(a.expanded)for(const lang of ['it','en'])a.aliases={...a.aliases,[lang]:[...new Set([...a.aliases[lang],a.expanded[lang]])]};
  a.citations=a.citations.map(c=>({...c}));
  const cite=(sourceId,first=false)=>{if(typeof sourceId!=='string'||!Object.hasOwn(course.sources||{},sourceId)||a.citations.some(c=>c.sourceId===sourceId))return;const item={sourceId,derived:true};if(first)a.citations.unshift(item);else a.citations.push(item)};
  cite(a.source,true);for(const b of a.blocks){if(['image','reference'].includes(b.type))cite(b.source);if(b.type==='gallery')for(const item of b.items)cite(item.source)}

 }
 for(const a of byId.values()){
  for(const r of a.relations.filter(r=>!r.derived)){const target=byId.get(r.target);if(target){target.backlinks.add(a.id);const kind=inverse[r.type];if(kind&&!target.relations.some(x=>x.type===kind&&x.target===a.id))target.relations=[...target.relations,{type:kind,target:a.id,derived:true}]}}
  walkRefs(a.blocks,ref=>{if(ref!==a.id)byId.get(ref)?.backlinks.add(a.id)});
 }
 return{course,byId,articles:[...byId.values()]};
}

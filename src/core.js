export function validate(doc){const errors=[],ids=new Set(),qs=new Set(doc.questions.map(x=>x.id)),cs=new Set(doc.concepts.map(x=>x.id));if(doc.schemaVersion!==1)errors.push("schema");for(const c of doc.concepts)if(!doc.sources[c.source])errors.push("source:"+c.id);for(const q of doc.questions)if(!cs.has(q.concept)||!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length)errors.push("question:"+q.id);for(const l of doc.lessons){for(const b of l.blocks){if(ids.has(b.id))errors.push("duplicate:"+b.id);ids.add(b.id);if(!["text","heading","concept","sequence","question"].includes(b.type))errors.push("type:"+b.id);if(b.type==="concept"&&!cs.has(b.ref)||b.type==="question"&&!qs.has(b.ref)||b.type==="sequence"&&(!Array.isArray(b.refs)||b.refs.some(x=>!cs.has(x))))errors.push("reference:"+b.id)}}return errors}
export function score(questions,answers){return questions.reduce((n,q)=>n+(answers[q.id]===q.correct?1:0),0)}
export function moveBlock(blocks,index,delta){const target=index+delta;if(target<0||target>=blocks.length)return blocks.slice();const a=blocks.slice();[a[index],a[target]]=[a[target],a[index]];return a}
export function initialState(){return {schemaVersion:1,language:"it",scale:100,theme:"light",contrast:false,motion:false,termBackground:false,termBorder:false,completed:[],last:null,lessonAnswers:{},notes:{},attempt:null,history:[],drafts:{}}}
export function normalizeState(raw){const base=initialState();if(!raw||raw.schemaVersion!==1)return base;return {...base,...raw,termBackground:raw.termBackground===true,termBorder:raw.termBorder===true,language:["it","en"].includes(raw.language)?raw.language:"it",scale:[100,115,130,150,175,200].includes(raw.scale)?raw.scale:100,theme:["light","dark","system"].includes(raw.theme)?raw.theme:"light"}}
export function shuffled(ids,rng=Math.random){const a=ids.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
// Persist presentation permutations separately from canonical option indices.
export function stableOrder(saved,values,rng=Math.random,preserve=false){
 const allowed=new Set(values);
 if(Array.isArray(saved)&&saved.length===values.length&&new Set(saved).size===values.length&&saved.every(x=>allowed.has(x)))return saved.slice();
 return preserve?values.slice():shuffled(values,rng);
}

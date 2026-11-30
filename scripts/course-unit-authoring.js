// Pure structured authoring compiler for database ingestion. Never commits course material.
// Tuples are [Italian, English]; every question supplies feedback and canonical correct option.
export const bi=(it,en)=>({it,en});
const tr=x=>{if(!Array.isArray(x)||x.length!==2||x.some(s=>typeof s!=='string'||!s.trim()))throw Error('bilingual text required');return bi(...x)};
export const p=(it,en)=>({type:'rich',content:{it:[{text:it}],en:[{text:en}]}});
export const list=(...items)=>({type:'list',items:items.map(tr)});
export const key=(...items)=>({type:'key-points',items:items.map(tr)});
export const compare=(...items)=>({type:'comparison',items:items.map(([title,text])=>({title:tr(title),text:tr(text)}))});
export const table=(columns,rows)=>({type:'table',columns:columns.map(tr),rows:rows.map(r=>r.map(tr))});
export const sequence=(...items)=>({type:'sequence',items:items.map(tr)});
export const timeline=(title,items)=>({type:'timeline',title:tr(title),items:items.map(([date,title,text])=>({date:tr([date,date]),title:tr(title),text:tr(text)}))});
export const flash=(title,items)=>({type:'flashcards',title:tr(title),items:items.map(([front,back],i)=>({id:'f'+i,front:tr(front),back:tr(back)}))});
export const matching=(title,pairs,feedback)=>({type:'matching',title:tr(title),pairs:pairs.map(([prompt,answer],i)=>({id:'m'+i,prompt:tr(prompt),answer:tr(answer)})),feedback:tr(feedback)});
export const ordering=(title,items,feedback)=>({type:'ordering',title:tr(title),items:items.map((text,i)=>({id:'o'+i,text:tr(text)})),feedback:tr(feedback)});
export const warning=(it,en)=>({type:'warning',text:bi(it,en)});
export const example=(it,en)=>({type:'example',text:bi(it,en)});
export const check=(title,items)=>({type:'checklist',title:tr(title),items:items.map((text,i)=>({id:'c'+i,text:tr(text)}))});
export const gap=(title,items,feedback)=>({type:'completion',title:tr(title),items:items.map(([before,after,options,correct],i)=>({id:'g'+i,before:bi(...before),after:bi(...after),options:options.map(tr),correct})),feedback:tr(feedback)});
const visible=(b,lang)=>{switch(b.type){case 'rich':return b.content[lang].map(x=>x.text).join('');case 'list':case 'key-points':case 'sequence':return b.items.map(x=>x[lang]).join('; ');case 'table':return b.columns.map(x=>x[lang]).join(' | ')+'\n'+b.rows.map(r=>r.map(x=>x[lang]).join(' | ')).join('\n');case 'comparison':case 'timeline':return b.items.map(x=>[x.date?.[lang],x.title[lang],x.text[lang]].filter(Boolean).join(': ')).join('\n');case 'warning':case 'example':return b.text[lang];case 'flashcards':return b.items.map(x=>x.front[lang]+': '+x.back[lang]).join('\n');case 'checklist':return b.items.map(x=>x.text[lang]).join('; ');default:return ''}};
export function compileUnit({position,moduleId,id,title,pages,file,sections,recap,exercise=[]}){
 const source=id+'-source',lessons=[],concepts=[],questions=[],steps=[],blocks=[],terms={};let n=0;
 const sourceTitle=bi(file+' — slide '+pages,file+' — slides '+pages);
 const sources={[source]:{file,pages,title:sourceTitle}};
 const step=(type,title,other)=>({id:id+'-s'+(++n),type,title:tr(title),...other});
 const createQuestion=(q,concept,i,j)=>{if(!q||q.length!==4)throw Error('question requires prompt, options, correct, explanation');const [prompt,options,correct,explanation]=q;if(!Number.isInteger(correct)||correct<0||correct>=options.length||options.length<3||options.length>5)throw Error('invalid answer');const shift=(position+i+j)%options.length;const ordered=options.slice(shift).concat(options.slice(0,shift));const qid=id+'-q'+i+'-'+j;questions.push({id:qid,moduleId,concept,prompt:tr(prompt),options:ordered.map(tr),correct:(correct+options.length-shift)%options.length,explanation:tr(explanation)});blocks.push({id:qid+'-block',type:'question',ref:qid});return qid};
 const finals=[];
 for(const [i,s] of sections.entries()){
  const [name,content,q1,q2,category='concept']=s,cid=id+'-c'+(i+1);
  const c={id:cid,title:tr(name),text:bi(...['it','en'].map(lang=>content.map(b=>visible(b,lang)).filter(Boolean).join('\n\n'))),source};
  concepts.push(c);terms[cid]={category,fields:[]};blocks.push({id:cid+'-block',type:'concept',ref:cid});
  steps.push(step('theory',name,{blocks:[...content,...(i===0?[{type:'reference',title:bi('Fonte','Source'),text:bi('Dispensa OPEM del Comitato di Ravenna, slide '+pages,'Ravenna Committee OPEM handout, slides '+pages),source}]:[])]}));
  const qid=createQuestion(q1,cid,i+1,1);finals.push(createQuestion(q2,cid,i+1,2));
  steps.push(step('checkpoint',['Verifica: '+name[0],'Check: '+name[1]],{question:qid}));
 }
 if(exercise.length)steps.push(step('example',['Applica ciò che hai imparato','Apply what you learned'],{blocks:exercise}));
 steps.push(step('recap',['Da ricordare','Remember'],{blocks:[{type:'recap',items:recap.map(tr)}]}));
 steps.push(step('final',['Verifica finale','Final check'],{questions:finals}));
 return {position,lesson_id:id,lesson:{id,version:3,moduleId,title:tr(title),blocks},reader:{schemaVersion:2,lessonId:id,terms,steps},concepts,questions,sources};
}

export function authoring(moduleId,file){
 const B=s=>{const a=s.split('§');if(a.length===1)return [s,s];if(a.length!==2)throw Error('invalid bilingual separator');return a};
 const P=s=>p(...B(s)),L=(...a)=>list(...a.map(B)),K=(...a)=>key(...a.map(B)),C=(...a)=>compare(...a.map(([h,t])=>[B(h),B(t)])),W=s=>warning(...B(s)),E=s=>example(...B(s));
 const Q=(pr,a,b,c,why)=>[B(pr),[a,b,c].map(B),0,B(why)],S=(h,bs,q1,q2,cat)=>[B(h),bs,q1,q2,cat];
 const T=(h,a)=>timeline(B(h),a.map(([d,t,x])=>[d,B(t),B(x)])),F=(h,a)=>flash(B(h),a.map(([x,y])=>[B(x),B(y)])),M=(h,a,f)=>matching(B(h),a.map(([x,y])=>[B(x),B(y)]),B(f)),O=(h,a,f)=>ordering(B(h),a.map(B),B(f));
 const TB=(cols,rows)=>table(cols.map(B),rows.map(r=>r.map(B))),SEQ=(...items)=>sequence(...items.map(B)),CH=(h,items)=>check(B(h),items.map(B));
 const U=(position,id,title,pages,sections,recap,exercise=[])=>compileUnit({position,moduleId,id,title:B(title),pages,file,sections,recap:recap.map(B),exercise});
 return {B,P,L,K,C,W,E,Q,S,T,F,M,O,TB,SEQ,CH,U};
}
export function insertUnitsSQL(versionId,units){
 if(!/^[a-f0-9-]{36}$/.test(versionId)||!Array.isArray(units)||!units.length)throw Error('invalid batch');
 const lit="'"+JSON.stringify(units).replaceAll("'","''")+"'::jsonb";
 return "insert into public.cri_course_units(version_id,position,lesson_id,lesson,reader,concepts,questions,sources) select '"+versionId+"',position,lesson_id,lesson,reader,concepts,questions,sources from jsonb_to_recordset("+lit+") as x(position integer,lesson_id text,lesson jsonb,reader jsonb,concepts jsonb,questions jsonb,sources jsonb) returning position,lesson_id,jsonb_array_length(questions) as questions";
}

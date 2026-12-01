// Deterministic identity/equivalence selection; no AI, network, or persistence.
// The caller must enforce authorization before supplying this pool.
export function normalizeQuestionText(value){
 if(typeof value!=='string')return '';
 return value.normalize('NFKC').toLowerCase().replace(/[‘’]/gu,"'").replace(/[‐‑‒–—]/gu,'-')
   .replace(/[\s\p{Z}]+/gu,' ').trim().replace(/[?!.,;:…]+$/u,'').trim()
   .replace(/[,;:!?]+(?= )/gu,'');
}
const normalizedLabels=(rows,lang)=>Array.isArray(rows)?rows.map(o=>normalizeQuestionText(o?.label?.[lang]??o?.[lang])).sort():[];
export function questionDuplicateKeys(q){
 const keys=[];
 if(typeof q.id==='string'&&q.id)keys.push('id:'+q.id);
 const group=q.groupId??q.equivalenceGroup;
 if(typeof group==='string'&&group)keys.push('group:'+group);
 for(const lang of ['it','en']){
  const prompt=normalizeQuestionText(q.prompt?.[lang]??(lang==='it'?q.prompt:undefined));
  if(!prompt)continue;
  // Generic ordering/matching prompts or distinct images are not the same task.
  // Choice order is never significant; preserve the set of items for these types.
  const context=q.type==='visual'?[q.image||'',normalizeQuestionText(q.alt?.[lang])]:
   q.type==='ordering'?[normalizedLabels(q.options,lang)]:
   q.type==='matching'?[normalizedLabels(q.options,lang),normalizedLabels(q.pairs,lang)]:[];
  keys.push('text:'+JSON.stringify([lang,q.type||'single',prompt,context]));
 }
 return keys;
}
// A pair can match by ID, either translated prompt, or confirmed equivalence.
// Union transitively so a bridge cannot allow two members of a cluster.
export function questionClusters(pool){
 const parent=pool.map((_,i)=>i),first=new Map();
 function find(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i}
 function join(a,b){a=find(a);b=find(b);if(a!==b)parent[b]=a}
 pool.forEach((q,i)=>{for(const key of questionDuplicateKeys(q)){if(first.has(key))join(first.get(key),i);else first.set(key,i)}});
 const groups=new Map();
 pool.forEach((q,i)=>{const root=find(i);if(!groups.has(root))groups.set(root,[]);groups.get(root).push(q)});
 return [...groups.values()];
}
// Match quota slots to distinct equivalence clusters. Greedy assignment can
// reject a feasible quota if two objectives share a cluster. Augmenting paths
// reassign previously matched slots instead of violating quotas or uniqueness.
export function selectDistinctQuestions(pool,count,quotas={}){
 const groups=questionClusters(pool);
 const requested=Object.entries(quotas);
 const slots=requested.flatMap(([objective,n])=>Array.from({length:n},()=>objective));
 if(slots.length>count)throw Error('quota-unavailable');
 const choices=slots.map(objective=>groups.flatMap((rows,i)=>rows.some(q=>q.objective===objective)?[i]:[]));
 const assignment=new Map();
 function match(slot,seen){
  for(const g of choices[slot]){
   if(seen.has(g))continue;seen.add(g);
   const other=assignment.get(g);
   if(other===undefined||match(other,seen)){assignment.set(g,slot);return true}
  }
  return false;
 }
 for(let i=0;i<slots.length;i++)if(!match(i,new Set()))throw Error('quota-unavailable');
 const bySlot=new Map([...assignment].map(([group,slot])=>[slot,group]));
 const items=slots.map((objective,i)=>groups[bySlot.get(i)].find(q=>q.objective===objective));
 for(let g=0;g<groups.length&&items.length<count;g++)if(!assignment.has(g))items.push(groups[g][0]);
 return items;
}
// Canonical bank revisions are already authorized and validated by server.
// No implicit cross-course adoption and no reserved items in a browser pool.
export function scopePracticeQuestions(rows,{kind,courseType,courseUid,lessonId}){
 if(!['lesson','autonomous'].includes(kind)||typeof courseType!=='string'||!courseType)return [];
 return rows.filter(q=>q.courseType===courseType&&q.status==='published'&&q.visibility!=='reserved'&&(
  kind==='autonomous'?q.visibility==='shared'&&q.sharedApproved===true:
  typeof courseUid==='string'&&typeof lessonId==='string'&&Array.isArray(q.adoptions)&&q.adoptions.some(a=>a.courseUid===courseUid&&a.lessonId===lessonId&&a.revisionId===q.revisionId)));
}

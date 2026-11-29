// Optimistic single-key writes: never overwrite changes observed from another tab.
// localStorage has no cross-key transaction or compare-and-swap; this detects stale
// snapshots, but simultaneous writes between check and set remain a platform limit.
export function writeSnapshot(store,key,expected,value){
 try{
  if(store.getItem(key)!==expected)return {ok:false,reason:'conflict'};
  store.setItem(key,value);return{ok:true,reason:null};
 }catch{return{ok:false,reason:'storage'}}
}
export function normalizeDraftMap(raw){
 const out=Object.create(null);
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;
 for(const [id,d] of Object.entries(raw)){
  if(typeof id!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/.test(id)||Object.hasOwn(Object.prototype,id)||id==='prototype'||!d||d.id!==id||d.schemaVersion!==2||!Array.isArray(d.steps)||!Array.isArray(d.concepts)||!Array.isArray(d.questions)||!d.terms||!d.sources)continue;
  out[id]=d;
 }
 return out;
}

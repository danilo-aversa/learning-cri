// Stable interface: never sync lesson answers, notes, history, drafts or other course data.
export const preferenceDefaults=Object.freeze({language:'it',theme:'light',scale:100,contrast:false,motion:false,strongFocus:false,termBackground:false,termBorder:false});
export const preferenceHandoffKey='learning-cri-preferences-handoff-v1';
const enums={language:['it','en'],theme:['light','dark','system'],scale:[100,115,130,150,175,200]};
export function validatePreferences(value){
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('preferences-invalid');
  const output={...preferenceDefaults};
  for(const [key,val] of Object.entries(value)){
    if(!Object.hasOwn(preferenceDefaults,key))throw Error('preferences-invalid');
    if(Object.hasOwn(enums,key)?!enums[key].includes(val):typeof val!=='boolean')throw Error('preferences-invalid');
    output[key]=val;
  }
  return output;
}
export function localPreferences(value){
  const output={};
  for(const key of Object.keys(preferenceDefaults))if(Object.hasOwn(value||{},key)){
    const val=value[key];if(Object.hasOwn(enums,key)?enums[key].includes(val):typeof val==='boolean')output[key]=val;
  }
  return {...preferenceDefaults,...output};
}
export function writePreferenceHandoff(storage,preferences){
  storage.setItem(preferenceHandoffKey,JSON.stringify({version:1,preferences:validatePreferences(preferences)}));
}
export function readPreferenceHandoff(storage){
  const raw=storage.getItem(preferenceHandoffKey);if(!raw)return null;
  const data=JSON.parse(raw);
  if(data.version!==1)throw Error('preferences-invalid');
  return {raw,preferences:validatePreferences(data.preferences)};
}
export function clearPreferenceHandoff(storage,raw){
  if(storage.getItem(preferenceHandoffKey)===raw)storage.removeItem(preferenceHandoffKey);
}

// Section navigation uses real native buttons (not an ARIA tablist). Domain
// access, dirty-state and asynchronous checks precede the accepted selection.
export function createSectionSelection({button,sections,onSelect,className='btn teacher-tab'}){
 const controls=Object.create(null);
 function control(key,label,glyph,attrs={}){
  if(!Object.hasOwn(sections,key)||controls[key])throw Error('invalid section control');
  const el=button(label,()=>onSelect(key),false,glyph,{class:className,'aria-controls':sections[key].id,'aria-pressed':'false',...attrs});controls[key]=el;return el;
 }
 function select(key){
  if(!Object.hasOwn(sections,key))return false;
  for(const [name,section] of Object.entries(sections)){section.hidden=name!==key;controls[name]?.setAttribute('aria-pressed',String(name===key))}
  return true;
 }
 return Object.freeze({controls,control,select});
}

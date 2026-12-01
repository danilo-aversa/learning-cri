// The theme registry is presentation-only. Themes share the exact same layout
// metrics and semantic renderer: changing a theme never changes slide count.
const theme=(id,it,en,descriptionIt,descriptionEn)=>Object.freeze({id,name:Object.freeze({it,en}),description:Object.freeze({it:descriptionIt,en:descriptionEn})});
export const PRESENTATION_THEMES=Object.freeze([
 theme('editorial','Editoriale','Editorial','Bianco, rosso CRI e verifiche coordinate.','White, CRI red and consistent exercises.'),
 theme('essential','Essenziale','Essential','Superfici chiare, linee sottili e accenti sobri.','Light surfaces, fine rules and restrained accents.'),
 theme('night','Notturno','Night','Fondo grafite, testo chiaro e contrasti luminosi.','Graphite canvas, light type and luminous accents.')
]);
export const DEFAULT_PRESENTATION_THEME='editorial';
export function normalizePresentationTheme(value){return PRESENTATION_THEMES.some(t=>t.id===value)?value:DEFAULT_PRESENTATION_THEME}
export function createPresentationPreferences(storage){
 const memory=new Map(),key=scope=>'cri.presentation.theme.v1:'+encodeURIComponent(scope||'local');
 return Object.freeze({
  get(scope){const k=key(scope);if(memory.has(k))return memory.get(k);try{return normalizePresentationTheme(storage?.getItem(k))}catch{return DEFAULT_PRESENTATION_THEME}},
  set(scope,value){const k=key(scope),id=normalizePresentationTheme(value);memory.set(k,id);try{storage?.setItem(k,id)}catch{}return id}
 });
}
export function createPresentationThemePicker({h,language='it',value,onChange}){
 const L=x=>x[language==='en'?'en':'it'];let selected=normalizePresentationTheme(value),disabled=false;
 const buttons=PRESENTATION_THEMES.map(t=>h('button',{type:'button',class:'presentation-theme-option','data-theme-option':t.id,'aria-pressed':String(selected===t.id),onClick:()=>{if(disabled||selected===t.id)return;selected=t.id;sync();onChange?.(selected)}},h('span',{class:'presentation-theme-swatch','data-swatch-theme':t.id,'aria-hidden':'true'},h('span',{class:'presentation-theme-swatch-title'}),h('span',{class:'presentation-theme-swatch-line'}),h('span',{class:'presentation-theme-swatch-block'})),h('span',{class:'presentation-theme-option-name'},L(t.name)),h('span',{class:'presentation-theme-option-description'},L(t.description))));
 function sync(){buttons.forEach((b,i)=>{b.setAttribute('aria-pressed',String(PRESENTATION_THEMES[i].id===selected));b.disabled=disabled})}
 return {element:h('div',{class:'presentation-theme-picker',role:'group','aria-label':language==='en'?'Presentation style':'Stile della presentazione'},buttons),value:()=>selected,setDisabled:v=>{disabled=!!v;sync()},setValue:v=>{selected=normalizePresentationTheme(v);sync()}};
}

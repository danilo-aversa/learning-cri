import {commandLabel,createPortalHeader} from './application-shell.js?v=1';
// Canonical application UI constructors. Preserve established selectors and native semantics.
// Inject h/icon for deterministic domain UI tests; no global DOM is read on import.
import {h as defaultH,icon as defaultIcon} from './ui-dom.js?v=1';
export function createApplicationUI({h=defaultH,icon=defaultIcon,t=key=>key,buttonFactory=null}={}){
 const btn=(label,fn,primary=false,ico=null,attrs={})=>h("button",{type:"button",class:"btn inline-flex items-center "+(primary?"primary":""),onClick:fn,...attrs},ico?icon(ico):null,label);
 const link=(label,route,ico)=>h("a",{href:"#"+route,class:"btn"},ico?icon(ico):null,label);
 const stack=(...c)=>h("div",{class:"stack flex flex-col gap-[var(--space-5)]"},c);
 const panel=(...c)=>h("section",{class:"panel stack"},c);
 const actionGroup=(alignment,c)=>h("div",{class:"actions screen-only flex flex-wrap items-center"+(alignment==='end'?' actions-end':'')},c);
 const actions=(...c)=>actionGroup('start',c);
 const endActions=(...c)=>actionGroup('end',c);
 const accordion=(label,...children)=>h("details",{class:"wb-accordion"},h("summary",{},h("span",{},label),icon("chevron-down")),h("div",{class:"accordion-content stack compact"},children));
 const heading=(name,back)=>h("div",{class:"page-heading stack"},back?h("div",{class:"page-heading-actions screen-only"},h("a",{href:"#"+back,class:"btn teacher-command back-link"},icon("arrow-left"),t("back"))):null,h("h1",{tabindex:"-1"},name));
 const sectionHead=(name,ico)=>h("div",{class:"section-head flex items-center"},h("span",{class:"symbol"},icon(ico)),h("h2",{},name));

 const command=(label,fn,primary=false,ico=null,attrs={})=>(buttonFactory||btn)(label,fn,primary,ico,{class:'btn teacher-command'+(primary?' primary':''),...attrs});
 // One command family. Header presentation changes only contrast and compact expansion.
 const headerCommand=(label,fn,ico,attrs={})=>command(label,fn,false,ico,{'data-expand-command':'true',...commandLabel(label),...attrs});
 const headerTextCommand=(label,fn,ico,attrs={})=>headerCommand(label,fn,ico,{'data-expand-command':'false',...attrs});
 const submitCommand=(label,ico,attrs={})=>command(label,null,true,ico,{type:'submit',...attrs});
 // Icon-only controls have an explicit accessible name; the visual variant is contextual.
 const iconButton=(label,glyph,fn,attrs={})=>{
  const options={class:'btn atelier-icon-button',...commandLabel(Object.hasOwn(attrs,'aria-label')?attrs['aria-label']:label,Object.hasOwn(attrs,'title')?attrs.title:label),...attrs};
  return buttonFactory?buttonFactory('',fn,false,glyph,options):h('button',{type:'button',onClick:fn,...options},icon(glyph));
 };
 const tag=(label,attrs={})=>h('span',{class:'personal-course-tag',...attrs},label);
 const progress=(value,max,label)=>h('progress',{class:'progress',max,value,'aria-label':label});
 const field=(title,input,{variant='standard',id=null,multiline=false}={})=>{
  if(variant==='linked'){
   if(!id)throw Error('linked field requires id');
   input.id=id;return h('div',{class:'field'},h('label',{for:id},title),input);
  }
  if(variant==='builder')return h('label',{class:'teacher-builder-field'+(multiline?' teacher-course-description':''),for:id},h('span',{},title),input);
  if(variant==='builder-plain')return h('label',{class:'teacher-builder-field'},title,input);
  if(variant==='homework')return h('label',{class:'homework-field'},h('span',{class:'small'},title),input);
  if(variant==='wrapped')return h('label',{class:'field'},h('span',{},title),input);
  if(variant!=='standard')throw Error('unknown field variant');
  return h('label',{class:'field'},title,input);
 };
 // Settings rows keep their native labelled control, including the custom checkbox track.
 const settingRow=(label,control,{filter=false,labelControl=control,accessibleLabel=label}={})=>{
  labelControl.setAttribute('aria-label',accessibleLabel);
  return h('label',{class:'settings-row'+(filter?' wiki-filter-field':'')},h('span',{class:'settings-label'},label),control);
 };
 const settingToggle=(label,checked,onChange)=>{
  const input=h('input',{type:'checkbox',checked,onChange:e=>onChange(e.target.checked)});
  return settingRow(label,h('span',{class:'settings-switch'},input,h('span',{class:'settings-switch-track','aria-hidden':'true'},h('span',{class:'settings-switch-thumb'}))),{labelControl:input});
 };
 const choice=(items,value,attrs={})=>h('select',attrs,items.map(([id,text])=>h('option',{value:id,...(value===undefined?{}:{selected:id===value})},text)));
 const notice=(message,alert=false,scope=null)=>h('p',{class:'small muted',role:alert?'alert':'status','data-load-scope':alert?null:scope},message);
 const searchControl=(input,{submitLabel=null,onSubmit=null,className='search-box'}={})=>{
  const glyph=h('span',{class:'search-icon','aria-hidden':'true'},icon('search'));
  return onSubmit?h('form',{class:className,role:'search',onSubmit:e=>{e.preventDefault();onSubmit(input.value.trim())}},glyph,input,h('button',{type:'submit',class:'search-submit','aria-label':submitLabel,title:submitLabel},icon('arrow-right'))):h('div',{class:className},glyph,input);
 };
 const catalogueRow=(symbol,title,meta,control,extra=null)=>h('article',{class:'personal-catalogue-row'},h('span',{class:'symbol','aria-hidden':'true'},icon(symbol)),h('div',{class:'personal-catalogue-copy'},h('h3',{},title),meta?h('p',{class:'small muted'},meta):null,extra),h('div',{class:'personal-catalogue-action'},control));
 const catalogueSection=(title,rows,tools=null)=>h('section',{class:'personal-catalogue-section'},h('div',{class:'personal-catalogue-heading'},h('h2',{},title),tools),h('div',{class:'personal-catalogue-list'},rows));
 const questionRow=(prompt,meta=null,{disclosure=false,onClick=null}={})=>h(disclosure?'summary':onClick?'button':'div',{class:'question-list-row'+(onClick?' question-list-open personal-catalogue-row':''),type:onClick?'button':null,onClick},h('span',{class:'symbol','aria-hidden':'true'},icon('circle-help')),h('span',{class:'question-list-copy'},h('span',{class:'question-list-prompt'},prompt),meta?h('span',{class:'question-list-meta'},meta):null),disclosure||onClick?h('span',{class:'question-list-chevron','aria-hidden':'true'},icon(disclosure?'chevron-down':'chevron-right')):null);
 const teacherRow=(glyph,title,description,control)=>h('div',{class:'list-row teacher-action-row'},h('span',{class:'symbol'},icon(glyph)),h('div',{class:'stack compact teacher-overview-copy'},h('strong',{},title),description?h('small',{class:'muted'},description):null),control);
 // Management sections reuse the Reader's established visual frame, not its didactic content.
 const teacherSection=(readerHeader,readerDocument,title,content,subtitle=null)=>readerDocument(subtitle===null?readerHeader(title):readerHeader(title,subtitle),content,{class:'teacher-reader-section'});
 const header=(brandLabel,nav)=>createPortalHeader(h,{brandLabel,nav});
 return Object.freeze({h,icon,btn,link,stack,panel,actions,endActions,accordion,heading,sectionHead,command,headerCommand,headerTextCommand,submitCommand,iconButton,tag,progress,field,settingRow,settingToggle,choice,notice,searchControl,catalogueRow,catalogueSection,questionRow,teacherRow,teacherSection,header});
}

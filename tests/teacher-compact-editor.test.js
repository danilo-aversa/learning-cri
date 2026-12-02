import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCourseTypePicker,matchingCourseTypes} from '../src/course-type-picker.js';
import {contentLanguage,parseCourseInfo} from '../src/course-info.js';
import {renderProgrammeSummary} from '../src/course-programme-ui.js';
class Element{
 constructor(tag,attrs={},children=[]){this.tag=tag;this.attrs=attrs;this.children=children.flat(Infinity).filter(x=>x!=null&&x!==false);this.handlers={};this.value='';this.open=false;this.hidden=!!attrs.hidden;this.textContent=this.children.filter(x=>typeof x==='string').join('')}
 addEventListener(key,fn){this.handlers[key]=fn}
 replaceChildren(...nodes){this.children=nodes}
 focus(){this.focused=true}
 setAttribute(k,v){this.attrs[k]=String(v)}
 querySelector(tag){return this.children.find(x=>x instanceof Element&&x.tag===tag)||this.children.filter(x=>x instanceof Element).map(x=>x.querySelector(tag)).find(Boolean)}
 event(key,args={}){this.handlers[key]?.({preventDefault(){},stopPropagation(){},...args})}
}
const h=(tag,attrs,...children)=>new Element(tag,attrs,children),icon=n=>h('i',{},n),tr=(it,en)=>it;
const types=[{code:'opem',label:'OPEM — Operatore emergenza'},{code:'tssa',label:'TSSA — Trasporto sanitario'},{code:'other',label:'Altro'}];
const find=(node,cls)=>node?.attrs?.class?.split(' ').includes(cls)?node:node?.children?.filter(x=>x instanceof Element).map(x=>find(x,cls)).find(Boolean);
test('Short catalogue selection keeps the visible field label and searchable full descriptions',()=>{
 const changes=[];const x=createCourseTypePicker({h,icon,tr,types,value:'opem',shortLabel:true,onChange:v=>changes.push(v)});
 const details=x.node.querySelector('details'),summary=details.querySelector('summary'),search=details.querySelector('input'),results=find(x.node,'cri-type-options');
 assert.equal(find(x.node,'cri-type-label').textContent,'Corso di riferimento CRI');
 assert.equal(summary.children[0].textContent,'OPEM');
 assert.equal(summary.title,types[0].label);
 assert.equal(results.children.length,0,'closed picker must not render options');
 details.open=true;details.event('toggle');assert.equal(results.children.length,3);
 assert.equal(results.children.filter(b=>b.tabIndex===0).length,1);
 search.value='trasporto';search.event('input');
 assert.equal(results.children.length,1);assert.equal(x.value,'opem');
 assert.equal(find(results.children[0],'cri-type-option-name').textContent,'Trasporto sanitario');
 search.event('keydown',{key:'Enter'});assert.equal(x.value,'tssa');assert.equal(summary.children[0].textContent,'TSSA');assert.deepEqual(changes,['tssa']);
 assert.equal(details.open,false);assert.equal(summary.focused,true);
 details.event('toggle');assert.equal(results.children.length,0);assert.match(summary.attrs['aria-label'],/TSSA/);
 assert.equal(matchingCourseTypes(types,'emergenza opem').length,1);
});
test('Full creation picker and compact header tag retain their existing behaviour',()=>{
 const full=createCourseTypePicker({h,icon,tr,types,value:'opem'});
 assert.equal(find(full.node,'cri-type-current').textContent,types[0].label);
 const compact=createCourseTypePicker({h,icon,tr,types,value:'opem',compact:true});
 assert.equal(find(compact.node,'cri-type-current').textContent,'OPEM');assert.equal(find(compact.node,'cri-type-label'),undefined);
 const unofficial=createCourseTypePicker({h,icon,tr,types,value:'other',shortLabel:true});
 assert.equal(find(unofficial.node,'cri-type-current').textContent,'Corso non ufficiale');
});
test('Editor actions do not depend on languages; publication opens the single checklist',()=>{
 const ui=readFileSync(new URL('../src/teacher-workspace-ui.js',import.meta.url),'utf8'),css=readFileSync(new URL('../styles/app.css',import.meta.url),'utf8');
 assert.match(ui,/class:'teacher-builder-footer'\},state,ui\.endActions\(publishDraft,save\)/);
 assert.doesNotMatch(ui,/function paintLessons\(|class:'teacher-builder-pending'/);
 assert.match(ui,/checkPublication\(true\)/);
 assert.match(ui,/details.open=expand\|\|wasOpen/);
 assert.match(ui,/isPending\?tool\(tr\('Elimina modifiche'/);
 assert.match(ui,/const languageChoices=allLocales\.map/);
 assert.match(ui,/checked:info\.languages\.includes\(key\)/);
 assert.match(ui,/disabled:info\.languages\.length===1&&info\.languages\.includes\(key\)/);
 assert.doesNotMatch(ui,/tr\('Lingua principale','Primary language'\)/);
 assert.match(ui,/languageChoices\),languageControl/);
 assert.match(ui,/class:'teacher-course-meta-grid'\},classification,field\('title'/);
 assert.match(css,/\.cri-type-short\[open\] \.cri-type-panel\{position:absolute/);
 assert.match(css,/\.teacher-builder-bar\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
});

test('Course languages are equal; only the available language limits display',()=>{
 for(const legacy of ['it','en']){
  const course={courseInfo:parseCourseInfo({languages:['it','en'],primaryLanguage:legacy})};
  assert.equal(contentLanguage(course,'it'),'it');
  assert.equal(contentLanguage(course,'en'),'en');
 }
 assert.equal(contentLanguage({courseInfo:{languages:['en'],primaryLanguage:'en'}},'it'),'en');
});
test('Programme keeps module statistics inside the collapsed lesson disclosure',()=>{
 const bi=s=>({it:s,en:s}),course={title:bi('Course'),description:bi('Description'),modules:[{id:'m1',title:bi('Module')}],lessons:[{id:'l1',moduleId:'m1',title:bi('Lesson'),blocks:[]}],courseInfo:{languages:['it','en'],primaryLanguage:'en'}};
 const view=renderProgrammeSummary({h,icon,tr,course,language:'it',classification:'OPEM'});
 const module=find(view,'teacher-module'),details=find(module,'programme-module-disclosure'),recap=find(module,'teacher-module-recap');
 assert.ok(details&&recap);assert.equal(details.open,false);assert.equal(details.children[0].tag,'summary');
 assert.equal(find(details,'teacher-module-recap'),recap,'the recap is inside the disclosure');assert.equal(module.children.length,1);
 assert.equal(find(view,'personal-course-tag').textContent,'OPEM');
 assert.ok(find(details,'teacher-module-lessons'));
 assert.equal(details.querySelector('button'),undefined);
});

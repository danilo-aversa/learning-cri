import {courseModuleRecap} from './teacher-course-draft.js?v=teacherflow3';
import {contentLanguage,courseLanguages} from './course-info.js?v=2';
import {studioDocuments} from './teacher-studio-session.js?v=teacherflow3';
export function renderModuleRecap({h,icon,tr,course,moduleId,contentLocale,language}){
        const data=courseModuleRecap(course,moduleId,contentLocale),format=new Intl.NumberFormat(language==='en'?'en':'it');
        const metric=(glyph,n,label)=>h('span',{class:'teacher-module-stat',title:label},icon(glyph),h('strong',{},format.format(n)),h('span',{},label));
        return h('footer',{class:'teacher-module-recap','aria-label':tr('Riepilogo modulo','Module summary')},
          metric('book-open',data.lessons,tr('lezioni','lessons')),
          metric('list-checks',data.steps,tr('step','steps')),
          metric('file-text',data.words,tr('parole','words')+' ('+contentLocale.toUpperCase()+')'),
          metric('workflow',data.diagrams,tr('schemi','diagrams')),
          metric('eye',data.images,tr('immagini','images')),
          metric('columns-2',data.tables,tr('tabelle','tables')),
          metric('lightbulb',data.other,tr('altri blocchi','other blocks')),
          data.legacy?h('span',{class:'teacher-module-stat muted',title:tr('Le lezioni senza Reader non hanno step definiti.','Lessons without Reader have no defined steps.')},icon('circle-help'),data.legacy+' '+tr('senza step Reader','without Reader steps')):null);
}
// The same native module disclosure is used for lessons and course questions.
export function renderModuleDisclosure({h,icon,id,index,title,open=false,rows,footer=null,summaryExtra=null,attributes={},onToggle=null}){
 return h('section',{class:'teacher-module'},h('details',{class:'programme-module-disclosure',...attributes,open,onToggle},h('summary',{class:'teacher-module-head'},h('span',{class:'teacher-module-number','aria-hidden':'true'},String(index+1).padStart(2,'0')),h('div',{class:'teacher-module-name'},h('strong',{},title)),summaryExtra,h('span',{class:'programme-module-chevron','aria-hidden':'true'},icon('chevron-down'))),h('div',{class:'teacher-module-lessons'},rows),footer));
}
export function renderProgrammeSummary({h,icon,tr,language,course,classification,openModules=[]}){
 const contentLocale=contentLanguage(course,language),info=course.courseInfo||{},loc=v=>typeof v==='string'?v:v?.[contentLocale]||'';
 const languageName=l=>l==='it'?tr('Italiano','Italian'):l==='en'?tr('Inglese','English'):l;
 const header=(name,glyph)=>h('div',{class:'teacher-builder-section-head reader-step-header reader-step-header-content'},h('h3',{},icon(glyph),name));
 const field=(label,value,attrs={})=>value!==null&&value!==undefined&&value!==''?h('div',attrs,h('dt',{},label),h('dd',{},value)):null;
 const pending=studioDocuments(course);
 const lessons=course.lessons||[],modules=course.modules||[];
 const rows=modules.map((m,i)=>{
  const list=lessons.filter(l=>l.moduleId===m.id),drafts=pending.filter(d=>d.moduleId===m.id&&!list.some(l=>l.id===d.id));
  const lessonRow=(l,unfinished=false)=>h('div',{class:'teacher-lesson-row'},h('span',{class:'teacher-lesson-marker','aria-hidden':'true'},icon(unfinished?'pencil':'book-open')),h('div',{class:'teacher-lesson-name'},h('strong',{},loc(l.title)||tr('Lezione senza titolo','Untitled lesson')),unfinished?h('span',{class:'teacher-lesson-pending'},tr('Da completare','To complete')):null));
  return renderModuleDisclosure({h,icon,id:m.id,index:i,title:loc(m.title)||tr('Modulo senza titolo','Untitled module'),open:openModules.includes(m.id),attributes:{'data-programme-module':m.id},rows:[list.map(l=>{const draft=pending.find(d=>d.id===l.id);return lessonRow(draft||l,!!draft)}),drafts.map(d=>lessonRow(d,true)),!list.length&&!drafts.length?h('p',{class:'teacher-module-empty small muted'},tr('Nessuna lezione','No lessons')):null],footer:renderModuleRecap({h,icon,tr,course,moduleId:m.id,contentLocale,language})});
 });
 const detailFields=[field(tr('Lingue','Languages'),courseLanguages(course).map(languageName).join(', ')),field(tr('Destinatari','Audience'),loc(info.audience)),field(tr('Prerequisiti','Prerequisites'),loc(info.prerequisites)),field(tr('Obiettivi formativi','Learning objectives'),loc(info.objectives)),field(tr('Riferimenti documentali','References'),loc(info.references)),field(tr('Durata indicativa (minuti)','Estimated duration (minutes)'),info.durationMinutes)].filter(Boolean);
 return h('div',{class:'personal-program-static'},h('section',{class:'teacher-builder-block programme-course-overview'},h('dl',{class:'personal-program-data'},field(tr('Classificazione','Classification'),h('span',{class:'personal-course-tag'},classification),{class:'personal-program-classification'}),field(tr('Titolo del corso','Course title'),loc(course.title),{class:'personal-program-title'}),field(tr('Descrizione','Description'),loc(course.description),{class:'personal-program-description'})),h('details',{class:'wb-accordion teacher-extra-metadata programme-extra-data'},h('summary',{},h('span',{},tr('Altri dati del corso','Additional course details')),icon('chevron-down')),h('div',{class:'accordion-content stack compact'},h('dl',{class:'programme-extra-grid'},detailFields)))),h('section',{class:'teacher-builder-modules'},header(tr('Moduli e lezioni','Modules and lessons'),'list-checks'),rows.length?rows:h('p',{class:'muted'},tr('Nessun modulo','No modules'))));
}

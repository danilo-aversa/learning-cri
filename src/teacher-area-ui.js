
import {upcoming} from './calendar-core.js?v=homework2';
export const teacherSections=[
 ['overview','Panoramica','Overview','layout-dashboard'],
 ['courses','Corsi','Courses','book-open'],
 ['homework','Compiti','Homework','clipboard-check'],
 ['calendar','Calendario','Calendar','calendar-days'],
 ['wiki','Enciclopedia','Encyclopaedia','library']
];
export function teacherSummary(snapshot,metrics,now=Date.now()){
 const courses=snapshot.courses.filter(c=>c.staff&&!c.archived);
 const editions=new Set(courses.flatMap(c=>c.editions.map(e=>e.id)));
 const rows=Array.isArray(metrics)?metrics.filter(m=>editions.has(m.edition_id)):null;
 const pending=snapshot.invitations.filter(i=>i.status==='pending'&&Date.parse(i.expires_at)>now&&i.invited_by===snapshot.user&&courses.some(c=>c.id===i.course_uid));
 const incoming=snapshot.invitations.filter(i=>i.kind==='collaborator'&&i.status==='pending'&&Date.parse(i.expires_at)>now&&i.invited_by!==snapshot.user);
 return {courses,editions,active:courses.filter(c=>c.versions.some(v=>v.status==='published')).length,drafts:courses.filter(c=>c.draft).length,
  enrolled:rows?rows.reduce((n,r)=>n+Number(r.enrolled||0),0):null,waiting:rows?rows.reduce((n,r)=>n+Number(r.waiting||0),0):null,pending:pending.length,incoming:incoming.length};
}
export function createTeacherNavigation({h,icon,language,selected,onNavigate,reviewerOnly=false,homeworkEnabled=true}){
 const en=language()==='en';
 return h('nav',{class:'teacher-tabs teacher-area-tabs','aria-label':en?'Teacher workspace sections':'Sezioni dell’Area docente'},
  teacherSections.filter(s=>!reviewerOnly||['overview','wiki'].includes(s[0])).filter(s=>homeworkEnabled||s[0]!=='homework').map(([key,it,eng,glyph])=>
   h('button',{type:'button',class:'btn teacher-tab','aria-current':selected===key?'page':null,'aria-pressed':String(selected===key),onClick:()=>onNavigate(key)},icon(glyph),en?eng:it)));
}
export function createTeacherOverview({h,btn,stack,actions,heading,icon,language,accessService,courseService,calendarService,homeworkEnabled,loc,onNavigate,onOpenEvent,onReviews,current,refreshIcons}){
 const tr=(it,en)=>language()==='en'?en:it;
 const view=stack(heading(tr('Area docente','Teacher workspace'),'home'));
 const body=h('div',{class:'teacher-dashboard stack'},h('p',{role:'status',class:'muted'},tr('Caricamento…','Loading…')));view.append(body);
 const nav=(label,key,glyph,primary=false)=>btn(label,()=>onNavigate(key),primary,glyph,{class:'btn '+(primary?'primary ':'')+'teacher-command'});
 const metric=(value,label,glyph)=>h('div',{class:'teacher-metric'},h('span',{class:'teacher-symbol'},icon(glyph)),h('strong',{class:'teacher-metric-value'},value===null?'—':String(value)),h('span',{class:'small muted'},label));
 const row=(glyph,title,description,control)=>h('article',{class:'teacher-course-row'},h('span',{class:'teacher-symbol'},icon(glyph)),h('div',{class:'teacher-course-copy'},h('h3',{},title),description?h('p',{class:'small muted'},description):null),control);
 let generation=0;
 async function load(){
  const ticket=++generation;const alive=()=>ticket===generation&&current(view);
  try{
   const access=await accessService.access();if(!alive())return;
   const author=access.organizations.some(o=>['teacher','admin'].includes(o.role));
   const review=access.organizations.some(o=>['reviewer','admin'].includes(o.role));
   if(!author){body.replaceChildren(createTeacherNavigation({h,icon,language,selected:'overview',onNavigate,reviewerOnly:true,homeworkEnabled}),h('section',{class:'teacher-section stack'},h('h2',{},tr('Attività di revisione','Review tasks')),row('clipboard-check',tr('Revisioni dei corsi','Course reviews'),tr('Esamina le richieste autorizzate.','Review authorized submissions.'),btn(tr('Apri revisioni','Open reviews'),onReviews,true,'arrow-right')),nav(tr('Gestisci enciclopedia','Manage encyclopaedia'),'wiki','library')));refreshIcons(view);return}
   const snapshot=await courseService.list();if(!alive()||snapshot.user!==access.user)throw Error('account-changed');
   const [m,cal]=await Promise.allSettled([courseService.editionMetrics(snapshot.user),calendarService.read({cloudAll:true})]);
   if(!alive())return;
   const fresh=await accessService.access();if(!alive()||fresh.user!==access.user||JSON.stringify(fresh.organizations)!==JSON.stringify(access.organizations))throw Error('account-changed');
   const metrics=m.status==='fulfilled'?m.value:null,calendar=cal.status==='fulfilled'&&cal.value.userId===snapshot.user?cal.value:null;
   const summary=teacherSummary(snapshot,metrics);
   const events=calendar?upcoming(calendar.events.filter(e=>e.source==='official'&&e.type!=='deadline'&&summary.editions.has(e.editionId)),new Date(),4):[];
   const date=e=>new Intl.DateTimeFormat(language()==='en'?'en-GB':'it-IT',{weekday:'long',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(e.date+'T12:00:00Z'))+' · '+e.start;
   const work=[];
   if(homeworkEnabled)work.push(row('clipboard-check',summary.waiting===null?tr('Consegne da correggere','Submissions to grade'):summary.waiting+' '+tr('consegne da correggere','submissions to grade'),summary.waiting===null?tr('Conteggio non disponibile.','Count unavailable.'):tr('Consegne inviate o in correzione.','Submitted or under review.'),nav(tr('Apri Compiti','Open Homework'),'homework','arrow-right')));
   work.push(row('pencil',summary.drafts+' '+tr('corsi con bozza','courses with drafts'),tr('Continua la preparazione del programma.','Continue preparing the course programme.'),nav(tr('Vai ai corsi','Go to courses'),'courses','arrow-right')));
   work.push(row('mail',summary.pending+' '+tr('inviti inviati in attesa','pending sent invitations'),summary.incoming?summary.incoming+' '+tr('inviti di collaborazione ricevuti','received collaboration invitations'):null,nav(tr('Gestisci inviti','Manage invitations'),'courses','arrow-right')));
   if(review)work.push(row('file-check',tr('Revisioni da esaminare','Reviews to inspect'),tr('Richieste di pubblicazione e revisione indipendente.','Publication requests and independent review.'),btn(tr('Apri revisioni','Open reviews'),onReviews,false,'arrow-right')));
   body.replaceChildren(createTeacherNavigation({h,icon,language,selected:'overview',onNavigate,homeworkEnabled}),
    h('div',{class:'teacher-metrics'},metric(summary.active,tr('Corsi pubblicati','Published courses'),'book-open'),metric(summary.editions.size,tr('Edizioni','Editions'),'layers'),metric(summary.enrolled,tr('Iscrizioni attive','Active enrollments'),'users'),...(homeworkEnabled?[metric(summary.waiting,tr('Da correggere','To grade'),'clipboard-check')]:[])),
    h('section',{class:'teacher-section stack'},h('div',{class:'teacher-section-heading'},h('h2',{},tr('Prossime attività','Upcoming activities')),h('p',{class:'small muted'},tr('Lezioni e incontri delle tue edizioni.','Lessons and meetings for your editions.'))),calendar?events.length?events.map(e=>row('calendar-days',e.title,e.editionTitle+' · '+date(e),btn(tr('Apri','Open'),()=>onOpenEvent(e.editionId,e.lessons?.length===1?e.lessons[0]:null),true,'arrow-right'))):h('p',{class:'muted'},tr('Nessuna attività futura programmata.','No upcoming activities scheduled.')):h('p',{role:'alert',class:'muted'},tr('Calendario non disponibile.','Calendar unavailable.')),actions(nav(tr('Apri calendario','Open calendar'),'calendar','calendar-days'))),
    h('section',{class:'teacher-section stack'},h('div',{class:'teacher-section-heading'},h('h2',{},tr('Attività da completare','Tasks to complete'))),work));
   refreshIcons(view);
  }catch{if(alive()){body.replaceChildren(h('p',{role:'alert',class:'muted'},tr('Accedi con un account docente autorizzato.','Sign in with an authorized teacher account.')),h('a',{href:'./account.html',class:'btn'},tr('Account','Account')),btn(tr('Riprova','Retry'),load,false,'refresh-cw'));refreshIcons(view)}}
 }
 void load();return view;
}

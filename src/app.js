import {updateCommandLabel} from './application-shell.js?v=1';
import {bindModalDialog} from './application-overlays.js?v=1';
import {createPortalLoginDialog} from './portal-login-dialog.js?v=3';
import {createReaderFrame} from './reader-frame.js?v=1';
import {isManagementPage} from './management-ui.js?v=1';
import {PAGE_EXIT_MS,PAGE_ENTER_MS,markPageTransition,clearPageTransition} from './page-transition.js?v=1';
import {contentLanguage} from './course-info.js?v=2';
import {createHomeworkCloud} from './homework-cloud.js?v=qb-direct1';
import {createHomeworkCloudUI} from './homework-cloud-ui.js?v=portal-login1';
import {createHomework} from './homework-ui.js?v=qb7';
import {createCourseCloud} from './course-cloud.js?v=0.7.15';
import {createProgressSync} from './progress-sync.js?v=1';
import {createPersonalCourseView} from './course-personal-ui.js?v=0.7.17';
import {createTeacherNavigation} from './teacher-area-ui.js?v=teacher-entry2';
import {createHomeCarousel,homeTasks} from './home-dashboard.js?v=surface1';
import {upcoming} from './calendar-core.js?v=homework2';
import {createCategoryStepper} from './category-stepper.js?v=1';
import {createCalendarCloud} from './calendar-cloud.js?v=consolidation5';
import {createCalendar} from './calendar-ui.js?v=command-footer1';
import {createWikiUI} from './wiki-ui.js?v=canonical-command1';
import {createWikiCloudUI} from './wiki-cloud-ui.js?v=canonical-command1';
import {wikiArticleRoute,boundedWikiQuery,WIKI_QUERY_LIMIT} from './wiki-core.js?v=wiki3';
import {createClassroom,privateClassroomEnabled} from "./classroom-ui.js?v=management-fields1";
import {createAssessment} from "./assessment-ui.js?v=0.7.18";
import {renderComparison} from "./reader-comparison.js?v=0.7.4";
import {renderSequence,mountSequences} from "./reader-sequence.js?v=0.7.4";
import {visualTypes} from "./reader-visual-schema.js?v=0.5.87";
import {renderVisual,renderReaderImage} from "./reader-visual.js?v=0.7.13";
import {readerGalleryGroups,gallerySampleId} from "./reader-visual-demo.js?v=0.5.96";
import {demo} from './demo.js?v=0.5.66';import {validate,score,moveBlock,initialState,normalizeState,shuffled,stableOrder} from './core.js?v=0.7.16';import {translate,direction} from './i18n.js?v=0.5.81';
import {parseCoursePackage,questionOrder} from './course-package.js?v=0.7.15';
import {createIcons} from './icons.js?v=teacherpolish1';
import {createApplicationUI} from './application-ui.js?v=15';
import {stepTypes,termTypes,newSession,sessionFor,canVisit,validAnswer,answer,advance,finalScore} from './reader.js?v=0.7.16';
import {createStudio} from './studio.js?v=0.7.15';
import {beginStudioDocument,createStudioDraftSession,previewStudioDocument,applyStudioDocument} from './teacher-studio-session.js?v=0.7.15';
import {pilotFor,compilePreview} from './studio-core.js?v=0.7.15';
import {writeSnapshot} from './storage.js?v=0.5.66';
import {readPreferenceHandoff,clearPreferenceHandoff} from './supabase-preferences.js';
import {createLiveCloud} from './live-cloud-ui.js?v=canonical-command1';
import {planLiveFrames,presentationFrameFits,measureSlide,makePreviewFrame,PRESENTATION_ENGINE,MIN_CONTENT_SCALE} from './live-cloud-slides.js?v=hygiene3';
import {renderPresentationSlide} from './presentation-renderer.js?v=hygiene3';
import {createPresentationPreferences,createPresentationThemePicker,DEFAULT_PRESENTATION_THEME} from './presentation-themes.js?v=hygiene3';
import {loadLiveSdk} from './live-cloud-api.js?v=0.5.74';
import {createPortalClient} from './supabase-auth-client.js';
import {createAccountService} from './supabase-auth-service.js?v=0.5.79';
import {personalGreeting} from './personal-greeting.js?v=0.5.79';
import {createTeacherWorkspace} from './teacher-workspace-service.js?v=0.7.15';
import {createTeacherWorkspaceView} from './teacher-workspace-ui.js?v=0.7.15';
import {createSharedPracticeService,createSharedPracticeView} from './shared-practice.js?v=0.7.18';
import {verifyClassroomQuestions} from './classroom-question-bank.js?v=qb4';
const RELEASE = '0.7.18';
const cloudAccountEnabled=document.querySelector('meta[name=cloud-auth]')?.content==='enabled';
const homeworkCloudEnabled=cloudAccountEnabled&&document.querySelector('meta[name=homework-cloud]')?.content==='enabled';
function bootstrap({demo,validate,score,moveBlock,initialState,normalizeState,shuffled,translate,direction}){
 const root=document.getElementById("app"), publicDemo=demo, packageKey="learning-cri-local-course-v1";
 const demoKey="learning-cri-v01";
 let storage=demoKey,state,storageError=false,studioSandbox=null,lastSaved=null,saveReason=null;
 let cloudActive=null,cloudGeneration=0,cloudVerifying=null,cloudRouteEpoch=0;
 const courseCloud=cloudAccountEnabled?createCourseCloud():null;
 const cloudStore=new Map();
 const progressNotice=()=>{const el=document.getElementById('cloud-progress-status'),retry=document.getElementById('cloud-progress-retry');if(el&&cloudActive){const s=cloudActive.sync.status();el.textContent=s.conflict?tr('Avanzamento modificato su un altro dispositivo. Le modifiche locali non sono sincronizzate.','Progress changed on another device. Local changes are not synced.'):s.failed==='progress-capacity'?tr('I dati superano il limite di salvataggio. Le modifiche non sono sincronizzate.','Data exceeds the save limit. Changes are not synced.'):s.failed?tr('Salvataggio cloud non riuscito: modifiche non sincronizzate.','Cloud save failed: unsynced changes.'):s.pending?tr('Salvataggio cloud in corso…','Saving to cloud…'):s.dirty?tr('Modifiche non sincronizzate.','Unsynced changes.'):tr('Avanzamento sincronizzato','Progress synced');if(retry)retry.hidden=!s.failed||s.conflict||s.failed==='progress-capacity'||s.pending;}};
 const assessmentScope=a=>'cloud/'+a.version+'/'+(a.edition||'preview')+'/'+a.user+'/'+a.activation;
 const assessmentKey=a=>'learning-cri-assessment/'+assessmentScope(a)+'/'+a.course.id+'/'+a.course.version;
 function queueProgress(kind,payload){return !!cloudActive&&(cloudActive.previewOnly||cloudActive.sync.enqueue(kind,payload))}
 function canCloseCloud(){if(!cloudActive)return true;const s=cloudActive.sync.status();if(s.pending){alert(tr('Attendi il completamento del salvataggio prima di chiudere il corso.','Wait for the save to finish before closing the course.'));return false}return !s.dirty||confirm(tr('Alcune modifiche non sono state sincronizzate. Chiudere comunque?','Some changes were not synced. Close anyway?'))}
 window.addEventListener('beforeunload',e=>{if(cloudActive?.sync.status().dirty){e.preventDefault();e.returnValue=''}});
 const courseStorage={getItem:k=>cloudActive?cloudStore.get(k)??null:localStorage.getItem(k),setItem:(k,v)=>{if(!cloudActive)return localStorage.setItem(k,v);if(k===assessmentKey(cloudActive)&&!queueProgress('assessment',JSON.parse(v)))throw Error('cloud-save');cloudStore.set(k,v)}};
 const privateKey=d=>"learning-cri-course-state/"+d.id+"/"+d.version;
 const isLocal=()=>demo!==publicDemo;
 try{const packed=localStorage.getItem(packageKey);if(packed){demo=parseCoursePackage(packed);storage=privateKey(demo)}}catch{storageError=true;demo=publicDemo}
 try{lastSaved=localStorage.getItem(storage);state=normalizeState(JSON.parse(lastSaved||"null"))}catch{state=initialState();storageError=true}
 const tr=(it,en)=>state.language==='en'?en:it;
 const courseLang=()=>contentLanguage(demo,state.language);const t=k=>translate(state.language,k), loc=v=>typeof v==="string"?v:v?.[courseLang()]||v?.[state.language]||v?.it||v?.en||"", qBy=id=>demo.questions.find(q=>q.id===id), cBy=id=>demo.concepts.find(c=>c.id===id), lBy=id=>demo.lessons.find(l=>l.id===id);
 let presentIndex=0, editorId=null, editorUndo=[],editorRedo=[],freshOutcome=null;
 const conceptCards=new Map();let conceptSerial=0,conceptLayer=0,navHold=null;
 function releaseNav(){navHold=null;root.querySelectorAll('.nav-held').forEach(e=>e.classList.remove('nav-held'))}
 function checkNavHold(x,y){if(!navHold)return;const b=root.querySelector('.nav-'+navHold.side),r=b?.getBoundingClientRect();if(!r||x<r.left||x>r.right||y<r.top||y>r.bottom)releaseNav()}
 document.addEventListener('pointermove',e=>{if(navHold&&e.pointerType==='mouse'){navHold.x=e.clientX;navHold.y=e.clientY;checkNavHold(e.clientX,e.clientY)}});
 window.addEventListener('blur',releaseNav);
 const save=()=>{if(studioSandbox)return true;if(cloudActive)return queueProgress('reader',state);let result;try{const next=JSON.stringify(state);result=writeSnapshot(localStorage,storage,lastSaved,next);if(result.ok)lastSaved=next}catch{result={ok:false,reason:'storage'}}storageError=!result.ok;saveReason=result.reason;return result.ok};
 // Explicit preference transfer only; no lesson or quiz data leaves the local application.
 if(cloudAccountEnabled){try{const handoff=readPreferenceHandoff(sessionStorage);if(handoff){const before=state;state={...state,...handoff.preferences};if(save()){clearPreferenceHandoff(sessionStorage,handoff.raw)}else state=before}}catch{storageError=true}}
 window.addEventListener('storage',e=>{if(cloudActive||e.key!==storage&&e.key!==null)return;if(e.newValue===lastSaved)return;storageError=true;saveReason='conflict';const n=document.getElementById('studio-save-state');if(n){n.textContent=t('studioConflict');n.dataset.error='true'}status(t('studioConflict'))});
 const copy=x=>JSON.parse(JSON.stringify(x));
 function orderFor(holder,key,values,preserve=false){
   if(!holder.presentationOrder||typeof holder.presentationOrder!=="object"||Array.isArray(holder.presentationOrder))holder.presentationOrder={};
   const order=stableOrder(holder.presentationOrder[key],values,Math.random,preserve);holder.presentationOrder[key]=order;return order;
 }
 function optionOrder(holder,key,q,preserve=false){return orderFor(holder,"options/"+key+"/"+q.id,q.options.map((_,i)=>i),preserve)}
 const {h,icon,btn,link,stack,panel,actions,accordion,heading,sectionHead,searchControl,iconButton,progress:progressControl,header:portalHeader,settingRow,settingToggle,choice}=createApplicationUI({t});
 const {readerHeader,readerDocument,readerStage}=createReaderFrame({h});
 const portalLogin=createPortalLoginDialog({h,icon,tr,btn,stack,actions,refreshIcons:createIcons,client:async()=>greetingClient||createPortalClient(await loadLiveSdk()),onSuccess:()=>location.reload()});
 document.addEventListener('click',e=>{const trigger=e.target.closest?.('[data-portal-login]');if(!cloudAccountEnabled||!trigger||e.defaultPrevented)return;e.preventDefault();portalLogin.open()});
 const percent=(n,total)=>total?Math.round(n/total*100):0;
 const ring=(n,label)=>{n=Math.max(0,Math.min(100,n||0));const el=h("div",{class:"metric-ring","aria-hidden":"true"},h("div",{class:"ring-center"},h("strong",{},n),h("span",{},"%")));el.style.setProperty("--completion",n+"%");return h("div",{class:"ring-wrap",role:"img","aria-label":label+": "+n+"%"},el)};
 const queryRoute=term=>"library"+(term?"?"+new URLSearchParams({q:boundedWikiQuery(term)}):"");
 function searchBox(value="",onSubmit=term=>goto(queryRoute(term))){const input=h("input",{type:"search",maxlength:WIKI_QUERY_LIMIT,placeholder:t("search"),"aria-label":t("search"),class:"search-input"});input.value=value;return searchControl(input,{submitLabel:t("searchAction"),onSubmit})}
 const resourceHead=(name,ico,route)=>h("button",{type:"button",class:"resource-heading","aria-label":name,onClick:()=>goto(route)},h("span",{class:"symbol"},icon(ico)),h("span",{class:"resource-name"},name),h("span",{class:"resource-arrow"},icon("chevron-right")));
 const goto=route=>{if(location.hash==="#"+route){if(route.split("/")[0]!=="teacher")render(true)}else location.hash=route};
 const updateIcons=()=>createIcons(root);
 function preferences(){
   const html=document.documentElement;
   html.lang=state.language;html.dir=direction(state.language);
   html.style.setProperty("--scale",state.scale+"%");html.dataset.largeText=state.scale>130?"true":"false";html.dataset.termBackground=String(state.termBackground===true);html.dataset.termBorder=String(state.termBorder===true);
   html.dataset.theme=state.theme==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):state.theme;
   html.dataset.focus=state.strongFocus===true?"strong":"subtle";html.dataset.contrast=state.contrast?"high":"normal";html.dataset.motion=state.motion?"reduce":"normal";
   document.getElementById("skip").textContent=t("skip");document.title=t("brand")+" — Demo";
 }
 const courseTitle=()=>demo.title?loc(demo.title):t("course");
 const moduleTitle=l=>loc(demo.modules?.find(m=>m.id===l.moduleId)?.title)||t("module");
 const disclaimer=()=>isLocal()?loc(demo.description):t("disclaimer");
 const prefs=()=>({language:state.language,scale:state.scale,theme:state.theme,contrast:state.contrast,motion:state.motion,strongFocus:state.strongFocus===true,termBackground:state.termBackground===true,termBorder:state.termBorder===true});
 const timeToken=name=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name))||0;
 const completedCount=()=>state.completed.filter(id=>lBy(id)).length;
 const progress=()=>progressControl(completedCount(),demo.lessons.length,t("progress"));
 const status=msg=>{const el=document.getElementById("status");if(el)el.textContent=msg};
 function source(id,printing=false,sources=demo.sources,localize=loc){
   const s=Object.hasOwn(sources||{},id)?sources[id]:null;if(!s)return null;
   return h("p",{class:"small muted "+(printing?"print-source":"")},t("source")+": ",s.url?h("a",{href:s.url,target:"_blank",rel:"noopener noreferrer"},localize(s.title)):localize(s.title),printing&&s.pages?" · "+s.pages:null,printing&&s.file&&!localize(s.title).includes(s.file)?" · "+s.file:null,printing&&s.url?" — "+s.url:null);
 }
 let homeCarouselDispose=()=>{},invitationCount=0,invitationTicket=0;
 function homeCard({chip,title,detail,action,run,glyph='book-open',completed=null,total=null}){
   return h('section',{class:'home-slide-content stack'},h('div',{class:'study-top'},h('span',{class:'course-chip'},chip),h('span',{class:'study-mark','aria-hidden':'true'},icon(glyph))),h('div',{class:'study-copy'},h('h2',{},title),detail?h('p',{class:'muted small'},detail):null),Number.isInteger(completed)&&Number.isInteger(total)&&total>0?h('div',{class:'study-progress'},h('div',{class:'home-progress-main'},progressControl(completed,total,t('progress')),h('span',{class:'muted small'},completed+' / '+total+' '+t('lessonsMany'))),h('strong',{class:'home-progress-value'},percent(completed,total)+'%')):null,btn(action,run,true,'arrow-right',{class:'btn primary study-cta'}));
 }
 function homeCarousel(nodes){
   const carousel=createHomeCarousel({h,icon,tr,refreshIcons:createIcons,reduceMotion:()=>state.motion||matchMedia('(prefers-reduced-motion: reduce)').matches});
   homeCarouselDispose=carousel.dispose;carousel.set(nodes);return carousel;
 }
 function homeTile(name,ico,detail,run,key=''){return h('section',{class:'panel resource-card home-nav-card'+(key?' home-'+key:'')},h('button',{type:'button',class:'resource-heading home-tile',onClick:run},h('span',{class:'symbol'},icon(ico)),h('span',{class:'home-tile-copy'},h('span',{class:'resource-name'},name),h('span',{class:'home-tile-detail muted'},detail)),h('span',{class:'resource-arrow'},icon('chevron-right'))))}
 function cloudHome(){
   const fallback=()=>homeCard({chip:tr('I miei corsi','My courses'),title:tr('Il tuo percorso formativo','Your learning path'),action:tr('I miei corsi','My courses'),run:()=>goto('courses')});
   const carousel=homeCarousel([fallback()]);const extra=h('section',{class:'home-teaching-tasks stack',hidden:true});
   const resources=h('div',{class:'resource-stack'},homeTile(tr('I miei corsi','My courses'),'book-open',tr('Lezioni e programmi','Lessons and programmes'),()=>goto('courses'),'courses'),homeTile(t('practice'),'clipboard-check',tr('Quiz e simulazioni','Quizzes and simulations'),()=>goto('practice')),homeTile(t('library'),'library-big',tr('Consulta gli argomenti','Explore topics'),()=>goto('wiki-cloud')));
   const view=h('div',{class:'home-view stack'},h('h1',{tabindex:'-1',class:'home-title'},tr('Il tuo percorso','Your learning path')),h('div',{class:'home-layout'},carousel.view,resources),calendar.home(),extra);
   const generation=cloudGeneration;
   const alive=()=>view.isConnected&&generation===cloudGeneration&&['','#home'].includes(location.hash);
   const card=(item)=>homeCard(item);
   void (async()=>{
    try{
     const snapshot=await courseCloud.list();if(!alive())return;
     const staff=snapshot.courses.some(c=>c.staff&&!c.archived);
     const [work,metrics,events]=await Promise.allSettled([homeworkCloudEnabled?createHomeworkCloud().learnerList({},snapshot.user):null,staff&&homeworkCloudEnabled?courseCloud.editionMetrics(snapshot.user):null,staff?teacherCalendarService.read({cloudAll:true}):null]);
     if(!alive())return;
     const data=homeTasks(snapshot,work.status==='fulfilled'&&work.value?.userId===snapshot.user?work.value.data:[],metrics.status==='fulfilled'?metrics.value:null,events.status==='fulfilled'&&events.value?.userId===snapshot.user?events.value.events:[]);
     const slides=[];
     for(const a of data.assignments.slice(0,3))slides.push(card({chip:tr('Compito','Homework'),title:a.title,detail:a.dueAt?tr('Scadenza: ','Due: ')+new Date(a.dueAt).toLocaleDateString(state.language==='en'?'en-GB':'it-IT'):a.editionTitle,action:a.state==='IN_PROGRESS'?tr('Continua','Continue'):tr('Apri compito','Open homework'),run:()=>goto('homework-cloud-run/'+a.id),glyph:'clipboard-list'}));
     const next=upcoming(data.events,new Date(),1)[0];
     if(next)slides.push(card({chip:tr('Didattica','Teaching'),title:next.title,detail:next.editionTitle+' · '+next.date+' · '+next.start,action:tr('Apri appuntamento','Open appointment'),run:()=>openCalendarEdition(next.editionId,next.lessons?.length===1?next.lessons[0]:null,next.lessons?.length===1?null:'calendar'),glyph:'calendar-days'}));
     if(data.waiting>0)slides.push(card({chip:tr('Didattica','Teaching'),title:data.waiting+' '+tr('consegne da correggere','submissions to grade'),action:tr('Apri compiti','Open homework'),run:()=>teacherNavigate('homework'),glyph:'clipboard-check'}));
     for(const r of [...data.study].sort((a,b)=>Number((b.completed||0)>0)-Number((a.completed||0)>0)).slice(0,5)){
      const complete=r.completed!==null&&r.completed>=r.version.unit_count;
      slides.push(card({chip:r.edition.title,title:complete?tr('Verifica la tua preparazione','Test your preparation'):r.completed>0?tr('Riprendi lo studio','Resume studying'):tr('Inizia il corso','Start course'),action:complete?tr('Avvia simulazione','Start simulation'):r.completed>0?tr('Continua','Continue'):tr('Apri corso','Open course'),completed:r.completed,total:r.version.unit_count,run:()=>activateCloudCourse(r.version,r.edition.id,snapshot.user,view,null,complete?'practice-level/exam':'home-resume'),glyph:complete?'clipboard-check':'book-open'}));
     }
     if(!slides.length&&data.drafts.length)slides.push(card({chip:tr('Didattica','Teaching'),title:tr('Programmi in preparazione','Programmes in preparation'),action:tr('I miei corsi','My courses'),run:()=>goto('courses'),glyph:'pencil'}));
     carousel.set(slides.length?slides.slice(0,6):[fallback()]);
     const taskRow=(glyph,title,action,run)=>h('div',{class:'personal-catalogue-row'},h('span',{class:'symbol','aria-hidden':'true'},icon(glyph)),h('div',{class:'personal-catalogue-copy'},h('h3',{},title)),btn(action,run,false,'arrow-right'));
     const rows=[];
     if(data.waiting>0)rows.push(taskRow('clipboard-check',data.waiting+' '+tr('consegne da correggere','submissions to grade'),tr('Correggi','Grade'),()=>teacherNavigate('homework')));
     if(data.drafts.length)rows.push(taskRow('pencil',data.drafts.length+' '+tr(data.drafts.length===1?'programma in preparazione':'programmi in preparazione',data.drafts.length===1?'programme in preparation':'programmes in preparation'),tr('Apri corsi','Open courses'),()=>goto('courses')));
     extra.replaceChildren(h('h2',{},tr('Attività didattiche','Teaching activities')),rows);extra.hidden=!rows.length;createIcons(extra);
    }catch{if(alive())carousel.set([fallback()])}
   })();
   return view;
 }
 function home(){
   const tr=(it,en)=>state.language==="en"?en:it;
   if(courseCloud&&!cloudActive&&!isLocal())return cloudHome();
   const done=completedCount(),total=demo.lessons.length,allDone=total>0&&done===total;
   const last=lBy(state.last),next=demo.lessons.find(x=>!state.completed.includes(x.id));
   const l=last&&!state.completed.includes(last.id)?last:next||last||demo.lessons[0];
   const fullTitle=courseTitle(),shortTitle=fullTitle.match(/^([A-Z][A-Z0-9]{1,15})\s+[—–-]\s+/)?.[1]||fullTitle;
   const primaryLabel=allDone?tr("Avvia simulazione","Start simulation"):last||done?t("continue"):t("start");
   const pilot=l?pilotFor(demo,l.id):null;
   const resume=h("section",{class:"home-slide-content stack","aria-labelledby":"home-study-title"},
     h("div",{class:"study-top"},h("span",{class:"course-chip",title:fullTitle},shortTitle),h("span",{class:"study-mark","aria-hidden":"true"},icon(allDone?"clipboard-check":"book-open"))),
     h("div",{class:"study-copy"},h("h2",{id:"home-study-title"},allDone?tr("Verifica la tua preparazione","Test your preparation"):l?loc(l.title):t("courses"))),
     h("div",{class:"study-progress"},h("div",{class:"home-progress-main"},progress(),h("span",{class:"muted small"},done+" / "+total+" "+t("lessonsMany"))),h("strong",{class:"home-progress-value"},percent(done,total)+"%")),
     btn(primaryLabel,()=>goto(allDone?"practice-level/exam":l?"lesson/"+l.id:"courses"),true,"arrow-right",{class:"btn primary study-cta"}));
   const ao=assessment.overview(),oldLatest=state.history.find(x=>x.total>0),latest=ao.latest&&(!oldLatest||Date.parse(ao.latest.at)>=Date.parse(oldLatest.at))?ao.latest:oldLatest;
   const legacyActive=state.attempt&&qBy(state.attempt.order?.[state.attempt.index]);
   const active=ao.active||legacyActive;
   const recovery=!active&&ao.recovery&&latest===ao.latest?ao.recovery:null;
   const examReady=!active&&!recovery&&allDone;
   const tile=(key,name,ico,detail,action,accent=false)=>h("section",{class:"panel resource-card home-"+key+" home-nav-card"},
     h("button",{type:"button",class:"resource-heading home-tile","aria-label":name,"aria-describedby":"home-"+key+"-detail",onClick:action},
       h("span",{class:"symbol"},icon(ico)),
       h("span",{class:"home-tile-copy"},h("span",{class:"resource-name"},name),h("span",{id:"home-"+key+"-detail",class:"home-tile-detail "+(accent?"home-tile-accent":"muted")},detail)),
       h("span",{class:"resource-arrow"},icon("chevron-right"))));
   const courses=tile("courses",t("courses"),"book-open",t("availableCourse"),()=>goto("courses"));
   const practiceDetail=active?tr("Riprendi il tentativo","Resume attempt")+(ao.activeDetail?" · "+ao.activeDetail.index+"/"+ao.activeDetail.total:legacyActive?" · "+(state.attempt.index+1)+"/"+state.attempt.order.length:""):recovery?tr("Ripasso consigliato","Review recommended"):examReady?tr("Simulazione consigliata","Simulation recommended"):tr("Allenamento e simulazioni","Practice and simulations");
   const practice=tile("practice",t("practice"),"clipboard-check",practiceDetail,()=>{if(ao.active)goto("assessment-run");else if(legacyActive)goto("quiz");else if(recovery)assessment.resumeRecovery(recovery);else if(examReady)goto("practice-level/exam");else goto("practice")},!!(active||recovery||examReady));
   const refs=new Set();
   if(l&&!allDone){
     for(const b of l.blocks||[]){if(b.type==="concept")refs.add(b.ref);if(b.type==="sequence")for(const id of b.refs||[])refs.add(id);if(b.type==="question")refs.add(qBy(b.ref)?.concept)}
     for(const id of Object.keys(pilot?.terms||{}))refs.add(id);
     for(const s of pilot?.steps||[])for(const id of s.questions||[s.question,s.recovery?.question].filter(Boolean))refs.add(qBy(id)?.concept);
   }
   const related=[...refs].map(cBy).filter(Boolean).slice(0,3);
   const suggestions=h("div",{class:"home-suggestions",id:"home-search-suggestions","aria-label":tr("Suggerimenti di ricerca","Search suggestions")});
   suggestions.hidden=true;
   const suggestionTitle=h("p",{class:"home-suggestion-label muted small",role:"status"}),termList=h("div",{class:"term-list home-term-list"});
   const search=searchBox(),input=search.querySelector("input");
   input.setAttribute("aria-controls",suggestions.id);
   function refreshTerms(){
     const q=input.value.trim().toLocaleLowerCase(state.language);
     const matches=q?wiki.search(q):related.length?related:demo.concepts.slice(0,3);
     suggestionTitle.textContent=q?tr("Risultati","Results")+" · "+matches.length:related.length?tr("Correlati alla lezione","Related to your lesson"):tr("Concetti da esplorare","Explore concepts");
     termList.replaceChildren(...matches.slice(0,3).map(c=>h("a",{class:"term-link home-term",href:"#"+wikiArticleRoute(c.id)},h("span",{},loc(c.title)),icon("arrow-up-right"))));
     if(q&&!matches.length)termList.append(h("p",{class:"muted small"},t("empty")));
     if(q&&matches.length>3)termList.append(h("a",{class:"term-link home-term",href:"#"+queryRoute(input.value.trim())},h("span",{},tr("Tutti i risultati","All results")),icon("arrow-right")));
     createIcons(suggestions);
   }
   suggestions.append(suggestionTitle,termList);
   const searchArea=h("div",{class:"home-search-area"},search,suggestions);
   const openSuggestions=()=>{refreshTerms();suggestions.hidden=false};
   input.addEventListener("focus",openSuggestions);
   input.addEventListener("click",()=>{if(suggestions.hidden)openSuggestions()});
   input.addEventListener("input",openSuggestions);
   searchArea.addEventListener("focusout",e=>{if(!searchArea.contains(e.relatedTarget))suggestions.hidden=true});
   searchArea.addEventListener("keydown",e=>{if(e.key==="Escape"&&!suggestions.hidden){e.preventDefault();input.focus();suggestions.hidden=true}});
   const library=h("section",{class:"panel resource-card home-library"},resourceHead(t("library"),"library-big","library"),searchArea);
   const slides=[resume];if(active)slides.push(homeCard({chip:tr('Esercitazioni','Practice'),title:tr('Riprendi il tentativo','Resume attempt'),action:tr('Continua','Continue'),run:()=>goto(ao.active?'assessment-run':'quiz'),glyph:'clipboard-check'}));else if(recovery)slides.push(homeCard({chip:tr('Esercitazioni','Practice'),title:tr('Ripasso consigliato','Review recommended'),action:tr('Ripassa','Review'),run:()=>assessment.resumeRecovery(recovery),glyph:'clipboard-check'}));
   return h("div",{class:"home-view stack"},h("h1",{tabindex:"-1",class:"home-title"},tr("Il tuo percorso","Your learning path")),h("div",{class:"home-layout"},homeCarousel(slides).view,h("div",{class:"resource-stack"},courses,practice,library)),calendar.home());
 }
 function restoreCloud(){
   ++cloudGeneration;if(!cloudActive)return;
   const old=cloudActive.previous;cloudActive.sync.dispose();homeworkCloud.unmount();live.unmount();for(const entry of [...conceptCards.values()])entry.close(false);cloudActive=null;cloudStore.clear();demo=old.demo;state=old.state;storage=old.storage;lastSaved=old.lastSaved;storageError=old.storageError;saveReason=old.saveReason;studioSandbox=null;editorId=null;editorUndo=[];editorRedo=[];calendar.invalidateCloud();
 }
 async function verifyCloud(){
   const active=cloudActive;if(!active||cloudVerifying===active||navigator.onLine===false)return;
   cloudVerifying=active;
   try{const checked=await courseCloud.verify(active.version,active.user,active.edition);if(cloudActive===active&&['status','staff','owner','archived','course_uid','organization','edition'].some(k=>checked[k]!==active[k]))throw Error('course-changed')}
   catch(e){if(cloudActive===active&&e?.message!=='network-unavailable'&&navigator.onLine!==false){restoreCloud();goto('cloud-courses')}}
   finally{if(cloudVerifying===active)cloudVerifying=null}
 }

 async function activateCloudCourse(row,edition,user,view=null,lessonId=null,destination=null){
   const selection=++cloudGeneration,sourceRoute=location.hash,routeEpoch=cloudRouteEpoch;
   const current=()=>selection===cloudGeneration&&sourceRoute===location.hash&&routeEpoch===cloudRouteEpoch&&(!view||view.isConnected);
   try{const loaded=await courseCloud.load(row.id,edition);if(!current())return;if(loaded.user!==user)throw Error('account-changed');if(!canCloseCloud()){if(current())render(false);return}
     restoreCloud();const previous={demo,state,storage,lastSaved,storageError,saveReason},currentPrefs=prefs();
     cloudActive={...loaded,previous,activation:cloudGeneration,sync:createProgressSync({saved:loaded.progress,write:(kind,revision,payload)=>courseCloud.saveProgress(loaded.version,loaded.user,kind,revision,payload,loaded.edition),read:kind=>courseCloud.readProgress(loaded.version,loaded.user,kind,loaded.edition),onChange:progressNotice})};
     demo=loaded.course;
     for(const saved of loaded.progress){if(saved.kind==='assessment')cloudStore.set(assessmentKey(cloudActive),JSON.stringify(saved.payload))}
     const reader=loaded.progress.find(r=>r.kind==='reader');state=reader?normalizeState(reader.payload):{...initialState(),...currentPrefs};state.studioDrafts=Object.create(null);
     storage='cloud/'+loaded.version+'/'+(loaded.edition||'preview')+'/'+loaded.user;lastSaved=null;storageError=false;saveReason=null;editorId=null;editorUndo=[];editorRedo=[];calendar.invalidateCloud();
     if(destination==='home-resume'){const next=lBy(state.last)&&!state.completed.includes(state.last)?lBy(state.last):demo.lessons.find(l=>!state.completed.includes(l.id));goto(next?'lesson/'+next.id:'course')}else goto(destination||(lessonId&&lBy(lessonId)?'lesson/'+lessonId:'course'));
   }catch{if(current()){render(false);status(tr('Impossibile aprire il corso. Verifica accesso e integrità.','Cannot open course. Check access and integrity.'))}}
 }
 function cloudCourses(teacherMode=false){
   if(!courseCloud)return stack(heading(tr('I miei corsi','My courses'),'home'));
   const ticket=++cloudGeneration;let view;
   view=createPersonalCourseView({h,btn,stack,actions,heading,sectionHead,readerHeader,readerDocument,icon,language:()=>state.language,loc,service:courseCloud,
     onOpen:(row,edition,user)=>activateCloudCourse(row,edition,user,view),onEdit:openTeacherCourse,teacherMode,initialCourseId:teacherMode?teacherSelected?.id:null,initialTitle:teacherMode?teacherSelected?.title:null,initialTab:teacherMode?teacherSelected?.tab:null,initialEdition:teacherMode?teacherSelected?.edition:null,onCourseSelected:teacherMode?(id,tab,edition=null)=>{teacherSelected=id?{id,tab,edition,title:teacherSelected?.id===id?teacherSelected.title:null}:null}:null,onCatalogueBack:()=>{teacherSelected=null;goto(teacherCatalogueRoute)},onGoTeacher:c=>{if(!canCloseCloud()||!c?.staff)return;restoreCloud();teacherSelected={id:c.id,tab:'program',title:loc(c.draft?.title||c.versions[0]?.title)||c.course_id};teacherTrail='courses';goto(teacherCourseRoute())},onVersions:(c,user)=>{teacherReviewScope={user,org:c.organization_id,courseId:c.course_id};goto('teacher/versions')},onQuestions:teacherQuestions,onSaveQuestions:saveTeacherQuestions,onQuestionImportCatalog:teacherQuestionImportCatalog,onCopyQuestion:copyTeacherQuestion,onQuestionTags:teacherQuestionTags,onProgramme:teacherProgramme,onProgrammeEditor:mountProgrammeEditor,initialProgrammeEdit:teacherMode&&!!teacherSelected?.editProgramme,onProgrammeMode:(id,editing,title)=>{if(teacherSelected?.id===id)teacherSelected={...teacherSelected,editProgramme:editing,...(title?{title}:{})}},onHomework:homeworkCloudEnabled?(c,v,e,u)=>activateCloudCourse(v,e,u,view,null,'homework-cloud-studio'):null,onCalendar:(c,v,e,u)=>activateCloudCourse(v,e,u,view,null,'calendar'),onRefresh:()=>render(false),canNavigate:canCloseCloud,refreshIcons:createIcons,current:v=>v.isConnected&&ticket===cloudGeneration});
   return view;
 }
 async function openCalendarEdition(edition,lessonId=null,destination=null){const selection=++cloudGeneration,sourceRoute=location.hash,routeEpoch=cloudRouteEpoch;const current=()=>selection===cloudGeneration&&sourceRoute===location.hash&&routeEpoch===cloudRouteEpoch;try{const {user,courses}=await courseCloud.list();if(!current())return;const c=courses.find(c=>c.editions.some(e=>e.id===edition)),e=c?.editions.find(e=>e.id===edition),v=c?.versions.find(v=>v.course_version===e?.course_version);if(v)await activateCloudCourse(v,edition,user,null,lessonId,destination);else status(tr('Corso non disponibile.','Course unavailable.'))}catch{if(current())status(tr('Corso non disponibile.','Course unavailable.'))}}
 function courses(){if(courseCloud){teacherSelected=null;teacherTrail=null;teacherCatalogueRoute='courses';return cloudCourses()}const done=completedCount(),total=demo.lessons.length;return stack(heading(t("courses"),"home"),h("section",{class:"panel catalog-card stack"},sectionHead(courseTitle(),"book-open"),h("p",{class:"muted"},isLocal()?demo.modules.length+" "+t("modules")+" · "+total+" "+t("lessonsMany"):t("module")),h("div",{class:"course-summary"},ring(percent(done,total),t("progress")),stack(h("p",{},done+" / "+total+" "+t("lessonsMany")+" "+t("done")),progress())),actions(btn(t("open"),()=>goto("course"),true,"arrow-right"))),actions(courseCloud?btn(tr('I miei corsi','My courses'),()=>goto('cloud-courses'),false,'book-open'):null,cloudActive?btn(tr('Chiudi corso cloud','Close cloud course'),()=>{if(canCloseCloud()){restoreCloud();goto('courses')}},false,'x'):btn(t('importCourse'),()=>goto('import'),false,'upload'))); }
 function course(){
   const row=(l,i)=>{const done=state.completed.includes(l.id),title=loc(l.title);return h("li",{class:"lesson-row"},h("a",{class:"lesson-open lesson-label",href:"#lesson/"+l.id,title,"aria-label":done?title+" · "+t("lessonComplete"):title},h("span",{class:"lesson-index"+(done?" is-complete":""),"aria-hidden":"true"},done?icon("check"):String(i+1).padStart(2,"0")),h("span",{class:"lesson-name"},title),h("span",{class:"lesson-open-arrow","aria-hidden":"true"},icon("chevron-right"))))};
   const groups=isLocal()?demo.modules.map(m=>{const ls=demo.lessons.filter(l=>l.moduleId===m.id);const done=ls.filter(l=>state.completed.includes(l.id)).length;return h("section",{class:"panel stack"},sectionHead(loc(m.title),"book-open"),h("p",{class:"small muted"},done+" / "+ls.length+" "+t("lessonsMany")+" "+t("done")),h("ol",{class:"list"},ls.map((l,i)=>row(l,i))))}):[panel(h("ol",{class:"list"},demo.lessons.map(row)))];
   return stack(heading(courseTitle(),teacherTrail&&cloudActive?.staff?teacherCourseRoute():'courses'),cloudActive?.edition_title?h('p',{class:'small muted'},cloudActive.edition_title):null,cloudActive?h("p",{class:"small muted",role:"note"},cloudActive.previewOnly?tr("Anteprima docente. I progressi e le risposte non vengono salvati.","Teacher preview. Progress and answers are not saved."):tr("Corso cloud. Avanzamento, appunti e risultati sono personali e sincronizzati. Le verifiche non sono esami ufficiali.","Cloud course. Progress, notes and results are personal and synced. Checks are not official exams.")):null,h("section",{class:"panel course-summary"},ring(percent(completedCount(),demo.lessons.length),t("progress")),stack(h("strong",{},completedCount()+" / "+demo.lessons.length+" "+t("lessonsMany")+" "+t("done")),progress())),groups,actions(homeworkCloudEnabled?btn(tr('Compiti','Homework'),()=>goto(cloudActive?.staff?'homework-cloud-studio':'homework-cloud'),false,'clipboard'):null,cloudActive?null:btn(t("studio"),()=>goto("studio"),false,"pencil"),btn(t("manual"),()=>goto("manual"),false,"printer"),btn(t("exam"),()=>goto("practice-level/exam"),true,"clipboard-check"),cloudActive?null:btn(state.language==="en"?"Question bank":"Banca domande",()=>goto("assessment-bank"),false,"clipboard-check")));
 }
 function renderBlock(b,printing=false){
   if(b.type==="heading")return h("h2",{},loc(b.text));
   if(b.type==="text")return h("p",{},loc(b.text));
   if(b.type==="concept"){const c=cBy(b.ref);return c?stack(h("h3",{},loc(c.title)),h("p",{},loc(c.text)),source(c.source,printing)):null}
   if(b.type==="sequence")return renderSequence((b.refs||[]).map(id=>loc(cBy(id)?.title)),{h,label:t("block_sequence")});
   if(b.type==="question"){const q=qBy(b.ref);if(q&&printing)return h("div",{class:"stack print-question"},h("h3",{},loc(q.prompt)),h("ol",{class:"content-list list-decimal"},q.options.map(o=>h("li",{},"□ "+loc(o)))));}
   return null;
 }
 function sourceDisclosure(id,sources=demo.sources,localize=loc){
   const ref=Object.hasOwn(sources||{},id)?sources[id]:null;return ref?h("details",{class:"popover-source"},h("summary",{title:localize(ref.title)},icon("file-text"),h("span",{},t("source")+(ref.pages?" · "+ref.pages:""))),h("div",{class:"popover-source-detail"},source(id,false,sources,localize),ref.file&&!localize(ref.title).includes(ref.file)?h("p",{},ref.file):null)):null;
 }
 // Shared Reader/assessment presentation: one DOM structure and one CSS contract.
 function questionChoice({name,value,checked,disabled,onChange,label,multiple=false}){
   return h("label",{class:"choice"},h("input",{type:multiple?"checkbox":"radio",name,value,checked,disabled,onChange}),h("span",{},label));
 }
 function readerNavButton(label,fn,side,disabled=false,extraClass=""){
   return h("button",{type:"button",class:"reader-nav-button nav-"+side+(extraClass?" "+extraClass:""),"aria-label":label,title:label,disabled,onClick:fn},icon(side==="prev"?"chevron-left":"chevron-right"),h("span",{class:"reader-nav-label","aria-hidden":"true"},label));
 }
 function questionPresentation({id,prompt,rows,outcome=null,fresh=false,navigation=null}){
   const display=outcome?h("div",{class:"outcome-display",role:navigation?"status":null},h("div",{class:"outcome-symbol"},icon(outcome==="failure"?"x":"check")),h("span",{class:outcome==="recorded"?"visually-hidden":"outcome-label"},t(outcome==="success"?"outcomeCorrect":outcome==="failure"?"outcomeIncorrect":"answerRecorded"))):null;
   const overlay=outcome?h("div",{class:"answer-outcome "+outcome+(fresh?" is-new":"")+(navigation?" has-navigation":""),role:navigation?null:"status"},navigation?h("div",{class:"quiz-outcome-slot quiz-outcome-prev"},navigation.previous):null,display,navigation?h("div",{class:"quiz-outcome-slot quiz-outcome-next"},navigation.next):null):null;
   return h("fieldset",{class:"quiz-options"+(outcome?" is-answered":""),"data-question-id":id},h("legend",{},prompt),h("div",{class:"answer-stage"},h("div",{class:"answer-list stack compact"},rows),overlay));
 }
 function feedbackPresentation({ok,correction,explanation:body,sourceId,summary=false,given=null,outcomeLabel=null}){
    const reference=sourceDisclosure(sourceId);
    return h("div",{class:"feedback"+(ok?"":" error")},summary?h("div",{class:"feedback-status"},icon(ok?"check":"x"),h("strong",{},outcomeLabel||t(ok?"outcomeCorrect":"outcomeIncorrect"))):null,
      !ok&&given!==null?h("p",{class:"feedback-correction"},h("span",{class:"feedback-label"},state.language==="en"?"Your answer":"La tua risposta"),h("strong",{},given)):null,
      !ok?h("p",{class:"feedback-correction"},h("span",{class:"feedback-label"},t("correctOption")),h("strong",{},correction)):null,
      body?h("p",{class:"feedback-explanation"},body):null,reference?h("div",{class:"feedback-footer"},reference):null);
  }
  function choices(q,name,answer,disabled,onChange,reveal=true,order=q.options.map((_,i)=>i)){
   const outcome=disabled&&reveal?(answer===q.correct?"success":"failure"):null;
   const rows=order.map(i=>questionChoice({name,value:i,checked:answer===i,disabled,onChange:()=>onChange(i),label:loc(q.options[i])}));
   return questionPresentation({id:q.id,prompt:loc(q.prompt),rows,outcome,fresh:freshOutcome===name});
 }
 function questionPreview(q,localize,name,onChange){
   const rows=q.options.map((option,i)=>questionChoice({name,value:i,checked:false,disabled:false,onChange:()=>onChange(i),label:localize(option)}));
   return questionPresentation({id:q.id,prompt:localize(q.prompt),rows});
 }
 function explanation(q,answer,summary=false){
   const c=cBy(q.concept);
   return feedbackPresentation({ok:answer===q.correct,correction:loc(q.options[q.correct]),explanation:loc(q.explanation||c?.text),sourceId:Object.hasOwn(demo.sources||{},q.source)?q.source:c?.source,summary,given:answer==null?(state.language==="en"?"No answer":"Nessuna risposta"):loc(q.options[answer])});
 }
 function reviewScore(count,total){
   return h("div",{class:"review-score"},ring(percent(count,total),t("score")),
     h("div",{class:"review-score-details"},h("strong",{class:"review-score-count"},count+" / "+total),h("span",{class:"review-score-label"},t("score"))));
 }
 function resultReview(questions,answers){
   const answerLine=(q,value,solution=false)=>{
     const valid=Number.isInteger(value)&&value>=0&&value<q.options.length,ok=valid&&value===q.correct;
     return h("div",{class:"review-answer "+(ok?"is-correct":"is-incorrect")+(solution?" review-solution":"")},
       icon(ok?"check":"x"),h("div",{class:"review-answer-text"},
       h("span",{class:"visually-hidden"},t(ok?"outcomeCorrect":"outcomeIncorrect")+" "),
       solution?h("span",{class:"review-answer-label"},t("correctOption")+" — "):null,
       h("span",{},valid?loc(q.options[value]):t("noAnswer"))));
   };
   return h("div",{class:"review-results"},
     h("ol",{class:"review-list"},questions.map((q,i)=>{
       const value=answers[i],ok=value===q.correct,c=cBy(q.concept);
       return h("li",{class:"review-card "+(ok?"is-correct":"is-incorrect")},
         h("span",{class:"review-index","aria-hidden":"true"},String(i+1)),
         h("div",{class:"review-body"},h("h3",{class:"review-prompt"},loc(q.prompt)),
           answerLine(q,value),ok?null:answerLine(q,q.correct,true),
           (q.explanation||c?.text)?h("p",{class:"review-explanation"},loc(q.explanation||c?.text)):null));
     })));
 }
 function lessonQuestion(l,b){
   const q=qBy(b.ref),key=l.id+"/"+b.id,holder=state,route=location.hash;
   const live=()=>state===holder&&location.hash===route;
   const stored=holder.lessonAnswers[key],committed=validAnswer(q,stored),answer=committed?stored:undefined;
   if(!committed&&Object.hasOwn(holder.lessonAnswers,key))delete holder.lessonAnswers[key];
   let selected=committed?answer:null;
   const control=btn(t("check"),e=>{if(!live()||!e.currentTarget.isConnected||Object.hasOwn(holder.lessonAnswers,key)||!validAnswer(q,selected))return;holder.lessonAnswers[key]=selected;if(!studioSandbox)assessment.recordReader(q,selected,{lessonId:l.id,mode:"training",order});freshOutcome="question-"+b.id;save();render(false);document.getElementById("feedback-"+b.id)?.focus()},true,null,{disabled:true});
   const order=optionOrder(holder,"lesson/"+key,q,committed);save();
   const box=h("div",{class:"panel stack compact screen-only"},choices(q,"question-"+b.id,selected,committed,i=>{selected=i;control.disabled=false},true,order));
   if(committed){box.append(h("div",{id:"feedback-"+b.id,tabindex:"-1"},explanation(q,answer)));if(answer!==q.correct)box.append(btn(t("retry"),e=>{if(!live()||!e.currentTarget.isConnected)return;delete holder.lessonAnswers[key];delete state.presentationOrder?.["options/lesson/"+key+"/"+q.id];save();render(false);document.getElementById("block-"+b.id)?.querySelector("input")?.focus()}));}
   else box.append(control);
   return stack(box,h("div",{class:"print-only"},renderBlock(b,true)));
 }
 function pilotLesson(id){
   const l=lBy(id),p=pilotFor(demo,id),steps=p.steps;
   state.last=id;if(!state.readerSessions||typeof state.readerSessions!=="object"||Array.isArray(state.readerSessions))state.readerSessions={};const key=id+"/"+l.version+"/reader2";
   const holder=state,route=location.hash;
   const s=sessionFor(holder.readerSessions[key],steps,qBy);holder.readerSessions[key]=s;
   const inScope=()=>state===holder&&location.hash===route;
   const live=()=>inScope()&&holder.readerSessions[key]===s;
   const recordCompletion=()=>{if(s.finished&&!holder.completed.includes(id))holder.completed.push(id)};
   recordCompletion();save();
   let step=steps[s.index];
   if(step.type==="final"){
     // Legacy sessions stored positional keys in authored order. Never reinterpret them.
     const legacyAnswered=step.questions.some((_,i)=>Object.hasOwn(s.answers,step.id+"/"+i));
     step={...step,questions:orderFor(s,"final/"+step.id,step.questions,legacyAnswered)};save();
   }
   // Resume older sessions that stored a confirmed final answer before manual navigation.
   if(step.type==="final"&&!s.finished){
     const first=step.questions.findIndex((_,i)=>!Object.hasOwn(s.answers,step.id+"/"+i));
     if(first<0){advance(s,steps);recordCompletion()}
     else s.finalIndex=first;
     save();
   }
   let transitioning=false;
   const editable=()=>live()&&!transitioning;
   const redraw=async(fade=false,feedback=false)=>{
     if(!editable())return;
     save();
     const old=root.querySelector(".reader-step-content");
     const duration=timeToken("--reader-fade-duration");
     if(fade&&old&&duration&&!state.motion&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
       transitioning=true;
       old.inert=true;const strip=root.querySelector(".step-strip");if(strip)strip.inert=true;
       const panel=old.closest(".reader-step"),header=panel.querySelector(".reader-step-header-content");
       if(header&&(step.id!==steps[s.index].id||(s.finished&&step.type==="final"&&!header.querySelector(".review-score"))))header.animate([{opacity:1},{opacity:0}],{duration,easing:"ease-in",fill:"forwards"});
       const animation=old.animate([{opacity:1},{opacity:0}],{duration,easing:"ease-in",fill:"forwards"});
       try{await animation.finished}catch{}
       if(!old.isConnected||!live())return;
       render(false,true);
     }else render(!fade&&!feedback,fade);
     if(!inScope())return;
     if(feedback){
       const target=document.getElementById("reader-checkpoint-feedback");
       if(target){target.focus({preventScroll:true});target.scrollIntoView({block:"nearest",behavior:"instant"});return}
     }
     if(fade)window.scrollTo({top:0,left:0,behavior:"instant"});
     document.getElementById("step-title")?.focus({preventScroll:true});
   };
   const typeLabel=type=>t("step_"+type);
   const strip=h("nav",{class:"step-strip screen-only",tabindex:"0","aria-label":t("lessonSteps")},h("div",{class:"step-track"},steps.flatMap((x,i)=>{
     const done=s.done.includes(i),current=i===s.index,review=s.review.includes(i);
     return [h("div",{class:"step-slot"},h("button",{type:"button","data-step":i,class:"step-tile"+(current?" current":"")+(done?" completed":"")+(review?" review":""),"aria-current":current?"step":null,"aria-label":(i+1)+" "+loc(x.title)+" · "+typeLabel(x.type)+" — "+(current?t("currentStep"):review?t("needsReview"):done?t("lessonComplete"):t("futureStep")),title:loc(x.title),disabled:!canVisit(s,i),onClick:e=>{if(editable()&&e.currentTarget.isConnected&&canVisit(s,i)&&s.index!==i){s.index=i;redraw(true)}}},icon(stepTypes[x.type]))),i<steps.length-1?h("span",{class:"step-link"+(done?" completed":""),"aria-hidden":"true","data-link":i},h("span",{class:"step-link-fill"})):null];
   })));
   function inline(block,print=false){
     return h("p",{class:"reader-paragraph"},block.content[courseLang()].map(seg=>seg.text!==undefined?richSegment(seg,print):print?seg.label:term(seg)));
   }
   function term(seg){
     const c=cBy(seg.ref),localMeta=p.terms[seg.ref];if(!c||!localMeta)return seg.label;const canonical=c.wiki;
     const meta=canonical?{...localMeta,category:Object.hasOwn(termTypes,canonical.type)?canonical.type:localMeta.category,expanded:canonical.expanded||localMeta.expanded,fields:canonical.fields?.length?canonical.fields:localMeta.fields}:localMeta;
     const trigger=h("button",{type:"button",class:"term-pill term-"+meta.category,"data-concept":c.id,"aria-label":seg.label+" — "+t("term_"+meta.category),"aria-haspopup":"dialog","aria-expanded":String(conceptCards.has(c.id)),onClick:()=>openTerm(c,meta,trigger)},icon(termTypes[meta.category]),seg.label);
     let timer;trigger.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse")timer=setTimeout(()=>{if(trigger.isConnected)openTerm(c,meta,trigger,false)},timeToken("--term-open-delay"))});trigger.addEventListener("pointerleave",()=>clearTimeout(timer));return trigger;
   }
   function openTerm(c,meta,trigger,focus=true){
     const existing=conceptCards.get(c.id);
     if(existing){if(focus){existing.raise();existing.card.dataset.focused="true";existing.card.querySelector(".popover-close")?.focus({preventScroll:true})}return}
     for(const entry of [...conceptCards.values()])if(!entry.pinned())entry.close(false);
     let pinned=false, released=false, drag=null, timer, closed=false;
     const listeners=new AbortController(), signal=listeners.signal;
     const listen=(el,event,handler,options={})=>el.addEventListener(event,handler,{...options,signal});
     const close=(restore=true)=>{if(closed)return;closed=true;clearTimeout(timer);listeners.abort();conceptCards.delete(c.id);card.remove();const triggers=[...root.querySelectorAll(".term-pill")].filter(e=>e.dataset.concept===c.id);triggers.forEach(e=>{e.setAttribute("aria-expanded","false");e.removeAttribute("aria-controls")});if(restore&&(focus||card.dataset.focused==="true"))(trigger.isConnected?trigger:triggers[0])?.focus({preventScroll:true})};
     const raise=()=>{card.style.setProperty("--concept-layer",String(++conceptLayer))};
     const esc=e=>{if(e.key!=="Escape"||e.defaultPrevented)return;const top=[...conceptCards.values()].sort((a,b)=>Number(b.card.style.getPropertyValue("--concept-layer"))-Number(a.card.style.getPropertyValue("--concept-layer")))[0];if(top?.card===card){e.preventDefault();close()}};
     const outside=e=>{if(!pinned&&!card.contains(e.target)&&!trigger.contains(e.target))close(false)};
     const closeButton=h("button",{type:"button",class:"popover-icon popover-close","aria-label":t("closeTerm"),title:t("closeTerm"),onClick:()=>close()},icon("x"));
     const pinButton=h("button",{type:"button",class:"popover-icon popover-pin","aria-label":t("pinTerm"),"aria-pressed":"false",title:t("pinTerm"),onClick:togglePin},icon("pin"));
     const category=h("span",{class:"popover-title"},icon(termTypes[meta.category]),t("term_"+meta.category));
     const header=h("div",{class:"popover-head"},category,h("div",{class:"popover-actions"},pinButton,closeButton));
     const reference=sourceDisclosure(c.source);
     const footer=h("footer",{class:"popover-footer"},reference,h("a",{class:"popover-library",href:"#"+wikiArticleRoute(c.id),onClick:e=>{e.preventDefault();close();goto(wikiArticleRoute(c.id))}},t("library"),icon("arrow-up-right")));
     const card=h("section",{id:"concept-popover-"+(++conceptSerial),class:"concept-popover stack compact term-"+meta.category,role:"dialog","aria-label":loc(c.title),"data-concept":c.id,"data-pinned":"false"},header,
       h("div",{class:"popover-body"},h("div",{class:"popover-content stack compact"},h("h3",{},meta.expanded?loc(meta.expanded):loc(c.title)),h("p",{},loc(c.text)),
       meta.fields.map(f=>h("div",{class:"concept-field"},h("strong",{},loc(f.label)),h("p",{},loc(f.value))))),footer));
     document.body.append(card);conceptCards.set(c.id,{card,close,raise,pinned:()=>pinned});raise();createIcons(card);for(const el of root.querySelectorAll(".term-pill"))if(el.dataset.concept===c.id){el.setAttribute("aria-expanded","true");el.setAttribute("aria-controls",card.id)}
     function gap(){return parseFloat(getComputedStyle(card).getPropertyValue("--popover-inset"))||8}
     function clamp(x,y){const r=card.getBoundingClientRect(),g=gap(),top=g;return {x:Math.max(g,Math.min(x,innerWidth-r.width-g)),y:Math.max(top,Math.min(y,innerHeight-r.height-g))}}
     function place(x,y,fixed){const pos=clamp(x,y);card.style.left=(pos.x+(fixed?0:scrollX))+"px";card.style.top=(pos.y+(fixed?0:scrollY))+"px"}
     function anchor(){const r=trigger.getBoundingClientRect(),b=card.getBoundingClientRect(),g=gap();const x=document.documentElement.dir==="rtl"?r.right-b.width:r.left;const below=r.bottom+g;const y=below+b.height+g<=innerHeight?below:r.top-b.height-g>=g?r.top-b.height-g:below;place(x,y,false)}
     function togglePin(){
       const r=card.getBoundingClientRect();pinned=!pinned;raise();clearTimeout(timer);card.dataset.pinned=String(pinned);pinButton.setAttribute("aria-pressed",String(pinned));pinButton.setAttribute("aria-label",t(pinned?"unpinTerm":"pinTerm"));pinButton.title=t(pinned?"unpinTerm":"pinTerm");
       if(pinned){released=false;header.tabIndex=0;header.setAttribute("aria-label",t("moveTerm"));place(r.left,r.top,true)}
       else{for(const entry of [...conceptCards.values()])if(entry.card!==card&&!entry.pinned())entry.close(false);released=true;header.removeAttribute("tabindex");header.removeAttribute("aria-label");place(r.left,r.top,false)}
     }
     anchor();
     listen(document,"keydown",esc);listen(document,"pointerdown",outside);
      if(reference)listen(reference,"toggle",()=>{const r=card.getBoundingClientRect();if(r.top>=0&&r.top<innerHeight&&r.bottom>innerHeight-gap())place(r.left,r.top,pinned)});
     listen(window,"resize",()=>{if(pinned||released||!trigger.isConnected){const r=card.getBoundingClientRect();place(r.left,r.top,pinned)}else anchor()});
     listen(card,"pointerdown",e=>{
       raise();
       if(!pinned||e.button!==0||e.target.closest("button,a,input,select,textarea,summary,details")||!header.contains(e.target))return;
       const r=card.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};card.setPointerCapture(e.pointerId);card.dataset.dragging="true";e.preventDefault();
     });
     listen(card,"pointermove",e=>{if(drag?.id===e.pointerId)place(e.clientX-drag.x,e.clientY-drag.y,true)});
     const endDrag=e=>{if(drag?.id===e.pointerId){drag=null;delete card.dataset.dragging}};
     listen(card,"pointerup",endDrag);listen(card,"pointercancel",endDrag);listen(card,"lostpointercapture",endDrag);
     listen(header,"keydown",e=>{if(!pinned||e.target!==header||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;e.preventDefault();const r=card.getBoundingClientRect(),d=e.shiftKey?40:10;place(r.left+(e.key==="ArrowRight"?d:e.key==="ArrowLeft"?-d:0),r.top+(e.key==="ArrowDown"?d:e.key==="ArrowUp"?-d:0),true)});
     const schedule=()=>{if(!pinned&&(released||!focus)){clearTimeout(timer);timer=setTimeout(()=>{if(!pinned&&!card.matches(":hover")&&(released||(!trigger.matches(":hover")&&!card.contains(document.activeElement))))close()},timeToken("--term-close-delay"))}};
     listen(trigger,"pointerleave",schedule);listen(card,"pointerenter",()=>clearTimeout(timer));listen(card,"pointerleave",schedule);listen(card,"focusout",e=>{if(released&&!card.contains(e.relatedTarget)&&!card.matches(":hover"))schedule()});
     if(focus)closeButton.focus({preventScroll:true});
   }
   const next=()=>{if(editable()&&advance(s,steps)){recordCompletion();redraw(true)}};
   const navButton=(label,fn,side,disabled=false)=>readerNavButton(label,e=>{if(!editable()||!e.currentTarget.isConnected)return;if(e.detail>0&&e.currentTarget.matches(":hover")){navHold={side,x:e.clientX,y:e.clientY};e.currentTarget.classList.add("nav-held")}fn()},side,disabled,navHold?.side===side?"nav-held":"");
   const back=navButton(t("back"),()=>{if(editable()&&s.index>0){s.index--;redraw(true)}},"prev",s.index===0);
   let content,forward,extra=null;
   function questionView(q,answerKey,onConfirm,showFeedback){
     let selected=null;const committed=Object.hasOwn(s.answers,answerKey);
     const submit=btn(t("check"),e=>{if(editable()&&e.currentTarget.isConnected&&answer(s,answerKey,q,selected)){if(!studioSandbox)assessment.recordReader(q,selected,{lessonId:id,mode:"training",order});freshOutcome="pilot-"+answerKey;onConfirm();redraw(false,true)}},true,null,{disabled:true});
     const order=optionOrder(s,answerKey,q,committed);save();
     return stack(choices(q,"pilot-"+answerKey,committed?s.answers[answerKey]:null,committed,i=>{if(editable()){selected=i;submit.disabled=false}},showFeedback,order),committed?(showFeedback?h("div",{id:"reader-checkpoint-feedback",tabindex:"-1"},explanation(q,s.answers[answerKey])):null):actions(submit));
   }
   if(s.finished&&step.type==="final"){
     content=resultReview(step.questions.map(qBy),step.questions.map((_,i)=>s.answers[step.id+"/"+i]));
     forward=navButton(studioSandbox?t("studioReturn"):t("courses"),()=>goto(studioSandbox?(studioSandbox.returnRoute||"editor/"+id):"course"),"next");extra=actions(btn(t("newLessonAttempt"),e=>{if(editable()&&e.currentTarget.isConnected&&confirm(t("newLessonAttempt"))){if(!state.readerArchive||typeof state.readerArchive!=="object"||Array.isArray(state.readerArchive))state.readerArchive={};if(!Array.isArray(state.readerArchive[key]))state.readerArchive[key]=[];state.readerArchive[key].push(copy(s));holder.readerSessions[key]=newSession();save();render(true);document.getElementById("step-title")?.focus({preventScroll:true})}},false));
   }else if(step.type==="checkpoint"){
     const q=qBy(step.question),committed=Object.hasOwn(s.answers,step.id);
     const recovery=s.recovery[step.id];
     if(recovery==="active"&&step.recovery){
       const rq=qBy(step.recovery.question);
       content=stack(h("h3",{},t("recovery")),h("p",{},loc(step.recovery.text)),questionView(rq,step.id+"/recovery",()=>{s.recovery[step.id]="done";if(s.answers[step.id+"/recovery"]!==rq.correct&&!s.review.includes(s.index))s.review.push(s.index)},true));
     }else{
       content=questionView(q,step.id,()=>{if(s.answers[step.id]!==q.correct){if(step.recovery)s.recovery[step.id]="pending";else if(!s.review.includes(s.index))s.review.push(s.index)}},true);
       if(recovery==="done"&&step.recovery)content=stack(h("details",{class:"quiz-answer-card reader-recovery-history"},h("summary",{class:"quiz-answer-toggle"},h("span",{class:"quiz-answer-prompt"},tr("Risposta alla verifica iniziale","Initial checkpoint answer")),icon("chevron-down")),h("div",{class:"quiz-answer-body"},h("strong",{},loc(q.prompt)),explanation(q,s.answers[step.id]))),h("p",{},loc(step.recovery.text)),questionView(qBy(step.recovery.question),step.id+"/recovery",()=>{},true));
     }
     forward=navButton(t("next"),()=>{if(recovery==="pending"){s.recovery[step.id]="active";redraw()}else next()},"next",!committed||recovery==="active");
   }else if(step.type==="final"){
     const i=Math.min(s.finalIndex,step.questions.length-1),q=qBy(step.questions[i]),answerKey=step.id+"/"+i;
     let selected=null;
     const submit=btn(t("confirmAnswer"),e=>{
       if(!editable()||!e.currentTarget.isConnected||!answer(s,answerKey,q,selected))return;
       if(!studioSandbox)assessment.recordReader(q,selected,{lessonId:id,mode:"verification",order});
       if(i===step.questions.length-1){advance(s,steps);recordCompletion()}
       else s.finalIndex=i+1;
       redraw(true);
     },true,null,{disabled:true});
     const order=optionOrder(s,answerKey,q);save();
     content=stack(h("p",{class:"muted final-question-position","data-final-question":i},t("question")+" "+(i+1)+" / "+step.questions.length),choices(q,"pilot-"+answerKey,selected,false,v=>{if(editable()){selected=v;submit.disabled=false}},false,order),actions(submit));
     forward=null;
   }else{content=step.blocks.map(b=>activeBlock(b,inline));forward=navButton(t("next"),next,"next")}
   const paper=h("div",{class:"print-only stack"},lessonPaper(l));
   const completedFinal=s.finished&&step.type==="final";
   const stepHeader=readerHeader(loc(step.title),completedFinal?t("finalResult"):null,completedFinal?reviewScore(finalScore(s,step,qBy),step.questions.length):null,"step-title");
   return h("article",{class:"reading stack lesson-view reader2"},heading(loc(l.title),studioSandbox?(studioSandbox.returnRoute||"editor/"+id):"course"),h("div",{class:"screen-only stack compact"},strip,readerStage(readerDocument(stepHeader,[content,extra],{"data-reader-step":step.id}),back,forward)),paper);
 }
   function richSegment(seg,printing=false){let value=seg.text;if(seg.bold)value=h("strong",{},value);if(seg.italic)value=h("em",{},value);if(seg.href)value=printing?h("span",{},value," ("+seg.href+")"):h("a",{href:seg.href,target:"_blank",rel:"noopener noreferrer"},value);return value}
 function activeBlock(b,renderInline,printing=false,disclosure=sourceDisclosure){
     const ctx={h,loc,icon,language:courseLang(),sourceDisclosure:disclosure,printing};
     if(visualTypes.has(b.type))return renderVisual(b,ctx);
     if(b.type==="rich")return renderInline(b);
     if(b.type==="heading"){const el=renderInline(b);return h("h3",{class:"reader-content-heading"},...el.childNodes)}
     if(b.type==="list")return h(b.ordered?"ol":"ul",{class:"content-list reader-content-list"},b.items.map(x=>h("li",{},loc(x))));
     if(b.type==="table")return h("div",{class:"reader-table-wrap",tabindex:"0",role:"region","aria-label":t("studioTable")},h("table",{class:"reader-table","data-striped":String(b.rows.length>3)},h("thead",{},h("tr",{},b.columns.map(x=>h("th",{scope:"col"},loc(x))))),h("tbody",{},b.rows.map(row=>h("tr",{},row.map(x=>h("td",{},loc(x))))))));
     if(b.type==="image")return renderReaderImage(b,ctx);
     const title=t("block_"+b.type);
     if(b.type==="sequence")return renderSequence(b.items.map(loc),{h,label:title});
     if(b.type==="comparison")return renderComparison(b,{h,icon,loc,title});
     const items=b.items?h("ul",{class:"reader-list"},b.items.map(x=>h("li",{},loc(x)))):h("p",{},loc(b.text));
     const symbol=({"comparison":"columns-2","example":"lightbulb","warning":"triangle-alert","sequence":"workflow","recap":"list-checks","key-points":"bookmark"})[b.type]||"book-open";
     return h("section",{class:"active-block block-"+b.type},h("div",{class:"block-symbol","aria-hidden":"true"},icon(symbol)),h("div",{class:"block-content"},h("h3",{class:"block-title"},title),items));
   }

 function lessonPaper(l){
   const pilot=pilotFor(demo,l.id);
   if(!pilot)return l.blocks.map(b=>renderBlock(b,true));
   const referenced=new Set(),imageSources=new Set();for(const s of pilot.steps)for(const b of s.blocks||[]){if(["image","reference"].includes(b.type))imageSources.add(b.source);if(b.type==="gallery")for(const x of b.items)imageSources.add(x.source)}
   const printedInline=b=>h("p",{class:"reader-paragraph"},b.content[courseLang()].map(seg=>{if(seg.text!==undefined)return richSegment(seg,true);referenced.add(seg.ref);return seg.label}));
   const printedQuestion=ref=>{const q=qBy(ref);if(q)referenced.add(q.concept);return renderBlock({type:"question",ref},true)};
   const sections=pilot.steps.map(x=>h("section",{class:"print-section stack","data-print-step":x.id},h("h2",{},loc(x.title)),x.blocks?x.blocks.map(b=>activeBlock(b,printedInline,true)):(x.questions||[x.question]).map(printedQuestion),x.recovery?h("div",{class:"stack compact"},h("h3",{},t("recovery")),h("p",{},loc(x.recovery.text)),printedQuestion(x.recovery.question)):null));
   const concepts=[...referenced].map(cBy).filter(Boolean);
   if(concepts.length||imageSources.size)sections.push(h("section",{class:"print-section stack"},h("h2",{},t("sources")), [...new Set([...concepts.map(c=>c.source),...imageSources])].map(id=>source(id,true))));
   return sections;
 }
 function printLesson(id){
   const l=lBy(id);if(!l)return course();
   return h("article",{class:"reading stack lesson-print-preview"},heading(loc(l.title),"course"),h("div",{class:"screen-only"},actions(btn(t("printLesson"),()=>window.print(),true,"printer"))),h("div",{class:"lesson-document stack"},lessonPaper(l)));
 }
 function lesson(id){
   if(pilotFor(demo,id))return pilotLesson(id);
   const l=lBy(id);if(!l)return course();
   state.last=id;save();
   const n=demo.lessons.findIndex(x=>x.id===id),next=demo.lessons[n+1];
   const note=h("textarea",{rows:3});note.value=state.notes[id]||"";
   const arranged=l.blocks.slice();
   // Only adjacent question groups are shuffled; theory and embedded checkpoint positions remain pedagogically anchored.
   for(let start=0;start<arranged.length;){
     if(arranged[start].type!=="question"){start++;continue}
     let end=start+1;while(end<arranged.length&&arranged[end].type==="question")end++;
     const group=arranged.slice(start,end),byId=new Map(group.map(b=>[b.id,b]));
     if(group.length>1){const order=orderFor(state,"lesson-group/"+id+"/"+l.version+"/"+start,group.map(b=>b.id));arranged.splice(start,group.length,...order.map(k=>byId.get(k)))}
     start=end;
   }
   const blocks=arranged.map(b=>h("section",{id:"block-"+b.id,class:"stack compact"},b.type==="question"?lessonQuestion(l,b):renderBlock(b)));
   const complete=btn(t("finishLesson"),()=>{if(!state.completed.includes(id))state.completed.push(id);save();goto(next?"lesson/"+next.id:"course")},true,"check");
   const notes=h("details",{class:"screen-only"},h("summary",{},t("note")),h("label",{class:"field"},t("note"),note),btn(t("save"),()=>{state.notes[id]=note.value;status(save()?t("saved"):t("localFail"))}));
   const more=h("details",{class:"screen-only"},h("summary",{},t("authorTools")),actions(btn(t("edit"),()=>goto("editor/"+id),false,"pencil"),btn(t("present"),()=>{presentIndex=0;goto("present/"+id)},false,"presentation")));
   return h("article",{class:"reading stack lesson-view"},heading(loc(l.title),"course"),h("div",{class:"lesson-position screen-only"},h("p",{class:"muted small"},(isLocal()?moduleTitle(l)+" · ":"")+t("lesson")+" "+(n+1)+" / "+demo.lessons.length),progressControl(n+1,demo.lessons.length,t("progress"))),h("div",{class:"lesson-document stack"},blocks),actions(complete),notes,more);
 }
 function library(){return wiki.render(location.hash)}
 function cloudLibrary(){return wikiCloud.render(location.hash)}
 function startQuiz(mode,moduleId=null){
   if(cloudActive){goto('shared-practice/'+(mode==='exam'?'exam':'training'));return}
   if(state.attempt&&!confirm(t("replaceAttempt")))return;
   const order=questionOrder(demo,mode,moduleId,shuffled);
   if(!order.length)return;
   state.attempt={id:Date.now().toString(36),mode,version:demo.version,moduleId,order,index:0,answers:{}};
   save();goto("quiz");
 }
 function practice(){
   if(courseCloud&&!cloudActive&&!isLocal()){
    const list=stack(h('p',{role:'status',class:'muted','data-load-scope':'inline'},tr('Caricamento…','Loading…'))),view=stack(heading(t('practice'),'home'),list);const generation=cloudGeneration;
    void courseCloud.list().then(snapshot=>{if(!view.isConnected||generation!==cloudGeneration)return;list.replaceChildren(...(snapshot.study.length?snapshot.study.map(r=>h('div',{class:'personal-catalogue-row'},h('span',{class:'symbol'},icon('book-open')),h('strong',{},r.edition.title),btn(tr('Esercitati','Practice'),()=>activateCloudCourse(r.version,r.edition.id,snapshot.user,view,null,'practice'),true,'arrow-right'))):[h('p',{class:'muted'},tr('Apri un corso con iscrizione attiva.','Open a course with an active enrollment.'))]));createIcons(view)}).catch(()=>{if(view.isConnected)list.replaceChildren(h('p',{class:'muted'},tr('Corsi non disponibili.','Courses unavailable.')))});return view;
   }
   const overview=assessment.overview();
   const resume=overview.active||state.attempt?panel(sectionHead(t("attemptInProgress"),"history"),actions(overview.active?btn(t("continue"),()=>goto("assessment-run"),true,"arrow-right"):null,state.attempt?btn(overview.active?(state.language==="en"?"Resume previous quiz":"Riprendi quiz precedente"):t("continue"),()=>goto("quiz"),!overview.active,"arrow-right"):null)):null;
   const english=state.language==="en";
   const modes=[
    [english?"Practice":"Esercitazione",cloudActive?.edition?tr('Domande approvate dalla banca condivisa, con correzione finale.','Approved shared bank questions, with final grading.'):english?"Study at your own pace with feedback after each answer.":"Allenati con una spiegazione dopo ogni risposta.","training","clipboard-check"],
    [english?"Exam simulation":"Simulazione",english?"Test your preparation and discover your result at the end.":"Metti alla prova la tua preparazione e scopri il risultato alla fine.","exam","list-checks"]
   ];
   return stack(heading(t("practice"),"home"),resume,h("div",{class:"two-grid guided-practice-modes"},modes.map(([name,desc,mode,ico])=>h("section",{class:"panel mode-card stack"},sectionHead(name,ico),h("p",{class:"muted"},desc),actions(btn(t("start"),()=>goto("practice-level/"+mode),true,"arrow-right"))))));
 }
 function quiz(){
   const a=state.attempt;if(!a||!qBy(a.order[a.index]))return practice();
   const q=qBy(a.order[a.index]);let selected=a.answers[q.id]??null;
   const committed=a.answers[q.id]!==undefined&&a.mode==="practice";
   const control=btn(t(committed||a.mode==="exam"?"next":"check"),()=>{
     if(selected===null)return;
     if(!committed&&!studioSandbox)assessment.recordReader(q,selected,{mode:a.mode==="exam"?"exam":"training",order});
     a.answers[q.id]=selected;save();
     if(a.mode==="practice"&&!committed){freshOutcome="quiz";render(false);document.getElementById("quizfeedback")?.focus();return}
     if(a.index<a.order.length-1){a.index++;save();render(true)}
     else{const entry={...copy(a),score:score(a.order.map(qBy),a.answers),total:a.order.length,at:new Date().toISOString()};state.history.unshift(entry);state.attempt=null;save();goto("result/"+entry.id)}
   },true,null,{disabled:selected===null});
   const order=optionOrder(a,q.id,q);save();
   const qpanel=h("section",{class:"panel question-panel stack"},choices(q,"quiz",selected,committed,i=>{selected=i;control.disabled=false},true,order),committed?h("div",{id:"quizfeedback",tabindex:"-1"},explanation(q,selected)):null,actions(control));
   return h("section",{class:"reading stack"},heading(t(a.mode==="exam"?"exam":"exercise"),"practice"),h("p",{class:"muted"},t("question")+" "+(a.index+1)+" / "+a.order.length),progressControl(a.index+1,a.order.length,t("progress")),qpanel);
 }
 function result(id){
   const a=state.history.find(x=>x.id===id);if(!a)return profile();
   const questions=a.order.map(qBy).filter(Boolean);
   return h("section",{class:"reading stack"},heading(t("result"),"profile"),h("section",{class:"lesson-document result-document"},readerHeader(t(a.mode==="exam"?"exam":"exercise"),null,reviewScore(questions.filter(q=>a.answers[q.id]===q.correct).length,questions.length)),h("div",{class:"reader-step-content stack"},resultReview(questions,questions.map(q=>a.answers[q.id])))),actions(btn(t("newAttempt"),()=>startQuiz(a.mode),true),btn(t("courses"),()=>goto("courses"))));
 }
 let accountDisplayName='',greetingClient=null,greetingRequest=0,greetingBusy=false;
 const profileTitle=()=>personalGreeting(accountDisplayName,state.language,t("profile"));
 function updateProfileGreeting(name){
   accountDisplayName=name;
   const label=root.querySelector('#header-profile-label');if(label)label.textContent=profileTitle();
   if(root.dataset.page==='profile'){const title=root.querySelector('main .page-heading h1');if(title)title.textContent=profileTitle()}
 }
 async function refreshProfileGreeting(){
   if(!cloudAccountEnabled||greetingBusy)return;
   greetingBusy=true;const ticket=++greetingRequest;
   try{
     if(!greetingClient){
       greetingClient=createPortalClient(await loadLiveSdk());
       let authIdentity=null;greetingClient.auth.onAuthStateChange((event,session)=>{
         const identity=session?.user?.id||null;
         if(event==='SIGNED_OUT'){++greetingRequest;updateProfileGreeting('')}
         if(event==='SIGNED_OUT'||event==='SIGNED_IN'&&authIdentity!==identity){++invitationTicket;invitationCount=0;updateInvitationBadge();if(['','#home'].includes(location.hash)){++cloudGeneration;setTimeout(()=>{if(['','#home'].includes(location.hash))render(false)},0)}setTimeout(()=>refreshInvitationCount(),0)}
          if(event==='SIGNED_OUT'||event==='SIGNED_IN'&&authIdentity!==null&&authIdentity!==identity){++cloudGeneration;setTimeout(()=>{if(cloudActive&&identity!==cloudActive.user){restoreCloud();goto('cloud-courses')}else if(!cloudActive&&['cloud-courses','courses'].includes((location.hash.slice(1)||'home')))render(false)},0)}
         if(event==='SIGNED_OUT'||event==='SIGNED_IN'&&authIdentity!==identity){authIdentity=identity;resetTeacherAccess();setTimeout(()=>{calendar.invalidateCloud(true);refreshTeacherAccess();if(location.hash.startsWith('#homework-cloud')){homeworkCloud.unmount();render(false)}},0)}
         else if(event==='INITIAL_SESSION')authIdentity=identity;
       });
     }
     const name=await createAccountService(greetingClient).displayName();
     if(ticket===greetingRequest){updateProfileGreeting(name);void refreshInvitationCount()}
   }catch{if(ticket===greetingRequest)updateProfileGreeting('')}
   finally{greetingBusy=false}
 }
 function profile(){
   const history=state.history.map(a=>h("div",{class:"list-row"},t(a.mode==="exam"?"exam":"exercise")+" · "+a.score+"/"+a.total,btn(t("open"),()=>goto("result/"+a.id))));
   const notes=Object.entries(state.notes).filter(([id,n])=>n.trim()&&lBy(id)).map(([id,n])=>stack(h("h3",{},loc(lBy(id).title)),h("p",{},n),actions(btn(t("open"),()=>goto("lesson/"+id)))));
   return stack(heading(profileTitle(),"home"),actions(homeworkCloudEnabled?btn(tr('Compiti','Homework'),()=>goto('homework-cloud'),false,'clipboard'):null,cloudAccountEnabled?h("a",{href:"./account.html",class:"btn"},icon("user"),state.language==="en"?"Cloud account":"Account cloud"):null,btn(state.language==="en"?"Mastery profile":"Profilo di preparazione",()=>goto("assessment-mastery"),true,"clipboard-check"),btn(state.language==="en"?"Test history":"Storico dei test",()=>goto("assessment-history"),false,"history"),btn(state.language==="en"?"Detailed analysis":"Analisi dettagliata",()=>goto("assessment-report"),false,"clipboard-check")),h("div",{class:"two-grid"},panel(sectionHead(t("history"),"clipboard-check"),history.length?history:h("p",{class:"muted"},t("noHistory"))),panel(sectionHead(t("notes"),"notebook-pen"),notes.length?notes:h("p",{class:"muted"},t("empty")))));
 }
 function settings(){
   const tr=(it,en)=>state.language==="en"?en:it;
   const field=settingRow;
   function select(vals,val,onChange){
     const el=choice(vals,undefined,{class:"settings-select",onChange:e=>onChange(e.target.value)});el.value=val;return el;
   }
   function change(key,val,redraw=false){
     state[key]=val;preferences();const saved=save();if(redraw)render(true);status(t(saved?"saved":"localFail"));
   }
   const toggle=(key,label)=>settingToggle(label,state[key]===true,value=>change(key,value));
   const group=(id,label,ico,...rows)=>h("section",{class:"settings-group","aria-labelledby":"settings-"+id},
     h("h2",{id:"settings-"+id,class:"settings-group-title"},icon(ico),label),
     h("div",{class:"settings-group-rows"},rows));
   const action=(label,ico,fn,extra={})=>h("button",{type:"button",class:"settings-row settings-action"+(extra.danger?" is-danger":""),onClick:fn},h("span",{class:"settings-action-label"},icon(ico),label),icon("chevron-right"));
   const reset=()=>{if(confirm(t("resetConfirm"))){const currentPrefs=prefs();state={...initialState(),...currentPrefs};save();render(true)}};
   return h("section",{class:"reading stack settings-page"},heading(t("settings"),"home"),
     group("appearance",t("appearance"),"sliders-horizontal",
       field(t("language"),select([["it","Italiano"],["en","English"]],state.language,v=>change("language",v,true))),
       field(t("theme"),select([["light",t("light")],["dark",t("dark")],["system",t("system")]],state.theme,v=>change("theme",v)))),
     group("accessibility",t("accessibility"),"accessibility",
       field(t("fontSize"),select([100,115,130,150,175,200].map(n=>[n,n+"%"]),state.scale,v=>change("scale",Number(v)))),
       toggle("contrast",t("contrast")),toggle("strongFocus",t("strongFocus")),toggle("motion",t("motion")),
       matchMedia('(prefers-reduced-motion: reduce)').matches?h('p',{class:'small muted settings-note'},tr('Le animazioni sono disattivate anche dalle preferenze di movimento del sistema operativo o del browser.','Animations are also disabled by your operating system or browser motion preferences.')):null),
     group("reader",t("readerTerms"),"book-open",
       toggle("termBackground",t("termBackground")),toggle("termBorder",t("termBorder"))),
     group("data",tr("Account e dati","Account and data"),"settings",
       cloudAccountEnabled?h("a",{href:"./account.html",class:"settings-row settings-action"},h("span",{class:"settings-action-label"},icon("user-round"),tr("Account","Account")),icon("chevron-right")):null,
       cloudActive?action(tr('Chiudi corso cloud','Close cloud course'),'x',()=>{if(canCloseCloud()){restoreCloud();goto('courses')}}):action(t("importCourse"),"upload",()=>goto("import")),
       action(t("reset"),"trash-2",reset,{danger:true})),
     h("p",{class:"settings-note small muted"},t("settingsLocal")));
 }
 function importCourse(){
   let file=null;const notice=h("p",{role:"status",class:"small muted"});
   const input=h("input",{type:"file",accept:".json,application/json","aria-label":t("courseFile")});
   const submit=btn(t("loadCourse"),async()=>{
     if(!file)return;submit.disabled=true;const originalDemo=demo,originalState=state,originalFile=file;
     try{
       if(file.size>2000000)throw Error("size");
       const parsed=parseCoursePackage(await originalFile.text());if(demo!==originalDemo||state!==originalState||!submit.isConnected)return;
       if(isLocal()&&!confirm(t("replaceCourse"))){submit.disabled=false;return}
       const previousPrefs=prefs();
       // Persist only after complete validation; no uploads, remote requests or executable content.
       const target=privateKey(parsed);
       const newState={...normalizeState(JSON.parse(localStorage.getItem(target)||"null")),...previousPrefs};
       localStorage.setItem(target,JSON.stringify(newState));
       localStorage.setItem(packageKey,JSON.stringify(parsed));
       demo=parsed;storage=target;state=newState;lastSaved=localStorage.getItem(target);storageError=false;saveReason=null;editorId=null;editorUndo=[];editorRedo=[];goto("home");
     }catch(e){notice.textContent=t("invalidCourse");submit.disabled=false}
   },true,"upload",{disabled:true});
   input.addEventListener("change",()=>{file=input.files?.[0]||null;submit.disabled=!file;notice.textContent=""});
   const remove=btn(t("removeCourse"),()=>{
     if(!confirm(t("removeCourseConfirm")))return;
     const previousPrefs=prefs();
     try{localStorage.removeItem(storage);localStorage.removeItem(packageKey);demo=publicDemo;storage=demoKey;lastSaved=localStorage.getItem(storage);state={...normalizeState(JSON.parse(lastSaved||"null")),...previousPrefs};save();editorId=null;goto("home")}catch{notice.textContent=t("localFail")}
   },false,"trash-2");
   return h("section",{class:"reading stack"},heading(t("importCourse"),"courses"),panel(h("p",{},t("importExplanation")),isLocal()?h("p",{class:"muted"},courseTitle()):null,h("label",{class:"field"},t("courseFile"),input),actions(submit,isLocal()?remove:null),notice));
 }
 function manual(){
   const sections=demo.lessons.map(l=>h("section",{class:"print-section stack"},h("h2",{},loc(l.title)),lessonPaper(l)));
   const questionIds=new Set(demo.lessons.flatMap(l=>{const p=pilotFor(demo,l.id);return p?p.steps.flatMap(s=>s.questions||[s.question,s.recovery?.question].filter(Boolean)):l.blocks.filter(b=>b.type==="question").map(b=>b.ref)}));
   const solutions=demo.questions.filter(q=>questionIds.has(q.id)).map(q=>h("p",{},loc(q.prompt)+" — "+loc(q.options[q.correct])));
   return h("article",{class:"reading stack manual-print-preview"},heading(t("printTitle"),"course"),h("p",{},courseTitle()),h("p",{class:"small muted"},disclaimer()),h("div",{class:"screen-only"},actions(btn(t("print"),()=>window.print(),true,"printer"))),sections,h("section",{class:"stack"},h("h2",{},t("solutions")),solutions,h("h2",{},t("sources")),Object.keys(demo.sources).map(id=>source(id,true))));
 }
 const studio=createStudio({h,icon,btn,heading,stack,actions,loc,t,goto,save,render,sourceDisclosure,questionPreview,getState:()=>state,getCourse:()=>demo,saveStatus:()=>({error:storageError,reason:saveReason}),notify:status,cloudWikiEnabled:cloudAccountEnabled});
 let studioSlidePreviewCleanup=()=>{};
 function studioPreviewContent(id){
   const reader=pilotLesson(id),l=lBy(id);
   if(!l)return reader;
   const host=h('div',{class:'live-preview studio-slide-preview-frame',role:'region','aria-label':tr('Diapositiva','Slide')});
   const count=h('span',{class:'small',role:'status'}),diagnostic=h('p',{class:'live-layout-diagnostic',hidden:true,role:'status'});
   const message=h('p',{class:'muted',hidden:true},tr('Nessun elemento da proiettare.','No elements to project.'));
   let index=0,frames=null,revealed=false,dispose=()=>{},theme=presentationPreferences.get(cloudActive?.user);
   const themePicker=createPresentationThemePicker({h,language:state.language,value:theme,onChange:id=>{theme=id;if(cloudActive?.user)presentationPreferences.set(cloudActive.user,id);if(frames)draw()}});
   const previous=btn(tr('Precedente','Previous'),()=>{index--;revealed=false;draw()},false,'arrow-left');
   const next=btn(tr('Successiva','Next'),()=>{index++;revealed=false;draw()},true,'arrow-right');
   const reveal=btn(tr('Mostra risposta','Reveal answer'),()=>{revealed=!revealed;draw()},false,'eye');
   const controls=actions(previous,count,reveal,next);
   const preview=h('section',{class:'studio-slide-preview stack',hidden:true},themePicker.element,diagnostic,message,host,controls);
   const readerBtn=btn(tr('Reader','Reader'),()=>select(false),true,'book-open');
   const slidesBtn=btn(tr('Diapositive','Slides'),()=>select(true),false,'presentation');
   function draw(){
     dispose();dispose=()=>{};
     if(!frames?.length){host.hidden=true;controls.hidden=true;message.hidden=false;return}
     host.hidden=false;controls.hidden=false;message.hidden=true;index=Math.max(0,Math.min(index,frames.length-1));
     const f=frames[index],el=projectionFrame(frames,index,revealed,l.title,theme);createIcons(el);measureSlide(el);
     dispose=makePreviewFrame(host,el.outerHTML,location.href);
     count.textContent=(index+1)+' / '+frames.length+' · Classroom '+PRESENTATION_ENGINE;previous.disabled=index===0;next.disabled=index===frames.length-1;
     reveal.hidden=!(f.q||['matching','ordering','classification','flashcards','completion'].includes(f.block?.type));
     reveal.setAttribute('aria-pressed',String(revealed));
     diagnostic.hidden=!frames.diagnostics?.length;
     diagnostic.textContent=frames.diagnostics?.length?tr('Contenuti da verificare: ','Items to review: ')+frames.diagnostics.length:'';
   }
   function select(show){
     reader.hidden=show;preview.hidden=!show;readerBtn.classList.toggle('primary',!show);slidesBtn.classList.toggle('primary',show);
     readerBtn.setAttribute('aria-pressed',String(!show));slidesBtn.setAttribute('aria-pressed',String(show));
     if(show){frames=classroomPlan(l);draw()}else{dispose();dispose=()=>{}}
   }
   readerBtn.setAttribute('aria-pressed','true');slidesBtn.setAttribute('aria-pressed','false');
   studioSlidePreviewCleanup=()=>{dispose();dispose=()=>{}};
   return stack(actions(readerBtn,slidesBtn),reader,preview);
 }
 function previewPage(banner,content){
   const title=content.querySelector('.page-heading');
   return stack(title,banner,content);
 }
 function previewStudio(id){
   if(!studioSandbox)return studio.editor(id);
   return previewPage(h("div",{class:"studio-preview-banner screen-only"},h("div",{},h("strong",{},t("studioPreview")),h("p",{class:"small"},t("studioPreviewNote")),studioSandbox.missingComparisonFields?h("p",{class:"small",role:"status"},t("studioComparisonPreviewIncomplete")):null),btn(t("studioReturn"),()=>goto("editor/"+id),false,"arrow-left")),studioPreviewContent(id));
 }
 let localSlideRevealed=false;
 function presentation(id){
   const l=lBy(id);if(!l)return course();
   const frames=classroomPlan(l);
   if(!frames.length)return stack(heading(loc(l.title),"lesson/"+id),h("p",{class:"muted"},tr("Nessun elemento da proiettare.","No elements to project.")));
   presentIndex=Math.max(0,Math.min(presentIndex,frames.length-1));
   const frame=frames[presentIndex],host=h("div",{class:"live-preview local-presentation-frame","aria-label":tr("Diapositiva","Slide")});
   let dispose=()=>{},theme=presentationPreferences.get(cloudActive?.user);
   const themePicker=createPresentationThemePicker({h,language:state.language,value:theme,onChange:id=>{theme=presentationPreferences.set(cloudActive?.user,id);draw()}});
   function draw(){dispose();const el=projectionFrame(frames,presentIndex,localSlideRevealed,l.title,theme);createIcons(el);measureSlide(el);dispose=makePreviewFrame(host,el.outerHTML,location.href)}
   requestAnimationFrame(()=>{if(host.isConnected)draw()});
   studioSlidePreviewCleanup=()=>{dispose();dispose=()=>{}};
   const move=delta=>{presentIndex=Math.max(0,Math.min(frames.length-1,presentIndex+delta));localSlideRevealed=false;render(true)};
   const back=btn(t("back"),()=>move(-1),false,"arrow-left",{disabled:presentIndex===0});
   const next=btn(t("next"),()=>move(1),true,"arrow-right",{disabled:presentIndex===frames.length-1});
   const reveal=frame.q||["matching","ordering","classification","flashcards","completion"].includes(frame.block?.type)?btn(tr("Mostra / nascondi risposta","Reveal / hide answer"),()=>{localSlideRevealed=!localSlideRevealed;draw()},false,"eye"):null;
   const full=btn(t("present"),()=>{if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.().catch(()=>{})},false,"maximize");
   const exit=btn(t("exit"),()=>{if(document.fullscreenElement)document.exitFullscreen?.();goto("lesson/"+id)});
   return h("article",{class:"presentation reading stack"},heading(loc(l.title),"lesson/"+id),themePicker.element,host,h("p",{class:"muted"},(presentIndex+1)+" / "+frames.length+" · Classroom "+PRESENTATION_ENGINE),actions(back,reveal,next,full,exit));
 }
 function readerGallery(routeId,teacherMode=false){
   // Explicit URL override for design QA only; the normal Gallery always uses the responsive Reader.
   const requestedPreview=new URLSearchParams(location.search).get('gallery-preview');
   const galleryPreviewMode=['mobile','presentation'].includes(requestedPreview)?requestedPreview:'desktop';
   const en=state.language==="en",label=(it,eng)=>en?eng:it,groups=readerGalleryGroups();
   const [requested,returnId]=String(routeId||"").split("~");
   const active=groups.find(g=>g.id===requested)||groups[0];
   let requestedCategory=active.id,shownCategory=active.id;
   const back=teacherMode?"teacher-studio/"+returnId:returnId&&Object.hasOwn(state.studioDrafts||{},returnId)?"editor/"+returnId:"studio";
   const routeFor=id=>(teacherMode?"teacher-studio-gallery/":"studio-gallery/")+id+((teacherMode||back.startsWith("editor/"))?"~"+returnId:"");
   const count=n=>n+" "+label(n===1?"componente":"componenti",n===1?"component":"components");
   const icons={content:"file-text",learning:"book-open",structure:"workflow",media:"presentation",practice:"clipboard-check"};
   const renderSample=(b,printing=false)=>activeBlock(b,x=>h("p",{class:"reader-paragraph"},x.content[courseLang()].map(s=>s.text!==undefined?richSegment(s,printing):s.label)),printing);
   let previewCleanups=[],previewRevision=0;
   const pendingSlides=new WeakMap();
   const disposePreviews=()=>{previewRevision++;for(const dispose of previewCleanups)dispose();previewCleanups=[]};
   const mountPreviews=()=>{disposePreviews();const ticket=previewRevision;requestAnimationFrame(()=>{
     if(ticket!==previewRevision||!view.isConnected||galleryPreviewMode!=="presentation")return;
     for(const host of body.querySelectorAll(".gallery-presentation-frame")){
       const spec=pendingSlides.get(host);if(!spec)continue;
       const el=projectionFrame(spec.frames,spec.index,false,spec.title);createIcons(el);measureSlide(el);
       previewCleanups.push(makePreviewFrame(host,el.outerHTML,location.href));
     }
   })};
   function presentationSample(b,g){
     const frames=planLiveFrames({title:g.title,blocks:[]},{steps:[{title:b.title||g.title,blocks:[b]}]},()=>null,{language:state.language,fits:f=>presentationFrameFits(f,(frame,revealed)=>projectionFrame([frame],0,revealed,g.title),createIcons)});
     return h("div",{class:"gallery-presentation-sample"},frames.map((f,index)=>{
       const host=h("div",{class:"live-preview gallery-presentation-frame",role:"img","aria-label":loc(b.title)+" · "+(index+1)+"/"+frames.length});
       pendingSlides.set(host,{frames,index,title:g.title});return host;
     }));
   }
   const selfTitled=b=>visualTypes.has(b.type)||["key-points","comparison","example","warning","recap"].includes(b.type);
   const renderGroup=(g,printing=false)=>{
     const specimens=g.samples.map(b=>h("section",{class:"visual-gallery-section gallery-specimen",id:printing?null:"visual-sample-"+gallerySampleId(b),"data-sample":gallerySampleId(b)},
       selfTitled(b)||(!printing&&galleryPreviewMode==='presentation')?null:h("header",{class:"gallery-specimen-header"},h("h3",{},loc(b.title))),
       h("div",{class:"gallery-specimen-preview"},!printing&&galleryPreviewMode==="presentation"?presentationSample(b,g):renderSample(b,printing))));
     if(!printing)return readerDocument(readerHeader(loc(g.title),null,null,"gallery-group-"+g.id),specimens,{class:"gallery-group","data-gallery-group":g.id});
     return h("section",{class:"gallery-group","data-gallery-group":g.id},
       h("header",{class:"gallery-group-header"},h("div",{class:"gallery-category-title"},h("h2",{},loc(g.title)),h("span",{class:"small muted"},count(g.samples.length))),h("p",{class:"muted small"},loc(g.description))),
       h("div",{class:"gallery-specimens"},specimens));
   };
   const categories=createCategoryStepper({h,icon,label:label("Categorie della galleria","Gallery categories"),items:groups.map(g=>({id:g.id,label:loc(g.title),icon:icons[g.id]})),selected:active.id,dataAttribute:'data-gallery-category',onSelect:id=>{if(id!==requestedCategory)goto(routeFor(id))}});
   const panel=renderGroup(active),body=panel.querySelector(".reader-step-content"),header=panel.querySelector(".reader-step-header-content");
   const view=h("article",{class:"reading stack lesson-view reader2 reader-gallery-page","data-preview-mode":galleryPreviewMode},heading(label("Galleria componenti","Component gallery"),back),
     categories,readerStage(panel,null,null,"gallery-catalog screen-only"),
     h("div",{class:"lesson-document gallery-catalog stack print-only"},groups.map(g=>renderGroup(g,true))));
   const targets=[header,body];let revision=0,animations=[];
   function cancelAnimations(){for(const animation of animations)animation.cancel();animations=[]}
   function select(id){
     requestedCategory=id;
     for(const button of categories.querySelectorAll("[data-gallery-category]")){
       const current=button.dataset.galleryCategory===id;button.classList.toggle("current",current);
       if(current)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current");
     }
   }
   function replaceGroup(next){
     disposePreviews();const replacement=renderGroup(next);
     unmountSequences();
     header.replaceChildren(...replacement.querySelector(".reader-step-header-content").childNodes);
     body.replaceChildren(...replacement.querySelector(".reader-step-content").childNodes);
     panel.dataset.galleryGroup=next.id;shownCategory=next.id;
     createIcons(panel);unmountSequences=mountSequences(root);mountPreviews();
   }
   async function navigate(id){
     const next=groups.find(g=>g.id===id)||groups[0];
     if(next.id===requestedCategory)return;
     const ticket=++revision,opacity=targets.map(el=>Number(getComputedStyle(el).opacity));
     cancelAnimations();select(next.id);
     view.closest("main")?.classList.remove("page-enter");
     const duration=!state.motion&&!matchMedia("(prefers-reduced-motion: reduce)").matches?timeToken("--reader-fade-duration"):0;
     if(body.contains(document.activeElement))categories.querySelector(".step-tile.current")?.focus({preventScroll:true});
     const changed=next.id!==shownCategory;
     if(changed){
       if(duration){
         body.inert=true;
         animations=targets.map((el,i)=>el.animate([{opacity:opacity[i]},{opacity:0}],{duration,easing:"ease-in",fill:"forwards"}));
         await Promise.all(animations.map(a=>a.finished.catch(()=>{})));
       }
       if(ticket!==revision||!view.isConnected)return;
       replaceGroup(next);
     }
     if(ticket!==revision||!view.isConnected)return;
     cancelAnimations();body.inert=false;
     if(duration)animations=targets.map((el,i)=>el.animate([{opacity:changed?0:opacity[i]},{opacity:1}],{duration,easing:"ease-out"}));
   }
   galleryNavigation={view,teacherMode,returnId:returnId||"",navigate,dispose:()=>{revision++;cancelAnimations();disposePreviews();body.inert=false}};
   mountPreviews();
   return view;
 }
 let previousRoute=null,unmountSequences=()=>{},galleryNavigation=null;
 let pageExitTimer=null,pageEntryTimer=null,entryRoute=null,entryStarted=0;
 function cancelPageExit(){
   if(pageExitTimer!==null){clearTimeout(pageExitTimer);pageExitTimer=null}
   const leaving=root.querySelector(':scope > main[data-page-leaving]');
   if(leaving){leaving.inert=false;delete leaving.dataset.pageLeaving;clearPageTransition(leaving)}
 }
 function navigatePage(target){
   const oldMain=root.querySelector(':scope > main');
   const galleryPrefix=galleryNavigation?.teacherMode?'teacher-studio-gallery/':'studio-gallery/';
   const special=galleryNavigation?.view.isConnected&&target.startsWith(galleryPrefix)||
     [previousRoute,target].some(r=>/^(?:live|present|classroom|print-lesson)(?:\/|$)/.test(r||''));
   if(!oldMain||!previousRoute||target===previousRoute||special||state.motion===true||matchMedia('(prefers-reduced-motion: reduce)').matches||document.hidden){render(true);return}
   clearTimeout(pageEntryTimer);
   if(!markPageTransition(oldMain,'exit')){render(true);return}
   oldMain.dataset.pageLeaving='true';oldMain.inert=true;
   // Background refreshes must not interrupt an accepted navigation.
   void oldMain.offsetWidth;
   pageExitTimer=setTimeout(()=>{pageExitTimer=null;render(true)},PAGE_EXIT_MS+24);
 }
 function enterPage(main,route,changed){
   clearTimeout(pageEntryTimer);
   const enabled=state.motion!==true&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.hidden;
   if(!enabled){entryRoute=null;return false}
   if(changed){entryRoute=route;entryStarted=performance.now()}
   const elapsed=performance.now()-entryStarted;
   if(entryRoute!==route||elapsed>=PAGE_ENTER_MS){entryRoute=null;return false}
   if(!markPageTransition(main,'enter',elapsed))return false;
   pageEntryTimer=setTimeout(()=>{clearPageTransition(main);if(entryRoute===route)entryRoute=null},PAGE_ENTER_MS-elapsed+50);
   return true;
 }
 const assessment=createAssessment({h,btn,panel,stack,actions,heading,goto,icon,ring,readerHeader,readerNavButton,questionChoice,questionPresentation,feedbackPresentation,sourceDisclosure,course:()=>demo,language:()=>courseLang(),refresh:()=>render(false),storage:courseStorage,scopeKey:()=>cloudActive?assessmentScope(cloudActive):'local'});
 const wiki=createWikiUI({h,icon,t,loc,heading,readerHeader,readerDocument,readerStage,searchBox,course:()=>demo,language:()=>state.language,readPrefs:()=>state.wiki,
   catalogueAction:cloudAccountEnabled?()=>h('a',{class:'btn atelier-icon-button wiki-action',href:'#wiki-cloud','aria-label':state.language==='en'?'Shared encyclopedia':'Enciclopedia condivisa',title:state.language==='en'?'Shared encyclopedia':'Enciclopedia condivisa'},icon('cloud')):null,
   writePrefs:next=>{const before=state.wiki;state.wiki=next;if(save())return true;state.wiki=before;return false},
   activeBlock,richSegment,source,createIcons,practice:id=>assessment.reviewTopic(id),
   exportPackage:(id,title,text,wikiMeta,sourceId)=>{
     if(cloudActive)throw Error(tr('Il corso cloud è in sola lettura.','Cloud course is read-only.'));
    const pkg=copy(demo),fallback={id:"demo-module",title:{it:"Modulo dimostrativo",en:"Demo module"}};
    pkg.modules=pkg.modules||[fallback];pkg.title=pkg.title||{it:"Protezione civile — Demo",en:"Civil protection — Demo"};pkg.description=pkg.description||copy(pkg.title);
    pkg.sources=Object.fromEntries(Object.entries(pkg.sources).map(([k,s])=>[k,{title:s.title,file:s.file||s.url||s.title.it,pages:s.pages||"N/A"}]));
    pkg.lessons=pkg.lessons.map(l=>({...l,moduleId:l.moduleId||pkg.modules[0].id}));
    pkg.questions=pkg.questions.map(q=>({...q,moduleId:q.moduleId||pkg.modules[0].id}));
    if(pkg.concepts.some(c=>c.id===id))pkg.concepts=pkg.concepts.map(c=>c.id===id?{...c,title,text,source:sourceId||c.source,wiki:wikiMeta}:c);else pkg.concepts.push({id,title,text,source:sourceId,wiki:wikiMeta});
    pkg.version++;const validated=parseCoursePackage(JSON.stringify(pkg)),json=JSON.stringify(validated);
    const blob=new Blob([json],{type:"application/json"});if(blob.size>2000000)throw Error("Package exceeds the local import size limit");
    const url=URL.createObjectURL(blob),a=h("a",{href:url,download:pkg.id+"-v"+pkg.version+"-wiki.json"});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   }});
 const wikiCloud=createWikiCloudUI({enabled:cloudAccountEnabled,teacherMode:()=>teacherAllowed&&teacherTrail==='wiki',h,icon,t,loc,heading,readerHeader,readerDocument,readerStage,searchBox,language:()=>state.language,activeBlock,richSegment,source,sourceDisclosure,createIcons,localCourse:()=>demo,practice:id=>assessment.reviewTopic(id),refresh:()=>render(false),goto});
 // Dedicated projection adapter: split long visual blocks, preserve the authored Reader.
   const local=(it,en)=>state.language==="en"?en:it;
   const presentationPreferences=createPresentationPreferences((()=>{try{return localStorage}catch{return null}})());
   function projectionFrame(frames,index,revealed,lessonTitle,theme=DEFAULT_PRESENTATION_THEME){
     const projectionSource=id=>{const s=demo.sources?.[id];if(!s)return '';return [loc(s.title),s.file&&!loc(s.title).includes(s.file)?s.file:null,s.pages&&!loc(s.title).includes(s.pages)?s.pages:null].filter(Boolean).join(' · ')};
     return renderPresentationSlide(frames,index,revealed,lessonTitle,{h,loc,t,language:courseLang(),richSegment,sourceLabel:projectionSource,concept:cBy,engine:PRESENTATION_ENGINE,icon,theme});
   }

 const classroomPlans=new WeakMap();
 function classroomPlan(l){
   const id=l.id,cached=classroomPlans.get(l);const lang=courseLang();
   const frames=cached?.course===demo&&cached.language===lang?cached.frames:planLiveFrames(l,pilotFor(demo,id),qBy,{language:lang,cover:true,fits:f=>presentationFrameFits(f,(frame,revealed)=>projectionFrame([frame],0,revealed,l.title),createIcons)});
   classroomPlans.set(l,{course:demo,language:lang,frames});return frames;
 }
 function cloudLesson(id){
   const l=lBy(id);if(!l||studioSandbox||cloudActive&&!cloudActive.staff)return null;
   const frames=classroomPlan(l);
   if(!frames.length||frames.length>1000)return null;
   const frame=(index,revealed,theme)=>projectionFrame(frames,index,revealed,l.title,theme);
   const version=cloudActive?.version,displayed=frames.filter(f=>f.q).map(f=>f.sourceId||f.q.id);
   const verifyQuestions=version?client=>verifyClassroomQuestions(client,version,id,displayed):null;
   return {id,verifyQuestions,title:loc(l.title),count:frames.length,frame,engine:PRESENTATION_ENGINE,composed:frames.filter(f=>f.blocks?.length>1).length,diagnostics:frames.diagnostics||[],...(cloudActive?{organization:cloudActive.organization,user:cloudActive.user,version:cloudActive.version}: {})};
 }
 const live=createLiveCloud({h,btn,stack,actions,heading,goto,language:()=>state.language,lesson:cloudLesson,themePreferences:presentationPreferences,mountContent:mountSequences,refreshIcons:target=>createIcons(target)});
 const classroom=createClassroom({h,btn,panel,stack,actions,heading,goto,course:()=>demo,language:()=>courseLang(),refresh:()=>render(false)});
 const homework=createHomework({h,btn,stack,panel,actions,heading,goto,icon,readerHeader,readerDocument,readerStage,readerNavButton,course:()=>demo,language:()=>courseLang(),refresh:()=>render(false),loc,createIcons,storage:cloudAccountEnabled?{getItem:()=>null,setItem:()=>{throw Error('cloud-only')}}:localStorage});
 const homeworkCloud=createHomeworkCloudUI({h,btn,stack,panel,actions,heading,goto,icon,readerHeader,readerDocument,readerStage,readerNavButton,course:()=>cloudActive?{...demo,cloudOrganization:cloudActive.organization,cloudEdition:cloudActive.edition}:{id:null,version:null},language:()=>state.language,refresh:()=>render(false),api:createHomeworkCloud(),controls:homework,enabled:()=>homeworkCloudEnabled,confirm:s=>window.confirm(s)});
 const teacherCalendarService=cloudAccountEnabled?createCalendarCloud():null;
 const calendar=createCalendar({h,btn,icon,heading,goto,readerHeader,readerDocument,teacherMode:()=>teacherAllowed&&(location.hash==='#teacher/calendar'||teacherTrail==='calendar'||teacherTrail==='courses'&&!!cloudActive?.staff),course:()=>({...demo,cloudOrganization:cloudActive?.organization||null,cloudEdition:cloudActive?.edition||null,cloudAll:!!courseCloud&&!cloudActive&&!isLocal(),cloudStaffOnly:location.hash==='#teacher/calendar'}),language:()=>state.language,completed:completedCount,refresh:(focusKey=null)=>{const p=(location.hash.slice(1)||'home').split('/')[0];if(p==='calendar'||location.hash==='#teacher/calendar'){const active=document.activeElement,wasCalendar=!!active?.closest('.calendar-page'),key=focusKey||active?.dataset?.calendarFocus,id=wasCalendar?active.id:null,range=wasCalendar&&typeof active.selectionStart==='number'?[active.selectionStart,active.selectionEnd]:null;render(false);const target=key?[...root.querySelectorAll('[data-calendar-focus]')].find(el=>el.dataset.calendarFocus===key):id?document.getElementById(id):null;if(target){target.focus({preventScroll:true});if(range&&typeof target.setSelectionRange==='function')try{target.setSelectionRange(...range)}catch{}}else if(wasCalendar){const next=root.querySelector('.calendar-editor input:not([type=checkbox]):not(:disabled),.calendar-detail button:not(:disabled),.calendar-day[tabindex="0"]');next?.focus({preventScroll:true})}}else if(p==='home'){const old=root.querySelector('.calendar-home');if(old){const next=calendar.home();old.replaceWith(next);createIcons(next)}}},cloud:cloudAccountEnabled?createCalendarCloud({homeworkEnabled:homeworkCloudEnabled}):null,launchClassroom:cloudAccountEnabled?id=>{if(cloudLesson(id))live.launch(id)}:null,canLaunchClassroom:id=>!!cloudLesson(id),openEdition:openCalendarEdition,manageEdition:id=>openCalendarEdition(id,null,'calendar'),storage:courseStorage,refreshIcons:createIcons});
 function openTeacherCourse(c,user){
   if(!canCloseCloud()||!c?.staff||c.archived)return;
   restoreCloud();teacherTrail='courses';teacherSelected={id:c.id,tab:'program',title:loc(c.draft?.title||c.versions[0]?.title)||c.course_id,editProgramme:true};goto(teacherCourseRoute());
 }
 function mountProgrammeEditor(c,user,callbacks){
   if(!c.staff||c.archived||location.hash!=='#teacher/course/'+encodeURIComponent(c.id))throw Error('forbidden');
   const node=teacherWorkspace.render({mode:'programme',courseScope:{user,org:c.organization_id,courseId:c.course_id,draftId:c.draft?.id,versionId:c.versions[0]?.id,openModules:callbacks.openModules},programmeCallbacks:callbacks});
   return {node,finish:teacherWorkspace.finishProgramme,canLeave:teacherWorkspace.canLeave,openModules:teacherWorkspace.openProgrammeModules,dispose:teacherWorkspace.leave};
 }
 const teacherClient=async()=>createPortalClient(await loadLiveSdk());
 const sharedRoute=(route=location.hash.slice(1))=>!!cloudActive?.edition&&(route==='shared-practice'||/^shared-practice\/(training|exam|topic|recovery)$/.test(route)||/^practice-level\/(training|exam)$/.test(route));
 const sharedPractice=createSharedPracticeView({h,btn,stack,actions,heading,icon,language:()=>state.language,scope:()=>cloudActive,routeActive:()=>sharedRoute(),service:cloudAccountEnabled?createSharedPracticeService({clientFactory:teacherClient}):null,questionChoice,questionPresentation,feedbackPresentation,refreshIcons:createIcons});




 const teacherNavService=cloudAccountEnabled?createTeacherWorkspace({clientFactory:teacherClient}):null;
 let teacherStudioReceipt='',teacherPreview=null,teacherEditing=null,teacherOpening=0,teacherResume=null,teacherReviewScope=null,teacherTrail=null,teacherAccessSnapshot=null,teacherReviewReturn='teacher/reviews',teacherAccessKnown=false,teacherSelected=null,teacherCatalogueRoute='teacher/courses';
  let studioLeaveDialog=null,studioLeavePermit=null;
  function requestStudioLeave(a,target,origin){
    if(studioLeaveDialog?.open)return;
    const source=()=>teacherEditing===a&&a.session.status().live&&previousRoute===origin&&location.hash==='#'+origin;
    const depart=()=>{if(!source())return;studioLeavePermit={a,target};goto(target)};
    const dialog=h('dialog',{class:'studio-step-type-dialog studio-leave-dialog','aria-labelledby':'studio-leave-title'});
    studioLeaveDialog=dialog;const modal=bindModalDialog(dialog);
    const message=h('p',{role:'status',class:'small muted'});
    const cancel=btn(tr('Annulla','Cancel'),()=>dialog.close(),false,'x');
    const discard=btn(tr('Non salvare','Don’t save'),()=>{dialog.close();depart()},false,'arrow-left');
    const saveAndLeave=btn(tr('Salva','Save'),async()=>{
      if(!source()||a.session.status().busy)return;
      cancel.disabled=discard.disabled=saveAndLeave.disabled=true;
      message.textContent=tr('Salvataggio…','Saving…');
      const ok=await a.commit(a.state.studioDrafts[a.id],true);
      if(!dialog.isConnected)return;
      if(ok&&source()){dialog.close();depart()}
      else{message.textContent=source()?studioSaveStatus(a).message:tr('Sessione non più disponibile.','Session no longer available.');cancel.disabled=discard.disabled=saveAndLeave.disabled=false}
    },true,'save');
    dialog.append(stack(h('h2',{id:'studio-leave-title'},tr('Salvare le modifiche?','Save changes?')),h('p',{},tr('Le modifiche non salvate andranno perse se esci senza salvare.','Unsaved changes will be lost if you leave without saving.')),message,actions(cancel,discard,saveAndLeave)));
    dialog.addEventListener('cancel',e=>{if(a.session.status().busy)e.preventDefault()});
    dialog.addEventListener('close',()=>{if(studioLeaveDialog===dialog)studioLeaveDialog=null;dialog.remove()},{once:true});
    document.body.append(dialog);createIcons(dialog);modal.open();cancel.focus();
  }
  const teacherStudioRoute=route=>['teacher-studio','teacher-studio-preview','teacher-studio-gallery'].includes(String(route||'').split(/[/?]/)[0]);
 function openTeacherPreview(payload,id){
   if(!cloudAccountEnabled||!teacherAllowed||cloudActive||!inTeacher())return;
   try{
     const course=parseCoursePackage(JSON.stringify(payload));
     if(!course.readerLessons?.[id]||!course.lessons.some(l=>l.id===id))throw Error('preview-unavailable');
     teacherPreview={course,id,scope:teacherScopeKey};teacherReviewReturn=location.hash.slice(1);
     goto('teacher-preview/'+id);
   }catch{status(tr('Anteprima non disponibile.','Preview unavailable.'))}
 }
 function clearTeacherEditing(){
    teacherOpening++;
    if(studioLeaveDialog?.open)studioLeaveDialog.close();
    studioLeavePermit=null;
    if(teacherEditing){teacherEditing.session.invalidate();teacherEditing=null;}
  }
  function studioSaveStatus(a){
    const s=a.session.status();
    const reason=s.error==='save-unconfirmed'?tr('Salvataggio non confermato. Riprova: le modifiche sono ancora in memoria.','Save not confirmed. Retry: your changes are still in memory.'):s.error==='revision-conflict'?tr('La bozza è stata modificata altrove. Le tue modifiche restano in memoria.','The draft changed elsewhere. Your edits remain in memory.'):tr('Salvataggio non riuscito. Le modifiche restano in memoria.','Save failed. Changes remain in memory.');
    const message=s.busy?tr('Salvataggio cloud…','Saving to cloud…'):s.error?reason:a.session.dirty()?tr('Modifiche da salvare','Unsaved changes'):tr('Salvato su cloud','Saved to cloud');
    return {error:!!s.error,reason:s.error,message};
  }
  function refreshStudioStatus(a){
    if(teacherEditing!==a)return;
    const s=studioSaveStatus(a),el=document.getElementById('studio-save-state');
    if(el){el.textContent=s.message;el.dataset.error=String(s.error)}
  }
  async function openTeacherLesson(org,row,lessonId,moduleId,expectedUser){
    const returnRoute=teacherCourseRoute(),sourceRoute='#'+returnRoute;
    if(!cloudAccountEnabled||cloudActive||!teacherAllowed||!teacherSelected?.editProgramme||!returnRoute.startsWith('teacher/course/')||location.hash!==sourceRoute)throw Object.assign(Error('forbidden'),{code:'forbidden'});
    clearTeacherEditing();const ticket=teacherOpening,scope=teacherScopeKey;
    const service=createTeacherWorkspace({clientFactory:teacherClient});
    try{
      const access=await service.access();
      if(access.user!==expectedUser||!access.organizations.some(o=>o.id===org&&['teacher','admin'].includes(o.role)))throw Object.assign(Error('forbidden'),{code:'forbidden'});
      const latest=await service.loadDraft(org,row.id);
      if(latest.revision!==row.revision)throw Object.assign(Error('revision-conflict'),{code:'revision-conflict'});
      if(ticket!==teacherOpening||scope!==teacherScopeKey||location.hash!==sourceRoute)throw Object.assign(Error('stale-request'),{code:'stale-request'});
      const {course:workingCourse,document,documents}=beginStudioDocument(latest.payload,{lessonId,moduleId});
      const session=createStudioDraftSession({service,organization:org,row:latest,course:workingCourse,document});
      const editorState={...initialState(),...prefs(),studioDrafts:{[document.id]:session.read()}};
      const a={session,course:workingCourse,pendingDocuments:documents,state:editorState,id:document.id,user:expectedUser,org,draftId:row.id,scope,returnRoute,studio:null,preview:null};
      teacherEditing=a;
      const active=()=>teacherEditing===a&&a.session.status().live;
      const editorGoto=route=>{
        if(!active())return;
        if(route==='studio')goto(a.returnRoute);
        else if(route==='editor/'+a.id)goto('teacher-studio/'+a.id);
        else if(route.startsWith('studio-gallery/'))goto('teacher-studio-gallery/'+route.slice('studio-gallery/'.length));
      };
      a.integrable=()=>{try{applyStudioDocument(a.course,a.state.studioDrafts[a.id],a.pendingDocuments);return true}catch{return false}};
      const commit=async(d,leave=false)=>{
        if(!active()||a.session.status().busy)return false;
        const integrate=leave&&a.integrable();
        if(!a.session.change(d))return false;
        const editor=root.querySelector('.editor-view');if(editor)editor.inert=true;
        try{
          const pending=a.session.commit({apply:integrate});refreshStudioStatus(a);await pending;
          if(!active())return false;
          a.savedInEditor=!leave;
          if(leave)teacherStudioReceipt=integrate?tr('Lezione salvata nel programma.','Lesson saved to programme.'):tr('Lezione incompleta salvata. Puoi riprenderla dal programma.','Incomplete lesson saved. Resume it from the programme.');
          refreshStudioStatus(a);return true;
        }catch(e){if(active()){refreshStudioStatus(a);status(tr('Operazione non riuscita: ','Operation failed: ')+(e.code||tr('correggi gli errori strutturali','resolve structural errors')))}return false}
        finally{if(editor?.isConnected)editor.inert=false;if(active()){const current=root.querySelector('.editor-view');if(current)current.inert=false}}
      };
      a.commit=commit;
      const bankCourse=async()=>{
        if(!active()||location.hash!=='#teacher-studio/'+a.id)throw Error('stale-request');
        const rows=await service.listBankCourses(org);
        const found=rows.find(c=>c.courseId===a.course.id);
        if(!active()||location.hash!=='#teacher-studio/'+a.id||!found)throw Error('course-unavailable');
        return found.id;
      };
      a.studio=createStudio({h,icon,btn,heading,stack,actions,loc,t,goto:editorGoto,sourceDisclosure,questionPreview,
        save:()=>active()&&a.session.change(a.state.studioDrafts[a.id]),render:()=>{if(active()&&location.hash==='#teacher-studio/'+a.id)render(false)},
        getState:()=>a.state,getCourse:()=>active()?a.course:null,saveStatus:()=>studioSaveStatus(a),notify:status,cloudMode:true,cloudWikiEnabled:false,canEdit:()=>active()&&!a.session.status().busy&&!a.session.status().applied,commit,
        bankCatalog:async(query,after)=>{const uid=await bankCourse();const rows=await service.courseQuestionImportCatalog(org,uid,query,after,false);if(!active()||location.hash!=='#teacher-studio/'+a.id)throw Error('stale-request');return rows},
        adoptBankQuestion:async(question,revision,concept,module)=>{const uid=await bankCourse();const payload=await service.copyCourseQuestion(org,uid,question,revision);const receipt={payload:{...payload,concept,moduleId:module}};if(!active()||location.hash!=='#teacher-studio/'+a.id)throw Error('stale-request');return receipt},
        preview:d=>{if(!active()||a.session.status().busy)return;const projection=previewStudioDocument(a.course,d);a.preview=projection;goto('teacher-studio-preview/'+a.id)}
      });
      goto('teacher-studio/'+a.id);
    }catch(e){service.invalidate();throw e}
  }
  function renderTeacherStudio(id){
    const a=teacherEditing;
    if(!a||a.id!==id||!teacherAllowed||a.scope!==teacherScopeKey||!a.session.status().live)return stack(heading(tr('Studio non disponibile','Studio unavailable'),'teacher'));
    const editor=a.studio.editor(id);editor.inert=a.session.status().busy;
    return stack(editor);
  }
  function renderTeacherStudioPreview(id){
    const a=teacherEditing;
    if(!a||a.id!==id||!studioSandbox?.teacherStudio)return stack(heading(tr('Anteprima non disponibile','Preview unavailable'),'teacher'));
    return previewPage(h('div',{class:'studio-preview-banner screen-only'},h('div',{},h('strong',{},tr('Anteprima lezione','Lesson preview')),h('p',{class:'small'},tr('Le risposte non vengono registrate.','Answers are not recorded.'))),btn(tr('Torna allo Studio','Return to Studio'),()=>goto('teacher-studio/'+id),false,'arrow-left')),studioPreviewContent(id));
  }
  function renderTeacherStudioGallery(routeId){
    const a=teacherEditing;if(!a||String(routeId||'').split('~')[1]!==a.id||a.scope!==teacherScopeKey)return stack(heading(tr('Galleria non disponibile','Gallery unavailable'),'teacher'));
    return readerGallery(routeId,true);
  }
  const teacherWorkspace=createTeacherWorkspaceView({h,btn,heading,stack,actions,icon,readerHeader,readerDocument,accordion,service:cloudAccountEnabled?createTeacherWorkspace({clientFactory:teacherClient}):null,language:()=>state.language,refreshIcons:createIcons,enabled:cloudAccountEnabled,onPreview:openTeacherPreview,onEditLesson:openTeacherLesson,takeResume:user=>{const r=teacherResume;return r?.user===user?r:null},courseBackRoute:()=>teacherCourseRoute(),onBack:()=>goto(teacherCourseRoute()),onPublished:()=>{if(teacherSelected)teacherSelected={...teacherSelected,tab:'editions',edition:null};goto(teacherCourseRoute())},takeStudioReceipt:()=>{const message=teacherStudioReceipt;teacherStudioReceipt='';return message},loadCourseClassification:async(org,courseId,user)=>{const snapshot=await courseCloud.list();if(snapshot.user!==user)throw Error('account-changed');const course=snapshot.courses.find(c=>c.organization_id===org&&c.course_id===courseId&&c.staff);if(!course)throw Error('course-unavailable');return {course,types:snapshot.types}},saveCourseClassification:(user,id,code)=>courseCloud.setType(user,id,code)});
 function clearTeacherPreview(){
   teacherPreview=null;
   if(studioSandbox?.teacher||studioSandbox?.teacherStudio){demo=studioSandbox.demo;state=studioSandbox.state;studioSandbox=null;}
 }
 function renderTeacherPreview(id){
   if(!studioSandbox?.teacher||!teacherPreview||teacherPreview.id!==id)return stack(heading(tr('Anteprima non disponibile','Preview unavailable'),'teacher'));
   return previewPage(h('div',{class:'studio-preview-banner screen-only'},h('div',{},h('strong',{},tr('Anteprima revisione','Review preview')),h('p',{class:'small'},tr('Le risposte non vengono registrate.','Answers are not recorded.'))),btn(tr('Torna alle revisioni','Return to reviews'),()=>goto(teacherReviewReturn),false,'arrow-left')),pilotLesson(id));
 }
 let teacherAllowed=false,teacherScopeKey=null,teacherTicket=0;
 const inTeacher=()=>['teacher','teacher-preview'].includes((location.hash.slice(1)||'home').split(/[/?]/)[0])||teacherStudioRoute(location.hash.slice(1));
 async function teacherProgramme(c,user){
   if(!c.staff)throw Error('course-forbidden');
   if(c.draft){const service=createTeacherWorkspace({clientFactory:teacherClient});try{const access=await service.access();if(access.user!==user)throw Error('account-changed');const row=await service.loadDraft(c.organization_id,c.draft.id);return row.payload}finally{service.invalidate()}}
   const latest=c.versions[0];if(!latest)return null;const loaded=await courseCloud.load(latest.id,null);if(loaded.user!==user||!loaded.staff)throw Error('course-forbidden');return loaded.course;
 }
 async function questionService(c,user,fn){
   if(!c.staff||c.archived)throw Error('course-forbidden');
   const service=createTeacherWorkspace({clientFactory:teacherClient});
   try{const access=await service.access();if(access.user!==user)throw Error('account-changed');return await fn(service)}finally{service.invalidate()}
 }
 async function teacherQuestions(c,user){
   if(!c.staff)throw Error('course-forbidden');
   if(c.draft){const service=createTeacherWorkspace({clientFactory:teacherClient});try{const access=await service.access();if(access.user!==user)throw Error('account-changed');const row=await service.loadDraft(c.organization_id,c.draft.id);return {course:row.payload,draftId:row.id,revision:row.revision,versionId:null}}finally{service.invalidate()}}
   const latest=c.versions[0];if(!latest)throw Error('course-unavailable');
   const loaded=await courseCloud.load(latest.id,null);if(loaded.user!==user||!loaded.staff)throw Error('course-forbidden');
   return {course:loaded.course,draftId:null,revision:null,versionId:latest.id};
 }
 async function saveTeacherQuestions(c,user,model,payload){
   return questionService(c,user,async service=>{
    if(payload.id!==c.course_id||model.course.id!==c.course_id)throw Error('course-forbidden');
    const row=model.draftId?{id:model.draftId,revision:model.revision}:await service.adoptVersion(c.organization_id,model.versionId);
    return service.saveDraft(c.organization_id,row.id,c.course_id,row.revision,payload);
   });
 }
 function teacherQuestionImportCatalog(c,user,query,after,similar){return questionService(c,user,service=>service.courseQuestionImportCatalog(c.organization_id,c.id,query,after,similar))}
 function teacherQuestionTags(c,user,query){return questionService(c,user,service=>service.courseQuestionTags(c.organization_id,c.id,query))}
 function copyTeacherQuestion(c,user,question,revision){return questionService(c,user,service=>service.copyCourseQuestion(c.organization_id,c.id,question,revision))}
 function teacherCourseRoute(){return teacherSelected?.id?'teacher/course/'+encodeURIComponent(teacherSelected.id):teacherCatalogueRoute}
 function teacherNavigate(key){
   if(!canCloseCloud())return;
   if(key==='courses')teacherSelected=null;
   const targets={courses:'teacher/courses',homework:'homework-cloud-studio',calendar:'teacher/calendar'};
   if(key==='wiki'){
     const orgs=teacherAccessSnapshot?.organizations||[];if(!orgs.length)return;restoreCloud();teacherTrail='wiki';goto(orgs.length===1?'wiki-cloud/'+orgs[0].id+'/manage':'wiki-cloud?manage=1');return
   }
   if(!Object.hasOwn(targets,key))return;
   restoreCloud();teacherTrail=key;goto(targets[key]);
 }
 function teacherRoute(section){
   if(!cloudAccountEnabled)return stack(heading(tr('Area docente','Teacher workspace'),'home'),h('p',{class:'muted'},tr('L’Area docente richiede un account cloud.','The teacher workspace requires a cloud account.')));
   teacherTrail=section==='calendar'?'calendar':section==='reviews'?'overview':'courses';
   if(!teacherAllowed)return stack(heading(tr('Area docente','Teacher workspace'),'home'),h('p',{role:'status',class:'muted','data-load-scope':teacherAccessKnown?null:'page'},teacherAccessKnown?tr('Accedi con un account docente autorizzato.','Sign in with an authorized teacher account.'):tr('Verifica accesso…','Checking access…')),teacherAccessKnown?h('a',{href:'./account.html',class:'btn primary','data-portal-login':'true'},icon('user-round'),tr('Accedi','Sign in')):null);
   if(!section||section==='overview'||section==='courses'){teacherSelected=null;teacherCatalogueRoute='teacher/courses';return cloudCourses()}
   if(section==='course'){
     const courseId=location.hash.slice(1).split('/')[2];
     if(!courseId||! /^[a-zA-Z0-9_-]+$/.test(courseId))return stack(heading(tr('Corso non disponibile','Course unavailable'),'courses'));
     if(teacherSelected?.id!==courseId)teacherSelected={id:courseId,tab:'program'};
     return cloudCourses(true);
   }
   if(section==='calendar')return calendar.render();
   if(section==='editor'){const target=teacherCourseRoute();queueMicrotask(()=>{if(location.hash==='#teacher/editor')location.replace('#'+target)});return stack(heading(tr('Programma','Programme'),'courses'))}
   if(section==='versions')return teacherWorkspace.render({mode:'versions',courseScope:teacherReviewScope});
   if(section==='bank'){if(teacherSelected?.id){teacherSelected={...teacherSelected,tab:'questions'};return cloudCourses(true)}return cloudCourses()}
   if(section==='reviews'||section==='bank-reviews')return stack(heading(tr('Versioni','Versions'),'teacher'),btn(tr('I miei corsi','My courses'),()=>goto('courses'),true,'arrow-right'));
   return stack(heading(tr('Sezione non disponibile','Section unavailable'),'teacher'));
 }
 function updateTeacherButton(nav=root.querySelector('.header-actions')){
   if(!nav)return;const existing=nav.querySelector('#teacher-workspace-link');
   if(!teacherAllowed){existing?.remove();return}
   const label=tr('Area docente','Teacher workspace');
   if(existing){updateCommandLabel(existing,label);return}
   const teacherControl=iconButton(label,'graduation-cap',()=>{if(canCloseCloud()){restoreCloud();teacherTrail='courses';teacherCatalogueRoute='teacher/courses';goto('teacher/courses')}},{id:'teacher-workspace-link',class:'header-button header-button-icon'});
   nav.insertBefore(teacherControl,nav.querySelector('#header-settings'));createIcons(nav);
 }
 function updateInvitationBadge(nav=root.querySelector('.header-actions')){
   const badge=nav?.querySelector('#account-invitation-count');if(!badge)return;
   badge.hidden=invitationCount===0;badge.textContent=String(invitationCount);
   badge.parentElement.setAttribute('aria-label',profileTitle()+(invitationCount?' · '+invitationCount+' '+tr('inviti ricevuti','received invitations'):''));
 }
 async function refreshInvitationCount(){
   if(!courseCloud)return;const ticket=++invitationTicket;
   try{const receipt=await courseCloud.receivedInvitations();if(ticket!==invitationTicket)return;invitationCount=receipt.invitations.length}catch{if(ticket!==invitationTicket)return;invitationCount=0}
   updateInvitationBadge();
 }
 function resetTeacherAccess(){
   teacherTicket++;teacherNavService?.invalidate();teacherAllowed=false;teacherScopeKey=null;teacherAccessSnapshot=null;teacherReviewScope=null;teacherTrail=null;teacherSelected=null;teacherAccessKnown=false;updateTeacherButton();teacherWorkspace.leave();clearTeacherPreview();clearTeacherEditing();teacherResume=null;
   if(inTeacher())setTimeout(()=>{if(inTeacher()){if((location.hash.startsWith('#teacher-preview/')||teacherStudioRoute(location.hash.slice(1))))goto('teacher');else render(false)}},0);
 }
 async function refreshTeacherAccess(){
   if(!teacherNavService)return;
   const ticket=++teacherTicket;
   try{
     const access=await teacherNavService.access();
     if(ticket!==teacherTicket)return;
     access.organizations=access.organizations.filter(o=>['teacher','admin'].includes(o.role));
     if(!access.organizations.length)throw Error('forbidden');
     const key=JSON.stringify([access.user,access.organizations.map(o=>[o.id,o.role])]);
     const first=!teacherAllowed,changed=teacherScopeKey!==null&&key!==teacherScopeKey;
     teacherScopeKey=key;teacherAccessSnapshot=access;teacherAllowed=true;teacherAccessKnown=true;updateTeacherButton();
     if(first&&(location.hash==='#teacher'||location.hash.startsWith('#teacher/')))render(false);
     if(changed&&inTeacher()){teacherSelected=null;teacherReviewScope=null;teacherWorkspace.leave();clearTeacherPreview();clearTeacherEditing();teacherResume=null;if((location.hash.startsWith('#teacher-preview/')||teacherStudioRoute(location.hash.slice(1))))goto('teacher');else render(false)}
   }catch{
     if(ticket!==teacherTicket)return;
     const hadAccess=teacherAllowed;
     teacherAllowed=false;teacherScopeKey=null;teacherAccessSnapshot=null;teacherReviewScope=null;teacherSelected=null;teacherAccessKnown=true;updateTeacherButton();
     if(!hadAccess&&(location.hash==='#teacher'||location.hash.startsWith('#teacher/')))render(false);
     if(hadAccess&&inTeacher()){teacherWorkspace.leave();clearTeacherPreview();clearTeacherEditing();teacherResume=null;if((location.hash.startsWith('#teacher-preview/')||teacherStudioRoute(location.hash.slice(1))))goto('teacher');else render(false)}
   }
 }
 function render(focus=false,fadeReader=false){
   if(pageExitTimer!==null&&!focus)return;
   cancelPageExit();
   // Same catalogue component, distinct navigation contexts (including reload/back).
   if(location.hash==='#cloud-courses')history.replaceState(history.state,'','#courses');
   if(['#teacher','#teacher/overview'].includes(location.hash))history.replaceState(history.state,'','#teacher/courses');
   homeCarouselDispose();homeCarouselDispose=()=>{};
   studioSlidePreviewCleanup();studioSlidePreviewCleanup=()=>{};
   const galleryRoute=location.hash.slice(1)||"home";
   const galleryPrefix=galleryNavigation?.teacherMode?"teacher-studio-gallery/":"studio-gallery/";
   if(galleryNavigation?.view.isConnected&&previousRoute!==galleryRoute&&galleryRoute.startsWith(galleryPrefix)){
     const [category,returnId=""]=galleryRoute.slice(galleryPrefix.length).split("~");
     if(returnId===galleryNavigation.returnId){
       for(const entry of [...conceptCards.values()])entry.close(false);
       previousRoute=galleryRoute;galleryNavigation.navigate(category);root.dataset.renderedRoute=galleryRoute;return;
     }
   }
   if(galleryNavigation){galleryNavigation.dispose();galleryNavigation=null}
   const oldStep=root.querySelector(".reader-step")?.dataset.readerStep;
   const oldHeaderText=root.querySelector(".reader-step-header-content")?.textContent;
   const oldTrack=root.querySelector(".step-strip");
   const oldScroll=oldTrack?.scrollLeft||0,oldSelectedStep=oldTrack?.querySelector(".step-tile.current")?.getAttribute("data-studio-step")??oldTrack?.querySelector(".step-tile.current")?.getAttribute("data-step");
   const stepGeometry=el=>{const s=getComputedStyle(el),i=getComputedStyle(el.querySelector(".icon"));return {tile:{backgroundColor:s.backgroundColor,color:s.color,borderColor:s.borderColor,inlineSize:s.inlineSize,minInlineSize:s.minInlineSize,blockSize:s.blockSize},icon:{inlineSize:i.inlineSize,blockSize:i.blockSize}}};
   const oldTiles=[...root.querySelectorAll(".step-tile")].map(e=>({current:e.classList.contains("current"),completed:e.classList.contains("completed"),review:e.classList.contains("review"),geometry:stepGeometry(e)}));
   const oldLinks=[...root.querySelectorAll(".step-link")].map(e=>e.classList.contains("completed"));
   const upcomingRoute=location.hash.slice(1)||'home';
   // In-place quiz updates change document height, not the user's reading position.
   const quizViewport=!focus&&previousRoute===upcomingRoute&&upcomingRoute==='assessment-run'?{left:window.scrollX,top:window.scrollY}:null;
   for(const entry of [...conceptCards.values()])if(!entry.pinned()||previousRoute!==upcomingRoute)entry.close(false);
   if(previousRoute!==upcomingRoute)releaseNav();
   if(studioSandbox&&studioSandbox.route!==upcomingRoute){demo=studioSandbox.demo;state=studioSandbox.state;if(studioSandbox.teacher)teacherPreview=null;studioSandbox=null}
    if(!teacherStudioRoute(upcomingRoute)&&teacherEditing)clearTeacherEditing();
    if(!teacherStudioRoute(upcomingRoute))teacherResume=null;
    if(!cloudActive&&!studioSandbox&&teacherEditing?.preview&&teacherEditing.scope===teacherScopeKey&&teacherAllowed&&upcomingRoute==='teacher-studio-preview/'+teacherEditing.id){const p=teacherEditing.preview;const isolated={...initialState(),...prefs()};studioSandbox={route:upcomingRoute,demo,state,teacherStudio:true,returnRoute:'teacher-studio/'+teacherEditing.id,missingComparisonFields:p.missingComparisonFields};demo=p.package;state=isolated;}
    if(!cloudActive&&!studioSandbox&&upcomingRoute.startsWith('teacher-preview/')&&teacherPreview&&teacherPreview.scope===teacherScopeKey&&teacherAllowed&&upcomingRoute==='teacher-preview/'+teacherPreview.id){
      const isolated={...initialState(),...prefs()};studioSandbox={route:upcomingRoute,demo,state,teacher:true,returnRoute:teacherReviewReturn};demo=teacherPreview.course;state=isolated;
    }
   if(!cloudActive&&!studioSandbox&&upcomingRoute.startsWith("studio-preview/")){
     const id=upcomingRoute.split("/")[1],draft=state.studioDrafts?.[id];
     if(draft)try{const preview=compilePreview(demo,draft);const isolated={...initialState(),...prefs()};studioSandbox={route:upcomingRoute,demo,state,missingComparisonFields:preview.missingComparisonFields};demo=preview.package;state=isolated}catch{}
   }
   preferences();
   const route=location.hash.slice(1)||"home";const [path,id]=route.split("/");const page=path.split("?")[0];const routeChanged=previousRoute!==null&&previousRoute!==route;const sameRoute=previousRoute===route;previousRoute=route;
   const routes={home,courses,course,lesson,teacher:teacherRoute,'homework-cloud':homeworkCloud.learnerList,'homework-cloud-run':homeworkCloud.learnerRun,'homework-cloud-studio':homeworkCloud.studio,'homework-cloud-document':homeworkCloud.documentPage,'homework-cloud-new':homeworkCloud.newDocument,'homework-cloud-edition':homeworkCloud.edition,'homework-cloud-assignment':homeworkCloud.assignment,'homework-cloud-review':homeworkCloud.review,'teacher-preview':renderTeacherPreview,'teacher-studio':renderTeacherStudio,'teacher-studio-preview':renderTeacherStudioPreview,'teacher-studio-gallery':renderTeacherStudioGallery,'cloud-courses':cloudCourses,calendar:calendar.render,"reader-gallery":studio.hub,"studio-gallery":readerGallery,"print-lesson":printLesson,library,'wiki-cloud':cloudLibrary,practice,quiz,result,profile,settings,manual,studio:studio.hub,editor:studio.editor,draft:studio.editor,"studio-preview":previewStudio,present:presentation,import:importCourse};
   const assessmentPage=["practice-level","assessment","assessment-bank","assessment-run","assessment-result","assessment-report","assessment-history","assessment-mastery","assessment-analytics","assessment-class"].includes(page);
   if(page!=='library')wiki.unmount();
    if(routeChanged&&!(page==='teacher'&&['versions','bank'].includes(id)))teacherWorkspace.leave();
   if(!page.startsWith('homework-cloud'))homeworkCloud.unmount();
   if(page!=='wiki-cloud')wikiCloud.leave();
   if(routeChanged&&page!=='calendar'&&!(page==='teacher'&&id==='calendar'))calendar.leave();
   if(!assessmentPage||sharedRoute(route))assessment.unmount();
   if(!sharedRoute(route))sharedPractice.leave();
   if(page!=="classroom")classroom.unmount();
   if(page!=="live"||!cloudAccountEnabled)live.unmount();
   const restricted=cloudActive&&['teacher','teacher-preview','teacher-studio','teacher-studio-preview','teacher-studio-gallery','import','studio','editor','draft','studio-preview','reader-gallery','studio-gallery','classroom','assessment-bank','assessment-class'].includes(page);
    const view=restricted?stack(heading(tr('Corso cloud in sola lettura','Read-only cloud course'),'course'),h('p',{class:'muted'},tr('Questa funzione non è disponibile nell’anteprima cloud.','This feature is unavailable in the cloud preview.'))):page==="live"&&cloudAccountEnabled?live.render(id):page==="classroom"?classroom.render():sharedRoute(route)?sharedPractice.render(id):assessmentPage?assessment.render(page,id):page==='shared-practice'?stack(heading(tr('Esercitazioni condivise','Shared practice'),'courses'),h('p',{class:'small muted'},tr('Apri un corso con iscrizione attiva.','Open a course with an active enrollment.'))):(Object.hasOwn(routes,page)?routes[page]:home)(id);freshOutcome=null;
   if(!cloudActive&&(page==="assessment"||page==="assessment-class")&&privateClassroomEnabled())view.append(actions(btn(state.language==="en"?"Private classroom":"Classe privata",()=>goto("classroom"),true,"users")));
   if(teacherAllowed&&((page==='teacher'&&(!id||['overview','courses','course','calendar'].includes(id)))||teacherTrail&&((page.startsWith('homework-cloud')&&page!=='homework-cloud'&&page!=='homework-cloud-run')||page==='calendar'||page==='wiki-cloud'))){const selected=page.startsWith('homework-cloud')?'homework':page==='wiki-cloud'?'wiki':page==='calendar'||id==='calendar'?'calendar':'courses';const navigation=createTeacherNavigation({h,icon,language:()=>state.language,selected,onNavigate:teacherNavigate,reviewerOnly:!teacherAccessSnapshot?.organizations.some(o=>['teacher','admin'].includes(o.role)),homeworkEnabled:homeworkCloudEnabled});navigation.classList.add('teacher-parent-navigation');const pageHeading=view.querySelector('.page-heading');if(pageHeading)pageHeading.after(navigation);else view.prepend(navigation)}
   if(page==='live'&&homeworkCloudEnabled&&cloudActive?.staff)view.append(actions(btn(tr('Compiti','Homework'),()=>goto('homework-cloud-studio'),false,'clipboard')));
   if(page==="lesson"&&lBy(id)&&!studioSandbox){
     if(cloudAccountEnabled&&cloudLesson(id)){const classroomButton=btn("Classroom",()=>live.launch(id),false,"presentation",{class:"btn teacher-command back-link page-classroom-command","aria-label":"Classroom",title:"Classroom"});view.querySelector(".page-heading-actions")?.append(classroomButton)}
   }
   // Keep the actual navigation nodes mounted between hash routes and data refreshes.
   let head=root.querySelector(':scope > .topbar');
   let nav=head?.querySelector('.header-actions');
   if(!head||!nav){
   nav=h("nav",{class:"header-actions","aria-label":t("home")},h("button",{type:"button",class:"header-button",onClick:()=>{if(invitationCount){if(canCloseCloud())location.href='./account.html#invitations';return}goto("profile");refreshProfileGreeting()}},icon("user-round"),h("span",{id:"header-profile-label"},profileTitle()),h('span',{id:'account-invitation-count',class:'account-invitation-count',hidden:true})),iconButton(t("settings"),"settings",()=>goto("settings"),{id:"header-settings",class:"header-button header-button-icon"}));
    head=portalHeader(t('brand'),nav);
   }
   nav.setAttribute('aria-label',t('home'));
   const brandLabel=head.querySelector('#header-brand-label');if(brandLabel&&brandLabel.textContent!==t('brand'))brandLabel.textContent=t('brand');
   const profileLabel=head.querySelector('#header-profile-label');if(profileLabel&&profileLabel.textContent!==profileTitle())profileLabel.textContent=profileTitle();
   const settingsControl=head.querySelector('#header-settings');if(settingsControl)updateCommandLabel(settingsControl,t('settings'));
   updateTeacherButton(nav);updateInvitationBadge(nav);
   // The connected heading helper selects the visible page title on every portal route.
   const main=h("main",{id:"main",class:"shell",tabindex:"-1"},view,cloudActive&&!cloudActive.previewOnly?h('div',{class:'actions screen-only'},h('p',{id:'cloud-progress-status',class:'small muted',role:'status'}),btn(tr('Riprova salvataggio','Retry save'),()=>void cloudActive?.sync.retry(),false,'refresh-cw',{id:'cloud-progress-retry',hidden:true})):null,h("div",{id:"status",role:"status","aria-live":"polite",class:"small muted"},storageError?t(saveReason==="conflict"?"studioConflict":"localFail"):""));
   root.dataset.page=sharedRoute(route)?'practice':assessmentPage||page==="classroom"||page==="live"&&cloudAccountEnabled?page:Object.hasOwn(routes,page)?page:"home";
   document.body.dataset.managementUi=String(isManagementPage(root.dataset.page));
   unmountSequences();
   const footer=h("footer",{class:"footer screen-only"},h("span",{class:"release-version",id:"release-version","aria-label":t("version")+" "+RELEASE},"v"+RELEASE));
   const previousMain=root.querySelector(':scope > main'),previousFooter=root.querySelector(':scope > .footer');
   if(head.parentElement!==root)root.prepend(head);
   if(previousMain)previousMain.replaceWith(main);else root.append(main);
   root.dataset.renderedRoute=route;
   if(previousFooter)previousFooter.replaceWith(footer);else root.append(footer);
   unmountSequences=mountSequences(root);
   progressNotice();updateIcons();if(navHold)checkNavHold(navHold.x,navHold.y);if(focus){window.scrollTo(0,0);(root.querySelector("h1")||root.querySelector("#studio-lesson-title")||main).focus({preventScroll:true})}
   else if(quizViewport)window.scrollTo({...quizViewport,behavior:"instant"});
   const newStep=root.querySelector(".reader-step"),stepChanged=sameRoute&&oldStep&&newStep&&oldStep!==newStep.dataset.readerStep;
   const motion=!state.motion&&!matchMedia("(prefers-reduced-motion: reduce)").matches;
   const duration=timeToken("--reader-transition");
   const entering=enterPage(main,route,routeChanged||!sameRoute);
   if(!entering&&motion&&newStep&&(stepChanged||fadeReader)){newStep.querySelector(".reader-step-content")?.classList.add("step-enter");const header=newStep.querySelector(".reader-step-header-content");if(header&&oldHeaderText!==header.textContent)header.classList.add("step-enter")}
   if(motion&&duration&&stepChanged){
     const stepDuration=timeToken("--step-selected-duration");
     root.querySelectorAll(".step-tile").forEach((el,i)=>{
       const old=oldTiles[i],current=el.classList.contains("current");
       if(!old||old.current===current&&old.completed===el.classList.contains("completed")&&old.review===el.classList.contains("review"))return;
       const now=stepGeometry(el);
       el.animate([old.geometry.tile,now.tile],{duration:stepDuration,easing:"ease-out"});
       if(old.current!==current){
         el.querySelector(".icon").animate([old.geometry.icon,now.icon],{duration:stepDuration,easing:"ease-out"});
         el.classList.add(current?"step-arrive":"step-depart");
       }
     });
     root.querySelectorAll(".step-link").forEach((el,i)=>{const done=el.classList.contains("completed");if(oldLinks[i]!==done)el.firstElementChild.animate([{transform:"scaleX("+(oldLinks[i]?1:0)+")"},{transform:"scaleX("+(done?1:0)+")"}],{duration,easing:"ease-out"})});
   }
   const current=root.querySelector(".step-tile.current");if(current){const track=current.closest(".step-strip");if(sameRoute)track.scrollLeft=oldScroll;const r=current.parentElement.getBoundingClientRect(),tr=track.getBoundingClientRect();const selectedStep=current.getAttribute("data-studio-step")??current.getAttribute("data-step");if((!sameRoute||oldSelectedStep!==selectedStep)&&(r.left<tr.left||r.right>tr.right))track.scrollBy({left:r.left+r.width/2-tr.left-tr.width/2,behavior:motion&&stepChanged?"smooth":"instant"})}
 }
 const errors=validate(demo);if(errors.length){root.textContent="Invalid demo content: "+errors.join(", ");return}
 window.addEventListener("hashchange",()=>{
    cancelPageExit();cloudRouteEpoch++;
    const target=location.hash.slice(1)||'home';if(previousRoute?.startsWith('homework-cloud')&&!homeworkCloud.canLeave(target)){history.replaceState(history.state,'','#'+previousRoute);return}
    if(previousRoute?.split(/[/?]/)[0]==='teacher'&&previousRoute!==(location.hash.slice(1)||'home')&&!teacherWorkspace.canLeave()){
      history.replaceState(history.state,'','#'+previousRoute);return;
    }
    if(previousRoute?.startsWith('teacher/course/')&&previousRoute!==target&&!teacherStudioRoute(target)&&teacherSelected)teacherSelected={...teacherSelected,editProgramme:false};
    if(teacherEditing&&teacherStudioRoute(previousRoute)){
      const a=teacherEditing,origin=previousRoute,s=a.session.status();
      const permitted=studioLeavePermit?.a===a&&studioLeavePermit.target===target;studioLeavePermit=null;
      if(!permitted&&target!==origin){
        if(s.busy||studioLeaveDialog?.open){history.replaceState(history.state,'','#'+origin);return}
        if(!teacherStudioRoute(target)){
          if(a.session.dirty()){history.replaceState(history.state,'','#'+origin);requestStudioLeave(a,target,origin);return}
          // Explicit Save keeps the editor open. On clean exit, integrate a complete
          // saved document using the same CAS path as Save in the exit dialog.
          if(a.savedInEditor&&a.integrable()){
            history.replaceState(history.state,'','#'+origin);
            void a.commit(a.state.studioDrafts[a.id],true).then(ok=>{if(ok&&teacherEditing===a&&location.hash==='#'+origin){studioLeavePermit={a,target};goto(target)}});
            return;
          }
        }
      }
    }
     if((target.split('/')[0]==='teacher'||['home','courses','cloud-courses'].includes(target))&&cloudActive){if(!canCloseCloud()){history.replaceState(history.state,'','#'+previousRoute);return}restoreCloud()}
     if(!target.startsWith('teacher')&&!target.startsWith('homework-cloud')&&!target.startsWith('wiki-cloud')&&!['calendar','course','lesson','live','present','print-lesson'].includes(target.split('/')[0]))teacherTrail=null;
     if(location.hash.startsWith("#present/")){presentIndex=0;localSlideRevealed=false}navigatePage(target)
  });
  window.addEventListener('beforeunload',event=>{if(homeworkCloudEnabled&&homeworkCloud.pending()||teacherWorkspace.isDirty()||teacherEditing&&(teacherEditing.session.dirty()||teacherEditing.session.status().busy)){event.preventDefault();event.returnValue=''}});
 window.addEventListener("load",updateIcons);
 matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change",()=>preferences());
 document.getElementById("skip").addEventListener("click",e=>{e.preventDefault();document.getElementById("main")?.focus()});
 render();
 if(cloudAccountEnabled){
   window.addEventListener('pageshow',e=>{if(e.persisted)calendar.invalidateCloud(true)});
   document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&location.hash.startsWith('#wiki-cloud'))wikiCloud.revalidate();if(document.visibilityState==='visible'&&['home','calendar'].includes((location.hash.slice(1)||'home').split('/')[0]))calendar.invalidateCloud()});
   refreshProfileGreeting();refreshTeacherAccess();
    window.addEventListener('pageshow',e=>{if(e.persisted){refreshProfileGreeting();verifyCloud();refreshTeacherAccess()}});
   window.addEventListener('focus',verifyCloud);
   window.addEventListener('online',verifyCloud);
   if(homeworkCloudEnabled){document.addEventListener('visibilitychange',()=>{if(location.hash.startsWith('#homework-cloud')){if(document.visibilityState==='visible')void homeworkCloud.revalidate();else homeworkCloud.conceal()}});window.addEventListener('pagehide',()=>{homeworkCloud.unmount()});window.addEventListener('pageshow',e=>{if(e.persisted&&location.hash.startsWith('#homework-cloud'))render(false)})}
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){refreshProfileGreeting();verifyCloud();refreshTeacherAccess()}});
 }
}
bootstrap({demo,validate,score,moveBlock,initialState,normalizeState,shuffled,translate,direction});

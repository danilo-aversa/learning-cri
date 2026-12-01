// The carousel owns its timer; no timer survives navigation. All slides keep the same layout footprint.
export function createHomeCarousel({h,icon,tr,refreshIcons,reduceMotion=()=>false,interval=10000}){
 let slides=[],index=0,timer=null,paused=false,hover=false,focus=false,disposed=false;
 const stage=h('div',{class:'panel study-card home-carousel-stage'});
 const controls=h('div',{class:'home-carousel-controls',hidden:true});
 const view=h('section',{class:'home-carousel','aria-label':tr('Attività suggerite','Suggested activities'),'aria-roledescription':tr('carosello','carousel')},stage,controls);
 const stop=()=>{if(timer!==null){clearTimeout(timer);timer=null}};
 const schedule=()=>{stop();if(disposed||slides.length<2||paused||hover||focus||reduceMotion()||document.hidden)return;timer=setTimeout(()=>{if(!view.isConnected){dispose();return}select(index+1)},interval)};
 const control=(name,glyph,fn)=>h('button',{type:'button',class:'home-carousel-control','aria-label':name,title:name,onClick:fn},icon(glyph));
 const toggle=control(tr('Pausa rotazione','Pause rotation'),'pause',()=>{paused=!paused;paint();schedule()});
 function paint(){
  slides.forEach((s,i)=>{const active=i===index;s.classList.toggle('home-slide-active',active);s.inert=!active;s.setAttribute('aria-hidden',String(!active))});
  controls.hidden=slides.length<2;toggle.hidden=reduceMotion();
  for(const [i,dot] of [...controls.querySelectorAll('.home-carousel-dot')].entries()){dot.setAttribute('aria-current',i===index?'true':'false');dot.classList.toggle('active',i===index)}
  toggle.setAttribute('aria-label',paused?tr('Riprendi rotazione','Resume rotation'):tr('Pausa rotazione','Pause rotation'));toggle.title=toggle.getAttribute('aria-label');toggle.replaceChildren(icon(paused?'play':'pause'));refreshIcons(toggle);
 }
 function select(n){if(!slides.length)return;const next=(n+slides.length)%slides.length;if(next!==index){stage.classList.toggle('home-carousel-transitioning',!reduceMotion());index=next;paint()}schedule()}
 function set(nodes){if(disposed)return;stop();stage.classList.remove('home-carousel-transitioning');slides=nodes.filter(Boolean);index=0;slides.forEach(s=>s.classList.add('home-carousel-slide'));stage.replaceChildren(...slides);controls.replaceChildren(control(tr('Precedente','Previous'),'chevron-left',()=>select(index-1)),...slides.map((_,i)=>h('button',{type:'button',class:'home-carousel-dot','aria-label':tr('Attività ','Activity ')+(i+1),onClick:()=>select(i)})),control(tr('Successiva','Next'),'chevron-right',()=>select(index+1)),toggle);paint();refreshIcons(view);schedule()}
 const visibility=()=>schedule();
 view.addEventListener('mouseenter',()=>{hover=true;stop()});view.addEventListener('mouseleave',()=>{hover=false;schedule()});
 view.addEventListener('focusin',()=>{focus=true;stop()});view.addEventListener('focusout',e=>{if(!view.contains(e.relatedTarget)){focus=false;schedule()}});
 document.addEventListener('visibilitychange',visibility);
 function dispose(){disposed=true;stop();document.removeEventListener('visibilitychange',visibility)}
 return {view,set,dispose};
}
export function homeTasks(snapshot,homework,metrics,events,now=Date.now()){
 const courses=snapshot.courses.filter(c=>c.staff&&!c.archived),editions=new Set(courses.flatMap(c=>c.editions.map(e=>e.id))),study=snapshot.study||[];
 const studyEditions=new Set(study.map(r=>r.edition.id));
 const assignments=(Array.isArray(homework)?homework:[]).filter(a=>studyEditions.has(a.editionId)&&['ASSIGNED','IN_PROGRESS','RETURNED_FOR_REVISION'].includes(a.state)&&(!a.availableAt||Date.parse(a.availableAt)<=now)&&(!a.dueAt||Date.parse(a.dueAt)>=now||a.allowLate&&(!a.lateUntil||Date.parse(a.lateUntil)>=now))).sort((a,b)=>(Date.parse(a.dueAt)||Infinity)-(Date.parse(b.dueAt)||Infinity)||String(a.id).localeCompare(String(b.id)));
 const waiting=Array.isArray(metrics)?metrics.filter(m=>editions.has(m.edition_id)).reduce((n,m)=>n+Math.max(0,Number(m.waiting)||0),0):null;
 return {study,assignments,waiting,drafts:courses.filter(c=>c.draft),events:(events||[]).filter(e=>e.source==='official'&&e.type!=='deadline'&&editions.has(e.editionId)),courses};
}

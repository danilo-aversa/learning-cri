import {commandLabel,updateCommandLabel,createPortalHeader} from './application-shell.js?v=1';
import {createCommandPopover,bindModalDialog} from './application-overlays.js?v=1';
import {createSectionSelection} from './application-selection.js?v=1';
import {createReorderGrip} from './reorder-grip.js?v=1';
// Technical gallery: no authentication, external calls, storage or real learner/course data.
import {createApplicationUI} from './application-ui.js?v=13';
import {createReaderFrame} from './reader-frame.js?v=1';
import {createCourseTypePicker} from './course-type-picker.js?v=consolidation7';
import {createCategoryStepper} from './category-stepper.js?v=1';
import {createTeacherNavigation} from './teacher-area-ui.js?v=1';
import {createIcons} from './icons.js?v=teacherpolish1';
import {galleryComponents,specializedExceptions} from './application-ui-registry.js?v=5';
const root=document.querySelector('#app'),html=document.documentElement;
const state={language:'it',theme:'light',scale:'100',contrast:false,motion:false,category:'all'};
const tr=(it,en)=>state.language==='en'?en:it;
const ui=createApplicationUI({t:k=>k==='back'?tr('Indietro','Back'):k});
const {h,icon,btn,command,headerCommand,headerTextCommand,iconButton,tag,progress,field,settingRow,settingToggle,choice,notice,actions,endActions,stack,searchControl,catalogueRow,catalogueSection,teacherRow,teacherSection}=ui;
const frame=createReaderFrame({h});
const textInput=(label,value='',attrs={})=>h('input',{type:'text','aria-label':label,value,...attrs});
const setStatus=(el,v)=>{el.textContent=v};
const fixtureTypes=()=>[{code:'opem',label:'OPEM — '+tr('Operatore CRI di attività di Emergenza','Emergency operations')},{code:'tssa',label:'TSSA — '+tr('Trasporto sanitario','Medical transport')},{code:'other',label:tr('Corso non ufficiale','Unofficial course')}];
function specimens(){
 const result=notice(tr('Nessuna azione eseguita','No action performed'));result.id='qa-action-result';
 const act=label=>()=>setStatus(result,label);
 const pair=(...nodes)=>h('div',{class:'ui-gallery-pair'},nodes);
 const picker=(extra)=>createCourseTypePicker({h,icon,tr,types:fixtureTypes(),value:'opem',onChange:v=>setStatus(result,v),...extra}).node;
 const search=h('input',{type:'search',class:'search-input','aria-label':tr('Cerca esempio','Search specimen'),placeholder:tr('Cerca…','Search…')});
 const filter=h('input',{type:'search',class:'search-input','aria-label':tr('Filtra esempio','Filter specimen'),onInput:e=>setStatus(result,e.target.value)});
 const stepItems=[{id:'one',label:tr('Programma','Programme'),icon:'book-open'},{id:'two',label:tr('Edizioni','Editions'),icon:'users'},{id:'three',label:tr('Impostazioni','Settings'),icon:'settings',disabled:true}];
 const stepHost=h('div',{});const drawStep=selected=>{stepHost.replaceChildren(createCategoryStepper({h,icon,label:tr('Sezioni esempio','Example sections'),items:stepItems,selected,onSelect:drawStep}));createIcons(stepHost)};drawStep('one');
 const teacherHost=h('div',{});const drawTeacher=selected=>{teacherHost.replaceChildren(createTeacherNavigation({h,icon,language:()=>state.language,selected,onNavigate:drawTeacher}));createIcons(teacherHost)};drawTeacher('courses');
 const disclosure=ui.accordion(tr('Sezione espandibile','Expandable section'),h('p',{},tr('Contenuto dimostrativo.','Example content.')));
 const openDisclosure=ui.accordion(tr('Sezione aperta','Open section'),h('p',{},tr('Contenuto visibile.','Visible content.')));openDisclosure.open=true;
 const statusHost=h('div',{class:'stack compact'});
 let loading=false;const toggleLoading=scope=>{loading=!loading;statusHost.replaceChildren(loading?notice(tr('Caricamento…','Loading…'),false,scope):notice(tr('Caricamento completato','Loading complete')))};
 const fields=pair(field(tr('Nome','Name'),textInput(tr('Nome','Name'),'OPEM')),h('div',{class:'teacher-detail'},h('div',{class:'teacher-builder-metadata'},field(tr('Descrizione breve','Short description'),h('textarea',{rows:1,'aria-label':tr('Descrizione breve','Short description')},tr('Una riga','One line')),{variant:'builder'}))),field(tr('Descrizione multilinea','Multiline description'),h('textarea',{rows:2,'aria-label':tr('Descrizione multilinea','Multiline description')},tr('Prima riga\nSeconda riga','First line\nSecond line')),{variant:'builder',multiline:true}),field(tr('Valore non valido','Invalid value'),textInput(tr('Valore non valido','Invalid value'),'!',{'aria-invalid':'true'})),field(tr('Campo disabilitato','Disabled field'),textInput(tr('Campo disabilitato','Disabled field'),'OPEM',{disabled:true})),field(tr('Campo collegato','Linked field'),textInput(tr('Campo collegato','Linked field'),tr('Valore di esempio','Example value')),{variant:'linked',id:'qa-linked'}),field(tr('Campo Compiti','Homework field'),textInput(tr('Campo Compiti','Homework field'),tr('Compito di esempio','Example homework')),{variant:'homework'}),field(tr('Campo compatto','Compact field'),textInput(tr('Campo compatto','Compact field'),tr('Valore breve','Short value')),{variant:'builder-plain'}),field(tr('Etichetta avvolta','Wrapped label'),textInput(tr('Etichetta avvolta','Wrapped label'),'',{placeholder:tr('Inserisci un valore','Enter a value')}),{variant:'wrapped'}));
 const native=pair(field(tr('Selezione','Select'),choice([['it','Italiano'],['en','English']],'it')),settingRow(tr('Tema','Theme'),choice([['light',tr('Chiaro','Light')],['dark',tr('Scuro','Dark')]],'light',{class:'settings-select',onChange:e=>act(e.target.value)()})),settingToggle(tr('Interruttore','Toggle'),false,checked=>act(checked?'On':'Off')()),h('label',{class:'field'},h('input',{type:'checkbox',checked:true}),tr('Opzione selezionata','Checked option')),h('label',{class:'field'},h('input',{type:'radio',name:'qa-radio',checked:true}),tr('Scelta singola','Single choice')),field(tr('Selezione multipla','Multiple select'),h('select',{multiple:true,'aria-label':tr('Selezione multipla','Multiple select')},h('option',{selected:true},'A'),h('option',{},'B'))));
 const topbarControls=h('nav',{class:'header-actions','aria-label':tr('Strumenti di esempio','Example tools')},h('button',{type:'button',class:'header-button','aria-label':tr('Area personale','Account'),onClick:act('Account')},icon('user-round'),h('span',{},tr('Area personale','Account'))),h('button',{type:'button',class:'header-button header-button-icon','aria-label':tr('Area docente','Teacher workspace'),onClick:act('Teacher')},icon('graduation-cap')),h('button',{type:'button',class:'header-button header-button-icon','aria-label':tr('Impostazioni','Settings'),onClick:act('Settings')},icon('settings')));
 const course=()=>catalogueRow('book-open',tr('Corso di esempio','Example course'),tr('12 lezioni','12 lessons'),btn(tr('Continua','Continue'),act('Continue'),true,'arrow-right'));
 let order=['A','B','C'];const orderHost=h('div',{class:'stack compact','data-qa-reorder':'true'});
 const shift=(from,to,focus=false)=>{if(to<0||to>=order.length||from===to)return;const item=order.splice(from,1)[0];order.splice(to,0,item);drawOrder();if(focus)orderHost.querySelector('[data-qa-item="'+item+'"] button:not(:disabled)')?.focus()};
 const drawOrder=()=>{orderHost.replaceChildren(...order.map((id,i)=>{
  const grip=createReorderGrip({h,icon,label:tr('Trascina per riordinare','Drag to reorder'),className:'teacher-builder-grip',findTarget:e=>{const el=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-qa-item]');return el&&orderHost.contains(el)?el:null},onDrop:target=>shift(i,order.indexOf(target.dataset.qaItem))});
  return h('div',{class:'stack compact','data-qa-item':id},actions(grip,h('strong',{},tr('Elemento ','Item ')+id),iconButton(tr('Sposta sopra','Move up'),'arrow-up',()=>shift(i,i-1,true),{disabled:i===0}),iconButton(tr('Sposta sotto','Move down'),'arrow-down',()=>shift(i,i+1,true),{disabled:i===order.length-1})));
 }));createIcons(orderHost)};drawOrder();
 const menuTrigger=btn(tr('Azioni','Actions'),null,false,'ellipsis');
 const menu=createCommandPopover({h,icon,trigger:menuTrigger,id:'qa-command-popover',label:tr('Comandi di esempio','Example commands'),groups:[[
  [tr('Modifica','Edit'),'pencil',act('Edit')],[tr('Non disponibile','Unavailable'),'lock',act('Unavailable'),true],[tr('Duplica','Duplicate'),'copy',act('Duplicate')]
 ]]});
 const modal=h('dialog',{class:'studio-step-type-dialog','aria-label':tr('Dialogo di esempio','Example dialog')});
 const modalController=bindModalDialog(modal);
 modal.append(stack(h('h2',{},tr('Conferma operazione','Confirm operation')),h('p',{},tr('Nessuna modifica ai dati.','No data will change.')),actions(btn(tr('Annulla','Cancel'),modalController.close),btn(tr('Applica','Apply'),()=>{modalController.close();setStatus(result,'Applied')},true,'check'))));
 const panels={first:h('section',{id:'qa-tab-first'},tr('Contenuto A','Content A')),second:h('section',{id:'qa-tab-second'},tr('Contenuto B','Content B')),third:h('section',{id:'qa-tab-third'},tr('Contenuto C','Content C'))};
 const selection=createSectionSelection({button:btn,sections:panels,onSelect:key=>selection.select(key)});
 const nav=h('nav',{class:'teacher-tabs','aria-label':tr('Schede di esempio','Example tabs')},selection.control('first',tr('Prima','First'),'book-open'),selection.control('second',tr('Seconda','Second'),'users'),selection.control('third',tr('Terza','Third'),'settings',{disabled:true}));selection.select('first');
 const hintButton=iconButton(tr('Riprova','Retry'),'refresh-cw',act('Retry'));
 const hintToggle=btn(tr('Aggiorna suggerimento','Update hint'),()=>updateCommandLabel(hintButton,tr('Ricarica','Reload')),false,'pencil');
 const accountControl=iconButton(tr('Salva profilo','Save profile'),'save',act('Profile'),{class:'btn atelier-icon-button account-icon-only primary'});
 const phoneControl=h('button',{type:'button',class:'btn live-round-control',...commandLabel(tr('Connessione','Connection')),onClick:act('Connection')},icon('smartphone'));
 const standaloneHeader=createPortalHeader(h,{brandLabel:tr('Formazione','Learning'),brandHref:'#home',brandId:'qa-portal-link',brandLabelAttrs:{'data-qa-brand':'true'},nav:h('nav',{class:'header-actions','aria-label':tr('Account','Account')},h('span',{},tr('Account','Account')))});
 const content={
  commands:()=>stack(endActions(command(tr('Anteprima','Preview'),act('Preview'),false,'eye'),command(tr('Modifica','Edit'),act('Edit'),false,'pencil'),command(tr('Pubblica','Publish'),act('Publish'),false,'upload'),command(tr('Salva','Save'),act('Save'),true,'save')),actions(btn(tr('Continua','Continue'),act('Continue'),true,'arrow-right'),command(tr('Pubblica','Publish'),act('Publish'),false,'upload',{disabled:true}),iconButton(tr('Impostazioni','Settings'),'settings',act('Settings'))),h('div',{class:'reader-step-header'},h('div',{class:'reader-step-header-content'},h('strong',{},tr('Programma','Programme')),headerTextCommand(tr('Modifica','Edit'),act('Edit'),'pencil',{'aria-label':tr('Modifica esteso','Expanded edit')}),headerCommand(tr('Modifica','Edit'),act('Edit'),'pencil',{'aria-label':tr('Modifica programma','Edit programme')})))),
  fields:()=>stack(fields,h('div',{class:'ui-gallery-scope-probe','data-didactic-surface':'true'},h('p',{class:'small muted'},tr('Controllo didattico escluso','Excluded didactic control')),field(tr('Risposta','Answer'),h('textarea',{rows:1,id:'qa-didactic','aria-label':tr('Risposta','Answer')},'Test')))),
  'native-options':()=>native,
  search:()=>stack(searchControl(search,{submitLabel:tr('Cerca','Search'),onSubmit:v=>setStatus(result,v)}),searchControl(filter)),
  'course-picker':()=>pair(picker({}),picker({shortLabel:true}),picker({compact:true}),picker({disabled:true})),
  stepper:()=>stack(stepHost,teacherHost),
  accordion:()=>stack(disclosure,openDisclosure),
  heading:()=>ui.heading(tr('Titolo della pagina','Page title'),'home'),
  section:()=>teacherSection(frame.readerHeader,frame.readerDocument,tr('Dati del corso','Course details'),h('p',{},tr('Sezione comune di gestione.','Shared management section.')),tr('Esempio','Example')),
  rows:()=>stack(catalogueSection(tr('I miei corsi','My courses'),[course()],actions(btn(tr('Nuovo corso','New course'),act('New'),true,'plus'))),teacherSection(frame.readerHeader,frame.readerDocument,tr('Attività','Activities'),teacherRow('clipboard-check',tr('Compito dimostrativo','Example homework'),tr('In preparazione','In preparation'),btn(tr('Apri','Open'),act('Open'),false,'chevron-right')))),
  feedback:()=>stack(notice(tr('Operazione completata','Operation complete')),notice(tr('Errore di esempio','Example error'),true),actions(btn(tr('Loading inline','Inline loading'),()=>toggleLoading('inline')),btn(tr('Loading pagina','Page loading'),()=>toggleLoading('page'))),statusHost),
  information:()=>stack(actions(tag('OPEM'),tag(tr('Non ufficiale','Unofficial'),{'data-unofficial':'true'})),progress(45,100,tr('Avanzamento','Progress'))),
  reorder:()=>orderHost,
  'context-menu':()=>actions(menuTrigger,menu),
  dialogs:()=>actions(btn(tr('Apri dialogo','Open dialog'),modalController.open,false,'plus'),modal),
  tabs:()=>h('div',{class:'teacher-workspace stack compact'},nav,Object.values(panels)),
  tooltips:()=>stack(h('p',{class:'small muted'},tr('Il suggerimento nativo integra il nome accessibile, non lo sostituisce.','Native hints supplement the accessible name, not replace it.')),actions(hintButton,hintToggle)),
  'account-shell':()=>stack(standaloneHeader,actions(accountControl,h('div',{class:'live-phone'},phoneControl)),h('p',{class:'small muted'},tr('Struttura e nomi comuni; dimensioni e gesti del telefono restano specifici.','Shared structure and names; phone sizing and gestures remain specific.'))),
  topbar:()=>h('p',{class:'muted'},tr('La barra in alto è il componente reale.','The toolbar above is the actual component.'))
 };
 return {content,topbarControls,result};
}
function render(){
 html.lang=state.language;html.dataset.theme=state.theme;html.dataset.contrast=state.contrast?'high':'normal';html.dataset.motion=state.motion?'reduce':'normal';html.dataset.largeText=String(Number(state.scale)>130);html.style.setProperty('--scale',state.scale+'%');
 const {content,topbarControls,result}=specimens();
 const select=(label,key,items)=>{const el=choice(items,state[key]);el.setAttribute('aria-label',label);el.addEventListener('change',()=>{state[key]=el.value;render();document.querySelector('[data-gallery-pref="'+key+'"]')?.focus()});el.dataset.galleryPref=key;return field(label,el)};
 const toggle=(label,key)=>h('label',{class:'field'},h('input',{type:'checkbox',checked:state[key], 'data-gallery-pref':key,onChange:e=>{state[key]=e.target.checked;render();document.querySelector('[data-gallery-pref="'+key+'"]')?.focus()}}),label);
 const toolbar=h('div',{class:'ui-gallery-toolbar'},select(tr('Lingua','Language'),'language',[['it','Italiano'],['en','English']]),select(tr('Tema','Theme'),'theme',[['light',tr('Chiaro','Light')],['dark',tr('Scuro','Dark')]]),select(tr('Dimensione testo','Text size'),'scale',[['100','100%'],['150','150%'],['200','200%']]),select(tr('Componente','Component'),'category',[['all',tr('Tutti','All')],...galleryComponents.map(c=>[c.id,tr(c.it,c.en)])]),toggle(tr('Contrasto elevato','High contrast'),'contrast'),toggle(tr('Riduci animazioni','Reduce motion'),'motion'));
 const head=ui.heading(tr('Libreria UI — QA','UI library — QA'),'home');head.dataset.pageBandHeading='true';
 const list=h('div',{class:'ui-gallery-specimens'},galleryComponents.filter(c=>state.category==='all'||state.category===c.id).map(c=>h('section',{class:'ui-gallery-specimen','data-ui-specimen':c.id},h('h2',{},tr(c.it,c.en)),h('p',{class:'small muted'},c.status+' · ',h('code',{},c.source)),h('div',{class:'ui-gallery-demo'},content[c.id]()))));
 const pending=h('details',{class:'wb-accordion ui-gallery-pending'},h('summary',{},tr('Eccezioni specialistiche mantenute','Retained specialized exceptions')),h('ul',{},specializedExceptions.map(c=>h('li',{},tr(c.it,c.en),' — ',h('code',{},c.source)))));
 root.replaceChildren(ui.header(tr('Formazione','Learning'),topbarControls),h('main',{id:'main',class:'shell',tabindex:'-1'},h('div',{class:'ui-gallery stack'},head,h('p',{id:'home',class:'small muted'},tr('Pagina tecnica, nessun dato reale. I campioni usano gli stessi moduli e CSS del sito.','Technical page, no real data. Specimens use the same site modules and CSS.')),toolbar,result,list,pending)));createIcons(root);
}
render();

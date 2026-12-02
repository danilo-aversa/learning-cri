// Catalogue of actual application UI contracts. "shared" means canonical construction;
// "style" means a common CSS/native contract; "specialized" means not yet unified.
const records=[
 ['commands','Comandi','Commands','shared','src/application-ui.js','styles/app.css',['secondary','primary','teacher','disabled','icon-only','forward','back','header-expandable','submit','end-aligned-actions']],
 ['fields','Campi','Fields','shared','src/application-ui.js','styles/text-entry.css',['standard','wrapped','builder','builder-plain','homework','linked','invalid','disabled','multiline']],
 ['native-options','Scelte native','Native choices','style','src/application-ui.js','styles/text-entry.css',['select','checkbox','radio','multiple','settings-row','settings-switch']],
 ['search','Ricerca','Search','shared','src/application-ui.js','styles/app.css',['filter','submit']],
 ['course-picker','Selettore CRI','CRI picker','shared','src/course-type-picker.js','styles/app.css',['full','short','compact','readonly','empty','keyboard']],
 ['stepper','Navigazione per sezioni','Category navigation','shared','src/category-stepper.js','styles/app.css',['current','available','disabled']],
 ['accordion','Fisarmoniche','Accordions','shared','src/application-ui.js','styles/app.css',['closed','open','keyboard']],
 ['heading','Intestazione di pagina','Page heading','shared','src/application-ui.js','styles/app.css',['back','gradient','compact','responsive']],
 ['section','Sezione di gestione','Management section','shared','src/reader-frame.js','styles/app.css',['header','subtitle','content']],
 ['rows','Righe di gestione','Management rows','shared','src/application-ui.js','styles/app.css',['catalogue','teacher','actions','empty']],
 ['feedback','Feedback','Feedback','shared','src/loading-ui.js','styles/app.css',['status','alert','inline','page','reduced-motion']],
 ['information','Indicatori','Indicators','shared','src/application-ui.js','styles/app.css',['tag','unofficial','progress']],
 ['topbar','Barra globale','Global toolbar','shared','src/application-ui.js','styles/app.css',['desktop','mobile','account']],
 ['reorder','Riordinamento','Reordering','shared','src/reorder-grip.js','styles/app.css',['pointer','keyboard','touch']],
 ['context-menu','Menu contestuale','Context menu','shared','src/application-overlays.js','styles/app.css',['popover','keyboard','disabled','diagram-specific submenu']],
 ['tooltips','Suggerimenti','Tooltips','shared','src/application-shell.js','styles/app.css',['native title','accessible name','localized update','separate hint']],
 ['dialogs','Dialoghi','Dialogs','shared','src/application-overlays.js','styles/app.css',['native modal','cancel','explicit backdrop policy']],
 ['tabs','Schede','Tabs','shared','src/application-selection.js','styles/app.css',['selection','hidden panels','disabled']],
 ['account-shell','Account e Companion','Account and Companion','style','src/application-shell.js','styles/tokens.css',['generated Account header','native command labels','touch-specific Companion']]
];
export const applicationUIRegistry=Object.freeze(records.map(([id,it,en,status,source,style,variants])=>Object.freeze({id,it,en,status,source,style,variants:Object.freeze(variants)})));
export const galleryComponents=Object.freeze(applicationUIRegistry.filter(x=>x.status!=='specialized'));

// Deliberate exceptions are not missing base component families. They retain their
// existing domain layout and interaction, even when using shared primitives.
export const specializedExceptions=Object.freeze([
 {it:'Schede concetto del Reader',en:'Reader concept cards',source:'src/app.js'},
 {it:'Sottomenu e canvas del Diagram Editor',en:'Diagram Editor submenus and canvas',source:'src/diagram-editor.js'},
 {it:'Anteprime e gesti del Companion',en:'Companion previews and gestures',source:'src/live-cloud-phone.js'},
 {it:'Composizione standalone e autenticazione',en:'Standalone composition and authentication',source:'account.html'},
 {it:'Conferme e revoca delle sessioni',en:'Domain confirmations and session revocation',source:'src/live-cloud-ui.js'}
].map(Object.freeze));

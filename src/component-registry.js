// The authoring picker and gallery share stable identities and categories.
export const componentGroups=[
 {id:"content",it:"Contenuto e formattazione",en:"Content and formatting",icon:"file-text",types:["rich","heading","list","table","reference","checklist"]},
 {id:"learning",it:"Supporti allo studio",en:"Study aids",icon:"book-open",types:["key-points","comparison","example","warning","recap","flashcards"]},
 {id:"structure",it:"Schemi e diagrammi",en:"Structures and diagrams",icon:"workflow",types:["sequence","timeline","hierarchy","diagram","site-plan"]},
 {id:"media",it:"Immagini e dati",en:"Images and data",icon:"image",types:["image","gallery","bar-chart","formula"]},
 {id:"practice",it:"Esercizi interattivi",en:"Interactive exercises",icon:"clipboard-check",types:["matching","ordering","completion"]}
];
// Legacy flowchart blocks remain readable and editable, but are no longer offered for insertion.
export const componentTypes=componentGroups.flatMap(g=>g.types);
export const dedicatedVisualTypes=componentTypes.filter(t=>["timeline","hierarchy","flowchart","site-plan","formula","bar-chart","gallery","matching","ordering","reference","classification","flashcards","checklist","completion"].includes(t));
export function newVisualBlock(type,{uid,bi}){
 const title=bi(),entry=()=>({id:uid("node"),title:bi(),text:bi()}),item=()=>({id:uid("item"),text:bi()});
 const base={type,title};
 if(type==="timeline")return {...base,items:[{date:bi(),title:bi(),text:bi(),icon:"history"}]};
 if(type==="hierarchy")return {...base,root:{...entry(),children:[]}};
 if(type==="flowchart"){const first=entry(),last=entry();return {...base,start:first.id,nodes:[{...first,next:[{label:bi(),to:last.id}]},{...last,next:[]}]}}
 if(type==="site-plan")return {...base,cols:4,rows:4,caption:bi(),zones:[{...entry(),col:1,row:1,w:2,h:2}]};
 if(type==="formula")return {...base,operation:"multiply",variables:[1,2].map(n=>({id:uid("variable"),label:bi(),unit:bi(),min:1,max:100,value:n,step:1})),resultLabel:bi(),unit:bi(),text:bi()};
 if(type==="bar-chart")return {...base,unit:bi(),items:[{label:bi(),value:1},{label:bi(),value:2}]};
 if(type==="gallery")return {...base,items:[{src:"",alt:bi(),caption:bi(),source:""}]};
 if(type==="matching")return {...base,pairs:[1,2].map(()=>({id:uid("pair"),prompt:bi(),answer:bi()})),feedback:bi("Corretto!","Correct!")};
 if(type==="ordering")return {...base,items:[item(),item()],feedback:bi("Corretto!","Correct!")};
 if(type==="reference")return {...base,text:bi(),source:""};
 if(type==="classification")return {...base,groups:[1,2].map(()=>({id:uid("group"),title:bi(),items:[item()]})),feedback:bi("Corretto!","Correct!")};
 if(type==="flashcards")return {...base,items:[{id:uid("card"),front:bi(),back:bi()}]};
 if(type==="checklist")return {...base,items:[item()]};
 if(type==="completion")return {...base,items:[{id:uid("gap"),before:bi(),after:bi(),options:[bi(),bi()],correct:0}],feedback:bi("Corretto!","Correct!")};
 throw Error("Unknown visual component");
}

// Homework capability registry: no procedural generation or lesson practice feedback.
export const homeworkComponents=[
 {type:'text',it:'Testo e consegna',en:'Text and instructions',icon:'file-text'},
 {type:'single',it:'Scelta singola',en:'Single choice',icon:'check'},
 {type:'multiple',it:'Scelta multipla',en:'Multiple choice',icon:'list-checks'},
 {type:'boolean',it:'Vero o falso',en:'True or false',icon:'check'},
 {type:'matching',it:'Associazione',en:'Matching',icon:'clipboard-check'},
 {type:'ordering',it:'Riordinamento',en:'Ordering',icon:'list-checks'},
 {type:'completion',it:'Completamento',en:'Completion',icon:'pencil'},
 {type:'open',it:'Risposta aperta',en:'Open response',icon:'file-text'},
 {type:'numeric',it:'Calcolo numerico',en:'Numerical calculation',icon:'hash'},
 {type:'table-completion',it:'Tabella da completare',en:'Table completion',icon:'list-checks'}
];

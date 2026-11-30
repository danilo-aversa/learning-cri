// The workspace consumes the same portal DOM helpers; no separate UI framework.
export function createTeacherWorkspaceView({h,btn,heading,stack,actions,icon,service,language,refreshIcons,enabled}){
  let generation=0,active=null,dirty=false;
  const tr=(it,en)=>language()==='en'?en:it;
  const loc=x=>typeof x==='string'?x:x?.[language()]||x?.it||'';
  const notice=(message,alert=false)=>h('p',{class:'small muted',role:alert?'alert':'status'},message);
  const errors=code=>({
    'signed-out':tr('Accedi con il tuo account docente.','Sign in with your teacher account.'),
    'forbidden':tr('Non disponi delle autorizzazioni richieste.','You do not have the required permissions.'),
    'account-changed':tr('Account cambiato. Riapri l’Area docente.','Account changed. Reopen the teacher workspace.'),
    'revision-conflict':tr('La revisione è cambiata. Le modifiche restano nel modulo; riapri la bozza per confrontarle.','The revision changed. Your edits remain in the form; reopen the draft to compare.'),
    'schema-unavailable':tr('Archivio bozze cloud non ancora attivo.','Cloud draft storage is not active yet.'),
    'draft-unavailable':tr('Bozza non disponibile.','Draft unavailable.'),
    'invalid-draft':tr('Bozza non valida.','Invalid draft.')
  })[code]||tr('Operazione non riuscita. Riprova.','Operation failed. Retry.');
  function leave(){
    generation++;service?.invalidate();dirty=false;
    if(active)active.replaceChildren();
    active=null;
  }
  function canLeave(){return !dirty||globalThis.confirm(tr('Abbandonare le modifiche non salvate?','Discard unsaved changes?'))}
  function render(){
    leave();
    const ticket=generation;
    const body=h('div',{class:'stack compact'},notice(tr('Verifica accesso…','Checking access…')));
    active=body;
    const view=h('section',{class:'reading stack teacher-workspace'},heading(tr('Area docente','Teacher workspace'),'home'),body);
    const current=()=>ticket===generation&&active===body;
    const redraw=(target,...children)=>{if(current()){target.replaceChildren(...children.flat());refreshIcons(view)}};
    if(!enabled){redraw(body,notice(errors('forbidden'),true));return view}
    let org=null,request=0,editing=null, busy=false;
    const same=(id,token)=>current()&&org===id&&request===token;
    const section=h('div',{class:'stack'}), editor=h('div',{class:'stack compact'});
    const draftList=h('div',{class:'stack compact'}), releaseList=h('div',{class:'stack compact'});
    const newDraft=btn(tr('Nuovo corso','New course'),()=>openForm(null),true,'plus',{disabled:true});
    function openForm(row,discardApproved=false){
      if(!current()||busy||(!discardApproved&&!canLeave()))return;
      editing=row;dirty=false;
      const initial=row?.payload||{};
      const courseId=row?.course_id||('course-'+globalThis.crypto.randomUUID());
      const inputs={};
      const field=(key,label,value,multiline=false)=>{
        const input=h(multiline?'textarea':'input',{id:'teacher-'+key,required:true,maxlength:multiline?12000:200,type:multiline?null:'text',onInput:()=>{dirty=true}});
        input.value=value||'';inputs[key]=input;
        return h('label',{class:'stack compact',for:'teacher-'+key},h('span',{},label),input);
      };
      const state=h('div',{role:'status','aria-live':'polite',class:'small'});
      const save=btn(tr('Salva bozza','Save draft'),()=>{},true,'save',{type:'submit'});
      const cancel=btn(tr('Chiudi','Close'),()=>{if(!busy&&canLeave()){dirty=false;editing=null;redraw(editor)}},false,'x');
      const form=h('form',{class:'stack compact',onSubmit:async e=>{
        e.preventDefault();if(busy||!current())return;
        const id=org,token=request;busy=true;save.disabled=true;cancel.disabled=true;
        const values=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value.trim()]));
        if(Object.values(values).some(v=>!v)){state.textContent=errors('invalid-draft');busy=false;save.disabled=false;cancel.disabled=false;return}
        Object.values(inputs).forEach(input=>{input.disabled=true});
        const payload={schemaVersion:1,id:courseId,version:1,modules:[],sources:{},concepts:[],questions:[],lessons:[],...initial,title:{it:values.titleIt,en:values.titleEn},description:{it:values.descIt,en:values.descEn}};
        try{
          await (editing?await service.saveDraft(id,editing.id,courseId,editing.revision,payload):await service.createDraft(id,courseId,payload));
          if(!same(id,token))return;
          dirty=false;editing=null;redraw(editor,notice(tr('Bozza salvata.','Draft saved.')));await loadDrafts(id,token);
        }catch(e){if(same(id,token))state.textContent=errors(e.code)}
        finally{if(same(id,token)){busy=false;save.disabled=false;cancel.disabled=false;Object.values(inputs).forEach(input=>{input.disabled=false})}}
      }},h('h2',{},row?tr('Modifica dati del corso','Edit course details'):tr('Nuovo corso','New course')),
      field('titleIt',tr('Titolo (italiano)','Title (Italian)'),initial.title?.it),
      field('titleEn',tr('Titolo (inglese)','Title (English)'),initial.title?.en),
      field('descIt',tr('Descrizione (italiano)','Description (Italian)'),initial.description?.it,true),
      field('descEn',tr('Descrizione (inglese)','Description (English)'),initial.description?.en,true),
      state,actions(save,cancel));
      redraw(editor,form);inputs.titleIt.focus();
    }
    function listRow(label,meta,control){return h('div',{class:'list-row'},h('div',{class:'stack compact'},h('strong',{},label),h('span',{class:'small muted'},meta)),control)}
    async function loadDrafts(id,token,offset=0){
      if(!same(id,token))return;
      newDraft.disabled=true;redraw(draftList,notice(tr('Caricamento bozze…','Loading drafts…')));
      try{
        const rows=await service.listDrafts(id,offset);
        if(!same(id,token))return;
        const open=async row=>{
          if(busy||!canLeave()||!same(id,token))return;
          busy=true;const item=++draftOpen;
          try{const loaded=await service.loadDraft(id,row.id);if(same(id,token)&&item===draftOpen){busy=false;openForm(loaded,true)}}
          catch(e){if(same(id,token)&&item===draftOpen)editor.append(notice(errors(e.code),true))}
          finally{if(same(id,token))busy=false}
        };
        redraw(draftList,rows.length?rows.map(row=>listRow(loc(row.title)||row.course_id,tr('Revisione ','Revision ')+row.revision,btn(tr('Apri','Open'),()=>open(row),false,'pencil'))):notice(tr('Nessuna bozza.','No drafts.')),
          actions(offset>0?btn(tr('Indietro','Previous'),()=>loadDrafts(id,token,offset-50)):null,rows.length===50?btn(tr('Avanti','Next'),()=>loadDrafts(id,token,offset+50)):null));
        newDraft.disabled=false;
      }catch(e){if(same(id,token))redraw(draftList,notice(errors(e.code),true),btn(tr('Riprova','Retry'),()=>loadDrafts(id,token,offset)))}
    }
    let draftOpen=0;
    async function loadVersions(id,token,offset=0){
      if(!same(id,token))return;
      redraw(releaseList,notice(tr('Caricamento versioni…','Loading versions…')));
      try{
        const rows=await service.listVersions(id,offset);
        if(!same(id,token))return;
        redraw(releaseList,rows.length?rows.map(row=>listRow(loc(row.title)||row.course_id,'v'+row.course_version+' · '+({published:tr('Pubblicato','Published'),draft:tr('Importato in bozza','Imported draft'),archived:tr('Archiviato','Archived')}[row.status]||row.status),null)):notice(tr('Nessuna versione disponibile.','No versions available.')),
          actions(offset>0?btn(tr('Indietro','Previous'),()=>loadVersions(id,token,offset-50)):null,rows.length===50?btn(tr('Avanti','Next'),()=>loadVersions(id,token,offset+50)):null));
      }catch(e){if(same(id,token))redraw(releaseList,notice(errors(e.code),true),btn(tr('Riprova','Retry'),()=>loadVersions(id,token,offset)))}
    }
    function choose(id){
      org=id;const token=++request;draftOpen++;editing=null;dirty=false;busy=false;
      redraw(editor);loadDrafts(id,token);loadVersions(id,token);
    }
    async function start(){
      try{
        const access=await service.access();if(!current())return;
        const select=h('select',{id:'teacher-organization',onChange:e=>{if(busy||!canLeave()){e.target.value=org;return}choose(e.target.value)}},access.organizations.map(o=>h('option',{value:o.id},o.name)));
        redraw(body,h('label',{class:'stack compact',for:'teacher-organization'},tr('Organizzazione','Organization'),select),
          h('div',{class:'section-head'},h('h2',{},tr('Corsi','Courses')),newDraft),
          h('h3',{},tr('Bozze','Drafts')),draftList,editor,h('h3',{},tr('Versioni del catalogo','Catalogue versions')),releaseList);
        choose(access.organizations[0].id);
      }catch(e){if(current())redraw(body,notice(errors(e.code),true),btn(tr('Riprova','Retry'),start))}
    }
    start();return view;
  }
  return {render,leave,canLeave,isDirty:()=>dirty};
}

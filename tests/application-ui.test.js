import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createApplicationUI} from '../src/application-ui.js';
import {createReaderFrame} from '../src/reader-frame.js';
import {applicationUIRegistry,galleryComponents,specializedExceptions} from '../src/application-ui-registry.js';
import {DIDACTIC_SURFACES,MANAGEMENT_SCOPE,GEOMETRY_EXCLUSIONS} from '../src/management-scope.js';
const h=(tag,attrs={},...children)=>({tag,attrs,children:children.flat(Infinity).filter(x=>x!=null&&x!==false)});
const icon=n=>h('i',{'data-lucide':n,'aria-hidden':'true'});
const ui=createApplicationUI({h,icon,t:k=>k==='back'?'Indietro':k});
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('canonical constructors retain native commands, explicit icons and existing CSS variants',()=>{
 const fn=()=>{};const b=ui.btn('Salva',fn,true,'save',{disabled:true});assert.equal(b.tag,'button');assert.equal(b.attrs.type,'button');assert.equal(b.attrs.onClick,fn);assert.equal(b.attrs.disabled,true);assert.match(b.attrs.class,/primary/);assert.equal(b.children[0].attrs['data-lucide'],'save');
 const c=ui.command('Pubblica',fn,true,'upload');assert.equal(c.attrs.class,'btn teacher-command primary');
 const l=ui.link('Apri','courses','book-open');assert.equal(l.attrs.href,'#courses');
 const p=ui.heading('Impostazioni','home');assert.equal(p.children[0].children[0].attrs.class,'btn teacher-command back-link');assert.equal(p.children[1].tag,'h1');
 let called;const adapted=createApplicationUI({h,icon,buttonFactory:(...args)=>{called=args;return 'adapter'}});assert.equal(adapted.command('Salva',fn,true,'save'),'adapter');assert.equal(called[4].class,'btn teacher-command primary');
});
test('fields preserve control identity, native labels, explicit variants and selected options',()=>{
 const input=h('input',{type:'text'});const field=ui.field('Titolo',input);assert.equal(field.tag,'label');assert.equal(field.children[1],input);
 const linked=ui.field('Nome',input,{variant:'linked',id:'name'});assert.equal(input.id,'name');assert.equal(linked.children[0].attrs.for,'name');
 assert.equal(ui.field('D',input,{variant:'builder',multiline:true}).attrs.class,'teacher-builder-field teacher-course-description');
 assert.equal(ui.field('D',input,{variant:'homework'}).attrs.class,'homework-field');assert.throws(()=>ui.field('D',input,{variant:'unknown'}));assert.throws(()=>ui.field('D',input,{variant:'linked'}));
 const select=ui.choice([['a','A'],['b','B']],'b');assert.equal(select.children[0].attrs.selected,false);assert.equal(select.children[1].attrs.selected,true);
});
test('search and explicit loading state preserve semantics, never confuse errors with pending',()=>{
 const search=h('input',{type:'search'});search.value='  test ';let query=null,prevented=false;const form=ui.searchControl(search,{submitLabel:'Cerca',onSubmit:v=>query=v});assert.equal(form.tag,'form');assert.equal(form.attrs.role,'search');form.attrs.onSubmit({preventDefault:()=>prevented=true});assert.equal(query,'test');assert.equal(prevented,true);assert.equal(form.children[1],search);
 assert.equal(ui.searchControl(search).tag,'div');assert.equal(ui.notice('Pending',false,'page').attrs['data-load-scope'],'page');assert.equal(ui.notice('Error',true,'page').attrs['data-load-scope'],null);assert.equal(ui.notice('Error',true).attrs.role,'alert');
});
test('management frame reuses exact Reader visual frame and does not change content type',()=>{
 const frame=createReaderFrame({h});const c=h('p',{},'Test');const section=ui.teacherSection(frame.readerHeader,frame.readerDocument,'Dati',c,'Subtitle');
 assert.equal(section.attrs.class,'lesson-document reader-step teacher-reader-section');assert.equal(section.children[0].attrs.class,'reader-step-header');assert.equal(section.children[1].children[0],c);
 const row=ui.catalogueRow('book-open','Course','12 lessons',ui.btn('Apri',()=>{}));assert.equal(row.tag,'article');assert.equal(row.attrs.class,'personal-catalogue-row');assert.equal(row.children[1].children[0].tag,'h3');
});
test('registry records actual sources, variants and explicit specialized backlog',()=>{
 assert.equal(new Set(applicationUIRegistry.map(c=>c.id)).size,applicationUIRegistry.length);
 for(const c of applicationUIRegistry){assert.ok(existsSync(new URL('../'+c.source,import.meta.url)),c.source);assert.ok(existsSync(new URL('../'+c.style,import.meta.url)),c.style);assert.ok(c.variants.length);assert.ok(['shared','style','specialized'].includes(c.status))}
 assert.equal(galleryComponents.length,applicationUIRegistry.length);assert.ok(specializedExceptions.length>=4);for(const c of specializedExceptions)assert.ok(existsSync(new URL('../'+c.source,import.meta.url)),c.source);
 assert.equal(new Set(DIDACTIC_SURFACES).size,DIDACTIC_SURFACES.length);assert.match(MANAGEMENT_SCOPE,/body\[data-management-ui=true\]/);assert.ok(DIDACTIC_SURFACES.includes('[data-didactic-surface]'));assert.ok(GEOMETRY_EXCLUSIONS.includes('.diagram-inline-text'));
});
test('canonical ownership: migrated views cannot silently reintroduce the removed duplicate constructors',()=>{
 const app=read('src/app.js');assert.match(app,/createApplicationUI\(\{t\}\)/);assert.doesNotMatch(app,/function h\(tag,attrs|const btn=\(label,fn,primary|const heading=\(name,back|function readerHeader\(title/);
 for(const p of ['course-personal-ui','teacher-workspace-ui','question-bank-view','homework-cloud-ui','wiki-cloud-ui','calendar-ui','supabase-auth-ui'])assert.match(read('src/'+p+'.js'),/import \{createApplicationUI\} from/);
 for(const p of ['teacher-workspace-ui','question-bank-view'])assert.doesNotMatch(read('src/'+p+'.js'),/const notice=.*=>h\('p',\{class:'small muted',role:/);
 assert.doesNotMatch(read('src/course-personal-ui.js'),/function catalogueRow\(|function catalogueSection\(|class:'search-box'/);
 assert.doesNotMatch(read('src/homework-cloud-ui.js'),/const teacherRow=.*=>h\('div',\{class:'list-row teacher-action-row'/);
 assert.doesNotMatch(read('src/wiki-cloud-ui.js'),/const button=.*=>h\('button',\{type:'button',class:'btn'/);
 assert.doesNotMatch(read('src/supabase-auth-ui.js'),/createElementNS\(/);
});
test('technical gallery is built separately and never linked into learner routes',()=>{
 assert.match(read('design-system.html'),/connect-src 'none'/);assert.match(read('design-system.html'),/noindex,nofollow/);
 assert.doesNotMatch(read('src/app.js'),/design-system\.html|ui-gallery/);
 assert.match(read('scripts/build.mjs'),/dist\/design-system\.html/);
 assert.doesNotMatch(read('index.html'),/design-system-gallery\.css/);
 assert.doesNotMatch(read('src/design-system-gallery.js'),/localStorage|sessionStorage|createPortalClient|\.rpc\(/);
});

test('icon-only, tag and progress contracts retain labels, native state and classes',()=>{const b=ui.iconButton('Edit','pencil',()=>{}, {disabled:true});assert.equal(b.attrs['aria-label'],'Edit');assert.equal(b.attrs.title,'Edit');assert.equal(b.attrs.disabled,true);assert.equal(b.children[0].attrs['data-lucide'],'pencil');assert.throws(()=>ui.iconButton('','pencil',()=>{}));assert.equal(ui.tag('OPEM').attrs.class,'personal-course-tag');assert.equal(ui.progress(3,10,'Progress').attrs.max,10);assert.equal(ui.progress(3,10,'Progress').attrs.value,3)});

test('native select and contextual search preserve consumer-specific attributes and handlers',()=>{
 let next=null;const change=e=>next=e.target.value;
 const select=ui.choice([['a','A'],['b','B']],undefined,{class:'settings-select','aria-label':'Filter',onChange:change});
 assert.equal(select.attrs.class,'settings-select');assert.equal(select.attrs['aria-label'],'Filter');assert.equal(Object.hasOwn(select.children[0].attrs,'selected'),false);select.attrs.onChange({target:{value:'b'}});assert.equal(next,'b');
 const input=h('input',{type:'search'});input.value='  Query  ';const form=ui.searchControl(input,{className:'search-box wiki-search',submitLabel:'Search',onSubmit:v=>next=v});
 assert.equal(form.attrs.class,'search-box wiki-search');assert.equal(form.attrs.role,'search');form.attrs.onSubmit({preventDefault(){}});assert.equal(next,'Query');assert.equal(form.children[1],input);
});
test('active Studio and Wiki consume the canonical field, search and choice contracts',()=>{
 const studio=read('src/studio.js'),wiki=read('src/wiki-ui.js'),practice=read('src/shared-practice.js');
 assert.match(studio,/appUI\.choice\(options,undefined/);assert.match(studio,/appUI\.field\(name,el\)/);assert.doesNotMatch(studio,/return h\('label',\{class:'field'\},name,el\)/);
 assert.match(wiki,/ui\.searchControl\(q,\{/);assert.match(wiki,/ui\.choice\(options,undefined/);assert.match(wiki,/ui\.iconButton\(label,ico,fn,options\)/);assert.match(wiki,/updateCommandLabel\(book,/);
 assert.match(practice,/const \{notice\}=createApplicationUI/);assert.doesNotMatch(practice,/const notice=.*=>h\('p',\{class:'small muted',role:/);
 assert.match(read('scripts/ui-inventory.mjs'),/registry:applicationUIRegistry,specializedExceptions,files:rows/);
});

test('settings rows and toggles share native labels, values, callbacks and domain CSS classes',()=>{
 const attrsOf={},control={setAttribute:(k,v)=>attrsOf[k]=v};const filter=ui.settingRow('Topic',control,{filter:true});assert.equal(filter.tag,'label');assert.equal(filter.attrs.class,'settings-row wiki-filter-field');assert.equal(filter.children[1],control);assert.equal(attrsOf['aria-label'],'Topic');const named=ui.settingRow('Type',control,{filter:true,accessibleLabel:'Entry type'});assert.equal(named.children[0].children[0],'Type');assert.equal(attrsOf['aria-label'],'Entry type');
 const mockH=(tag,attrs={},...children)=>{const n=h(tag,attrs,...children);n.setAttribute=(k,v)=>n.attrs[k]=v;return n};const shared=createApplicationUI({h:mockH,icon});let changed=null;const row=shared.settingToggle('Contrast',true,v=>changed=v);const wrap=row.children[1],input=wrap.children[0];assert.equal(row.attrs.class,'settings-row');assert.equal(input.attrs.type,'checkbox');assert.equal(input.attrs.checked,true);assert.equal(input.attrs['aria-label'],'Contrast');assert.equal(wrap.children[1].attrs['aria-hidden'],'true');input.attrs.onChange({target:{checked:false}});assert.equal(changed,false);
});
test('settings and Wiki editor use the same application constructors',()=>{
 const app=read('src/app.js'),wiki=read('src/wiki-ui.js'),editor=read('src/wiki-editor.js');
 assert.match(app,/const field=settingRow;/);assert.match(app,/settingToggle\(label,state\[key\]===true/);assert.doesNotMatch(app,/class:"settings-switch-track"/);assert.match(wiki,/ui\.settingRow\(label,el,\{filter:true,accessibleLabel:el\.getAttribute\('aria-label'\)\|\|label\}\)/);
 assert.match(editor,/ui\.field\(label,el,\{variant:'wrapped'\}\)/);assert.match(editor,/ui\.choice\(options,undefined/);assert.match(editor,/ui\.iconButton\(label,ico,fn,attrs\)/);assert.match(editor,/ui\.btn\(label,fn,primary,ico,attrs\)/);
});

test('Course commands share one constructor; only header contrast and alignment are contextual',()=>{
 const fn=()=>{};const preview=ui.command('Anteprima',fn,false,'eye'),publish=ui.command('Pubblica',fn,false,'upload'),edit=ui.command('Modifica',fn,false,'pencil');
 assert.equal(preview.attrs.class,publish.attrs.class);assert.equal(edit.attrs.class,publish.attrs.class);
 const header=ui.headerCommand('Modifica',fn,'pencil');assert.equal(header.attrs.class,ui.command('Modifica',fn,false,'pencil').attrs.class);assert.equal(header.attrs['data-expand-command'],'true');assert.equal(header.attrs['aria-label'],'Modifica');
 const save=ui.submitCommand('Salva','save');assert.equal(save.attrs.type,'submit');assert.equal(save.attrs.onClick,null);assert.match(save.attrs.class,/primary/);
 const row=ui.endActions(preview,publish,save);assert.match(row.attrs.class,/actions-end/);assert.deepEqual(row.children,[preview,publish,save]);
 const css=read('styles/app.css');assert.doesNotMatch(css,/\.programme-edit-command|\.teacher-workspace \.teacher-command:not\(\.primary\):not\(\.back-link\)/);assert.match(css,/\.actions\.actions-end\{justify-content:flex-end/);
 const personal=read('src/course-personal-ui.js'),editor=read('src/teacher-workspace-ui.js');assert.doesNotMatch(personal,/ui\.headerCommand\(tr\('Modifica'/);assert.match(personal,/programmeModeCommand\(c\)/);assert.match(personal,/ui\.headerCommand\(label,\(\)=>\{/);assert.match(personal,/'data-expand-stable':'true'/);assert.match(personal,/editing\?'save':'notebook-pen'/);assert.match(editor,/ui\.headerCommand\(tr\('Aggiungi modulo'/);assert.match(personal,/ui\.endActions\(latest\?action\(tr\('Anteprima'/);assert.match(editor,/publicationCheck,modules,h\('footer',\{class:'teacher-builder-footer'\},state,ui\.endActions\(publishDraft,save\)\)/);
});

test('management and authoring toolbar adapters delegate to canonical buttons',()=>{
 for(const p of ['studio-rich.js','studio-visual.js','diagram-editor.js','live-cloud-ui.js']){const source=read('src/'+p);assert.match(source,/createApplicationUI\(\{h,icon\}\)/);assert.match(source,/ui\.iconButton\(/)}
 const header=ui.headerTextCommand('Aggiungi modulo',()=>{},'plus');assert.equal(header.attrs.class,'btn teacher-command');assert.equal(header.attrs['data-expand-command'],'false');assert.equal(header.attrs.class,ui.headerCommand('Aggiungi modulo',()=>{},'plus').attrs.class);
 const css=read('styles/app.css');assert.doesNotMatch(css,/\.teacher-detail \.actions \.btn\[aria-label\]/);assert.doesNotMatch(css,/\.teacher-workspace \.teacher-builder-section-head \.teacher-command/);
});

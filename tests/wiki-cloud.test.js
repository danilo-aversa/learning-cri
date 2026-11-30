import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogueFromRows,makeWikiPayload,normalizeCloudPayload,createWikiCloud} from '../src/wiki-cloud.js';
import {buildWiki} from '../src/wiki-core.js';
import {createWikiSearch} from '../src/wiki-search.js';
const org='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',uid='33333333-3333-4333-8333-333333333333';
const entry=(n,key,organization_id=org)=>({id:'44444444-4444-4444-8444-'+String(n).padStart(12,'0'),organization_id,entry_key:key});
const bi=s=>({it:s,en:s}),source=(file='qa.pdf')=>({title:bi('Fonte'),file,pages:'1'});
const payload=(s='Voce',file='qa.pdf')=>({title:bi(s),text:bi('Definizione'),source:'s',sources:{s:source(file)},wiki:{type:'legal'}});
const rev=(e,n,status='draft',p=payload())=>({id:'55555555-5555-4555-8555-'+String(n+Number(e.id.slice(-3))*100).padStart(12,'0'),entry_id:e.id,organization_id:e.organization_id,revision:n,status,updated_at:'2026-11-30T12:00:00Z',payload:p});
test('published catalogue selects the latest published revision, never a draft or another organization',()=>{
 const a=entry(1,'a'),b=entry(2,'b'),c=entry(3,'c',other),r=[rev(a,1,'published',payload('Prima')),rev(a,2,'published',payload('Seconda')),rev(a,3,'draft',payload('Bozza')),rev(b,1),rev(c,1,'published')];
 const pub=catalogueFromRows(org,[a,b,c],r);assert.deepEqual(pub.course.concepts.map(c=>c.title.it),['Seconda']);assert.equal(pub.rows.get('a').revision,2);
 const staff=catalogueFromRows(org,[a,b,c],r,{publishedOnly:false});assert.equal(staff.course.concepts.length,2);assert.equal(staff.rows.get('a').revision,3);
 assert.equal(createWikiSearch(buildWiki(pub.course),'it')({q:'seconda'})[0].id,'a');
});
test('conflicting source snapshots stay isolated and keep citations valid',()=>{
 const a=entry(1,'a'),b=entry(2,'b'),p=payload('B','different.pdf');p.wiki.citations=[{sourceId:'s',locator:'Art. 1'}];
 const cat=catalogueFromRows(org,[a,b],[rev(a,1,'published'),rev(b,1,'published',p)]);assert.equal(cat.bad.length,0);
 const [first,second]=cat.course.concepts;assert.notEqual(first.source,second.source);assert.equal(cat.course.sources[first.source].file,'qa.pdf');assert.equal(cat.course.sources[second.source].file,'different.pdf');assert.equal(second.wiki.citations[0].sourceId,second.source);
});
test('invalid cloud content is excluded and unsafe Reader links rejected',()=>{
 const a=entry(1,'a'),b=entry(2,'b'),p=payload();p.wiki.blocks=[{id:'p',type:'rich',content:{it:[{text:'X',href:'javascript:alert(1)'}],en:[{text:'X'}]}}];
 assert.throws(()=>normalizeCloudPayload(p,[{id:'a'}],'a',1));
 const cat=catalogueFromRows(org,[a,b],[rev(a,1,'published',p),rev(b,1,'published')]);assert.deepEqual(cat.bad,['a']);assert.equal(cat.course.concepts.length,1);
});
test('saving a draft includes only sources actually referenced and preserves revision identity',()=>{
 const a=entry(1,'a'),cat=catalogueFromRows(org,[a],[rev(a,1,'published')]);cat.course.sources.extra=source('other.pdf');
 const c=cat.course.concepts[0],p=makeWikiPayload(c.title,c.text,c.wiki,c.source,cat.course,c.id,2);assert.deepEqual(Object.keys(p.sources),['s']);assert.equal(p.wiki.revision,2);
});
function mock({role='teacher',switchAccount=false,stale=false}={}){
 const a=entry(1,'a'),b=entry(2,'b'),rows={cri_memberships:[{organization_id:org,user_id:uid,role,active:true}],cri_organizations:[{id:org,name:'QA'}],cri_wiki_entries:[a,b],cri_wiki_revisions:[rev(a,1,'published'),rev(a,2),rev(b,1)],cri_wiki_bookmarks:[{user_id:uid,organization_id:org,entry_id:a.id}],cri_course_versions:[{organization_id:org,course_id:'qa',course_version:1,title:bi('QA'),status:'draft'}],cri_wiki_course_refs:[{organization_id:org,course_id:'qa',course_version:1,concept_id:'local-a',entry_id:a.id,pinned_revision_id:null}]};
 const calls=[];let auth=0;
 const client={auth:{getUser:async()=>({data:{user:{id:switchAccount&&auth++>0?other:uid,email_confirmed_at:'yes',is_anonymous:false}}}),stopAutoRefresh:async()=>{}},rpc:async(name,args)=>{calls.push(['rpc',name,args]);return {data:name==='cri_wiki_import_course'?1:'revision-id'}},from(table){let data=rows[table]||[],filters=[],op='select',change;
  const q={select(){return q},eq(k,v){calls.push([table,'eq',k,v]);filters.push(r=>r[k]===v);return q},in(k,vs){filters.push(r=>vs.includes(r[k]));return q},order(k,o){data=[...data].sort((a,b)=>{if(a[k]===b[k])return 0;return (a[k]>b[k]?1:-1)*(o?.ascending===false?-1:1)});return q},range(a,b){return Promise.resolve({data:filtered().slice(a,b+1)})},update(p){op='update';change=p;return q},insert(p){op='insert';change=p;return q},delete(){op='delete';return q},then(resolve,reject){calls.push([table,op,change]);return Promise.resolve({data:op==='update'&&stale?[]:op==='select'||op==='update'?filtered():[]}).then(resolve,reject)}};
  function filtered(){let d=data.filter(r=>filters.every(fn=>fn(r)));if(role==='learner'&&table==='cri_wiki_revisions')d=d.filter(r=>r.status==='published');if(role==='learner'&&table==='cri_wiki_entries')d=d.filter(r=>r.entry_key==='a');return d}return q;
 }};
 return {service:createWikiCloud({clientFactory:async()=>client}),calls};
}
test('cloud adapter separates published and editorial snapshots and returns course bindings',async()=>{
 const {service}=mock();const s=await service.read(org,{id:'qa',version:1});assert.equal(s.published.course.concepts.length,1);assert.equal(s.editorial.course.concepts.length,2);assert.equal(s.refs[0].concept_id,'local-a');assert.equal(s.courses.length,1);
});
test('learner receives no editorial catalogue and no import list',async()=>{
 const {service}=mock({role:'learner'});const s=await service.read(org);assert.equal(s.editorial,null);assert.equal(s.courses.length,0);assert.equal(s.published.course.concepts.length,1);
});
test('cloud writes are scoped to organization and optimistic revision timestamp',async()=>{
 const {service,calls}=mock();const s=await service.read(org),r=s.editorial.rows.get('a');await service.update(s,r,{status:'submitted'});assert.ok(calls.some(c=>c[0]==='cri_wiki_revisions'&&c[2]==='updated_at'&&c[3]===r.updated_at));assert.ok(calls.some(c=>c[0]==='cri_wiki_revisions'&&c[2]==='organization_id'&&c[3]===org));await service.bookmark(s,r.entry,true);await service.importCourse(s,s.courses[0]);assert.ok(calls.some(c=>c[0]==='rpc'&&c[1]==='cri_wiki_import_course'&&c[2].p_organization===org));
});
test('stale write and account change reject rather than report success',async()=>{
 const {service}=mock({stale:true});const s=await service.read(org);await assert.rejects(()=>service.update(s,s.editorial.rows.get('a'),{status:'submitted'}),/wiki-conflict/);await assert.rejects(()=>mock({switchAccount:true}).service.read(org),/account-changed/);
});

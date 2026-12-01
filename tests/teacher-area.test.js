import test from 'node:test';
import assert from 'node:assert/strict';
import {teacherSummary,createTeacherNavigation} from '../src/teacher-area-ui.js';
test('Teacher metrics count only active personal courses and their editions',()=>{
 const snapshot={user:'me',courses:[{id:'one',staff:true,archived:false,versions:[{status:'published'}],editions:[{id:'e1'}],draft:{}},{id:'draft',staff:true,archived:false,versions:[],editions:[],draft:{}},{id:'archived',staff:true,archived:true,versions:[{status:'published'}],editions:[{id:'e2'}]},{id:'learner',staff:false,versions:[{status:'published'}],editions:[{id:'e3'}]}],invitations:[{status:'pending',expires_at:'2030-01-01',invited_by:'me',course_uid:'one'},{status:'pending',expires_at:'2030-01-01',invited_by:'me',course_uid:'archived'},{status:'pending',expires_at:'2030-01-01',invited_by:'other',kind:'collaborator'}]};
 const r=teacherSummary(snapshot,[{edition_id:'e1',enrolled:5,waiting:2},{edition_id:'e2',enrolled:99,waiting:99},{edition_id:'e3',enrolled:99,waiting:99}],Date.parse('2026-01-01'));
 assert.deepEqual([r.active,r.editions.size,r.drafts,r.enrolled,r.waiting,r.pending,r.incoming],[1,1,2,5,2,1,1]);
 assert.equal(teacherSummary(snapshot,null).enrolled,null);
});

test('teacher entry uses the existing category stepper with exactly four tool destinations',()=>{
 const h=(tag,attrs,...children)=>({tag,attrs,children:children.flat(Infinity)}),icon=glyph=>h('svg',{'data-icon':glyph}),walk=n=>n&&typeof n==='object'?[n,...n.children.flatMap(walk)]:[];
 const keys=[];const args={h,icon,language:()=>'it',selected:null,onNavigate:key=>keys.push(key)};
 const nav=createTeacherNavigation(args);
 assert.equal(nav.tag,'nav');assert.ok(nav.attrs.class.includes('teacher-area-stepper'));assert.ok(nav.attrs.class.includes('gallery-category-nav'));
 const buttons=walk(nav).filter(n=>n.tag==='button');
 assert.deepEqual(buttons.map(b=>b.attrs['aria-label']),['Corsi','Compiti','Calendario','Enciclopedia']);
 assert.ok(buttons.every(b=>b.attrs.class==='step-tile completed'));
 buttons.forEach(b=>b.attrs.onClick());assert.deepEqual(keys,['courses','homework','calendar','wiki']);
 assert.equal(walk(createTeacherNavigation({...args,homeworkEnabled:false})).filter(n=>n.tag==='button').length,3);
});

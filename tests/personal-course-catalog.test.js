import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('CRI catalogue contains 178 printed codes, two uncoded entries and unofficial option',()=>{
 const sql=read('supabase/seeds/cri_course_catalog_2019.sql');
 const keys=[...sql.matchAll(/^\s*\('([^']+)',/gm)].map(m=>m[1]);
 assert.equal(keys.length,181);assert.equal(new Set(keys).size,181);
 for(const code of ['opem','other','tcri','fcri','cbrn3-6','accesso-cri','tirocinio-gioventu'])assert.ok(keys.includes(code));
 assert.match(sql,/OPEM — Corso per Operatore CRI di attività di Emergenza/);
 assert.match(sql,/Corso non ufficiale/);
});
test('Teacher list has one toolbar, no status pills, persisted tags and accessible contextual actions',()=>{
 const ui=read('src/course-personal-ui.js'),css=read('styles/app.css');
 assert.doesNotMatch(ui,/teacher-course-filter-pills/);
 assert.match(ui,/class:'personal-course-toolbar'/);
 assert.match(ui,/input\),newCourse/);
 assert.match(ui,/required:true,'aria-label':tr\('Corso di riferimento CRI'/);
 assert.match(ui,/typeTag\(c.type_code\)/);
 assert.match(css,/\.personal-course-row:is\(:hover,:focus-within\)/);
 assert.match(css,/@media\(hover:hover\) and \(pointer:fine\)\{\.personal-course-row-action/);
 assert.match(read('src/course-cloud.js'),/cri_personal_create_classified_draft/);
});

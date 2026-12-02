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
test('Shared catalogue separates studying and teaching, with a single contextual creation action',()=>{
 const ui=read('src/course-personal-ui.js'),css=read('styles/app.css'),picker=read('src/course-type-picker.js');
 assert.doesNotMatch(ui,/teacher-course-filter-pills|personal-course-toolbar/);
 assert.match(read('src/application-ui.js'),/const catalogueSection=/);
 assert.match(ui,/createApplicationUI\(\{h,icon,buttonFactory:btn\}\)/);
 assert.match(ui,/catalogueSection\(tr\('Corsi che frequento','Courses I attend'\)/);
 assert.match(ui,/catalogueSection\(tr\('Corsi che gestisco','Courses I manage'\),\[\],actions\(newCourse,archiveControl\)\)/);
 assert.match(ui,/if\(managed.length>5\)/);
 assert.equal((ui.match(/btn\(tr\('Nuovo corso','New course'\)/g)||[]).length,1);
 assert.match(ui,/if\(name&&!type.value\)\{type.focus\(\);return\}/);
 assert.match(picker,/aria-label':label/);
 assert.match(ui,/typePicker\(c.type_code/);
 assert.match(css,/\.personal-catalogue-row:focus-within/);
 assert.match(css,/@media\(hover:hover\) and \(pointer:fine\)\{\.personal-catalogue-row:hover/);
 assert.match(read('src/course-cloud.js'),/cri_personal_create_classified_draft/);
});

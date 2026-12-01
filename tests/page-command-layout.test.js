import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Page back and primary actions share a single rounded command style',()=>{
 const css=read('styles/app.css');
 assert.match(css,/\.btn\.teacher-command,\.btn\.primary,\.btn\.back-link\{border-radius:var\(--br-pill\)\}/);
 assert.match(css,/\.btn\.back-link\{background:var\(--surface\);background-image:none/);
 assert.match(css,/\.page-heading-actions\{display:flex;align-items:center;flex-wrap:wrap/);
 assert.match(css,/\.teacher-workspace \.teacher-command:not\(\.primary\):not\(\.back-link\)/);
 for(const p of ['src/app.js','account.html','src/wiki-ui.js'])assert.match(read(p),/btn teacher-command back-link/);
});
test('Lesson Classroom belongs to the heading actions rather than a separate block',()=>{
 const app=read('src/app.js');
 assert.match(read('src/application-ui.js'),/class:"page-heading-actions screen-only"/);
 assert.match(app,/class:"btn primary teacher-command"\}\);view\.querySelector\("\.page-heading-actions"\)\?\.append\(classroomButton\)/);
 assert.doesNotMatch(app,/view\.prepend\(actions\(btn\("Classroom"/);
 assert.match(read('src/calendar-ui.js'),/action\('Classroom',\(\)=>launchClassroom\(e\.lessons\[0\]\),'presentation',true\)/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Page back and primary actions share a single rounded command style',()=>{
 const css=read('styles/app.css');
 assert.match(css,/\.btn\.teacher-command,\.btn\.primary,\.btn\.back-link\{border-radius:var\(--br-pill\)\}/);
 assert.match(css,/\.btn\.back-link\{background:var\(--surface\);background-image:none/);
 assert.match(css,/\.page-heading-actions\{display:flex;align-items:center;flex-wrap:wrap/);
 assert.doesNotMatch(css,/\.teacher-workspace \.teacher-command:not\(\.primary\):not\(\.back-link\)/);assert.doesNotMatch(css,/\.btn\.header-command\{/);
 for(const p of ['src/app.js','account.html','src/application-ui.js'])assert.match(read(p),/btn teacher-command back-link/);
 // Wiki delegates to the canonical heading passed by the application, not duplicated markup.
 const wiki=read('src/wiki-ui.js');assert.match(wiki,/const pageHeading=heading\(t\('library'\)/);assert.match(wiki,/const articleHeading=heading\(/);
 assert.match(css,/max-inline-size:var\(--page-back-available,none\)/);assert.match(read('src/page-back.js'),/--page-back-available/);
});
test('Lesson Classroom belongs to the heading actions rather than a separate block',()=>{
 const app=read('src/app.js');
 assert.match(read('src/application-ui.js'),/class:"page-heading-actions screen-only"/);
 assert.match(app,/class:"btn teacher-command back-link page-classroom-command","aria-label":"Classroom",title:"Classroom"\}\);view\.querySelector\("\.page-heading-actions"\)\?\.append\(classroomButton\)/);
 assert.match(read("src/page-back.js"),/btn\.classList\.contains\('page-classroom-command'\)\?' page-command-end'/);
 assert.doesNotMatch(app,/view\.prepend\(actions\(btn\("Classroom"/);
 assert.match(read('src/calendar-ui.js'),/action\('Classroom',\(\)=>launchClassroom\(e\.lessons\[0\]\),'presentation',true\)/);
});

test('Course management keeps the canonical page heading mounted and anchors chrome globally',()=>{const course=read('src/course-personal-ui.js'),band=read('src/page-heading-band.js'),css=read('styles/app.css');assert.match(course,/const pageHead=heading\(/);assert.match(course,/updateHeading\(c\)/);assert.doesNotMatch(course,/pageHead\.hidden\s*=/);assert.doesNotMatch(course,/class:'personal-course-detail-heading'/);assert.match(band,/anchor=b\.bottom-/);assert.match(band,/--page-band-shift-y/);assert.match(css,/margin-block-start:var\(--page-band-shift-y,0px\)/);assert.doesNotMatch(css,/\.personal-course-managed>\.page-heading\{display:none/)});

test('Page band fits the original title on a single fixed-height line',()=>{const css=read('styles/app.css'),band=read('src/page-heading-band.js');assert.match(css,/--page-title-min:1\.25rem/);assert.match(css,/block-size:var\(--page-title-row\);font-size:clamp\(var\(--page-title-min\),var\(--page-title-fit,var\(--page-title-size\)\),var\(--page-title-size\)\)/);assert.match(css,/white-space:nowrap;overflow:hidden;text-overflow:ellipsis/);assert.match(band,/fitTitle\(heading\)/);assert.match(band,/title\.title=full/);assert.doesNotMatch(band,/title\.textContent\s*=/);assert.match(read('src/app.js'),/return stack\(title,banner,content\)/)});

test('Header commands share one constructor and one compact pill geometry',()=>{const ui=read('src/application-ui.js'),css=read('styles/app.css'),app=read('src/app.js'),programme=read('src/course-programme-ui.js');assert.match(ui,/headerTextCommand=.*=>headerCommand\(/);assert.match(css,/\.command-expand-slot\{[^}]*block-size:var\(--target\)/);assert.doesNotMatch(css,/\.btn\.header-command\{/);assert.match(css,/\.teacher-module-head\{border-radius:calc\(var\(--br-standard\) - var\(--stroke\)\) calc\(var\(--br-standard\) - var\(--stroke\)\) 0 0\}/);assert.match(programme,/personal-program-classification'\}\),field\(tr\('Titolo del corso'/);assert.match(app,/nav\.insertBefore\(teacherControl,nav\.querySelector\('#header-settings'\)\)/)});

test('Simple management Reader headers share a fixed row and the page title fitter',()=>{const css=read('styles/app.css'),band=read('src/page-heading-band.js'),personal=read('src/course-personal-ui.js');assert.match(css,/--management-header-title-min:1\.25rem/);assert.match(css,/block-size:calc\(var\(--management-header-row\) \+ 2 \* var\(--management-header-padding\)\)/);assert.match(css,/font-size:clamp\(var\(--management-header-title-min\),var\(--page-title-fit,var\(--reader-header-title-size\)\),var\(--reader-header-title-size\)\)/);assert.match(band,/fitTitle\(host,sectionTitle,true\)/);assert.match(personal,/teacher-reader-section teacher-questions-section/);assert.doesNotMatch(personal,/Modifica nel Teaching Studio|Domande del programma selezionato/)});

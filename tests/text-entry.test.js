import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isManagementPage} from '../src/management-ui.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Shared management field stylesheet loads last in all entry points',()=>{
 for(const page of ['index.html','account.html','live-phone.html','supabase-check.html']){
  const links=[...read(page).matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map(m=>m[0]);
  assert.match(links.at(-1),/href="\.\/styles\/text-entry\.css\?v=[^"]+"/);
 }
 assert.match(read('scripts/build.mjs'),/cp\('styles\/text-entry\.css','dist\/styles\/text-entry\.css'\)/);
 assert.match(read('supabase-check.html'),/<body data-management-ui="true">/);
});
test('Quiet text fields and dropdowns are limited to management, never learning routes or embedded previews',()=>{
 const css=read('styles/text-entry.css');
 for(const route of ['teacher','teacher-studio','calendar','settings','wiki-cloud','homework-cloud-document','assessment-bank','live'])assert.ok(isManagementPage(route));
 for(const route of ['lesson','quiz','practice','assessment','assessment-run','assessment-result','homework-cloud-run','present','print-lesson','teacher-preview','teacher-studio-preview','studio-preview','reader-gallery','studio-gallery','classroom'])assert.ok(!isManagementPage(route),route);
 for(const line of css.split('\n').filter(l=>l.trim().startsWith(':'))) {
  assert.match(line,/:is\(body\[data-management-ui=true\],#app \[data-management-ui=true\]\)/);
  assert.match(line,/:not\(:where\(\.reader-stage \*/);
  assert.match(line,/\.inline-quiz \*/);assert.match(line,/\.live-preview \*/);assert.match(line,/\.studio-slide-preview-frame \*/);assert.match(line,/\.reader-visual:not\(\.studio-visual-editor\) \*/);assert.match(line,/\.live-slide-measure \*/);assert.match(line,/\.gallery-specimen-preview \*/);
 }
 assert.equal(isManagementPage('future-lesson'),false);
 assert.match(read('src/app.js'),/document\.body\.dataset\.managementUi=String\(isManagementPage\(root\.dataset\.page\)\)/);
 for(const page of ['account.html','live-phone.html'])assert.match(read(page),/<body[^>]*data-management-ui="true"/);
 assert.match(read('src/classroom-ui.js'),/if\(!attempt\)view\.setAttribute\('data-management-ui','true'\)/);
});
test('Dropdowns retain native affordances, contextual search owns one border and focus, errors and contrast remain visible',()=>{
 const css=read('styles/text-entry.css');
 assert.match(css,/appearance:auto/);assert.match(css,/select:not\(\[multiple\]\):not\(\[size\]:not\(\[size='1'\]\)\)/);assert.match(css,/\.cri-type-picker>summary/);
 assert.match(css,/@media \(hover:hover\) and \(pointer:fine\) and \(forced-colors:none\)/);
 assert.match(css,/:root:not\(\[data-contrast=high\]\)/);
 assert.match(css,/:not\(:is\(:hover,:focus,:open,\[aria-invalid=true\],:user-invalid\)\)/);
 assert.match(css,/border-color:var\(--error\)/);assert.match(css,/border-color:ButtonText/);
 assert.match(css,/outline:var\(--focus-width\) solid var\(--focus-ring\)/);
 assert.match(css,/\.calendar-source-select select/);
 assert.doesNotMatch(css,/\[type=(checkbox|radio|file|range|date)\]/);
});

test('Text entry uses shared neutral hover and softer edit fill; keyboard and validation stay explicit',()=>{
 const css=read('styles/text-entry.css'),controls=read('src/management-controls.js');
 assert.match(css,/--field-hover-fill:color-mix\(in srgb,currentColor 9%,transparent\)/);
 assert.match(css,/--field-focus-fill:color-mix\(in srgb,currentColor 5%,transparent\)/);
 assert.match(css,/background-color:var\(--field-hover-fill\)/);
 assert.match(css,/background-color:var\(--field-focus-fill\)/);
 assert.match(css,/\[data-keyboard-navigation=true\]/);
 assert.match(controls,/event.key==='Tab'/);
});

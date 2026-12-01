import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Text entry stylesheet is shared by all entry points and copied by the build',()=>{
 for(const page of ['index.html','account.html','live-phone.html','supabase-check.html']){
  const links=[...read(page).matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map(m=>m[0]);
  assert.match(links.at(-1),/styles\/text-entry\.css\?v=2/);
 }
 assert.match(read('scripts/build.mjs'),/cp\('styles\/text-entry\.css','dist\/styles\/text-entry\.css'\)/);
});
test('Quiet borders are limited to text controls on fine-pointer devices; focus, errors and contrast stay visible',()=>{
 const css=read('styles/text-entry.css');
 assert.match(css,/@media \(hover:hover\) and \(pointer:fine\) and \(forced-colors:none\)/);
 assert.match(css,/:root:not\(\[data-contrast=high\]\)/);
 assert.match(css,/:not\(:is\(:hover,:focus,\[aria-invalid=true\],:user-invalid\)\)/);
 assert.match(css,/border-color:var\(--error\)/);
 assert.match(css,/border-color:ButtonText/);
 assert.match(css,/\.search-box,\.cri-type-search\) input:not\(:where\([^\n]+\)\)\{\s*border:0/);
 assert.match(css,/outline:var\(--focus-width\) solid var\(--focus-ring\)/);
 assert.doesNotMatch(css,/\[type=(checkbox|radio|file|range|date)\]/);
});

test('Dropdown triggers share quiet borders without removing native dropdown affordances',()=>{
 const css=read('styles/text-entry.css');
 assert.match(css,/select:not\(\[multiple\]\):not\(\[size\]:not\(\[size='1'\]\)\)/);
 assert.match(css,/\.cri-type-picker>summary/);
 assert.match(css,/\.calendar-source-select:has\(select\)/);
 assert.match(css,/\.cri-type-picker\[open\]>summary/);
 assert.match(css,/:not\(:is\(:hover,:focus,:open,\[aria-invalid=true\],:user-invalid\)\)/);
 assert.doesNotMatch(css,/appearance\s*:\s*none/);
 assert.match(css,/:is\(option,optgroup\)\{background-color:var\(--surface\)/);
});
test('Every field rule excludes rendered lesson and slide content while allowing authoring UI',()=>{
 const css=read('styles/text-entry.css');
 for(const line of css.split('\n').filter(l=>l.trimStart().startsWith(':root')||l.startsWith(':where(select'))){
  assert.match(line,/\.lesson-view:not\(\.wiki-index,\.wiki-article,\.wiki-editor\) \.lesson-document \*/);
  assert.match(line,/\.reader-visual:not\(\.studio-visual-editor\) \*/);
  assert.match(line,/\.live-slide \*/);
  assert.match(line,/\.live-slide-measure \*/);
  assert.match(line,/\.gallery-specimen-preview \*/);
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Classroom phone has its own styling, loaded before specialised live controls',()=>{
 const html=read('live-phone.html');
 assert.match(html,/class="live-phone-document"/);
 assert.match(html,/class="live-phone-header"/);
 assert.doesNotMatch(html,/account\.css|class="account(?:\s|")/);
 const links=[...html.matchAll(/href="\.\/styles\/([^"?]+)/g)].map(m=>m[1]);
 assert.deepEqual(links,['tokens.css','live-phone.css','live-cloud.css','text-entry.css']);
 assert.match(read('scripts/build-cloud.mjs'),/cp\('styles\/live-phone\.css','dist\/styles\/live-phone\.css'\)/);
});
test('Phone layout restores baseline, primary navigation, hidden states and body-level dialogs',()=>{
 const css=read('styles/live-phone.css'),live=read('styles/live-cloud.css');
 for(const pattern of [/box-sizing:border-box/,/font:var\(--font-body\)/,/margin-inline:auto/,/\.live-phone-header\{display:flex/,/\.live-phone-body \[hidden\]\{display:none!important/,/button\.primary\{background:var\(--accent\)/,/\.live-mobile-nav button\{min-inline-size:0/,/\.live-pair-dialog\{box-sizing:border-box/,/env\(safe-area-inset-left\)/])assert.match(css,pattern);
 assert.match(live,/\.live-mobile-nav\{position:fixed;bottom:0/);
 assert.match(live,/#laser-pad\{position:relative;overflow:hidden;aspect-ratio:16\/9/);
});

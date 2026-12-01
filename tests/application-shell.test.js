import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commandLabel,updateCommandLabel,createPortalHeader} from '../src/application-shell.js';
test('native hints supplement an explicit accessible name and support localized updates',()=>{
 assert.deepEqual(commandLabel('Save'),{'aria-label':'Save',title:'Save'});assert.deepEqual(commandLabel('Save','Save the current draft'),{'aria-label':'Save',title:'Save the current draft'});
 assert.throws(()=>commandLabel(' '));
 const attrs=new Map();let writes=0;const node={getAttribute:k=>attrs.get(k)??null,setAttribute(k,v){writes++;attrs.set(k,v)},hasAttribute:k=>attrs.has(k),removeAttribute:k=>attrs.delete(k)};
 updateCommandLabel(node,'Salva');updateCommandLabel(node,'Salva');assert.equal(writes,2);
 updateCommandLabel(node,'Save',null);assert.equal(attrs.get('aria-label'),'Save');assert.equal(attrs.has('title'),false);
});
test('portal and static Account use the same shell while retaining independent routes and label identity',()=>{
 const h=(tag,attrs,...children)=>({tag,attrs,children}),nav=h('nav',{class:'header-actions'});
 const app=createPortalHeader(h,{brandLabel:'Learning',nav}),account=createPortalHeader(h,{brandLabel:'Formazione',nav,brandHref:'./',brandId:'portal-link',brandLabelAttrs:{'data-label':'brand'}});
 assert.deepEqual(app.attrs,account.attrs);assert.deepEqual(app.children[0].attrs,account.children[0].attrs);
 const brand=x=>x.children[0].children[0];assert.deepEqual(brand(app).children[0],brand(account).children[0]);
 assert.equal(brand(app).attrs.href,'#home');assert.equal(brand(account).attrs.href,'./');
 assert.equal(account.children[0].children[1],nav);
 const html=readFileSync(new URL('../account.html',import.meta.url),'utf8');assert.match(html,/class="top-inner flex items-center justify-between"/);assert.match(html,/id="portal-link"/);
});
test('standalone controls and dynamic app use the shared command name contract',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 for(const p of ['app','live-cloud-phone','live-cloud-ui','supabase-auth-ui'])assert.match(read('src/'+p+'.js'),/import .*updateCommandLabel.* from '.\/application-shell\.js/);
 assert.match(read('package.json'),/sync-account-header\.mjs/);
 assert.match(read('src/application-ui.js'),/createPortalHeader\(h,\{brandLabel,nav\}\)/);
});

test('viewport scrollbar compensation belongs only to the actual portal frame',()=>{
 const css=readFileSync(new URL('../styles/app.css',import.meta.url),'utf8');
 assert.doesNotMatch(css, /#app\s+:is\(\.top-inner,\.shell,\.footer\)/);
 assert.match(css, /#app>:is\(\.shell,\.footer\)/);
 assert.match(css, /#app>\.topbar>\.top-inner/);
});

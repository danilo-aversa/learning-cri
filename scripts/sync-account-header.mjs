import {readFileSync,writeFileSync} from 'node:fs';
import {createPortalHeader} from '../src/application-shell.js';
// Generate only the shared shell around Account's own static navigation.
// This avoids post-load replacement/flicker and does not change login or form markup.
const path=new URL('../account.html',import.meta.url),html=readFileSync(path,'utf8');
const found=html.match(/<header class="topbar screen-only">[\s\S]*?<\/header>/);
if(!found)throw Error('Account header not found');
const nav=found[0].match(/<nav class="header-actions"[\s\S]*?<\/nav>/);
if(!nav)throw Error('Account navigation not found');
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const h=(tag,attrs,...children)=>({tag,attrs,children});
const raw={raw:nav[0]};
function serialize(node){
 if(typeof node==='string')return escape(node);
 if(node===raw)return node.raw;
 const attrs=Object.entries(node.attrs).filter(([,v])=>v!==null&&v!==undefined).map(([k,v])=>' '+k+'="'+escape(v)+'"').join('');
 const start='<'+node.tag+attrs+'>';
 return node.tag==='img'?start:start+node.children.map(serialize).join('')+'</'+node.tag+'>';
}
const generated=serialize(createPortalHeader(h,{brandLabel:'Formazione',nav:raw,brandHref:'./',brandId:'portal-link',brandLabelAttrs:{'data-label':'brand'}}));
const next=html.replace(found[0],generated);
if(next!==html){if(process.argv.includes('--write'))writeFileSync(path,next);else throw Error('Account header drift: run npm run ui:sync')}
console.log('Account shared header synchronized');

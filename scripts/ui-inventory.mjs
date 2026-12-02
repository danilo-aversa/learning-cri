// Advisory census, not a CSS parser or a global prohibition of legitimate specialist styles.
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {applicationUIRegistry,specializedExceptions} from '../src/application-ui-registry.js';
const root=new URL('../',import.meta.url);
const read=p=>readFile(new URL(p,root),'utf8');
const files=[];
for(const dir of ['src','styles'])for(const x of (await readdir(new URL(dir+'/',root))).sort())if(/\.(js|css)$/.test(x))files.push(dir+'/'+x);
for(const x of (await readdir(root)).sort())if(x.endsWith('.html'))files.push(x);
const match=(s,re)=>(s.match(re)||[]).length;
const rows=[];
for(const path of files){const s=await read(path);rows.push({path,bytes:Buffer.byteLength(s),canonicalFactory:match(s,/createApplicationUI\(/g),buttonClasses:match(s,/\bbtn\b/g),fieldClasses:match(s,/\b(?:teacher-builder-field|homework-field|field)\b/g),searchClasses:match(s,/\bsearch-box\b/g),stepperClasses:match(s,/\bstep-(?:strip|tile)\b/g),rowClasses:match(s,/\b(?:personal-catalogue-row|teacher-action-row|list-row)\b/g),tokenReferences:match(s,/var\(--[\w-]+/g),rawColorLiterals:path.endsWith('.css')?match(s,/#(?:[a-f\d]{3}|[a-f\d]{6}|[a-f\d]{8})\b|\brgba?\(/gi):0,important:path.endsWith('.css')?match(s,/!important\b/g):0});}
const buttonAudit=[];
for(const path of files){
 const source=await read(path),lines=source.split('\n');
 for(let i=0;i<lines.length;i++){
  const line=lines[i],candidates=[];
  if(/\bh\(\s*['"]button['"]|<button\b|createElement\(\s*['"]button['"]/.test(line))candidates.push('native-button');
  if(/\b(?:const|function)\s+(?:btn|button|command|iconButton|headerCommand|submitCommand)\b/.test(line))candidates.push('constructor-or-adapter');
  if(path.endsWith('.css')&&/(?:\.btn\b|\.teacher-command\b|[-.]icon-button\b|\.header-command\b|\.back-link\b)[^{]*\{/.test(line))candidates.push('style-rule');
  if(candidates.length)buttonAudit.push({path,line:i+1,kinds:candidates,excerpt:line.trim().slice(0,240)});
 }
}
const result={method:'Lexical counts for audit; selectors, comments and specialist content can contribute. Not a compliance score.',registry:applicationUIRegistry,specializedExceptions,files:rows,buttonAudit};
await mkdir(new URL('qa/design-system/',root),{recursive:true});await writeFile(new URL('qa/design-system/inventory.json',root),JSON.stringify(result,null,2)+'\n');
console.log('UI inventory: '+rows.length+' source/style/entry files; '+applicationUIRegistry.length+' families; '+applicationUIRegistry.filter(x=>x.status==='specialized').length+' specialist/backlog families; '+specializedExceptions.length+' retained domain exceptions');

console.log('Button audit: '+buttonAudit.length+' candidate lines across '+new Set(buttonAudit.map(x=>x.path)).size+' files');

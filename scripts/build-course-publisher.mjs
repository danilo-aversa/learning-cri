import {mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {resolve,dirname,join,basename} from 'node:path';
// Build a standalone function directory. All shared source is from the exact
// repository checkout; no credentials, no network and no npm resolution.
const root=resolve('src'),out=resolve('dist-course-publisher');
await rm(out,{recursive:true,force:true});await mkdir(join(out,'shared'),{recursive:true});
const seen=new Set();
async function copy(name){
 if(!/^[A-Za-z0-9_-]+\.js$/.test(name))throw Error('Unsupported shared dependency '+name);
 if(seen.has(name))return;seen.add(name);
 const input=await readFile(join(root,name),'utf8');
 // Current modules use static relative imports. Reject external and dynamic
 // imports to prevent an unexpected server dependency from entering the bundle.
 if(/\bimport\s*\(/.test(input))throw Error('Dynamic import in '+name);
 const refs=[...input.matchAll(/^\s*import\s+.*?\s+from\s+['"]([^'"]+)['"]/gm)];
 const rewritten=input.replace(/(from\s+['"]\.\/[^'"]+?\.js)\?[^'"]+(['"])/g,'$1$2');
 for(const [,ref] of refs){
  const dep=ref.match(/^\.\/([A-Za-z0-9_-]+\.js)(?:\?[^'"]+)?$/);
  if(!dep)throw Error('External or nested dependency '+ref);
  await copy(dep[1]);
 }
 await writeFile(join(out,'shared',name),rewritten);
}
await copy('course-publisher.js');
await writeFile(join(out,'index.ts'),await readFile('supabase/functions/course-publish/index.ts','utf8'));
console.log('Course publisher candidate: '+seen.size+' shared source modules. No deployment performed.');

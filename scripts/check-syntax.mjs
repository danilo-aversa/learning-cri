import {readdirSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
const roots=['src','scripts','server','tests'];
function walk(dir){
 return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
  const path=resolve(dir,entry.name);
  if(entry.isDirectory())return walk(path);
  return entry.isFile()&&/\.(?:js|mjs|cjs)$/.test(entry.name)?[path]:[];
 });
}
const files=roots.flatMap(dir=>walk(resolve(root,dir))).sort();
if(!files.length)throw Error('No JavaScript sources found');
let failed=0;
for(const file of files){
 const result=spawnSync(process.execPath,['--check',file],{cwd:root,encoding:'utf8'});
 if(result.status!==0||result.error){
  failed++;
  console.error('FAIL '+relative(root,file));
  if(result.stdout)console.error(result.stdout.trim());
  if(result.stderr)console.error(result.stderr.trim());
  if(result.error)console.error(result.error.message);
 }
}
console.log('Syntax: '+(files.length-failed)+'/'+files.length+' passed');
if(failed)process.exitCode=1;

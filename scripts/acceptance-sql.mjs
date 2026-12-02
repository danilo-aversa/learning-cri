// Execute ONLY transactional repository tests on the disposable local stack.
// Do not use any hosted database URL or export a service credential.
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const db=process.env.DB_URL;
assert.ok(db,'DB_URL from local Supabase CLI required');
const u=new URL(db);
assert.ok(['postgres:','postgresql:'].includes(u.protocol)&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port,'only explicit loopback DB_URL accepted');
const dir=new URL('../supabase/tests/',import.meta.url);
const files=(await readdir(dir)).filter(p=>p.endsWith('.sql')).sort();
assert.ok(files.length>0,'no SQL acceptance tests found');
const count=()=>execFileSync('psql',[db,'-X','-v','ON_ERROR_STOP=1','-At','-c','select count(*) from auth.users'],{encoding:'utf8'}).trim();
const before=count();
const failures=[];
for(const file of files){
 const source=await readFile(new URL(file,dir),'utf8');
 // The gate must be explicitly transactional and rollback even on success.
 assert.match(source,/^\s*(?:--[^\n]*\n\s*)*begin\s*;/i,file);
 assert.match(source,/^\s*rollback\s*;/im,file);
 try{
  execFileSync('psql',[db,'-X','-v','ON_ERROR_STOP=1','-q','-f','-'],{input:source,encoding:'utf8',stdio:['pipe','pipe','pipe'],timeout:60000});
  assert.equal(count(),before,'fixture Auth rows leaked');
  console.log('PASS SQL '+file);
 }catch(e){
  failures.push(file);
  // Report only a bounded diagnostic from synthetic fixture failures.
  console.error('FAIL SQL '+file+': '+String(e.stderr||e.message).slice(0,2000));
 }
}
console.log('SQL acceptance '+(files.length-failures.length)+'/'+files.length);
assert.deepEqual(failures,[],'SQL acceptance failures');
assert.equal(count(),before,'SQL fixture cleanup');

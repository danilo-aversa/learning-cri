import {readFile,cp,mkdir,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
// The same verified, locked browser SDK is committed for static GitHub Pages.
// No npm resolution is needed to build the cloud candidate.
const receipt=JSON.parse(await readFile('vendor/SUPABASE-RECEIPT.json','utf8'));
const lock=JSON.parse(await readFile('auth-sdk/package-lock.json','utf8'));
const entry=lock.packages?.['node_modules/@supabase/supabase-js'];
if(receipt.version!=='2.119.2'||entry?.version!==receipt.version||!entry.integrity?.startsWith('sha512-'))throw Error('SDK lock/version mismatch');
for(const [file,expected] of [['auth-sdk/package-lock.json',receipt.lockSha256],['vendor/supabase.js',receipt.sdkSha256],['vendor/SUPABASE-LICENSE',receipt.licenseSha256]]){
 const actual=createHash('sha256').update(await readFile(file)).digest('hex');
 if(actual!==expected)throw Error('SDK receipt mismatch: '+file);
}
const result=spawnSync(process.execPath,['scripts/build.mjs'],{stdio:'inherit'});
if(result.status!==0)throw Error('Base build failed');
await mkdir('dist/vendor',{recursive:true});
for(const f of ['supabase.js','SUPABASE-LICENSE','SUPABASE-RECEIPT.json'])await cp('vendor/'+f,'dist/vendor/'+f);
await cp('account.html','dist/account.html');await cp('live-phone.html','dist/live-phone.html');await cp('styles/account.css','dist/styles/account.css');await cp('styles/live-phone.css','dist/styles/live-phone.css');
let html=await readFile('dist/index.html','utf8');
if(!html.includes('</head>')||html.includes('name="cloud-auth"'))throw Error('Unexpected base document');
html=html.replace('</head>','<meta name="cloud-auth" content="enabled"></head>').replace("connect-src 'none'",'connect-src https://prcsqoiewfxjglwwipbi.supabase.co');
await writeFile('dist/index.html',html);
console.log('Cloud candidate built with verified local SDK; deployment and actual Auth QA are separate gates.');

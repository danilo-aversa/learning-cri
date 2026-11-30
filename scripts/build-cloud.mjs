import {readFile,cp,mkdir,writeFile,access} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const base='auth-sdk/node_modules/@supabase/supabase-js/';
let lock,installed;
try {
  lock=JSON.parse(await readFile('auth-sdk/package-lock.json','utf8'));
  installed=JSON.parse(await readFile(base+'package.json','utf8'));
  await access(base+'dist/umd/supabase.js');
} catch {throw Error('Cloud SDK missing: commit auth-sdk/package-lock.json and install using npm ci --prefix auth-sdk --ignore-scripts first.')}
const entry=lock.packages?.['node_modules/@supabase/supabase-js'];
if(entry?.version!=='2.119.2'||installed.version!==entry.version||!entry.integrity?.startsWith('sha512-'))throw Error('Cloud SDK lock/version mismatch');
const result=spawnSync(process.execPath,['scripts/build.mjs'],{stdio:'inherit'});
if(result.status!==0)throw Error('Base build failed');
await mkdir('dist/vendor',{recursive:true});
await cp(base+'dist/umd/supabase.js','dist/vendor/supabase.js');
let license;
for(const name of ['LICENSE','LICENSE.md','LICENSE.txt']){try{await access(base+name);license=name;break}catch{}}
if(!license)throw Error('SDK license missing');
await cp(base+license,'dist/vendor/SUPABASE-LICENSE');
await cp('account.html','dist/account.html');await cp('styles/account.css','dist/styles/account.css');
let html=await readFile('dist/index.html','utf8');
if(!html.includes('</head>'))throw Error('Unexpected base document');
html=html.replace('</head>','<meta name="cloud-auth" content="enabled"></head>');
await writeFile('dist/index.html',html);
console.log('Cloud candidate built; deployment and actual Auth QA are separate gates.');

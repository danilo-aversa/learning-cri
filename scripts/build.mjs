import {mkdir,cp,readFile,writeFile,rm} from 'node:fs/promises';import {spawnSync} from 'node:child_process';
await rm('dist',{recursive:true,force:true});await mkdir('dist/styles',{recursive:true});await cp('src','dist/src',{recursive:true});await cp('styles/tokens.css','dist/styles/tokens.css');await cp('styles/app.css','dist/styles/app.css');await cp('styles/diagram.css','dist/styles/diagram.css');const cmd=process.platform==='win32'?'npx.cmd':'npx';const result=spawnSync(cmd,['--no-install','@tailwindcss/cli','-i','styles/tailwind.css','-o','dist/styles/tailwind.css','--minify'],{stdio:'inherit',shell:process.platform==='win32'});if(result.status!==0)throw new Error('Tailwind build failed');await cp('LUCIDE-LICENSE','dist/LUCIDE-LICENSE');let html=await readFile('index.html','utf8');html=html.replace('styles/tailwind-preview.css','styles/tailwind.css').replace('<meta name="cloud-auth" content="enabled">','').replace('connect-src https://prcsqoiewfxjglwwipbi.supabase.co',"connect-src 'none'");await writeFile('dist/index.html',html);await writeFile('dist/.nojekyll','');
// Isolated diagnostics do not enable authentication in the offline build.
await cp('supabase-check.html','dist/supabase-check.html');await cp('styles/supabase-check.css','dist/styles/supabase-check.css');

await cp('styles/live-cloud.css','dist/styles/live-cloud.css');
await cp('styles/wiki.css','dist/styles/wiki.css');

await cp('styles/presentation-themes.css','dist/styles/presentation-themes.css');

// Shared field treatment also applies to standalone pages in the cloud build.
await cp('styles/text-entry.css','dist/styles/text-entry.css');

// Technical UI gallery: standalone, unlinked, synthetic-only; same compiled styles.
let gallery=await readFile('design-system.html','utf8');gallery=gallery.replace('styles/tailwind-preview.css','styles/tailwind.css');await writeFile('dist/design-system.html',gallery);await cp('styles/design-system-gallery.css','dist/styles/design-system-gallery.css');

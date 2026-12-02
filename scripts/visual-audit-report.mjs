// Readable screenshot index and representative contact sheets for review.
import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
const dir=resolve('qa/visual-audit');await mkdir(dir,{recursive:true});
const rows=[];for(const f of (await readdir(dir)).sort())if(f.endsWith('.json')&&f!=='summary.json'){try{const r=JSON.parse(await readFile(resolve(dir,f),'utf8'));if(r.screenshot)rows.push(r)}catch{}}
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const findings={};for(const r of rows)for(const f of r.findings)findings[f.code]=(findings[f.code]||0)+1;
const missed=await readFile(resolve(dir,'missed.json'),'utf8').then(JSON.parse).catch(()=>[]);
const summary={missed,screenshots:rows.length,distinctStates:new Set(rows.map(r=>r.label)).size,routeFamilies:[...new Set(rows.map(r=>r.renderedPage||r.entry))].sort(),findings,states:rows.map(r=>({label:r.label,variant:r.variant,route:r.route,page:r.renderedPage,viewport:r.viewport,heading:r.headings[0]?.label,findings:r.findings.map(f=>f.code)}))};
await writeFile(resolve(dir,'summary.json'),JSON.stringify(summary,null,2)+'\n');
console.log('VISUAL SUMMARY '+JSON.stringify({screenshots:summary.screenshots,distinctStates:summary.distinctStates,routeFamilies:summary.routeFamilies,findings,missed:missed.length}));
const card=r=>'<article><h2>'+escape(r.label)+(r.variant?' · '+escape(r.variant):'')+'</h2><p>'+escape(r.viewport.width+' × '+r.viewport.height+' · '+(r.headings[0]?.label||r.renderedPage||r.entry))+'</p><a href="'+escape(r.screenshot)+'"><img src="'+escape(r.screenshot)+'"></a>'+(r.fullScreenshot?'<a href="'+escape(r.fullScreenshot)+'">Pagina completa</a>':'')+'<p>'+escape(r.findings.map(f=>f.code).join(', ')||'Nessuna anomalia geometrica rilevata')+'</p></article>';
const css='body{margin:0;padding:16px;background:#f4f4f4;color:#171717;font:14px Arial,sans-serif}main{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}article{background:white;border:1px solid #ccc;border-radius:8px;padding:8px;min-width:0}h2{font-size:15px;margin:0 0 4px}p{font-size:12px;margin:3px 0;overflow-wrap:anywhere}img{width:100%;height:260px;object-fit:contain;object-position:top;background:#eee}a{display:block}';
const html=(title,body)=>'<!doctype html><html lang="it"><meta charset="utf-8"><title>'+escape(title)+'</title><style>'+css+'</style><h1>'+escape(title)+'</h1><main>'+body+'</main></html>';
await writeFile(resolve(dir,'index.html'),html('Learning CRI — '+rows.length+' schermate',rows.map(card).join('')));
const selected=[...rows].sort((a,b)=>{const rank=r=>r.variant==='desktop'?0:r.variant==='mobile'?1:r.variant==='dark'?2:3;return rank(a)-rank(b)||a.label.localeCompare(b.label)});const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 for(let i=0;i<selected.length;i+=9){
  const n=String(i/9+1).padStart(2,'0'),f='contact-'+n+'.html';
  await writeFile(resolve(dir,f),html('Learning CRI — tavola '+n,selected.slice(i,i+9).map(card).join('')));
  await page.goto(pathToFileURL(resolve(dir,f)).href);await page.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode().catch(()=>{}))));
  const buf=await page.screenshot({path:resolve(dir,'contact-'+n+'.jpg'),fullPage:true,type:'jpeg',quality:48});
  // Bounded synthetic contact-sheet evidence in logs enables direct inspection.
  const b64=buf.toString('base64');for(let j=0;j<b64.length;j+=12000)console.log('VISUAL CONTACT '+n+' '+(j/12000)+' '+b64.slice(j,j+12000));
 }
}finally{await browser.close()}

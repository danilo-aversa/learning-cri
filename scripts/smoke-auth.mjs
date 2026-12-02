import {captureVisual} from './visual-audit.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const root=resolve(process.argv[2]||'dist');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const server=createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  const target=resolve(root,'.'+(path.endsWith('/')?path+'index.html':path));
  if(!target.startsWith(root+sep))throw Error('path');
  res.setHeader('content-type',mime[extname(target)]||'application/octet-stream');res.end(await readFile(target));
 }catch{res.statusCode=404;res.end('Not found')}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({locale:'it-IT',viewport:{width:375,height:800}});
 const page=await context.newPage();const errors=[];const authRequests=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await context.route('https://prcsqoiewfxjglwwipbi.supabase.co/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  const headers={'access-control-allow-origin':base,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'apikey,authorization,content-type,x-client-info,x-supabase-api-version'};
  if(req.method()==='OPTIONS'){await route.fulfill({status:204,headers});return}
  authRequests.push(url.pathname);
  if(url.pathname==='/auth/v1/token'&&url.searchParams.get('grant_type')==='password'){
   await route.fulfill({status:400,headers,contentType:'application/json',body:JSON.stringify({code:'invalid_credentials',error_code:'invalid_credentials',msg:'Invalid login credentials'})});
  }else await route.abort();
 });
 await page.goto(base+'/#profile');
 await page.getByRole('link',{name:'Account cloud',exact:true}).click();
 await page.locator('#login-view').waitFor({state:'visible'});
 await captureVisual(page,'account-signed-out');
 assert.equal(await page.evaluate(()=>typeof window.supabase?.createClient),'function');
 assert.equal(await page.locator('#account-view').isVisible(),false);
 await page.locator('#email').fill('qa@invalid.example');await page.locator('#password').fill('synthetic-only');
 await page.getByRole('button',{name:'Accedi',exact:true}).click();
 await page.getByText('Accesso non riuscito. Verifica le credenziali.',{exact:true}).waitFor();
 assert.equal(await page.locator('#password').inputValue(),'');
 assert.deepEqual(authRequests,['/auth/v1/token']);
 assert.equal(await page.locator('#account-view').isVisible(),false);
 assert.deepEqual(errors,[]);
 await mkdir('qa',{recursive:true});await page.screenshot({path:process.argv[2]==='.'?'qa/account-root-signed-out.png':'qa/account-signed-out.png',fullPage:true});
 console.log('Cloud account browser smoke PASS (real SDK; simulated invalid credentials, no live account login)');
}finally{await browser?.close();await new Promise(r=>server.close(r))}

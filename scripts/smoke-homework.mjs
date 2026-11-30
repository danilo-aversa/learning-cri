import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
const server=spawn('python3',['-m','http.server','8768','--directory','dist'],{stdio:'ignore'});
const base='http://127.0.0.1:8768/';
let browser;
async function run(){
 for(let i=0;i<50;i++){
  try{if((await fetch(base)).ok)break}catch{}
  await new Promise(r=>setTimeout(r,200));
 }
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('dialog',d=>d.accept());
 const button=name=>page.getByRole('button',{name,exact:true});
 const heading=name=>page.getByRole('heading',{name,exact:true});
 await page.goto(base+'#studio');
 await button('Compiti').click();
 await button('Esempio').click();
 await heading('Compito dimostrativo').waitFor();
 await button('Pubblica versione demo').click();
 await page.goto(base+'#homework-studio');
 await button('Assegna (demo)').click();
 await page.getByLabel('Destinatario fittizio').fill('Corsista demo A');
 await button('Assegna').click();
 await button('Apri').click();
 await page.locator('.homework-answers input[type=radio]').first().check();
 await button('Sezione 2').click();
 const checks=await page.locator('.homework-answers input[type=checkbox]').all();
 for(const input of checks){await input.check()}
 await button('Sezione 3').click();
 const selects=page.locator('.homework-exercise select');
 await selects.nth(0).selectOption({index:1});
 await selects.nth(1).selectOption({index:2});
 await button('Sezione 4').click();
 await page.locator('.homework-order-row').nth(1).getByRole('button',{name:'Sposta sopra'}).click();
 await button('Conferma ordine').click();
 await button('Sezione 5').click();
 await page.locator('.homework-exercise textarea').fill('Risposta dimostrativa');
 await page.reload();
 assert.equal(await page.locator('.homework-exercise textarea').inputValue(),'Risposta dimostrativa');
 await button('Riepilogo').click();
 await button('Consegna (demo)').click();
 await heading('Consegnato').waitFor();
 await page.goto(base+'#homework-reviews');
 await button('Apri').click();
 await button('Avvia correzione').click();
 const last=page.locator('.homework-exercise').last();
 await last.getByLabel('Punti',{exact:true}).fill('1');
 await last.getByRole('button',{name:'Salva valutazione',exact:true}).click();
 await button('Rilascia valutazione').click();
 await page.goto(base+'#homework');
 await button('Apri').click();
 await heading('Valutato').waitFor();
 assert.ok((await page.locator('#main').innerText()).includes('5 / 5'));
 assert.deepEqual(errors,[]);
 await mkdir('qa',{recursive:true});
 await page.screenshot({path:'qa/homework-result.png',fullPage:true});
 console.log('Homework browser end-to-end PASS');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server.kill()});

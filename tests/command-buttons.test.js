import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commandIcon,isContinueCommand,decorateCommand} from '../src/command-buttons.js';
import {hasIcon} from '../src/icons.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Text commands receive semantic registered icons in both languages',()=>{
 for(const [label,name] of [['Salva','save'],['Save','save'],['Continua','arrow-right'],['Continue','arrow-right'],['Next','arrow-right'],['Precedente','arrow-left'],['Previous','arrow-left'],['Verifica','check'],['Mostra suggerimento','lightbulb'],['Nuova lezione','plus'],['2 min','clock'],['Annulla','x'],['Riprova','refresh-cw']]){
  assert.equal(commandIcon(label),name);assert.ok(hasIcon(name));
 }
 for(const label of ['Continua','Continue','Next','Continua a studiare'])assert.equal(isContinueCommand(label),true);
 for(const label of ['Precedente','Previous','Salva','Avvia','Apri'])assert.equal(isContinueCommand(label),false);
 for(const label of ['','1','+','x'])assert.equal(commandIcon(label),null);
});
test('Decorator is idempotent and preserves authored valid icons and special controls',()=>{
 class Element{
  constructor(text,icons=[],command=true){this.textContent=text;this.icons=icons;this.command=command;this.attrs={}}
  matches(){return this.command}querySelectorAll(){return this.icons}querySelector(){return this.icons[0]||null}prepend(i){this.icons.unshift(i)}setAttribute(k,v){this.attrs[k]=v}
 }
 const makeIcon=name=>({getAttribute:()=>name});
 const config={hasIcon,makeIcon};
 const next=new Element('Continua');decorateCommand(next,config);decorateCommand(next,config);
 assert.equal(next.icons.length,1);assert.equal(next.icons[0].getAttribute(),'arrow-right');assert.equal(next.attrs['data-command-icon-side'],'end');
 const prev=new Element('Precedente',[makeIcon('chevron-left')]);decorateCommand(prev,config);
 assert.equal(prev.icons.length,1);assert.equal(prev.icons[0].getAttribute(),'chevron-left');assert.equal(prev.attrs['data-command-icon-side'],undefined);
 const tile=new Element('Risposta A',[],false);decorateCommand(tile,config);assert.equal(tile.icons.length,0);
});
test('Base button and standalone phone navigation use the shared pill geometry and forward direction',()=>{
 const css=read('styles/app.css'),phone=read('live-phone.html');
 assert.match(css,/\.btn\{[^}]*border-radius:var\(--br-pill\)/);
 assert.match(css,/\.home-view \.study-cta\{border-radius:var\(--br-pill\)\}/);
 assert.match(css,/\.btn\[data-command-icon-side=end\]>\.icon\{order:1\}/);
 assert.match(phone,/data-command="previous">\s*<svg[\s\S]*?<span data-label="previous">/);
 assert.match(phone,/data-command="next">\s*<span data-label="next">Continua<\/span><svg/);
 assert.match(read('src/ui-dom.js'),/return decorateCommand\(el,/);
 assert.match(read('src/app.js'),/createApplicationUI\(\{t\}\)/);
});

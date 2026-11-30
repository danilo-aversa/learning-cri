import test from 'node:test';
import assert from 'node:assert/strict';
import {rankPickerItems,createSearchPicker} from '../src/wiki-picker.js';
import {renderWikiEditor} from '../src/wiki-editor.js';
import {parseWikiIntro,parseWikiMeta} from '../src/wiki-core.js';
import {editSelection,compactSegments} from '../src/studio-rich.js';
class N{
 constructor(tag,attrs,children){this.nodeType=1;this.tagName=tag.toUpperCase();this.attrs={...attrs};this.children=children.flat(Infinity).filter(x=>x!=null&&x!==false);this.listeners={};this.hidden=false;this.value='';this.open=!!attrs.open;this.isConnected=true;this.offsetTop=0;this.offsetHeight=40;this.clientHeight=200;this.scrollTop=0;this.classList={add:(x)=>this.attrs.class=(this.attrs.class||'')+' '+x};for(const [k,v] of Object.entries(attrs)){if(k.startsWith('on')&&typeof v==='function')this.addEventListener(k.slice(2).toLowerCase(),v)}}
 get childNodes(){return this.children.map(x=>typeof x==='string'?{nodeType:3,nodeValue:x}:x)} get textContent(){return this.children.map(x=>x instanceof N?x.textContent:String(x)).join('')} set textContent(x){this.children=[String(x)]} matches(){return false}
 setAttribute(k,v){this.attrs[k]=String(v)} removeAttribute(k){delete this.attrs[k]} addEventListener(k,fn){(this.listeners[k]??=[]).push(fn)} replaceChildren(...c){this.children=c.flat(Infinity).filter(x=>x!=null&&x!==false)} append(...c){this.children.push(...c)} contains(n){return all(this).includes(n)} focus(){this.event('focus')} querySelectorAll(q){return all(this).slice(1).filter(n=>q.startsWith('.')?(n.attrs.class||'').split(' ').includes(q.slice(1)):q==='[role=option]'?n.attrs.role==='option':n.tagName===q.toUpperCase())} querySelector(q){return this.querySelectorAll(q)[0]||null} async event(k,data={}){for(const fn of this.listeners[k]||[])await fn({target:this,currentTarget:this,preventDefault(){},...data})}
}
const h=(tag,attrs={},...children)=>new N(tag,attrs,children),all=n=>n instanceof N?[n,...n.children.flatMap(all)]:[],byLabel=(n,label)=>all(n).find(x=>x.attrs['aria-label']===label),byClass=(n,c)=>all(n).filter(x=>(x.attrs.class||'').split(' ').includes(c)),bi=(it,en)=>({it,en}),fill=async(n,value)=>{if(n.attrs.contenteditable==='true')n.textContent=value;else n.value=value;await n.event('input')},press=(n,key)=>n.event('keydown',{key});
test('source search ranks exact and prefix matches, accent-folds, supports file and title terms and bounds visible results',()=>{
 const rows=Array.from({length:3500},(_,i)=>({id:'s'+i,label:'Documento '+i,detail:'fascicolo-'+i+'.pdf',search:'Document '+i}));rows.push({id:'special',label:'Protezione Civile — Émergenze',detail:'manuale-ravenna.pdf',search:'Civil protection — Emergencies'});
 assert.equal(rankPickerItems(rows,'emergenze manuale-ravenna')[0].id,'special');assert.equal(rankPickerItems(rows,'civil protection')[0].id,'special');assert.equal(rankPickerItems(rows,'document').length,8);assert.equal(rankPickerItems(rows,'Documento 42')[0].id,'s42');assert.equal(rankPickerItems(rows,'no match').length,0);
});
test('picker supports keyboard navigation, selection, removable tags, duplicate prevention and clearing suggestions',async()=>{
 let selected=[];const rows=[{id:'a',label:'Area sanitaria'},{id:'b',label:'Normativa'},{id:'c',label:'Sicurezza'}];const view=createSearchPicker({h,icon:n=>h('i',{},n),tr:(it,en)=>it,createIcons:()=>{},label:'Argomenti',items:()=>rows,selected:()=>selected,onSelect:k=>selected.push(k),onRemove:k=>selected=selected.filter(x=>x!==k),multiple:true,emptyQuery:true});
 const input=byLabel(view,'Argomenti');await fill(input,'normativa');await press(input,'Enter');assert.deepEqual(selected,['b']);assert.equal(byClass(view,'wiki-picker-option').length,0);await fill(input,'normativa');await press(input,'Enter');assert.deepEqual(selected,['b']);await fill(input,'');await press(input,'ArrowDown');await press(input,'Enter');assert.deepEqual(selected,['b','c']);await byLabel(view,'Rimuovi Sicurezza').event('click');assert.deepEqual(selected,['b']);await press(input,'Escape');assert.equal(input.attrs['aria-expanded'],'false');assert.equal(byClass(view,'wiki-picker-option').length,0);
});
test('editor switches all localized metadata together and saves both translations and source/tag changes without mutating article',async()=>{
 const sources=Object.fromEntries(Array.from({length:3500},(_,i)=>['source-'+i,{title:bi('Documento '+i,'Document '+i),file:'fascicolo-'+i+'.pdf',pages:'1–10'}]));sources.special={title:bi('Protezione Civile — Émergenze','Civil protection — Emergencies'),file:'manuale-ravenna.pdf',pages:'17'};
 const a={id:'entry',title:bi('Titolo iniziale','Initial title'),summary:bi('Sintesi iniziale','Initial summary'),type:'concept',topics:['law'],aliases:{it:['A'],en:['B']},fields:[],relations:[],citations:[],blocks:[],revision:1,source:'source-1',conflicts:[]};let saved=null;
 const view=renderWikiEditor({h,icon:n=>h('i',{},n),language:()=> 'it',loc:x=>x?.it||'',heading:title=>h('h1',{},title),readerHeader:title=>h('h2',{},title),readerDocument:(head,body)=>h('section',{},head,body),readerStage:doc=>doc,t:k=>k,model:{course:{sources,concepts:[{id:a.id}]},articles:[a]},article:a,createIcons:()=>{},source:()=>null,cloudSave:async(...x)=>{saved=x}});
 const lang=byLabel(view,'Lingua del contenuto');assert.ok(byLabel(view,'Titolo · IT'));assert.ok(!byLabel(view,'Titolo · EN'));await fill(byLabel(view,'Titolo · IT'),'Titolo nuovo');await fill(byLabel(view,'Sintesi · IT'),'Sintesi nuova');lang.value='en';await lang.event('change');assert.ok(byLabel(view,'Titolo · EN'));assert.ok(!byLabel(view,'Titolo · IT'));await fill(byLabel(view,'Titolo · EN'),'New title');await fill(byLabel(view,'Sintesi · EN'),'New summary');lang.value='it';await lang.event('change');assert.equal(byLabel(view,'Titolo · IT').textContent,'Titolo nuovo');
 const primary=byLabel(view,'Fonte principale');await fill(primary,'emergenze manuale-ravenna');assert.equal(byClass(view,'wiki-picker-option').length,1);await press(primary,'Enter');assert.equal(byClass(view,'wiki-picker-current').length,1);
 const tags=byLabel(view,'Argomenti');await fill(tags,'sicurezza');await press(tags,'Enter');assert.equal(byClass(view,'wiki-tag-chip').length,2);await fill(tags,'sicurezza');await press(tags,'Enter');assert.equal(byClass(view,'wiki-tag-chip').length,2);await byLabel(view,'Rimuovi Sicurezza').event('click');assert.equal(byClass(view,'wiki-tag-chip').length,1);await fill(tags,'nonexistent');assert.equal(byClass(view,'wiki-picker-option').length,0);await press(tags,'Escape');
 await byLabel(view,'Salva bozza').event('click');assert.ok(saved);assert.equal(saved[1].it,'Titolo nuovo');assert.equal(saved[1].en,'New title');assert.equal(saved[4],'special');assert.deepEqual(saved[3].topics,['law']);assert.equal(a.title.it,'Titolo iniziale');
});

test('Wiki intro supports only three marks, maintains plain text equality, and survives parser round trip',()=>{
 const title={it:'Una voce',en:'An entry'},text={it:'Sintesi della voce',en:'Entry summary'};
 let segments=editSelection([{text:title.it}],0,3,{bold:true});segments=editSelection(segments,4,8,{underline:true});segments=editSelection(segments,4,8,{italic:true});
 const raw={title:{it:segments},summary:{en:[{text:'Entry',underline:true},{text:' summary'}]}};
 const intro=parseWikiIntro(raw,{title,summary:text});assert.deepEqual(intro,raw);
 const meta=parseWikiMeta({intro},[{id:'entry',title,text}],{},'entry');assert.deepEqual(meta.intro,raw);
 assert.throws(()=>parseWikiIntro({title:{it:[{text:'Diverso',bold:true}]}},{title}),/Invalid wiki/);
 assert.throws(()=>parseWikiIntro({title:{it:[{text:'Una voce',href:'https://example.com'}]}},{title}),/Invalid wiki/);
 assert.throws(()=>parseWikiIntro({title:{it:[{text:'Una voce',bold:'true'}]}},{title}),/Invalid wiki/);
 assert.deepEqual(parseWikiIntro({title:{it:[{text:'Una voce'}]}},{title}),{});
 assert.deepEqual(compactSegments([{text:'a',underline:true},{text:'b'},{text:'c',underline:true}]),[{text:'a',underline:true},{text:'b'},{text:'c',underline:true}]);
});

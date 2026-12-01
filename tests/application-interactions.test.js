import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {popupPosition,bindModalDialog,menuGroup,menuItem} from '../src/application-overlays.js';
import {createSectionSelection} from '../src/application-selection.js';
const h=(tag,attrs,...children)=>({tag,attrs,children:children.flat(Infinity)});
test('popup position clamps against every viewport edge and oversized surfaces',()=>{
 assert.deepEqual(popupPosition(90,90,30,30,100,100),{left:62,top:62});
 assert.deepEqual(popupPosition(-5,-1,30,30,100,100),{left:8,top:8});
 assert.deepEqual(popupPosition(50,80,150,200,100,100),{left:8,top:8});
 assert.deepEqual(popupPosition(25,40,30,30,100,100),{left:25,top:40});
});
test('menu controls preserve native disabled state, text, glyph and action',()=>{
 const fn=()=>{},item=menuItem(h,x=>x,'Edit','pencil',fn,{disabled:true});
 assert.equal(item.tag,'button');assert.equal(item.attrs.disabled,true);assert.equal(item.attrs.onClick,fn);
 assert.equal(item.children[0],'pencil');assert.equal(item.children[1].children[0],'Edit');
 assert.equal(menuGroup(h,item).children[0],item);
});
test('modal controller is idempotent and backdrop policy is explicit',()=>{
 const listeners={},d={open:false,isConnected:true,showModal(){this.open=true},close(){this.open=false},addEventListener(k,f){listeners[k]=f}};
 const modal=bindModalDialog(d,{closeOnBackdrop:true});modal.open();modal.open();assert.equal(d.open,true);
 listeners.click({target:{}});assert.equal(d.open,true);listeners.click({target:d});assert.equal(d.open,false);
 modal.close();d.isConnected=false;modal.open();assert.equal(d.open,false);
 assert.equal(bindModalDialog({...d,addEventListener(){throw Error('unexpected backdrop binding')}}).open instanceof Function,true);
});
test('section selection preserves domain veto, native pressed state and panel visibility',()=>{
 const sections={a:{id:'section-a'},b:{id:'section-b'}},attrs={};let allow=true,selection;
 const button=(label,action,_primary,glyph,props)=>({action,props,setAttribute(k,v){(attrs[label]??={})[k]=v}});
 selection=createSectionSelection({button,sections,onSelect:key=>{if(allow)selection.select(key)}});
 const a=selection.control('a','A','book'),b=selection.control('b','B','users');assert.equal(a.props['aria-controls'],'section-a');
 selection.select('a');assert.equal(sections.a.hidden,false);assert.equal(sections.b.hidden,true);
 allow=false;b.action();assert.equal(sections.a.hidden,false);allow=true;b.action();
 assert.equal(sections.a.hidden,true);assert.equal(sections.b.hidden,false);assert.equal(attrs.A['aria-pressed'],'false');assert.equal(attrs.B['aria-pressed'],'true');
 assert.equal(selection.select('unknown'),false);assert.throws(()=>selection.control('a','A','book'));
});
test('specialized behavior is consumed by production modules, not just the gallery',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.match(read('src/studio.js'),/return createCommandPopover\(/);assert.match(read('src/studio.js'),/bindAnchoredPopover\(trigger,menu/);
 assert.match(read('src/diagram-editor.js'),/const place=placePopup/);
 assert.match(read('src/teacher-workspace-ui.js'),/selection\.select\(key\)/);
 assert.match(read('src/live-cloud-phone.js'),/connectionModal=bindModalDialog/);
});

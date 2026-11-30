import test from 'node:test';
import assert from 'node:assert/strict';
import {projectionWindowFeatures,attachProjectionFullscreen} from '../src/live-cloud-projection.js';
test('projection popup defaults to a compact 16:9 viewport and fits smaller screens',()=>{
 assert.equal(projectionWindowFeatures({availWidth:1920,availHeight:1080}),'popup,width=800,height=450,resizable=yes');
 const f=projectionWindowFeatures({availWidth:640,availHeight:400});
 assert.equal(f,'popup,width=528,height=297,resizable=yes');
 assert.equal(projectionWindowFeatures(undefined),'popup,width=800,height=450,resizable=yes');
});
test('fullscreen icon, two-second inactivity, toggle and browser Escape',async()=>{
 const events=new Map(),jobs=new Map(),attrs={};let id=0;
 const d={fullscreenElement:null,documentElement:{},addEventListener:(k,fn)=>events.set(k,fn),removeEventListener:k=>events.delete(k)};
 d.documentElement.requestFullscreen=async()=>{d.fullscreenElement=d.documentElement;events.get('fullscreenchange')()};
 d.exitFullscreen=async()=>{d.fullscreenElement=null;events.get('fullscreenchange')()};
 const win={document:d,setTimeout:(fn,delay)=>{jobs.set(++id,{fn,delay});return id},clearTimeout:n=>jobs.delete(n),addEventListener:(k,fn)=>events.set(k,fn),removeEventListener:k=>events.delete(k)};
 const button={dataset:{},setAttribute:(k,v)=>attrs[k]=v};
 const cleanup=attachProjectionFullscreen(win,button,(it)=>it);
 assert.equal(button.dataset.visible,'true');assert.equal(button.title,'Schermo intero');assert.equal(attrs['aria-pressed'],'false');
 let job=[...jobs.values()][0];assert.equal(job.delay,2000);jobs.clear();job.fn();assert.equal(button.dataset.visible,'false');
 events.get('pointermove')();assert.equal(button.dataset.visible,'true');assert.equal(jobs.size,1);
 await button.onclick();assert.equal(attrs['aria-pressed'],'true');assert.equal(button.title,'Esci da schermo intero');
 await button.onclick();assert.equal(attrs['aria-pressed'],'false');
 await button.onclick();await d.exitFullscreen();assert.equal(button.title,'Schermo intero');
 cleanup();assert.equal(jobs.size,0);assert.equal(events.size,0);
});

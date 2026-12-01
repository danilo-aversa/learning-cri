import test from 'node:test';import assert from 'node:assert/strict';import {createCalendar} from '../src/calendar-ui.js';import {romeClock,addDays} from '../src/calendar-core.js';
const h=(tag,attrs,...children)=>({tag,attrs:attrs||{},children:children.flat(Infinity).filter(x=>x!=null&&x!==false)});
const find=(n,p)=>typeof n!=='object'||!n?null:p(n)?n:n.children?.map(x=>find(x,p)).find(Boolean);
const text=n=>typeof n==='object'&&n?n.children.map(text).join(' '):String(n);
const button=(n,t)=>find(n,x=>x.tag==='button'&&(x.attrs?.['aria-label']===t||x.children.includes(t)));
const course={id:'test',version:1,title:{it:'OPEM — Corso'},lessons:[{id:'l1',title:{it:'Lezione uno'}}]};
const date=romeClock(new Date()).date;
const event={id:'x',date,start:'23:00',end:'23:59',title:'Teoria OPEM',type:'lesson',place:'Sede Ravenna',notes:'Arrivare prima',equipment:'Scarpe antinfortunistiche',mode:'in_person',meetingUrl:'',courseId:'test',lessons:['l1'],repeat:1,source:'official',editionId:'ed',editionTitle:'Edizione A',revision:1};
function setup(role='learner'){let route=null;let data={signedOut:false,staff:role==='admin'?[{id:'org',name:'Org'}]:[],editions:[{id:'ed',title:'Edizione A',organization:'Org',staff:role==='admin',admin:role==='admin'}],events:[event,{...event,id:'private',source:'personal',title:'Privato'}]};const cloud=role==='offline'?null:{read:async()=>data,invalidate(){},saveEvent:async()=>{},deleteEvent:async()=>{}};const calendar=createCalendar({h,btn:(label,fn,primary,ico,attrs)=>h('button',{onClick:fn,...attrs},label),icon:x=>h('i',{},x),heading:x=>h('h1',{},x),goto:x=>route=x,course:()=>course,language:()=>'it',refresh:()=>{},cloud});return {calendar,route:()=>route,ready:async()=>{calendar.render();await Promise.resolve();await Promise.resolve()},setData:x=>data=x}}
test('offline calendar cannot create or display personal events',()=>{const {calendar}=setup('offline');const page=calendar.render();assert.ok(!button(page,'Gestione corsi'));assert.ok(!find(page,n=>n.attrs?.class==='calendar-filter'));assert.ok(!find(page,n=>n.attrs?.class==='calendar-editor'));assert.ok(text(page).includes('Programma disponibile con account CRI'))});
test('learner sees only official course programme with schedule, venue and equipment',async()=>{const {calendar,ready,route}=setup();await ready();const page=calendar.render();assert.ok(text(page).includes('Teoria OPEM'));assert.ok(text(page).includes('Sede Ravenna'));assert.ok(text(page).includes('Scarpe antinfortunistiche'));assert.ok(!text(page).includes('Privato'));assert.ok(!button(page,'Gestione corsi'));find(page,n=>n.tag==='button'&&n.attrs?.class?.includes('calendar-event-row')).attrs.onClick();assert.equal(route(),'calendar');const detail=calendar.render();assert.ok(find(detail,n=>n.attrs?.href==='#lesson/l1'));assert.ok(!button(detail,'Modifica serie'));assert.ok(text(detail).includes('Arrivare prima'))});
test('staff controls are separated from programme and can open a course-session editor',async()=>{const {calendar,ready}=setup('admin');await ready();button(calendar.render(),'Gestione corsi').attrs.onClick();const manage=calendar.render();assert.ok(!find(manage,n=>n.attrs?.class==='calendar-grid'));button(manage,'Nuovo incontro · Edizione A').attrs.onClick();const form=calendar.render();assert.ok(find(form,n=>n.tag==='form'));assert.ok(text(form).includes('Materiale e attrezzatura da portare'));assert.ok(text(form).includes('Modalità'));assert.ok(!find(form,n=>n.tag==='option'&&n.attrs?.value==='personal'))});

function raceSetup(){
 let resolve,reject;const pending=new Promise((a,b)=>{resolve=a;reject=b});let currentCourse=course;
 const data={signedOut:false,staff:[{id:'org',name:'Org'}],editions:[{id:'ed',title:'Edizione A',staff:true,admin:true}],events:[event]};
 const cloud={read:async()=>data,invalidate(){},roster:()=>pending};
 const calendar=createCalendar({h,btn:(label,fn,primary,ico,attrs)=>h('button',{onClick:fn,...attrs},label),icon:x=>h('i',{},x),heading:x=>h('h1',{},x),goto(){},course:()=>currentCourse,language:()=>'it',refresh(){},cloud});
 return {calendar,resolve,reject,changeCourse(){currentCourse={...course,id:'other'}},ready:async()=>{calendar.render();await Promise.resolve();await Promise.resolve()}};
}
test('late roster rejection cannot replace a closed panel with an unrelated error',async()=>{
 const {calendar,ready,reject}=raceSetup();await ready();button(calendar.render(),'Gestione corsi').attrs.onClick();const request=button(calendar.render(),'Iscrizioni · Edizione A').attrs.onClick();button(calendar.render(),'Chiudi').attrs.onClick();reject(Error('late'));await request;
 assert.ok(!text(calendar.render()).includes('Iscrizioni non disponibili.'));
});
test('late roster data cannot survive course scope change',async()=>{
 const {calendar,ready,resolve,changeCourse}=raceSetup();await ready();button(calendar.render(),'Gestione corsi').attrs.onClick();const request=button(calendar.render(),'Iscrizioni · Edizione A').attrs.onClick();changeCourse();calendar.render();resolve([{display_name:'Private old roster'}]);await request;assert.ok(!text(calendar.render()).includes('Private old roster'));
});

test('permission revalidation closes privileged roster and discards its pending receipt',async()=>{
 const {calendar,ready,resolve}=raceSetup();await ready();button(calendar.render(),'Gestione corsi').attrs.onClick();
 const request=button(calendar.render(),'Iscrizioni · Edizione A').attrs.onClick();calendar.invalidateCloud();resolve([{display_name:'Private roster'}]);await request;await Promise.resolve();
 assert.ok(!text(calendar.render()).includes('Private roster'));assert.ok(!text(calendar.render()).includes('Caricamento…'));
});

test('refresh starts one calendar read even when the view immediately renders again',async()=>{
 let reads=0,calendar;const cloud={read:async()=>{reads++;return {signedOut:false,staff:[],editions:[],events:[]}},invalidate(){}};
 calendar=createCalendar({h,btn:(label,fn,primary,ico,attrs)=>h('button',{onClick:fn,...attrs},label),icon:x=>h('i',{},x),heading:x=>h('h1',{},x),goto(){},course:()=>course,language:()=>'it',refresh:()=>calendar.render(),cloud});
 calendar.render();await Promise.resolve();await Promise.resolve();assert.equal(reads,1);
 calendar.invalidateCloud(true);await Promise.resolve();await Promise.resolve();assert.equal(reads,2);
});

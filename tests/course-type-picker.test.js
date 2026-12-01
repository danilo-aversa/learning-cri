import test from 'node:test';
import assert from 'node:assert/strict';
import {matchingCourseTypes,normalizeCourseTypeSearch} from '../src/course-type-picker.js';
const types=[{code:'opem',label:'OPEM — Attività di Emergenza'},{code:'cbrn3-6',label:'CBRN3-6 — Corso specialistico'},{code:'other',label:'Corso non ufficiale'}];
test('catalogue search is accent-insensitive and requires all search words',()=>{
 assert.equal(normalizeCourseTypeSearch('  ATTIVITÀ   DI  '),'attivita di');
 assert.deepEqual(matchingCourseTypes(types,'attivita opem').map(x=>x.code),['opem']);
 assert.deepEqual(matchingCourseTypes(types,'cbrn3_6').map(x=>x.code),['cbrn3-6']);
 assert.deepEqual(matchingCourseTypes(types,'opem specialistico'),[]);
 assert.deepEqual(matchingCourseTypes(types,' '),types);
});

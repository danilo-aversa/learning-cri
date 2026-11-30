import test from 'node:test';
import assert from 'node:assert/strict';
import {personalGreeting} from '../src/personal-greeting.js';
test('uses first word of the registered display name, preserving spelling',()=>{
 assert.equal(personalGreeting('  Mario  Rossi  ','it','Area personale'),'Ciao, Mario!');
 assert.equal(personalGreeting('Anna-Maria Bianchi','it','Area personale'),'Ciao, Anna-Maria!');
 assert.equal(personalGreeting('Léa\tMartin','en','Profile'),'Hi, Léa!');
});
test('missing or blank names use the existing localized fallback',()=>{
 for(const value of [undefined,null,'','  \n ',42])assert.equal(personalGreeting(value,'it','Area personale'),'Area personale');
});

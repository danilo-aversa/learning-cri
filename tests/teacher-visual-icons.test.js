import test from 'node:test';
import assert from 'node:assert/strict';
import {hasIcon} from '../src/icons.js';
import {teacherSections} from '../src/teacher-area-ui.js';
test('Teacher area uses registered local SVG icons',()=>{
 const required=[...teacherSections.map(s=>s[3]),'mail','file-check','pencil','list-tree','users','list-checks','clipboard-check','chart-no-axes-column','history','settings','archive','send','check-circle','undo-2','file-text','user-round'];
 for(const name of required)assert.ok(hasIcon(name),'missing icon '+name);
});

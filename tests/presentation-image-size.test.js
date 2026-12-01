import test from 'node:test';
import assert from 'node:assert/strict';
import {presentationImageSize,projectionImagePlacement} from '../src/presentation-image-size.js';
const data=(mime,bytes)=>'data:image/'+mime+';base64,'+Buffer.from(bytes).toString('base64');
test('PNG header geometry is deterministic before image decode',()=>{const b=Buffer.alloc(24);b.write('IHDR',12);b.writeUInt32BE(320,16);b.writeUInt32BE(180,20);const s=data('png',b);assert.deepEqual(presentationImageSize(s),{width:320,height:180});assert.deepEqual(projectionImagePlacement(s),{width:533,height:300})});
test('JPEG frame header geometry is read safely',()=>{const b=Buffer.from([255,216,255,192,0,9,8,0,100,0,200,1,1]);assert.deepEqual(presentationImageSize(data('jpeg',b)),{width:200,height:100})});
test('malformed or unsupported images do not generate misleading marker geometry',()=>{for(const s of ['',null,'http://example.test/a.png','data:image/png;base64,abc','data:image/webp;base64,AAAA'])assert.equal(presentationImageSize(s),null)});

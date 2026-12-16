import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chestMotionTime} from '../idle_flutter/web/combat3d/chest-motion.mjs';
test('uses the game clock for both practice and multiplayer openings',()=>{
 const opening={start:100};
 assert.equal(chestMotionTime(opening,99.9,2.5),0);
 assert.equal(chestMotionTime(opening,101.25,2.5),1.25);
 assert.equal(chestMotionTime(opening,104,2.5),2.5);
 assert.equal(chestMotionTime(null,102,2.5),null);
 assert.equal(chestMotionTime({start:NaN},102,2.5),null);
});
test('motion-only asset matches deployment and the retargeter format',()=>{
 const a='idle_flutter/web/combat3d/',b='idle/combat3d/';
 for(const name of ['territory.mjs','territory.html','chest-motion.mjs','adventure-chest-open.json']){
  assert.deepEqual(readFileSync(a+name),readFileSync(b+name));
 }
 const m=JSON.parse(readFileSync(a+'adventure-chest-open.json'));
 assert.equal(m.duration,2.5);
 assert.equal(m.times.at(0),0);assert.equal(m.times.at(-1),2.5);
 assert.ok(m.tracks.length>=20&&m.tracks.some(t=>t.bone==='spine'));
 for(const t of m.tracks){assert.equal(t.values.length,(t.constant?1:m.times.length)*4);assert.ok(t.values.every(Number.isFinite));}
 assert.ok(m.hips.some(y=>y<-.05));
 assert.ok(m.hips.every((v,i)=>i%3===1||v===0));
});

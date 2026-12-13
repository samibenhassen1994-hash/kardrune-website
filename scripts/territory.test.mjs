import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Territory} from '../idle_flutter/web/combat3d/territory-engine.mjs';
const map=JSON.parse(readFileSync(new URL('../idle_flutter/web/combat3d/kardrune-territorio.json',import.meta.url)));
const create=()=>new Territory(map,{hero:'sam',stage:1,attack:25,hp:240,crit:0,skillId:'C1'});
test('free spawns, bounded diagonal movement and walls',()=>{
 const g=create(),p=g.players[0];
 for(const q of g.players)assert.ok(g.free(q.x,q.z));
 g.move(1,1,.05);assert.ok(Math.abs(Math.hypot(p.x,p.z+25)-.18)<1e-6);
 for(let i=0;i<100;i++)g.move(0,-1,.05);
 assert.ok(p.z>-30&&g.free(p.x,p.z));
});
test('unlimited exploration, card stats, nearest goblin and manual skill',()=>{
 const g=create(),p=g.players[0];
 for(let i=0;i<7200;i++)g.advance(1/90);
 assert.equal(g.time,80);assert.equal(p.hp,240);assert.equal(p.crit,0);
 Object.assign(p,{x:4,z:-7.7});assert.equal(g.target(0),2);
 g.advance(1);assert.equal(g.players[2].hp,275);
 assert.ok(!g.drain().some(e=>e.type==='skill'));
 g.useSkill();g.advance(1);assert.ok(g.drain().some(e=>e.kind==='skill'||e.type==='skill'));
});
test('obstacles and leaving the circle prevent hits',()=>{
 const g=create(),p=g.players[0];Object.assign(p,{x:4,z:-7.7});
 g.boxes.push([3,5,-7.2,-6.8]);assert.equal(g.target(0),0);
 g.boxes.pop();g.advance(.1);p.z=-15;const hp=g.players[2].hp;
 g.advance(1);assert.equal(g.players[2].hp,hp);
});
test('short radius, faster attacks, unchanged run speed',()=>{
 const g=create(),p=g.players[0];
 g.move(0,1,.05);assert.equal(p.z,-24.82);
 Object.assign(p,{x:4,z:-8});assert.equal(g.target(0),0);
 p.z=-7.9;assert.equal(g.target(0),2);
 g.advance(2.3);assert.equal(g.players[2].hp,250);
});

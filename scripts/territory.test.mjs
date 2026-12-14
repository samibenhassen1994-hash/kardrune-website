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
import {interact} from '../idle_flutter/web/combat3d/territory-session.mjs';
const hq=JSON.parse(readFileSync(new URL('../idle_flutter/web/combat3d/kardrune-territorio-hq.json',import.meta.url)));
const original=Object.freeze({hero:'sam',stage:1,attack:25,hp:240,crit:6,skillId:'C1'});
const session=()=>new Territory(hq,original);
test('temporary levels scale from card, a new game resets everything',()=>{
 const g=session(),p=g.players[0];
 Object.assign(p,{x:0,z:15.5});g.players[3].hp=0;
 g.advance(.1);interact(g);g.advance(2.6);
 assert.ok(g.chests[2].opened);
 assert.deepEqual([g.level,g.xp,g.required],[2,65,155]);
 g.players[1].hp=0;g.advance(.1);
 assert.equal(g.level,2);
 g.players[2].hp=0;g.advance(.1);assert.equal(g.level,3);
 assert.deepEqual([p.maxHp,p.attack,p.crit],[600,50,8]);
 p.hp=0;g.advance(.1);assert.equal(g.state,'finished');
 const fresh=session(),q=fresh.players[0];
 assert.equal(fresh.kills,0);
 assert.deepEqual([fresh.level,fresh.xp,q.maxHp,q.attack,q.crit],[1,0,240,25,6]);
 assert.ok(fresh.chests.every(c=>!c.opened));
});
test('chest cancels on movement and grants XP only once',()=>{
 const g=session(),p=g.players[0];Object.assign(p,{x:-19,z:-6.5});
 interact(g);g.advance(.1);p.z-=.4;g.advance(.1);assert.equal(g.opening,null);
 interact(g);g.advance(2);assert.equal(g.xp,0);g.advance(.6);assert.equal(g.xp,35);
 interact(g);g.advance(3);assert.equal(g.xp,35);
});
test('ten spaced camps, pursuit, attack, return and safe respawn',()=>{
 const g=session(),p=g.players[0],q=g.players[4];
 assert.equal(g.players.length,11);
 for(const a of g.players.slice(1))for(const b of g.players.slice(1))if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>7);
 p.z=-21;g.advance(.2);assert.equal(q.state,'hunt');g.advance(3);assert.ok(p.hp<240);
 p.z=-28;g.advance(.2);assert.equal(q.state,'return');g.advance(3);assert.equal(q.state,'patrol');
 q.hp=0;g.advance(34);assert.equal(g.players[4].hp,0);g.advance(2);assert.ok(g.players[4].hp>0);
 assert.equal(g.xp,55);
});
test('patrol stays clear and blocked sight stops pursuit through a wall',()=>{
 const g=session(),p=g.players[0],q=g.players[4];
 g.boxes.push([-3,3,-18,-17.5]);p.z=-19;
 for(let i=0;i<240;i++){
  g.advance(.05);assert.notEqual(q.state,'hunt');
  for(const a of g.players.slice(1))assert.ok(g.free(a.x,a.z));
 }
 assert.equal(p.hp,240);
});

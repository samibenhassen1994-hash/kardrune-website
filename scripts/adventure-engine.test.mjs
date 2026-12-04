import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdventure,LEVEL} from '../idle_flutter/web/combat3d/adventure-engine.mjs';
const hero={hero:'sam',skill:'C1',hp:240,attack:70,crit:0};
test('card stats and fixed enemy stats are preserved',()=>{const b=createAdventure(hero);assert.equal(b.players[0].attack,70);assert.equal(b.players[0].maxHp,240);assert.equal(b.players[1].maxHp,LEVEL.hp);assert.equal(b.previewReward(),0);});
test('automatic battle earns preview reward only after actual KO',()=>{const b=createAdventure(hero);b.start();b.advance(90);assert.equal(b.state,'finished');assert.equal(b.players[1].hp,0);assert.equal(b.previewReward(),25);b.reset();assert.equal(b.previewReward(),0);});
test('timeout without monster KO earns no reward',()=>{const b=createAdventure({...hero,attack:1});b.start();b.advance(90);assert.equal(b.previewReward(),0);});
test('passive skills cannot be manually triggered',()=>{const b=createAdventure(hero);b.start();assert.equal(b.requestSkill(),false);});

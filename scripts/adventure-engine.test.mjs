import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdventure,LEVEL} from '../idle_flutter/web/combat3d/adventure-engine.mjs';
const team=['sam','lira','rhea'].map(hero=>({id:hero+':1',hero,skill:'C1',hp:240,attack:50,crit:0}));
test('three cards and three 300 HP goblins',()=>{const b=createAdventure(team);assert.equal(b.players.length,6);assert.deepEqual(b.players.slice(3).map(p=>p.hp),[300,300,300]);assert.equal(b.players[0].attack,50);assert.equal(b.previewReward(),0);});
test('all three monsters must be defeated',()=>{const b=createAdventure(team);b.start();b.players[3].hp=0;b.finish('timeout');assert.equal(b.previewReward(),0);b.reset();b.start();b.players.slice(3).forEach(p=>p.hp=0);b.finish('ko');assert.equal(b.previewReward(),LEVEL.shards);});
test('duplicate card rejected',()=>assert.throws(()=>createAdventure([team[0],team[0],team[1]])));
test('automatic battle finishes',()=>{const b=createAdventure(team);b.start();b.advance(120);assert.equal(b.state,'finished');});

import {readFileSync} from 'node:fs';
test('Adventure entry explicitly mounts Adventure and never exposes demo navigation',()=>{const read=name=>readFileSync(new URL('../idle_flutter/web/combat3d/'+name,import.meta.url),'utf8');const html=read('adventure.html');assert.match(html,/data-arena-mode="adventure"/);assert.match(html,/mount\(\{mode:'adventure'\}\)/);assert.doesNotMatch(html,/href="(?:duel|lab)\.html/);assert.match(read('duel-viewer.mjs'),/const teamMode=adventure\|\|/);});

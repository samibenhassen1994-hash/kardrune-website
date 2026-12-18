import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnContest,beginContest,tickContest,contestFrame} from '../src/adventure-contest.js';
import {emptyLoot} from '../../idle_flutter/web/combat3d/territory-session.mjs';

const make=(id,bot=false)=>({id,name:id,bot,ready:true,game:{state:'running',loot:emptyLoot(),players:[{x:1.6,z:0,hp:100}],boxes:[],emit(){}}});
test('one shared chest after 60s, six uninterrupted seconds and a single owner',()=>{
 const a=make('a'),bot=make('b',true),world={started:1000,mobs:[]};
 assert.equal(spawnContest(world,60999),undefined);
 const c=spawnContest(world,61000);assert.equal(c.state,'available');
 assert.equal(beginContest(c,a,61500),true);
 assert.equal(beginContest(c,bot,61501),false);
 tickContest(world,[a,bot],67499);assert.equal(c.state,'opening');
 tickContest(world,[a,bot],67500);assert.equal(c.state,'claimed');
 assert.deepEqual(contestFrame(world),[2,null,0,'a']);
 assert.equal(a.game.contestShards,200);
 assert.equal(bot.game.contestShards,undefined);
 assert.equal(spawnContest(world,120000),c);
 assert.equal(beginContest(c,bot,120001),false);
});
test('moving, damage and departure release the shared lock; bots may claim',()=>{
 const a=make('a'),bot=make('b',true),world={started:0,mobs:[]};
 const c=spawnContest(world,60000);
 assert.equal(beginContest(c,a,60000),true);
 a.game.players[0].x+=.25;tickContest(world,[a,bot],61000);assert.equal(c.state,'available');
 assert.equal(beginContest(c,a,61001),true);
 a.game.players[0].hp--;tickContest(world,[a,bot],62000);assert.equal(c.state,'available');
 assert.equal(beginContest(c,a,62001),true);
 tickContest(world,[bot],63000);assert.equal(c.state,'available');
 assert.equal(beginContest(c,bot,63001),true);
 tickContest(world,[bot],69001);
 assert.equal(c.winner,'b');assert.equal(bot.game.contestShards,200);
});
test('only nearby non-boss monsters are stationed as guards',()=>{
 const mobs=[{home:{x:5,z:0},hp:50},{home:{x:20,z:0},hp:50},{type:4,home:{x:0,z:0},hp:100}];
 const w={started:0,mobs};
 spawnContest(w,60000);assert.ok(mobs[0].contestPost);
 assert.equal(mobs[1].contestPost,undefined);assert.equal(mobs[2].contestPost,undefined);
 const a=make('a');beginContest(w.contest,a,60000);tickContest(w,[a],66000);
 assert.equal(mobs[0].contestPost,undefined);
});

import {advanceRoom,input} from '../src/adventure.js';
import {spawn,decide} from '../src/adventure-bots.js';
import {Territory} from '../../idle_flutter/web/combat3d/territory-engine.mjs';
import map from '../../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};

test('room clock exposes a single chest to late arrivals, independent of FPS',()=>{
 const makeHuman=id=>({id,ready:true,game:new Territory(map,{hero:'sam',stage:1,attack:30,crit:4,hp:240,skillId:'C1'},{live:true})});
 const room={},a=makeHuman('a');
 advanceRoom(room,[a],1000);
 advanceRoom(room,[a],60999);
 assert.equal(a.contest,undefined);
 const b=makeHuman('b');
 advanceRoom(room,[a,b],61000);
 assert.equal(a.contest.state,'available');
 assert.equal(a.contest,b.contest);
 // A client cannot take a chest remotely or supply an alternate coordinate.
 input(a,{type:'contestOpen',x:0,z:0,shards:999});
 assert.equal(a.contest.state,'available');
});
test('bots approach the chest, attempt it and pressure a rival opener',()=>{
 const h=make('human');
 const room={random:()=>.73,serial:0,names:new Set(),explorers:new Map([['human',h]])};
 const b=spawn(room,map,0);
 const world=room.territory={started:0,mobs:[],deadline:600000};
 const c=spawnContest(world,60000);
 h.game.players[0].x=0;h.game.players[0].z=-15;
 b.game.players.length=1;
 const p=b.game.players[0];Object.assign(p,{x:1.6,z:0,hp:p.maxHp});
 decide(room,b,[h,b],60000);
 assert.equal(c.opener,b.id);
 tickContest(world,[h],60500);assert.equal(c.state,'available');
 Object.assign(h.game.players[0],{x:1.6,z:0});
 assert.equal(beginContest(c,h,60500),true);
 b.ai.last=null;Object.assign(p,{x:5.8,z:0});
 decide(room,b,[h,b],60600);
 assert.equal(b.ai.state,'pvp');assert.equal(b.ai.target,h.id);
});

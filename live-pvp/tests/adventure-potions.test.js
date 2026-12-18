import test from 'node:test';
import assert from 'node:assert/strict';
import {input,snapshot} from '../src/adventure.js';
import {Territory} from '../../idle_flutter/web/combat3d/territory-engine.mjs';
import {sessionTick} from '../../idle_flutter/web/combat3d/territory-session.mjs';
import map from '../../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};

function make(){
 const g=new Territory(map,{hero:'sam',stage:1,attack:30,crit:4,hp:240,skillId:'C1'},{live:true});
 g.partyId='solo';g.target=()=>0;
 return g;
}
function open(g,chest,roll=.5){
 const {x,z}=g.players[0];
 const rolls=[roll,.5];
 g.random=()=>rolls.shift()??.5;
 g.opening={x,z,chest,start:g.time};g.time+=2.5;
 sessionTick(g);
 return g.drain().find(e=>e.type==='chest');
}
test('per-player chest alternation keeps all shards and at most three keys',()=>{
 const g=make(),other=make();
 const rewards=g.chests.map(chest=>open(g,chest));
 assert.deepEqual(rewards.map(e=>e.key??e.potion),['green',1,'green',1,'green',1]);
 assert.equal(g.loot.shards,150);
 assert.equal(g.loot.green,3);
 assert.equal(snapshot(g).potions,3);
 assert.equal(other.potions,0);
 assert.equal(open(other,other.chests[0]).key,'green');
});
test('normal key finds are 2% blue; gold key finds are 6% blue and 1% red',()=>{
 for(const [gold,roll,key] of [[false,.019,'blue'],[false,.02,'green'],[true,.009,'red'],[true,.01,'blue'],[true,.069,'blue'],[true,.07,'green']]){
  const g=make();assert.equal(open(g,g.chests.find(c=>c.gold===gold),roll).key,key);
 }
});
test('the server consumes only its own stock and never overheals, revives or spends at full HP',()=>{
 const g=make(),p=g.players[0],s={ready:true,game:g};
 const drink=()=>input(s,{type:'potion',amount:9000,count:9000});
 drink();assert.equal(p.hp,240);
 open(g,g.chests[0]);open(g,g.chests[1]);open(g,g.chests[2]);open(g,g.chests[3]);
 drink();assert.equal(g.potions,2);
 assert.equal(p.maxHp,312);p.hp=100;drink();assert.equal(p.hp,178);assert.equal(g.potions,1);
 p.hp=0;drink();assert.equal(g.potions,1);assert.equal(p.hp,0);
 p.hp=p.maxHp-5;s.ready=false;drink();assert.equal(p.hp,307);
 s.ready=true;drink();assert.equal(p.hp,312);assert.equal(g.potions,0);
 assert.equal(snapshot(g).players[0][2],312);
 assert.equal(snapshot(g).potions??0,0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {credit} from '../src/adventure-credit.js';
import {Territory} from '../../idle_flutter/web/combat3d/territory-engine.mjs';
import {sessionTick} from '../../idle_flutter/web/combat3d/territory-session.mjs';
import map from '../../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};

function makeGame(live=true){
 const g=new Territory(map,{hero:'sam',stage:1,attack:30,crit:4,hp:240,skillId:'C1'},{live});
 g.partyId='solo'; // The room, not sessionTick, advances monsters in LIVE.
 return g;
}
function openChest(g,chest,keyRoll,shardRoll){
 const {x,z}=g.players[0],rolls=[keyRoll,shardRoll];
 g.random=()=>rolls.shift()??.5;
 g.opening={x,z,chest,start:0};
 g.time=2.5;
 sessionTick(g);
 return g.drain().find(event=>event.type==='chest');
}
test('LIVE chest shard tiers are independent of key odds and keep their original average',()=>{
 const frequencies=gold=>{
  const counts={};
  for(let n=0;n<100;n++){
   const g=makeGame(),chest=g.chests.find(c=>c.gold===gold);
   const roll=(n+.5)/100;
   const event=openChest(g,chest,roll,roll);
   assert.equal(event.key,gold ? (roll<.01?'red':roll<.07?'blue':'green') : (roll<.02?'blue':'green'));
   assert.equal(g.loot.shards,event.shards);
   assert.equal(g.loot[event.key],1);
   counts[event.shards]=(counts[event.shards]||0)+1;
  }
  return counts;
 };
 assert.deepEqual(frequencies(false),{10:20,15:60,20:20});
 assert.deepEqual(frequencies(true),{25:20,35:60,45:20});
 const g=makeGame();
 assert.equal(openChest(g,g.chests.find(c=>!c.gold),.01,.99).shards,20);
 const practice=makeGame(false);
 assert.equal(openChest(practice,practice.chests.find(c=>!c.gold),.01,.99).shards,15);
});
test('migration accepts new minimum and all six max chests plus Orc; legacy payouts and daily limits survive',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE players(uid TEXT PRIMARY KEY,is_banned INTEGER);
 CREATE TABLE skill_wallets(uid TEXT PRIMARY KEY,shards INTEGER,updated_at INTEGER);
 CREATE TABLE demo_saves(uid TEXT PRIMARY KEY,save_json TEXT,revision INTEGER,updated_at TEXT);
 CREATE TABLE forge_keys(uid TEXT,color TEXT,quantity INTEGER,PRIMARY KEY(uid,color));
 INSERT INTO players VALUES('a',0),('b',0);
 INSERT INTO skill_wallets VALUES('a',7,0),('b',0,0);
 INSERT INTO demo_saves VALUES('a','{"owned":["sam:1"]}',3,NULL),('b','{}',1,NULL);`);
 const migrate=name=>db.exec(readFileSync(new URL('../../migrations/'+name+'.sql',import.meta.url),'utf8'));
 migrate('0018_adventure_extraction');migrate('0021_adventure_orc_extraction');
 const d1={prepare:sql=>({bind:(...args)=>({run:()=>db.prepare(sql).run(...args)})})};
 const balance=()=>db.prepare("SELECT shards FROM skill_wallets WHERE uid='a'").get().shards;
 assert.equal(await credit(d1,'old','a',{shards:150,green:3,blue:0,red:3},100),true);
 assert.equal(await credit(d1,'old-orc','b',{shards:135,green:0,blue:0,red:2,orcBoss:true},100),true);
 migrate('0022_adventure_chest_variance');
 assert.equal(db.prepare("SELECT orc_boss_reward FROM adventure_extractions WHERE run_id='old-orc'").get().orc_boss_reward,1);
 assert.equal(db.prepare("SELECT shards FROM skill_wallets WHERE uid='b'").get().shards,135);
 assert.equal(balance(),157);
 assert.equal(await credit(d1,'old','a',{shards:150,green:3,blue:0,red:3},100),false);
 const g=makeGame();
 assert.equal(g.chests.filter(c=>c.gold).length,3);assert.equal(g.chests.filter(c=>!c.gold).length,3);
 for(const chest of g.chests)openChest(g,chest,chest.gold ? .005 : .99,.99);
 assert.deepEqual(g.loot,{shards:195,green:2,blue:0,red:1});
 assert.equal(g.potions,3);
 assert.equal(await credit(d1,'all-orc','a',{...g.loot,orcBoss:true,shards:g.loot.shards+100,red:g.loot.red+1},200),true);
 assert.equal(balance(),452);
 const small=makeGame();openChest(small,small.chests.find(c=>!c.gold),.5,.01);
 assert.equal(small.loot.shards,10);
 assert.equal(await credit(d1,'min','a',small.loot,300),false);
 assert.equal(await credit(d1,'min','a',small.loot,86400000+300),true);
 assert.equal(await credit(d1,'orc','a',{shards:100,green:0,blue:0,red:1,orcBoss:true},86400000+400),true);
 assert.equal(balance(),562);
 await assert.rejects(credit(d1,'invalid','a',{...g.loot,shards:196},2*86400000),/CHECK/);
 assert.equal(db.prepare("SELECT json_extract(save_json,'$.shards') shards FROM demo_saves WHERE uid='a'").get().shards,562);
 assert.equal(db.prepare('SELECT count(*) n FROM adventure_extractions').get().n,5);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});

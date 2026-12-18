import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {joinAdventure} from '../src/adventure.js';
import {spawn} from '../src/adventure-bots.js';
import map from '../../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};

for(const ending of ['death','expiry','quit','extraction'])test('live room: real and bot loot, '+ending,async t=>{
 const survived=ending==='extraction';
 t.mock.timers.enable({apis:['Date','setTimeout'],now:100000});
 const previous=[globalThis.WebSocketPair,globalThis.Response];
 const db=new DatabaseSync(':memory:');
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE players(uid TEXT PRIMARY KEY,is_banned INTEGER);
 CREATE TABLE skill_wallets(uid TEXT PRIMARY KEY,shards INTEGER,updated_at INTEGER);
 CREATE TABLE demo_saves(uid TEXT PRIMARY KEY,save_json TEXT,revision INTEGER,updated_at TEXT);
 INSERT INTO players VALUES('a',0),('b',0);
 INSERT INTO skill_wallets VALUES('a',7,0);
 INSERT INTO demo_saves VALUES('a','{"shards":7}',3,NULL);`);
 for(const f of ['0023_adventure_session_rewards','0024_adventure_duel_extraction'])
   db.exec(readFileSync(new URL('../../migrations/'+f+'.sql',import.meta.url),'utf8'));
 class Socket extends EventTarget{ messages=[]; accept(){} close(){} send(s){this.messages.push(JSON.parse(s));} emit(data){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(data)}));}}
 globalThis.WebSocketPair=class{constructor(){this[0]=new Socket();this[1]=new Socket();}};
 globalThis.Response=class{constructor(_,init){this.status=init.status;}};
 const card={hero:'sam',stage:1,attack:30,crit:0,hp:240,skillId:'C1'};
 const room={random:Math.random,serial:0,names:new Set(),env:{ADVENTURE_BOTS_ENABLED:'false',DB:{
  prepare:sql=>({bind:(...args)=>({first:async col=>db.prepare(sql).get(...args)?.[col]??null})})
 }}};
 const join=id=>{assert.equal(joinAdventure(room,{headers:new Headers({'X-Player':id,'X-Name':id,'X-Card':JSON.stringify(card)})}).status,101);
  const s=room.explorers.get(id);s.ws.emit({type:'ready'});return s;};
 try {
  const a=join('a');Object.assign(a.game.players[0],{hp:10000,maxHp:10000});let earned=0,kills=0;
  for(const [type,award] of [['bot',60],['human',45],['human',0],['bot',30],['bot',15],['bot',10],['bot',10]]){
   const b=type==='human'?join('b'):spawn(room,map,Date.now());
   assert.ok(b,JSON.stringify({type,award,now:Date.now(),seats:[...room.explorers.keys()],a: a.game.state,remaining:a.game.remaining,deadline:room.territory?.deadline}));
   Object.assign(a.game.players[0],{x:0,z:0,action:null,nextAuto:0});
   Object.assign(b.game.players[0],{x:1,z:0,hp:3});
   b.game.setAutoAttack(false);
   for(let i=0;i<30;i++){t.mock.timers.tick(50);await Promise.resolve();}
   earned+=award;kills++;
   assert.equal(a.game.duels,kills,type+' reward '+award);
   const prizes=a.ws.messages.filter(f=>f.type==='prize');
   assert.equal(prizes.length,kills);
   assert.deepEqual(prizes.at(-1),{type:'prize',amount:award,pendingDuel:earned});
   assert.equal(db.prepare('SELECT shards FROM skill_wallets').get().shards,7);
   assert.equal(JSON.parse(db.prepare('SELECT save_json FROM demo_saves').get().save_json).shards,7);
  }
  assert.equal(a.ws.messages.filter(f=>f.state==='running').at(-1).loot.shards,earned);
  if(ending==='quit')a.ws.emit({type:'quit'});
  else if(ending==='expiry')room.territory.deadline=Date.now();
  else {
   Object.assign(a.game.players[0],{x:0,z:22,hp:survived?10000:0});
   a.game.exitTicks=180;
  }
  for(let i=0;i<15;i++){t.mock.timers.tick(50);await Promise.resolve();}
  const terminal=a.ws.messages.filter(f=>f.state&&f.state!=='running').at(-1);
  if(ending==='quit')assert.equal(terminal,undefined);
  else {
   assert.equal(terminal.state,survived?'extracted':ending==='expiry'?'expired':'finished');
   assert.equal(terminal.pendingDuel,0);
   assert.equal(terminal.loot.shards,survived?earned:0);
  }
  assert.equal(db.prepare('SELECT shards FROM skill_wallets').get().shards,survived?7+earned:7);
 }finally{for(const s of [...room.explorers.values()])if(!s.bot)s.end();}
 [globalThis.WebSocketPair,globalThis.Response]=previous;
 db.close();
});

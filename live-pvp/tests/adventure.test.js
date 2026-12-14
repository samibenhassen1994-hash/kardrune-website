import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {input,credit,joinAdventure,advanceRoom,snapshot} from '../src/adventure.js';
import {Territory} from '../../idle_flutter/web/combat3d/territory-engine.mjs';
import {interact} from '../../idle_flutter/web/combat3d/territory-session.mjs';
import map from '../../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};
const card={hero:'sam',stage:1,attack:30,crit:4,hp:240,skillId:'C1'};
function loot(){
 const g=new Territory(map,card),p=g.players[0];
 Object.assign(p,{x:3,z:-18.5});
 g.players[4].hp=0;interact(g);g.advance(2.6);
 assert.equal(g.loot.shards,15);assert.equal(g.loot.green+g.loot.blue,1);
 return g;
}
test('only living players reaching the exit keep loot, ending the run',()=>{
 const g=loot(),p=g.players[0];Object.assign(p,{x:0,z:22});g.advance(2.9);
 assert.equal(g.state,'running');
 g.move(1,0,.03);g.advance(.2);
 assert.equal(g.state,'running');assert.ok(g.exitTicks<15);
 g.advance(2.9);
 assert.equal(g.state,'extracted');
 const dead=loot();Object.assign(dead.players[0],{x:0,z:22,hp:0});dead.advance(.1);
 assert.equal(dead.state,'finished');assert.deepEqual(Object.values(dead.loot),[0,0,0,0]);
});
test('input does not accept positions or claims and skill becomes reusable after 60s',()=>{
 const game=new Territory(map,card),s={ready:true,game},p=game.players[0];
 input(s,{type:'move',x:10,z:22});input(s,{type:'extract',shards:99});assert.equal(s.x,undefined);assert.equal(game.loot.shards,0);
 p.z=-17;input(s,{type:'skill'});assert.equal(p.cooldowns.skill,60);
 game.advance(1);p.z=-26;game.advance(57);assert.equal(game.canQueue(0,'skill'),false);
 game.advance(2.1);assert.ok(game.canQueue(0,'skill'));
});
test('atomic extraction ledger, replay, bans and save isolation',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE players(uid TEXT PRIMARY KEY,is_banned INTEGER);
 CREATE TABLE skill_wallets(uid TEXT PRIMARY KEY,shards INTEGER,updated_at INTEGER);
 CREATE TABLE demo_saves(uid TEXT PRIMARY KEY,save_json TEXT,revision INTEGER,updated_at TEXT);
 CREATE TABLE forge_keys(uid TEXT,color TEXT,quantity INTEGER,PRIMARY KEY(uid,color));
 INSERT INTO players VALUES('a',0),('b',1);
 INSERT INTO skill_wallets VALUES('a',7,0),('b',13,0);
 INSERT INTO demo_saves VALUES('a','{"owned":["sam:1"]}',3,NULL),('b','{}',1,NULL);`);
 db.exec(readFileSync(new URL('../../migrations/0018_adventure_extraction.sql',import.meta.url),'utf8'));
 const mock={prepare:sql=>({bind:(...args)=>({run:()=>db.prepare(sql).run(...args)})})};
 const bag={shards:50,green:1,red:1,blue:0};
 for(let i=0;i<2;i++)await credit(mock,'run','a',bag);
 await assert.rejects(credit(mock,'other','b',bag));
 assert.equal(db.prepare('SELECT sum(quantity) n FROM forge_keys').get().n,2);
 const save=db.prepare("SELECT * FROM demo_saves WHERE uid='a'").get();
 assert.equal(save.revision,4);assert.deepEqual(JSON.parse(save.save_json),{owned:['sam:1'],shards:57});
 assert.equal(db.prepare("SELECT shards FROM skill_wallets WHERE uid='b'").get().shards,13);
 assert.equal(await credit(mock,'second','a',bag),true);
 assert.equal(await credit(mock,'third','a',bag),false);
 assert.equal(db.prepare('SELECT sum(quantity) n FROM forge_keys').get().n,4);
 assert.equal(db.prepare("SELECT shards FROM skill_wallets WHERE uid='a'").get().shards,107);
 assert.equal(await credit(mock,'next-day','a',bag,Date.now()+86400000),true);
 assert.equal(await credit(mock,'next-day','a',bag,Date.now()+86400000),false);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 db.close();
});
test('two simulated WebSocket clients see each other, not private IDs or loot',async()=>{
 const saved=[globalThis.WebSocketPair,globalThis.Response],room={};
 class Socket extends EventTarget{accept(){}close(){}send(data){this.frame=JSON.parse(data)}}
 globalThis.WebSocketPair=class{constructor(){this[0]=new Socket();this[1]=new Socket()}};
 globalThis.Response=class{constructor(_,init){this.status=init.status}};
 try{
  for(const uid of ['private1','private2']){
   const req={headers:new Headers({'X-Player':uid,'X-Card':JSON.stringify(card),'X-Name':'Hero'})};
   assert.equal(joinAdventure(room,req).status,101);assert.equal(joinAdventure(room,req).status,409);
   room.explorers.get(uid).ws.dispatchEvent(new MessageEvent('message',{data:'{"type":"ready"}'}));
  }
  const [a,b]=room.explorers.values();
  Object.assign(a.game.players[0],{x:-.7,z:-17});
  Object.assign(b.game.players[0],{x:.8,z:-17});
  a.ws.dispatchEvent(new MessageEvent('message',{data:'{"type":"skill"}'}));
  await new Promise(r=>setTimeout(r,330));
  assert.equal(b.ws.frame.combat[0].action.kind,'skill');
  assert.equal(a.ws.frame.combat[0].action.kind,'auto');
  assert.deepEqual(a.ws.frame.players.slice(1),b.ws.frame.players.slice(1));
  for(const s of room.explorers.values()){
   const peers=s.ws.frame.peers;assert.equal(peers.length,1);assert.equal(peers[0].length,5);
   assert.ok(!JSON.stringify(peers).includes('private'));
  }
  a.ws.dispatchEvent(new Event('close'));
  assert.ok(room.exploreTimer);
  b.ws.dispatchEvent(new Event('error'));
  assert.equal(room.exploreTimer,null);
  assert.equal(room.territory,null);
  joinAdventure(room,{headers:new Headers({'X-Player':'private1','X-Card':JSON.stringify(card),'X-Name':'Hero'})});
  assert.ok(room.exploreTimer);
  room.explorers.get('private1').seen-=21000;
  await new Promise(r=>setTimeout(r,110));
  assert.equal(room.exploreTimer,null);
 }finally{clearTimeout(room.exploreTimer);[globalThis.WebSocketPair,globalThis.Response]=saved;}
});

function setup(){
 const room={},make=id=>({id,game:new Territory(map,{...card,crit:0})});
 const a=make('a'),b=make('b'),c=make('c');
 const party=[a,b,c];
 Object.assign(a.game.players[0],{x:-.7,z:-17});
 Object.assign(b.game.players[0],{x:.8,z:-17});
 let now=0;
 const advance=n=>{for(let i=0;i<n;i++)advanceRoom(room,party,now+=100);};
 advance(1);
 return {a,b,c,party,advance,make};
}
test('shared enemy takes both hits, attacks just once, awards contributors and respawns once',()=>{
 const {a,b,c,advance}=setup(),mob=a.game.players[4];
 mob.crit=0;
 advance(13);
 assert.equal(mob.hp,mob.maxHp-60);
 assert.equal(a.game.players[0].hp,240-mob.attack);
 assert.equal(b.game.players[0].hp,240);
 assert.deepEqual(snapshot(a.game).players.slice(1),snapshot(b.game).players.slice(1));
 advance(50);
 assert.equal(mob.hp,0);
 assert.deepEqual([a.game.xp,b.game.xp,c.game.xp],[55,55,0]);
 assert.deepEqual([a,b,c].map(s=>snapshot(s.game).kills),[1,1,0]);
 advance(360);assert.equal(mob.hp,0);
 assert.deepEqual([a,b,c].map(s=>snapshot(s.game).kills),[1,1,0]);
 for(const s of [a,b])s.game.players[0].z=-25;
 advance(3);assert.equal(a.game.players[4],b.game.players[4]);
 assert.equal(b.game.players[4].hp,mob.maxHp);
 assert.equal(a.game.xp,55);
});
test('late join inherits injured monsters and a disconnect transfers aggro without resetting HP',()=>{
 const {a,b,advance,party,make}=setup();
 advance(7);
 const hp=a.game.players[4].hp;
 party.shift();const d=make('d');party.push(d);advance(2);
 assert.equal(d.game.players[4].hp,hp);
 assert.equal(b.game.players[4].focus,'b');
 assert.equal(d.game.time,b.game.time);
 assert.notEqual(d.game.loot,b.game.loot);
 assert.notEqual(d.game.chests,b.game.chests);
});

test('chest event exposes only this opening and matches the awarded key',()=>{
 const game=loot();
 const events=snapshot(game).events.filter(e=>e.type==='chest');
 assert.equal(events.length,1);
 assert.equal(events[0].shards,15);
 assert.equal(game.loot[events[0].key],1);
 assert.equal(snapshot(game).events.length,0);
});
test('hunting enemy and player share the same attack recovery',()=>{
 const game=new Territory(map,card);
 Object.assign(game.players[0],{x:0,z:-17});
 Object.assign(game.players[4],{x:0,z:-16,state:'hunt',nextAuto:0});
 game.step();
 assert.equal(game.players[4].action.kind,'auto');
 assert.equal(game.players[0].action.kind,'auto');
 assert.equal(game.players[4].nextAuto,game.players[0].nextAuto);
});

test('room deadline applies to late arrivals and cancels extraction before payout',()=>{
 const room={},make=id=>({id,game:new Territory(map,card)});
 const a=make('a'),b=make('b');
 advanceRoom(room,[a],1000);
 advanceRoom(room,[a,b],598000);
 assert.equal(a.game.remaining,3);assert.equal(b.game.remaining,3);
 for(const s of [a,b]){
  s.game.loot.shards=15;s.game.exitTicks=180;
  Object.assign(s.game.players[0],{x:0,z:22});
 }
 advanceRoom(room,[a,b],601000);
 for(const s of [a,b]){
  assert.equal(s.game.state,'expired');assert.equal(s.game.loot.shards,0);
 }
});

test('room shutdown closes all sockets, clears the timer and starts a fresh clock',async()=>{
 const saved=[globalThis.WebSocketPair,globalThis.Response],room={};
 class Socket extends EventTarget{accept(){}close(){this.closed=true;}send(data){this.frame=JSON.parse(data);}}
 globalThis.WebSocketPair=class{constructor(){this[0]=new Socket();this[1]=new Socket();}};
 globalThis.Response=class{constructor(_,init){this.status=init.status;}};
 const join=uid=>{
  joinAdventure(room,{headers:new Headers({'X-Player':uid,'X-Card':JSON.stringify(card),'X-Name':'Hero'})});
  const s=room.explorers.get(uid);
  s.ws.dispatchEvent(new MessageEvent('message',{data:'{"type":"ready"}'}));
  return s.ws;
 };
 try{
  const sockets=[join('a'),join('b')];
  await new Promise(r=>setTimeout(r,110));
  room.territory.deadline=Date.now()-1;
  await new Promise(r=>setTimeout(r,110));
  for(const socket of sockets){
   assert.equal(socket.frame.state,'expired');
   assert.equal(socket.closed,true);
  }
  assert.equal(room.explorers.size,0);assert.equal(room.exploreTimer,null);
  const fresh=join('a');
  await new Promise(r=>setTimeout(r,110));
  assert.ok(fresh.frame.remaining>599);
 }finally{clearTimeout(room.exploreTimer);[globalThis.WebSocketPair,globalThis.Response]=saved;}
});

test('successful exit after daily quota sends no rewards',async()=>{
 const saved=[globalThis.WebSocketPair,globalThis.Response];
 const room={env:{DB:{prepare:()=>({bind:()=>({run:async()=>({meta:{changes:0}})})})}}};
 class Socket extends EventTarget{accept(){}close(){}send(data){this.frame=JSON.parse(data);}}
 globalThis.WebSocketPair=class{constructor(){this[0]=new Socket();this[1]=new Socket();}};
 globalThis.Response=class{constructor(_,init){this.status=init.status;}};
 try{
  joinAdventure(room,{headers:new Headers({'X-Player':'a','X-Card':JSON.stringify({...card,daily:2}),'X-Name':'Hero'})});
  const s=room.explorers.get('a');
  s.ws.dispatchEvent(new MessageEvent('message',{data:'{"type":"ready"}'}));
  Object.assign(s.game.players[0],{x:0,z:22});
  Object.assign(s.game.loot,{shards:15,blue:1});
  s.game.exitTicks=180;
  await new Promise(r=>setTimeout(r,220));
  assert.equal(s.ws.frame.state,'extracted');
  assert.equal(s.ws.frame.paid,false);
  assert.equal(s.ws.frame.daily,2);
  assert.deepEqual(Object.values(s.ws.frame.loot),[0,0,0,0]);
  assert.equal(room.explorers.size,0);
 }finally{clearTimeout(room.exploreTimer);[globalThis.WebSocketPair,globalThis.Response]=saved;}
});

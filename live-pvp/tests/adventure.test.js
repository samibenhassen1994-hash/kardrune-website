import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {input,credit,matchAdventure,joinAdventure,advanceRoom,snapshot} from '../src/adventure.js';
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
  const send=(s,m)=>s.ws.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(m)}));
  send(a,{type:'chat',text:'Hi',name:'fake'});
  assert.equal(b.ws.frame.row.name,'Hero');
  send(a,{type:'invite',id:b.id});
  assert.equal(b.ws.frame.type,'invite');
  send(b,{type:'accept',id:a.id});
  assert.ok(a.group&&a.group===b.group);
  a.ws.dispatchEvent(new Event('close'));
  assert.equal(b.group,null);
  assert.ok(room.exploreTimer);
  b.ws.dispatchEvent(new Event('error'));
  assert.equal(room.exploreTimer,null);
  assert.equal(room.territory,null);assert.deepEqual(room.chat,[]);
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

test('empty extraction ends after standing still and preserves daily quota without D1',async()=>{
 const saved=[globalThis.WebSocketPair,globalThis.Response];
 let writes=0;
 const room={env:{DB:{prepare(){writes++;throw Error();}}}};
 class Socket extends EventTarget{accept(){}close(){}send(data){this.frame=JSON.parse(data);}}
 globalThis.WebSocketPair=class{constructor(){this[0]=new Socket();this[1]=new Socket();}};
 globalThis.Response=class{constructor(_,init){this.status=init.status;}};
 try{
  joinAdventure(room,{headers:new Headers({'X-Player':'a','X-Card':JSON.stringify({...card,daily:1}),'X-Name':'Hero'})});
  const s=room.explorers.get('a');
  s.ws.dispatchEvent(new MessageEvent('message',{data:'{"type":"ready"}'}));
  Object.assign(s.game.players[0],{x:0,z:22});
  assert.equal(s.game.loot.shards,0);
  s.game.exitTicks=180;
  await new Promise(r=>setTimeout(r,220));
  assert.equal(s.ws.frame.state,'extracted');
  assert.equal(s.ws.frame.paid,false);
  assert.equal(s.ws.frame.daily,1);assert.equal(writes,0);
  assert.deepEqual(Object.values(s.ws.frame.loot),[0,0,0,0]);
  assert.equal(room.explorers.size,0);
 }finally{clearTimeout(room.exploreTimer);[globalThis.WebSocketPair,globalThis.Response]=saved;}
});

import {social,payDuel} from '../src/expedition.js';
function center(){
 const ctx=setup();
 for(const [i,s] of ctx.party.entries()){
  s.ready=true;s.messages=[];s.ws={send:x=>s.messages.push(JSON.parse(x))};
  Object.assign(s.game.players[0],{x:i,z:i===2?20:0,nextAuto:0});
 }
 return ctx;
}
test('central PvP hits once and ends a defeated run with no chest loot',()=>{
 const {a,b,advance}=center();
 b.game.players[0].hp=12;b.game.loot.shards=35;
 advance(10);
 assert.equal(a.game.duels,1);assert.equal(b.killer,a);
 assert.equal(b.game.state,'finished');assert.equal(b.game.loot.shards,0);
 assert.equal(a.game.players.length,11);
});
test('both must remain inside; accepting a party cancels pending attacks',()=>{
 for(const mode of ['leave','party']){
  const {a,b,advance,party}=center();
  const room={explorers:new Map(party.map(s=>[s.id,s]))};
  // Keep the monster camp near the southern boundary out of this duel.
  for(const mob of a.game.players.slice(1)){mob.hp=0;mob.respawn=1000;}
  advance(2);assert.equal(a.game.players[0].action.peer,b.id);
  if(mode==='leave'){
   a.game.players[0].z=9.9;b.game.players[0].z=10.1;
  }else{
   social(room,b,{type:'accept',id:a.id},10);assert.ok(!b.group);
   social(room,a,{type:'invite',id:b.id},20);
   social(room,b,{type:'accept',id:a.id},21);assert.ok(a.group&&a.group===b.group);
  }
  advance(23);assert.equal(b.game.players[0].hp,240);assert.equal(a.game.players[0].hp,240);
 }
});
test('chat bounded, throttled and attributed to the actual participant',()=>{
 const {a,b,party}=center(),room={explorers:new Map(party.map(s=>[s.id,s]))};
 for(let i=0;i<32;i++)social(room,a,{type:'chat',id:b.id,text:'hi '+i},i*1000);
 social(room,a,{type:'chat',text:'spam'},31001);
 assert.equal(room.chat.length,30);assert.equal(b.messages.length,32);
 assert.equal(room.chat.at(-1).id,a.id);
});
test('duel payout is atomic, 50 once per rival and room, without overwriting saves',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE players(uid TEXT PRIMARY KEY,is_banned INTEGER);
 CREATE TABLE skill_wallets(uid TEXT PRIMARY KEY,shards INTEGER,updated_at INTEGER);
 CREATE TABLE demo_saves(uid TEXT PRIMARY KEY,save_json TEXT,revision INTEGER,updated_at TEXT);
 INSERT INTO players VALUES('a',0),('b',0);
 INSERT INTO skill_wallets VALUES('a',7,0);
 INSERT INTO demo_saves VALUES('a','{"owned":[1]}',3,NULL);`);
 db.exec(readFileSync(new URL('../../migrations/0019_adventure_duels.sql',import.meta.url),'utf8'));
 const mock={prepare:sql=>({bind:(...args)=>({run:()=>db.prepare(sql).run(...args)})})};
 const pay=(id,room='x')=>payDuel(mock,room,{uid:'a'},{uid:'b',id},100);
 assert.ok(await pay('run'));assert.equal(await pay('run'),false);assert.equal(await pay('other'),false);
 assert.equal(db.prepare('SELECT shards FROM skill_wallets').get().shards,57);
 assert.deepEqual(JSON.parse(db.prepare('SELECT save_json FROM demo_saves').get().save_json),{owned:[1],shards:57});
 db.exec('UPDATE players SET is_banned=1');await assert.rejects(pay('again','y'));
 assert.equal(db.prepare('SELECT count(*) n FROM adventure_duels').get().n,1);
});
test('level ten is final and never carried over',()=>{
 const g=new Territory(map,card);
 for(let i=0;i<60;i++){g.players[3]=g.spawn(3);g.players[3].hp=0;g.advance(.1);}
 assert.equal(g.level,10);assert.equal(g.xp,0);assert.equal(g.players[0].crit<=25,true);
 assert.equal(new Territory(map,card).level,1);
});

test('poison and counterattacks credit their actual source',()=>{
 for(const counter of [false,true]){
  const {a,b,advance}=center(),p=a.game.players[0],q=b.game.players[0];
  p.hp=5;q.nextAuto=100;
  if(counter){q.skill='N3';q.used.armed=true;}
  else p.dots.push({amount:6,left:2,id:'N2',duelist:b.id});
  advance(9);assert.equal(p.hp,0);assert.equal(a.killer,b);assert.equal(b.game.duels,1);
 }
});

test('Adventure fills rooms first, reuses seats, isolates parties and frees timers on quit',()=>{
 const old=[globalThis.WebSocketPair,globalThis.Response],lobby={};
 class Socket extends EventTarget{accept(){}close(){}send(){}}
 globalThis.WebSocketPair=class{constructor(){this[0]=new Socket();this[1]=new Socket();}};
 globalThis.Response=class{constructor(_,init){this.status=init.status;}};
 const join=uid=>matchAdventure(lobby,{headers:new Headers({'X-Player':uid,'X-Card':JSON.stringify(card),'X-Name':'Hero'})}).status;
 const quit=s=>s.ws.dispatchEvent(new MessageEvent('message',{data:'{"type":"quit"}'}));
 try{
  for(let i=0;i<12;i++)assert.equal(join('p'+i),101);
  assert.equal(lobby.rooms.size,1);
  assert.equal(join('p5'),409);
  assert.equal(join('friend'),101);
  const [a,b]=lobby.rooms;
  assert.equal(a.explorers.size,12);
  assert.equal(b.explorers.size,1);
  assert.equal(join('friend'),409);
  const oldSeat=a.explorers.get('p0');
  quit(oldSeat);
  assert.equal(join('new'),101);
  assert.ok(a.explorers.has('new'));
  assert.equal(lobby.rooms.size,2);
  assert.equal(join('p0'),101);
  assert.ok(b.explorers.has('p0'));
  oldSeat.end();
  assert.equal(b.explorers.size,2);
  for(const s of a.explorers.values())quit(s);
  assert.equal(a.exploreTimer,null);
  assert.equal(lobby.rooms.size,1);
  assert.equal(join('p2'),101);
  assert.ok(b.explorers.has('p2'));
  for(const s of b.explorers.values())quit(s);
  assert.equal(lobby.rooms.size,0);
  assert.equal(b.exploreTimer,null);
 }finally{
  for(const room of lobby.rooms||[])clearTimeout(room.exploreTimer);
  [globalThis.WebSocketPair,globalThis.Response]=old;
 }
});

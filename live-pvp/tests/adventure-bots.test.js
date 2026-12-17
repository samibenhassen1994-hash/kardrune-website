import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {matchAdventure,advanceRoom,rewardDuel} from '../src/adventure.js';
import {populate,remove,think,cooperate,spawn,decide} from '../src/adventure-bots.js';
import {social} from '../src/expedition.js';
import map from '../../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};
import {Territory} from '../../idle_flutter/web/combat3d/territory-engine.mjs';
import {config} from '../src/adventure-bot-config.js';
const card={hero:'sam',stage:1,attack:30,crit:4,hp:240,skillId:'C1'};
class Socket extends EventTarget{accept(){}close(){}send(data){this.last=JSON.parse(data)}}
function fixture(){
 let seed=5;
 const human={uid:'a',id:'a',name:'A',ready:true,ws:new Socket(),game:new Territory(map,card)};
 const room={random:()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),explorers:new Map([['a',human]])};
 populate(room,map,0);
 const bots=[...room.explorers.values()].slice(1);
 return {room,human,bots,b:bots[0]};
}
test('real admissions replace AI and last departure stops all work',()=>{
 const old=[globalThis.WebSocketPair,globalThis.Response],lobby={env:{ADVENTURE_BOTS_ENABLED:'true'}};
 globalThis.WebSocketPair=class{constructor(){this[0]=new Socket();this[1]=new Socket();}};
 globalThis.Response=class{constructor(_,init){this.status=init.status;}};
 const join=uid=>matchAdventure(lobby,{headers:new Headers({'X-Player':uid,'X-Card':JSON.stringify(card),'X-Name':'Hero'})});
 try{
  assert.equal(config.enabled,false);
  join('first');
  const [room]=lobby.rooms;
  assert.ok(room.explorers.size>=6&&room.explorers.size<=8);
  const oldSize=room.explorers.size;
  join('second');assert.equal(room.explorers.size,oldSize+1);
  assert.equal(room.explorers.get('second').game.level,1);
  for(let i=0;i<11;i++)join('p'+i);
  assert.equal(lobby.rooms.size,2);
  assert.equal(room.explorers.size,12);
  room.explorers.get('second').end();join('friend');
  assert.ok(room.explorers.has('friend'));
  assert.equal(join('friend').status,409);
 }finally{
  for(const room of lobby.rooms){
   for(const s of room.explorers.values())if(!s.bot)s.end();
   assert.equal(room.exploreTimer,null);assert.equal(room.explorers.size,0);
  }
  [globalThis.WebSocketPair,globalThis.Response]=old;
 }
 assert.equal(lobby.rooms.size,0);
});
test('staggered spawns, no bot sockets, shared monsters, cleanup and delayed replacement',()=>{
 const {room,b,human}=fixture();
 assert.ok(room.nextSpawn>=5000&&room.nextSpawn<=15000);
 const n=room.explorers.size;
 think(room,map,room.nextSpawn);
 assert.equal(room.explorers.size,n+1);
 assert.equal(b.ws,undefined);
 const all=[...room.explorers.values()];advanceRoom(room,all,0);
 const mob=b.game.players[1];assert.equal(mob,human.game.players[1]);
 mob.focus=b.id;mob.contributors=new Set([b.id]);
 human.invite={from:b.id};human.game.players[0].dots=[{duelist:b.id}];
 remove(room,b,5000);
 assert.equal(mob.focus,null);assert.equal(mob.contributors.size,0);
 assert.equal(human.invite,null);assert.equal(human.game.players[0].dots.length,0);
 assert.ok(room.replacements[0]>=8000&&room.replacements[0]<=15000);
 assert.equal(spawn({explorers:new Map()},map,0),undefined);
});
test('greetings in seven languages get a single delayed reply even during bursts',()=>{
 const {room,human}=fixture();
 let now=100;
 for(const text of ['Ciao','Hello','Hola','Hallo','こんにちは','안녕하세요','你好']){
  social(room,human,{type:'chat',text},now);
  const at=room.reply.at;
  assert.ok(at-now>=2000&&at-now<=10000);
  social(room,human,{type:'chat',text},now+1100);
  assert.equal(at,room.reply.at);
  think(room,map,at);
  assert.equal(room.reply,null);assert.notEqual(room.chat.at(-1).id,human.id);
  now+=20000;
 }
 assert.equal(room.chat.filter(row=>row.id!=='a').length,7);
});
test('party decisions wait, vary and protect friends from attacks',()=>{
 for(const accept of [true,false]){
  const {room,human,b}=fixture(),all=[human,b];
  room.random=()=>accept?0:.99;
  social(room,human,{type:'invite',id:b.id},10);
  cooperate(room,b,all,20);
  assert.equal(b.group,undefined);assert.ok(b.invite.at>=1520&&b.invite.at<=8020);
  cooperate(room,b,all,8100);
  assert.equal(!!b.group,accept);
  if(accept){
   for(const s of all)Object.assign(s.game.players[0],{x:0,z:0});
   advanceRoom(room,all,0);advanceRoom(room,all,100);
   assert.equal(b.game.players[0].action,null);
  }
 }
});
test('bot skill and shared duel rules against human and AI',()=>{
 for(const otherBot of [true,false]){
  const {room,human,b}=fixture(),other=otherBot?spawn(room,map,0):human;
  const all=[b,other];
  for(const s of all)Object.assign(s.game.players[0],{x:0,z:0});
  other.game.players[0].hp=1;
  b.game.players[0].hp=Math.ceil(b.game.players[0].maxHp*.5);
  advanceRoom(room,all,0);decide(room,b,all,1);
  assert.ok(b.game.wantsSkill);
  for(let i=1;i<=35;i++)advanceRoom(room,all,i*50);
  assert.ok(b.game.players[0].cooldowns.skill>0);
  assert.equal(other.killer,b);
 }
});
test('chests and extraction only change bot transient state',()=>{
 const {room,human,b}=fixture(),g=b.game,all=[human,b];
 const p=g.players[0],chest=g.chests[1];
 Object.assign(p,{x:chest.x+1,z:chest.z});
 advanceRoom(room,all,0);decide(room,b,all,1);
 assert.ok(g.opening);
 for(let i=1;i<=55;i++)advanceRoom(room,all,i*50);
 assert.ok(chest.opened);assert.equal(human.game.chests[1].opened,false);
 Object.assign(p,{x:0,z:22});b.ai.exiting=true;
 decide(room,b,all,2800);
 for(let i=56;i<=125;i++)advanceRoom(room,all,i*50);
 assert.equal(g.state,'extracted');
});
test('D1 limits survive reconnect, life and room retries, no AI wallets',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE players(uid TEXT PRIMARY KEY,is_banned INTEGER);
 CREATE TABLE skill_wallets(uid TEXT PRIMARY KEY,shards INTEGER,updated_at INTEGER);
 CREATE TABLE demo_saves(uid TEXT PRIMARY KEY,save_json TEXT,revision INTEGER,updated_at TEXT);
 INSERT INTO players VALUES('a',0);
 INSERT INTO skill_wallets VALUES('a',7,0);
 INSERT INTO demo_saves VALUES('a','{"owned":[1]}',3,NULL);`);
 db.exec(readFileSync(new URL('../../migrations/0020_adventure_bot_rewards.sql',import.meta.url),'utf8'));
 const mock={prepare:sql=>({bind:(...args)=>({run:()=>db.prepare(sql).run(...args)})})};
 const pay=(id,room,time)=>rewardDuel(mock,room,{uid:'a',born:0},{bot:true,id,born:0},time);
 assert.equal(await rewardDuel(null,'x',{bot:true},{},1),false);
 assert.equal(await pay('a','1',100),false);
 assert.equal(await pay('a','1',20000),true);
 assert.equal(await pay('a','2',120000),false);
 assert.equal(await pay('b','1',120000),false);
 assert.equal(await pay('b','2',21000),false);
 assert.equal(db.prepare('SELECT shards FROM skill_wallets').get().shards,57);
 for(let i=2;i<=5;i++)assert.equal(await pay(String(i),String(i),100000*i),i<=4);
 assert.equal(await pay('new','r',86400001),true);
 assert.equal(db.prepare('SELECT count(*) n FROM players').get().n,1);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('shared monster awards XP only to the contributing bot and scales its real card',()=>{
 const {room,b,human}=fixture(),all=[human,b],g=b.game;
 advanceRoom(room,all,0);
 const level=g.level,mob=g.players.find(m=>m.level===level);
 Object.assign(human.game.players[0],{x:0,z:22});
 g.xp=g.required-1;
 Object.assign(g.players[0],{x:mob.x+.7,z:mob.z});
 mob.hp=1;mob.nextAuto=100;
 for(let i=1;i<=60;i++)advanceRoom(room,all,i*50);
 assert.equal(mob.hp,0);
 assert.equal(g.kills,1);
 assert.equal(human.game.kills,0);
 assert.equal(g.level,level+1);
 assert.equal(g.players[0].attack,Math.round(g.base.attack*(1+.25*level)));
});

test('nearby AI rivals commit in the circle, never pursue a party member',()=>{
 const {room,b}=fixture(),other=spawn(room,map,0);
 const p=b.game.players[0],q=other.game.players[0];
 Object.assign(p,{x:0,z:0});Object.assign(q,{x:0,z:3,hp:p.hp,attack:p.attack});
 const all=[b,other];
 room.random=()=>.1;
 decide(room,b,all,100);
 assert.equal(b.ai.target,other.id);
 assert.ok(b.z>0);
 assert.ok(b.ai.duelUntil>100);
 assert.doesNotMatch(b.name,/AI| · |[0-9]/);
 b.group=other.group='party';
 decide(room,b,all,600);
 assert.equal(b.ai.target,null);
});

function huntingFixture(){
 const {room,b,human}=fixture(),g=b.game,all=[human,b];
 advanceRoom(room,all,0);
 g.level=1;
 Object.assign(g.players[0],{x:0,z:-16,hp:300,maxHp:300,attack:65});
 Object.assign(human.game.players[0],{x:0,z:22});
 // Deterministic geometry; keep the real mob objects and server ticks.
 g.boxes=[];human.game.boxes=[];
 const strong=g.players[1],same=g.players[4],plus=g.players[2];
 for(const m of g.players.slice(1))Object.assign(m,{x:25,z:25,home:{x:25,z:25},attack:0,nextAuto:999});
 const place=(m,z)=>Object.assign(m,{x:0,z,home:{x:0,z}});
 return {room,b,human,g,all,strong,same,plus,place};
}
test('bot automatic attack and skill prefer a same-level mob over a much stronger closer one',()=>{
 for(const useSkill of [false,true]){
  const {room,g,all,strong,same,place}=huntingFixture();
  place(strong,-15.25);place(same,-14.5);
  const old=strong.hp,oldSame=same.hp;
  g.wantsSkill=useSkill;
  for(let t=50;t<=1800;t+=50)advanceRoom(room,all,t);
  assert.equal(strong.hp,old);
  assert.ok(same.hp<oldSame);
  if(useSkill)assert.ok(g.players[0].cooldowns.skill>0);
 }
});
test('bot picks a level +1 only when healthy and able to handle it, and never hits +2 or the Orc',()=>{
 const {g,human,strong,plus,place}=huntingFixture(),p=g.players[0];
 place(plus,-15);place(strong,-15.5);
 assert.equal(g.players[g.target(0)],plus);
 p.hp=200;
 assert.equal(g.target(0),0);
 p.hp=p.maxHp;plus.attack=200;
 assert.equal(g.target(0),0);
 place(plus,-9);strong.type=4;strong.level=g.level=10;
 assert.equal(g.target(0),0);
 Object.assign(human.game.players[0],{x:p.x,z:p.z});
 assert.equal(human.game.players[human.game.target(0)],strong);
});
test('overlevel aggro makes the bot move away without queuing an attack',()=>{
 const {room,b,g,all,strong,place}=huntingFixture();
 place(strong,-13);
 strong.focus=b.id;
 decide(room,b,all,10);
 assert.equal(b.ai.state,'flee');
 assert.ok(b.z<0);
 assert.ok(!g.wantsSkill);
 assert.ok(!b.ai.exiting);
});

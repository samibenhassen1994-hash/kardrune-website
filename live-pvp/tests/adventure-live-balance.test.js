import test from 'node:test';
import assert from 'node:assert/strict';
import {Territory,sessionSeconds} from '../../idle_flutter/web/combat3d/territory-engine.mjs';
import {award} from '../../idle_flutter/web/combat3d/territory-session.mjs';
import {orcTick} from '../../idle_flutter/web/combat3d/territory-orc.mjs';
import {joinAdventure, snapshot, advanceRoom} from '../src/adventure.js';
import {spawn} from '../src/adventure-bots.js';
import map from '../../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};

const card={hero:'sam',stage:2,attack:52,crit:8,hp:340,skillId:'C1'};
const game=(live=true,changes={})=>new Territory(map,{...card,orcBoss:true,...changes},{live});
const spec=[[300,32,1.3],[220,20,2],[380,40,1.8],[260,25,1.6]];
const legacy=[[166,13],[135,10],[205,16],[148,11]];

test('LIVE uses selected card bases, linear growth and 10% bonus healing; EXP and cap are unchanged',()=>{
 const g=game(),p=g.players[0];
 p.hp=115;
 assert.equal(g.required,110);
 award(g,110);
 assert.deepEqual([p.maxHp,p.hp,p.attack,p.crit,g.required],[442,261,65,9,155]);
 for(let level=3;level<=10;level++){
  award(g,g.required);
  assert.equal(p.maxHp,Math.round(340*(1+.30*(level-1))));
  assert.equal(p.attack,Math.round(52*(1+.25*(level-1))));
  assert.equal(p.crit,Math.min(25,Math.round(8*(1+.18*(level-1)))));
  assert.equal(g.required,110+45*(level-1));
 }
 award(g,9999);
 assert.deepEqual([g.level,g.xp,g.remaining,sessionSeconds],[10,0,600,600]);
 const practice=game(false),q=practice.players[0];q.hp=115;award(practice,110);
 assert.deepEqual([q.maxHp,q.hp,q.attack,q.crit],[595,501,78,9]);
});

test('native camp and respawn stats use bases only once, +30% per level, with prior crit scaling',()=>{
 const g=game(),practice=game(false);
 const types=new Set();
 for(const [i,p] of g.players.entries()){
  if(!i||p.type===4)continue;
  const [hp,atk,seconds]=spec[p.type],k=1+.30*(p.level-1);
  assert.deepEqual([p.maxHp,p.attack,p.attackInterval],[Math.round(hp*k),Math.round(atk*k),seconds]);
  assert.deepEqual([g.spawn(i).maxHp,g.spawn(i).attack],[p.maxHp,p.attack]);
  assert.equal(p.crit,Math.round(4*(1+.18*(p.level-1))));
  const q=practice.players[i],k0=1+.18*(q.level-1);
  assert.deepEqual([q.maxHp,q.attack,q.attackInterval],[Math.round(legacy[q.type][0]*k0*1.22),Math.round(legacy[q.type][1]*k0*1.32),undefined]);
  types.add(p.type);
 }
 assert.equal(types.size,4);
});

test('all four individual cadences control actual attack starts, without changing their animation time',()=>{
 for(const [type,[,,interval]] of spec.entries()){
  const g=game(true,{hp:1300});g.setAutoAttack(false);g.partyId='hero';g.boxes=[];
  const h=g.players[0],m=g.players.find(x=>x.type===type);
  g.players=[h,m];h.x=0;h.z=18;
  Object.assign(m,{x:1,z:18,state:'hunt',focus:'hero',nextAuto:0,crit:0});
  for(let i=0;i<60*7;i++)g.step();
  const attacks=g.drain().filter(e=>e.type==='action'&&e.actor===1);
  assert.ok(attacks.length>=3, 'species '+type);
  for(const [i,a] of attacks.entries()){
   assert.ok(Math.abs((a.endAt-a.time)-.9)<1e-8);
   if(i){const observed=a.time-attacks[i-1].time;assert.ok(Math.abs(observed-interval)<=1/60+1e-8, String(observed));}
  }
 }
});

test('Orc has its own LIVE stats and attacks, with constant level and untouched action timing',()=>{
 for(const [live,hp,single,area] of [[true,2800,110,78],[false,1450,72,51]]){
  const g=game(live),orc=g.players.at(-1),i=g.players.indexOf(orc),h=g.players[0];
  Object.assign(h,{x:orc.x+.5,z:orc.z});g.boxes=[];
  const p={partyId:'a',players:[h],state:'running',damage(...args){hits.push(args)}};
  const hits=[];
  orc.contributors.add('a');g.time=0;
  assert.deepEqual([orc.level,orc.hp,orc.attack],[10,hp,single]);
  orcTick(g,orc,i,[p]);
  assert.deepEqual([orc.action.kind,orc.action.impactAt,orc.action.endAt],['orcSingle',.52,1.15]);
  g.time=1.15;orcTick(g,orc,i,[p]);
  assert.equal(hits[0][2],single);
  assert.equal(orc.action.kind,'orcArea');
  assert.ok(Math.abs(orc.action.impactAt-2.27)<1e-8);
  assert.ok(Math.abs(orc.action.endAt-3.75)<1e-8);
  g.time=2.27;orcTick(g,orc,i,[p]);
  assert.equal(hits[1][2],area);
 }
});

test('LIVE admissions and bots share server-owned monsters and broadcast actual HP, with no wire changes',async()=>{
 const saved=[globalThis.WebSocketPair,globalThis.Response],room={};
 class Socket extends EventTarget{accept(){}close(){}send(data){const m=JSON.parse(data);if(m.state)this.frame=m;}}
 globalThis.WebSocketPair=class{constructor(){this[0]=new Socket();this[1]=new Socket()}};
 globalThis.Response=class{constructor(_,init){this.status=init.status}};
 try{
  for(const [uid,hp,attack] of [['one',340,52],['two',240,30]]){
   const req={headers:new Headers({'X-Player':uid,'X-Card':JSON.stringify({...card,hp,attack}),'X-Name':uid})};
   assert.equal(joinAdventure(room,req).status,101);
   room.explorers.get(uid).ws.dispatchEvent(new MessageEvent('message',{data:'{"type":"ready"}'}));
  }
  const [a,b]=room.explorers.values();
  assert.ok(a.game.liveBalance&&b.game.liveBalance);
  let seed=5;Object.assign(room,{random:()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),serial:0,names:new Set()});
  const bot=spawn(room,map,Date.now());
  assert.equal(bot.game.liveBalance,true);
  assert.equal(bot.ws,undefined);
  clearTimeout(room.exploreTimer);room.exploreTimer=null;
  award(a.game,110);award(b.game,110);
  assert.deepEqual([a.game.players[0].maxHp,a.game.players[0].attack],[442,65]);
  assert.deepEqual([b.game.players[0].maxHp,b.game.players[0].attack],[312,38]);
  const now=Date.now();advanceRoom(room,[a,b,bot],now);
  const mob=a.game.players.find(p=>p.type===3&&p.level===1);
  mob.hp-=50;
  assert.deepEqual(snapshot(a.game).players.slice(1),snapshot(b.game).players.slice(1));
  assert.ok(snapshot(b.game).players.some(p=>p[2]===210&&p[3]===260));
  assert.equal(bot.game.players.find(p=>p.type===3&&p.level===1),mob);
  const msg=(s,data)=>s.ws.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(data)}));
  msg(a,{type:'stats',hp:9000,attack:9000});
  assert.equal(a.game.players[0].attack,65);
  assert.equal(a.game.players[0].maxHp,442);
 }finally{
  for(const s of [...(room.explorers?.values()||[])])if(!s.bot)s.end();
  clearTimeout(room.exploreTimer);[globalThis.WebSocketPair,globalThis.Response]=saved;
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {matchAdventure} from '../src/adventure.js';
import * as bots from '../src/adventure-bots.js';
import map from '../../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};

const card={hero:'sam',stage:2,attack:52,crit:8,hp:340,skillId:'C1'};
const botList=room=>[...room.explorers.values()].filter(s=>s.bot);
function fixture(t){
 t.mock.timers.enable({apis:['Date','setTimeout'],now:100000});
 const previous=[globalThis.WebSocketPair,globalThis.Response,Math.random];
 let seed=3819;
 Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 class Socket extends EventTarget{
  accept(){}close(){}
  send(data){const frame=JSON.parse(data);if(frame.peers){this.last=frame;this.frames=(this.frames||0)+1;}}
  sendInput(data){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(data)}));}
 }
 globalThis.WebSocketPair=class{constructor(){this[0]=new Socket();this[1]=new Socket();}};
 globalThis.Response=class{constructor(_,init){this.status=init.status;}};
 let writes=0;
 const lobby={env:{ADVENTURE_BOTS_ENABLED:'true',DB:{prepare(){writes++;throw Error('unexpected write')}}}};
 t.after(()=>{
  for(const room of lobby.rooms||[])for(const s of [...room.explorers.values()])if(!s.bot)s.end();
  [globalThis.WebSocketPair,globalThis.Response,Math.random]=previous;
 });
 const join=(uid,ready=true)=>{
  const response=matchAdventure(lobby,{headers:new Headers({'X-Player':uid,'X-Card':JSON.stringify(card),'X-Name':uid})});
  const room=[...lobby.rooms].find(r=>r.explorers.has(uid));
  const s=room?.explorers.get(uid);
  if(ready&&s)s.ws.sendInput({type:'ready'});
  return {s,room,status:response.status};
 };
 const advance=(ms,heartbeat)=>{
  for(let i=0;i<ms/50;i++){if(heartbeat&&i%180===0)heartbeat.ws.sendInput({type:'ping',stamp:0});t.mock.timers.tick(50);}
 };
 return {join,advance,lobby,writes:()=>writes};
}

test('one live player for 10 minutes: minimum, target, unchanged 20Hz, and clean room expiry',t=>{
 const {join,advance,lobby}=fixture(t),{s,room}=join('Human');
 assert.ok(botList(room).length>=5&&botList(room).length<=7);
 assert.ok(room.target>=9&&room.target<=11);
 Object.assign(s.game.players[0],{x:0,z:-28,hp:10000,maxHp:10000});
 s.game.setAutoAttack(false);
 advance(50,s);
 let reachedTarget=false;
 for(let second=1;second<600;second++){
  advance(1000,s);
  assert.ok(room.explorers.size>=6&&room.explorers.size<=12,'second '+second);
  if(second<=120&&room.explorers.size>=room.target)reachedTarget=true;
 }
 assert.ok(reachedTarget,'reaches its population target in the first two minutes');
 assert.equal(s.ws.frames,11981);
 advance(1000,s);
 assert.equal(room.exploreTimer,null);
 assert.equal(room.explorers.size,0);
 assert.equal(lobby.rooms.size,0);
});

test('burst deaths and extractions restore the floor; later removals do not postpone pending replacements',t=>{
 const {join,advance,writes}=fixture(t),{s,room}=join('Human');
 advance(50000,s);
 const size=room.explorers.size;
 const dropped=botList(room).slice(0,4);
 dropped.forEach((b,i)=>{b.game.state=i%2?'extracted':'finished';if(i%2===0)b.game.players[0].hp=0;});
 advance(100,s);
 assert.ok(room.explorers.size>=6);
 for(const b of dropped)assert.equal(room.explorers.has(b.id),false);
 const first=room.replacements[0];
 assert.ok(first>=Date.now()+2850&&first<=Date.now()+10000);
 const survivor=botList(room)[0];advance(500,s);bots.remove(room,survivor,Date.now());
 assert.ok(room.replacements[0]<=first);assert.ok(room.replacements.includes(first));
 // Isolate this batch from unrelated casualties in the live PvE simulation.
 for(let i=0;i<220;i++){
  for(const bot of botList(room))Object.assign(bot.game.players[0],{hp:10000,maxHp:10000});
  advance(50,s);
 }
 assert.ok(room.explorers.size>=Math.min(size,room.target),JSON.stringify({size,actual:room.explorers.size,target:room.target,replacements:room.replacements}));
 assert.equal(writes(),0);
});

test('spare seats never evict; full and near-simultaneous admission favors humans up to 12 human seats',t=>{
 const {join,advance,lobby,writes}=fixture(t),{s,room}=join('Human');
 const initial=botList(room);
 assert.equal(join('Second').status,101);
 assert.ok(initial.every(b=>room.explorers.has(b.id)));
 while(room.explorers.size<12)assert.ok(bots.spawn(room,map,Date.now()));
 for(const [i,b] of botList(room).entries()){
  const p=b.game.players[0];
  Object.assign(p,{x:10+i*.1,z:0});
  b.group='safe';b.ai.state='pve';
 }
 s.group='safe';s.game.players[0].x=10;
 const victim=botList(room).at(-1);
 victim.group=null;victim.ai.state='idle';victim.game.players[0].x=-19;victim.game.players[0].z=-20;
 const peer=room.explorers.get('Second');
 peer.invite={from:victim.id};peer.game.players[0].action={peer:victim.id};
 peer.game.players[0].dots=[{duelist:victim.id}];
 const newcomer=join('Third');
 assert.equal(newcomer.status,101);assert.equal(newcomer.room,room);
 assert.equal(room.explorers.has(victim.id),false);
 assert.equal(peer.invite,null);assert.equal(peer.game.players[0].action,null);
 assert.deepEqual(peer.game.players[0].dots,[]);
 for(let i=4;i<=12;i++){
  const result=join('Human-'+i);
  assert.equal(result.status,101);assert.equal(result.room,room);assert.equal(room.explorers.size,12);
 }
 assert.equal(botList(room).length,0);
 assert.equal(join('Overflow').status,101);
 assert.equal(lobby.rooms.size,2);
 for(let i=4;i<=7;i++)room.explorers.get('Human-'+i).end();
 assert.equal(room.explorers.size,8);assert.equal(botList(room).length,0);
 advance(15000,s);
 assert.ok(botList(room).length>=1&&room.explorers.size<=room.target);
 assert.equal(writes(),0);
 for(const p of [...room.explorers.values()])if(!p.bot)p.end();
 assert.equal(room.explorers.size,0);assert.equal(room.exploreTimer,null);
 assert.equal(lobby.rooms.has(room),false);
});

test('voluntary extraction waits six minutes, except danger, and normal exits are staggered',t=>{
 const {join}=fixture(t),{s,room}=join('Human'),[a,b,c]=botList(room);
 while(room.explorers.size<11)assert.ok(bots.spawn(room,map,Date.now()));
 const all=[...room.explorers.values()];
 room.random=()=>0;
 for(const x of [a,b,c]){
  x.game.loot.shards=60;x.game.remaining=300;x.ai.evaluate=0;
  Object.assign(x.game.players[0],{x:0,z:16,hp:200,maxHp:240});
  x.game.boxes=[];for(const chest of x.game.chests)chest.opened=true;for(const m of x.game.players.slice(1))m.hp=0;
 }
 const start=a.born;
 bots.decide(room,a,all,start+359999);
 assert.ok(!a.ai.exiting);
 a.ai.evaluate=0;
 bots.decide(room,a,all,start+360000);
 assert.ok(a.ai.exiting);
 b.ai.evaluate=0;
 bots.decide(room,b,all,start+360000);
 assert.ok(!b.ai.exiting);
 // Remove the stagger gate: a roll that used to extract should now fail.
 room.nextVoluntaryExit=0;room.random=()=>.10;
 b.ai.evaluate=0;b.game.opening=null;
 bots.decide(room,b,all,start+361000);
 assert.ok(!b.ai.exiting);
 const hero=c.game.players[0];hero.hp=10;
 Object.assign(c.game.players[1],{x:hero.x+.8,z:hero.z,hp:150});
 bots.decide(room,c,all,start+120000);
 assert.ok(c.ai.exiting);
 assert.equal(s.game.loot.shards,0);
});
